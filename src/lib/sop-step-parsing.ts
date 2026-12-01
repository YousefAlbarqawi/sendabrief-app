/**
 * Shared parsing from Claude's rich per-step JSON (type/due/details/branches)
 * into a real `SopStep[]` - used by every extraction pipeline (document
 * upload, transcript/text/voice, screen recording narration) so decision/end
 * steps, SLAs, and per-step rich-text details work identically everywhere,
 * not just on the document-upload path that introduced this schema first.
 */

import { randomUUID } from "crypto";
import type { SopStep, SopStepBranch, SopStepType } from "@/types/supabase";
import { richTextRestatesStepText } from "@/lib/redundant-rich-text";

export interface ClaudeSOPBranch {
  label?: string;
  targetOrder?: number | null;
}

export interface ClaudeSOPStep {
  order: number;
  type?: SopStepType;
  text: string;
  due?: string | null;
  details?: string | null;
  branches?: ClaudeSOPBranch[];
  sourceDocRef?: { page?: number; section?: string };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Common English function words - articles, prepositions, conjunctions,
 *  pronouns, auxiliary verbs. Claude sometimes bolds these when it confuses
 *  a common word with an unrelated acronym that happens to be spelled the
 *  same (observed live: bolding the pronoun "it" and the preposition "with"
 *  throughout a step's details, apparently primed by "IT" the department
 *  being a legitimate bold target elsewhere in the same SOP). None of these
 *  are ever a legitimate "key tool/system/field/role name" on their own, so
 *  they're stripped of bold regardless of what the model outputs - a prompt
 *  instruction alone isn't reliable enough to prevent this. */
const BOLD_STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can",
  "could", "did", "do", "does", "for", "from", "had", "has", "have", "he",
  "her", "hers", "him", "his", "i", "if", "in", "is", "it", "its", "may",
  "might", "must", "no", "not", "of", "on", "or", "our", "she", "should",
  "so", "that", "the", "their", "them", "then", "these", "they", "this",
  "those", "to", "was", "we", "were", "will", "with", "would", "you", "your",
]);

/** A bolded term is only ever legitimately a stopword if it's a genuine
 *  all-caps acronym (e.g. "IT" the department, "OR" as in operating room) -
 *  written in that exact case. Anything else matching the stopword list
 *  (lowercase "it", capitalized "With" mid-sentence, etc.) is the model
 *  mistakenly bolding a function word, not naming a real term. */
function shouldStripBold(term: string): boolean {
  const trimmed = term.trim();
  if (!trimmed) return true;
  const isGenuineAcronym = trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed);
  if (isGenuineAcronym) return false;
  return BOLD_STOPWORDS.has(trimmed.toLowerCase());
}

/** Escapes HTML, then applies the two inline markups Claude is allowed to
 *  use in `details` (see "details RULES"): "**text**" -> <strong>, and
 *  "[text](url)" -> a real link. Escaping runs first since none of "*",
 *  "[", "]", "(", ")" are HTML-special characters, so the later replaces
 *  can't be reordered by anything escapeHtml touches. Links are restricted
 *  to http/https - matching what the parsers themselves already only ever
 *  emit - so a stray "javascript:" or similar can't reach an href here even
 *  if Claude echoed it back verbatim. */
function inlineMarkdownToHtml(text: string): string {
  const bolded = escapeHtml(text).replace(/\*\*(.+?)\*\*/g, (match, term: string) =>
    shouldStripBold(term) ? term : `<strong>${term}</strong>`
  );
  return bolded.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi,
    (_m, label: string, url: string) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
  );
}

