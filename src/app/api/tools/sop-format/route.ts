import { NextResponse } from "next/server";
import React from "react";
import { Packer } from "docx";
import { renderToBuffer } from "@react-pdf/renderer";
import { buildSopDocxDocument } from "@/lib/sop-docx-template";
import { SopPdfDocument } from "@/lib/sop-pdf-template";
import type { SopExportRow } from "@/lib/sop-pdf-template";
import { CADENCE_LABELS } from "@/lib/review-cadence";
import type {
  ReviewCadence,
  SopDefinition,
  SopStep,
  SopStepBranch,
  SopStepType,
} from "@/types/supabase";

/**
 * Turns whatever the visitor typed into the SOP format builder into a Word or
 * PDF file, per the request's `format`.
 *
 * Reuses `buildSopDocxDocument` and `SopPdfDocument`, the same two builders the
 * product's real exports use (`/api/sops/[id]/docx` and `/api/sops/[id]/pdf`),
 * so both files match what a customer's export produces. See
 * `src/lib/template-to-sop.ts` for the same reasoning applied to templates.
 *
 * The payload mirrors a real SOP row rather than a simplified tool-only shape:
 * description, trigger, roles, definitions, and steps carrying a type
 * (step/decision/end), optional per-step timing, and branches that reference a
 * step by its order. Anything the product's own reader renders, this produces.
 *
 * No auth, no signup, no email. This is a free tool and gating it would defeat
 * the point. It also touches no database and stores nothing: the input arrives,
 * a file goes back, and nothing is retained.
 *
 * Abuse profile is deliberately low: no model call, no storage, no third-party
 * request, so the only cost is CPU for the document assembly. Input is capped
 * below to keep that bounded.
 */

// PDF rendering is the slower of the two paths, so it gets the same ceiling the
// product's own PDF export runs under. No images are ever fetched here.
export const maxDuration = 30;

const MAX_STEPS = 40;
const MAX_ROLES = 12;
const MAX_DEFINITIONS = 20;
const MAX_TEXT = 2000;
const MAX_TITLE = 200;

interface IncomingBranch {
  label?: unknown;
  targetStep?: unknown;
}

interface IncomingStep {
  type?: unknown;
  text?: unknown;
  sla?: unknown;
  details?: unknown;
  branches?: unknown;
}

interface IncomingDefinition {
  term?: unknown;
  definition?: unknown;
}

type ExportFormat = "docx" | "pdf";

interface IncomingBody {
  format?: unknown;
  title?: unknown;
  description?: unknown;
  trigger?: unknown;
  roles?: unknown;
  owner?: unknown;
  reviewCadence?: unknown;
  definitions?: unknown;
  steps?: unknown;
}

