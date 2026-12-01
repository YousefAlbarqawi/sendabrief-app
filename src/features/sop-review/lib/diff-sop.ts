/**
 * Structured before/after comparison for a proposed SOP edit. Compares
 * SopDraft-shaped content field-by-field and steps array by stable id
 * (falling back to array position), instead of a generic text diff — the
 * data is structured, so treating each step as a unit to classify
 * (added/removed/changed/unchanged) is both simpler and more meaningful to
 * a reviewer than a line/word diff of serialized content. Pure — no
 * browser/server-only APIs, safe to run in a React Server Component.
 */

import type { SopStep, SopDefinition } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";

export type StepChangedField = "text" | "type" | "branches" | "sla" | "image";

export interface StepDiffEntry {
  status: "added" | "removed" | "changed" | "unchanged";
  before?: SopStep;
  after?: SopStep;
  /** Index of `before`/`after` within their original arrays — lets
   *  consumers match an entry back to a rendered step by position instead
   *  of object identity, which doesn't survive a server/client boundary
   *  (e.g. a Server Component passing both the diff and the raw draft down
   *  as separate props). */
  beforeIndex?: number;
  afterIndex?: number;
  changedFields?: StepChangedField[];
}

export interface SopDiffResult {
  fieldChanges: {
    title: boolean;
    trigger: boolean;
    notes: boolean;
    roles: { added: string[]; removed: string[] };
    definitions: { added: SopDefinition[]; removed: SopDefinition[]; changed: SopDefinition[] };
    unattachedMedia: { added: string[]; removed: string[] };
  };
  stepDiff: StepDiffEntry[];
}

function normalize(value: string | null): string {
  return (value ?? "").trim();
}

/** Set-difference for plain string lists — shared by roles and unattached-media diffing. */
function diffStringList(before: string[], after: string[]): { added: string[]; removed: string[] } {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  return {
    added: after.filter((v) => !beforeSet.has(v)),
    removed: before.filter((v) => !afterSet.has(v)),
  };
}

function diffDefinitions(
  before: SopDefinition[],
  after: SopDefinition[]
): { added: SopDefinition[]; removed: SopDefinition[]; changed: SopDefinition[] } {
  const beforeByTerm = new Map(before.map((d) => [d.term, d]));
  const afterByTerm = new Map(after.map((d) => [d.term, d]));

  const added = after.filter((d) => !beforeByTerm.has(d.term));
  const removed = before.filter((d) => !afterByTerm.has(d.term));
  const changed = after.filter((d) => {
    const prior = beforeByTerm.get(d.term);
    return prior !== undefined && prior.definition !== d.definition;
  });

  return { added, removed, changed };
}

function branchesEqual(
  a: SopStep["branches"],
  b: SopStep["branches"]
): boolean {
  const aList = a ?? [];
  const bList = b ?? [];
  if (aList.length !== bList.length) return false;
  return aList.every((branch, i) => {
    const other = bList[i];
    return branch.label === other.label && branch.targetStepId === other.targetStepId;
  });
}

function compareSteps(before: SopStep, after: SopStep): StepChangedField[] {
  const changed: StepChangedField[] = [];
  if (
    normalize(before.text) !== normalize(after.text) ||
    normalize(before.richText ?? null) !== normalize(after.richText ?? null)
  ) {
    changed.push("text");
  }
  if ((before.type ?? "step") !== (after.type ?? "step")) changed.push("type");
  if (!branchesEqual(before.branches, after.branches)) changed.push("branches");
  if (normalize(before.sla ?? null) !== normalize(after.sla ?? null)) changed.push("sla");
  if (
    normalize(before.screenshotUrl ?? null) !== normalize(after.screenshotUrl ?? null) ||
    normalize(before.extractedMediaUrl ?? null) !== normalize(after.extractedMediaUrl ?? null)
  ) {
    changed.push("image");
  }
  return changed;
}

/** Matches "before" steps to "after" steps by stable id when both sides
 *  have one for that pairing, falling back to array position (order)
 *  otherwise — mirrors how SopStepBranch targets fall back when ids are
 *  absent on older/AI-generated content. */
function diffSteps(before: SopStep[], after: SopStep[]): StepDiffEntry[] {
  const beforeById = new Map(before.filter((s) => s.id).map((s) => [s.id as string, s]));
  const afterById = new Map(after.filter((s) => s.id).map((s) => [s.id as string, s]));

  const matchedBeforeIndices = new Set<number>();
  const matchedAfterIndices = new Set<number>();
  const entries: StepDiffEntry[] = [];

  // Pass 1: match by stable id.
  after.forEach((afterStep, afterIndex) => {
    if (!afterStep.id) return;
    const beforeStep = beforeById.get(afterStep.id);
    if (!beforeStep) return;
    const beforeIndex = before.indexOf(beforeStep);
    matchedBeforeIndices.add(beforeIndex);
    matchedAfterIndices.add(afterIndex);
    const changedFields = compareSteps(beforeStep, afterStep);
    entries.push({
      status: changedFields.length > 0 ? "changed" : "unchanged",
      before: beforeStep,
      after: afterStep,
      beforeIndex,
      afterIndex,
      changedFields: changedFields.length > 0 ? changedFields : undefined,
    });
  });

  // Pass 2: match remaining (no-id, or id with no counterpart) by position.
  after.forEach((afterStep, afterIndex) => {
    if (matchedAfterIndices.has(afterIndex)) return;
    const beforeStep = before[afterIndex];
    if (beforeStep && !matchedBeforeIndices.has(afterIndex) && !beforeById.has(beforeStep.id ?? "")) {
      matchedBeforeIndices.add(afterIndex);
      matchedAfterIndices.add(afterIndex);
      const changedFields = compareSteps(beforeStep, afterStep);
      entries.push({
        status: changedFields.length > 0 ? "changed" : "unchanged",
        before: beforeStep,
        after: afterStep,
        beforeIndex: afterIndex,
        afterIndex,
        changedFields: changedFields.length > 0 ? changedFields : undefined,
      });
      return;
    }
    entries.push({ status: "added", after: afterStep, afterIndex });
    matchedAfterIndices.add(afterIndex);
  });

  // Whatever's left in "before" was removed.
  before.forEach((beforeStep, beforeIndex) => {
    if (matchedBeforeIndices.has(beforeIndex)) return;
    if (beforeStep.id && afterById.has(beforeStep.id)) return; // already matched via id in pass 1
    entries.push({ status: "removed", before: beforeStep, beforeIndex });
  });

  return entries;
}

export function diffSopDraft(before: SopDraft, after: SopDraft): SopDiffResult {
  return {
    fieldChanges: {
      title: normalize(before.title) !== normalize(after.title),
      trigger: normalize(before.trigger) !== normalize(after.trigger),
      notes: normalize(before.notes) !== normalize(after.notes),
      roles: diffStringList(before.roles, after.roles),
      definitions: diffDefinitions(before.definitions, after.definitions),
      unattachedMedia: diffStringList(before.unattachedMedia ?? [], after.unattachedMedia ?? []),
    },
    stepDiff: diffSteps(before.steps, after.steps),
  };
}