/** Lightweight-markdown step detail from Claude -> safe rich-text HTML for
 *  `richText`. Built by escaping and wrapping ourselves (only "- " bullets,
 *  "**bold**", and "[text](url)" links are recognised, matching the
 *  "details RULES" contract) rather than trusting/sanitizing arbitrary
 *  AI-produced markup, since `sanitizeStepHtml` is a client-only DOMPurify
 *  wrapper and is a no-op on the server. <p>, <ul><li>, and <a> all land
 *  inside sanitizeStepHtml's ALLOWED_TAGS/ALLOWED_ATTR, so this renders
 *  correctly once it reaches the editor.
 *
 *  Groups consecutive "- " lines within a block into a real <ul><li> list
 *  (rather than requiring the whole block to be uniformly bulleted), so a
 *  block that mixes prose with bullets still renders actual list markup
 *  instead of leaving stray literal "-" characters in a <p>. */
export function detailsToRichText(details: string): string {
  return details
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const htmlParts: string[] = [];
      let group: string[] = [];
      let groupIsBullet = false;

      const flush = () => {
        if (group.length === 0) return;
        if (groupIsBullet) {
          const items = group.map((l) => `<li>${inlineMarkdownToHtml(l.slice(2).trim())}</li>`).join("");
          htmlParts.push(`<ul>${items}</ul>`);
        } else {
          htmlParts.push(`<p>${group.map((l) => inlineMarkdownToHtml(l)).join("<br />")}</p>`);
        }
        group = [];
      };

      for (const line of lines) {
        const isBullet = line.startsWith("- ");
        if (group.length > 0 && isBullet !== groupIsBullet) flush();
        groupIsBullet = isBullet;
        group.push(line);
      }
      flush();

      return htmlParts.join("");
    })
    .join("");
}

/** Assigns stable ids up front and resolves each decision step's
 *  `targetOrder` (Claude's only way to reference another step, since it
 *  can't invent stable ids) into a real `targetStepId`. `fileName` is only
 *  passed by the document-upload pipeline, which stamps `sourceDocRef` onto
 *  every step; transcript/text/voice input has no source document, so it's
 *  omitted there and no `sourceDocRef` is set at all. */
export function toSopSteps(claudeSteps: ClaudeSOPStep[], fileName?: string): SopStep[] {
  // Sorted by the model's own "order" before anything else, because the array
  // it emits is not always in that order: a generation that writes a branch's
  // terminal step early can hand back [... order 10, order 12, order 11 ...].
  // Every renderer walks this array and prints step.order in the marker, so
  // out-of-order input shows a visitor "10, 12, 11" and reads as a bug. Sort
  // is stable, so steps sharing an order keep the order they arrived in, and
  // anything without a usable number sinks to the end rather than scrambling
  // the rest.
  const ordered = [...claudeSteps].sort(
    (a, b) =>
      (typeof a.order === "number" ? a.order : Number.POSITIVE_INFINITY) -
      (typeof b.order === "number" ? b.order : Number.POSITIVE_INFINITY)
  );

  const ids = ordered.map(() => randomUUID());
  const idByOrder = new Map(ordered.map((s, i) => [s.order, ids[i]]));

  return ordered.map((s, i) => {
    const step: SopStep = {
      id: ids[i],
      order: s.order,
      type: s.type ?? "step",
      text: s.text,
    };

    if (s.due?.trim()) step.sla = s.due.trim();
    // Claude regularly answers "details" by restating the step itself; that
    // body would then render instead of the title, so it is dropped here
    // rather than shown as a duplicate in the editor.
    if (s.details?.trim()) {
      const richText = detailsToRichText(s.details);
      if (!richTextRestatesStepText(richText, step.text)) step.richText = richText;
    }

    if (step.type === "decision" && Array.isArray(s.branches) && s.branches.length > 0) {
      const branches: SopStepBranch[] = s.branches
        .filter((b) => b.label?.trim())
        .map((b) => ({
          id: randomUUID(),
          label: b.label!.trim(),
          targetStepId:
            b.targetOrder != null ? idByOrder.get(b.targetOrder) ?? null : null,
        }));
      if (branches.length > 0) step.branches = branches;
    }

    if (fileName) {
      step.sourceDocRef = s.sourceDocRef ? { ...s.sourceDocRef, fileName } : { fileName };
    }

    return step;
  });
}