/** Trims and caps a string, returning null when there is nothing usable. */
function str(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

function escapeHtml(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Word unless PDF was asked for, so an older client keeps working. */
function exportFormat(v: unknown): ExportFormat {
  return v === "pdf" ? "pdf" : "docx";
}

function stepType(v: unknown): SopStepType {
  return v === "decision" || v === "end" ? v : "step";
}

function cadenceLabel(v: unknown): string | null {
  if (typeof v !== "string") return null;
  if (!(v in CADENCE_LABELS)) return null;
  const cadence = v as ReviewCadence;
  return cadence === "none" ? null : CADENCE_LABELS[cadence].toLowerCase();
}

/** "Owned by the Financial Controller, reviewed quarterly." Null when neither
 *  was supplied, so nothing empty is printed. */
function ownershipLine(owner: string | null, cadence: string | null): string | null {
  const parts = [
    owner ? `Owned by the ${owner}` : null,
    cadence ? `reviewed ${cadence}` : null,
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? `${parts.join(", ")}.` : null;
}

function toFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "standard-operating-procedure"
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: IncomingBody;
  try {
    body = (await request.json()) as IncomingBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const format = exportFormat(body.format);
  const title = str(body.title, MAX_TITLE) ?? "Standard operating procedure";
  const description = str(body.description, MAX_TEXT);
  const trigger = str(body.trigger, MAX_TEXT);
  const owner = str(body.owner, 120);
  const cadence = cadenceLabel(body.reviewCadence);

  const roles = Array.isArray(body.roles)
    ? body.roles
        .slice(0, MAX_ROLES)
        .map((r) => str(r, 120))
        .filter((r): r is string => r !== null)
    : [];

  const definitions: SopDefinition[] = Array.isArray(body.definitions)
    ? (body.definitions as IncomingDefinition[])
        .slice(0, MAX_DEFINITIONS)
        .map((d) => {
          const term = str(d.term, 60);
          const definition = str(d.definition, 200);
          return term && definition ? { term, definition } : null;
        })
        .filter((d): d is SopDefinition => d !== null)
    : [];

  const rawSteps = Array.isArray(body.steps) ? body.steps.slice(0, MAX_STEPS) : [];

  const steps: SopStep[] = [];
  rawSteps.forEach((raw, i) => {
    const s = raw as IncomingStep;
    const text = str(s.text, MAX_TEXT);
    if (!text) return; // Skip empty rows rather than emitting blank steps.

    const type = stepType(s.type);
    const details = str(s.details, MAX_TEXT);
    // Matches the generator's rule: an ending carries neither timing nor
    // branches, whatever the client sent.
    const sla = type === "end" ? null : str(s.sla, 120);
    const order = steps.length + 1;

    const branches: SopStepBranch[] =
      type === "decision" && Array.isArray(s.branches)
        ? (s.branches as IncomingBranch[])
            .slice(0, 8)
            .map((b, bi) => {
              const label = str(b.label, 200);
              if (!label) return null;
              const target =
                typeof b.targetStep === "number" && Number.isFinite(b.targetStep)
                  ? Math.trunc(b.targetStep)
                  : null;
              return {
                id: `s${order}-b${bi}`,
                label,
                // Only reference a step that will exist in the output.
                targetStepId:
                  target !== null && target >= 1 && target <= rawSteps.length
                    ? `step-${target}`
                    : null,
              };
            })
            .filter((b): b is SopStepBranch => b !== null)
        : [];

    steps.push({
      id: `step-${i + 1}`,
      order,
      type,
      text,
      // The title already carries the action; `richText` is the step's own
      // detail, which is exactly how a saved SOP stores it.
      ...(details ? { richText: `<p>${escapeHtml(details)}</p>` } : {}),
      ...(sla ? { sla } : {}),
      ...(branches.length > 0 ? { branches } : {}),
    });
  });

  if (steps.length === 0) {
    return NextResponse.json(
      { error: "Add at least one step before downloading." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const sop: SopExportRow = {
    id: "sop-format-tool",
    title,
    trigger,
    steps,
    roles,
    // `notes` is the whole-process description in a real SOP, so it holds the
    // description here too, and nothing else: ownership gets its own labelled
    // section in both files rather than being appended to this paragraph,
    // where it read as part of the description.
    notes: description,
    definitions,
    unattached_media: [],
    input_type: "manual",
    created_at: now,
    updated_at: now,
    content_version: 1,
  };

  const ownerLine = ownershipLine(owner, cadence);
  const extraSections = ownerLine
    ? [{ label: "Owner and review", lines: [ownerLine] }]
    : undefined;

  try {
    // No images exist in a tool-built SOP: nothing here can attach a
    // screenshot, so both builders get an empty asset map and neither makes a
    // network request.
    const buffer =
      format === "pdf"
        ? await renderToBuffer(
            React.createElement(SopPdfDocument, {
              sop,
              plan: "free",
              brandLogoUrl: null,
              brandColor: null,
              brandName: null,
              images: new Map(),
              extraSections,
            }) as unknown as React.ReactElement<
              import("@react-pdf/renderer").DocumentProps
            >
          )
        : await Packer.toBuffer(
            buildSopDocxDocument({
              sop,
              plan: "free",
              brandColor: null,
              brandName: null,
              images: new Map(),
              extraSections,
            })
          );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          format === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${toFilename(title)}.${format}"`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not generate the document." },
      { status: 500 }
    );
  }
}
