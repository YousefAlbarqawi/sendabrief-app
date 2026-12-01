import type { SopStep, SopStepBranch } from "@/types/supabase";
import type { SopTemplate } from "@/lib/templates-data";
import type { ExportSection, SopExportRow } from "@/lib/sop-pdf-template";

/**
 * Maps a free template onto the shape the real PDF and Word exporters take.
 *
 * Why go through the product's own exporter rather than writing a simpler
 * generator: the keyword data shows people searching for these templates want a
 * file ("offboarding checklist template excel", "template word", both engines
 * agreeing). Producing that file with `buildSopDocxDocument` means the download
 * is byte-for-byte the same format a paying customer's export produces, so the
 * free download doubles as an honest demonstration of the output. A bespoke
 * generator would drift from the real thing and stop being that.
 *
 * The synthetic row is never persisted and never reaches the database. It exists
 * only to satisfy the exporter's input type.
 */

/** Deterministic step id, so branch targets can reference steps by number. */
function stepId(templateSlug: string, n: number): string {
  return `${templateSlug}-step-${n}`;
}

/**
 * Templates carry a `detail` string per step, while the exporters render the
 * step title and then its `richText` body underneath. Detail is promoted into
 * `richText` so it survives the export instead of being dropped, which is what
 * would happen if it were left only on the template type.
 *
 * The body holds the detail and nothing else. It used to open with the step
 * text as well, which printed every step twice in both files: once as the title
 * and again as the first line of its own body.
 */
function stepRichText(detail?: string): string | undefined {
  if (!detail) return undefined;
  const escaped = detail
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<p>${escaped}</p>`;
}

/** The template's steps in the product's own step shape, ids included. */
function templateSteps(template: SopTemplate): SopStep[] {
  return template.steps.map((s) => {
    const branches: SopStepBranch[] | undefined = s.branches?.map((b, i) => ({
      id: `${stepId(template.slug, s.n)}-branch-${i}`,
      label: b.label,
      // A null target means the procedure ends, which the exporters already
      // render as an end state.
      targetStepId: b.targetStep === null ? null : stepId(template.slug, b.targetStep),
    }));

    const richText = stepRichText(s.detail);

    return {
      id: stepId(template.slug, s.n),
      order: s.n,
      // Steps with branches are decisions; the exporters render their answers
      // and targets, which is the part most free templates omit entirely.
      type: branches && branches.length > 0 ? "decision" : "step",
      // Template step text is already written subject-first ("HR Lead records
      // the confirmed last working day..."), so prefixing the role again named
      // it twice in the exported title.
      text: s.text,
      ...(richText ? { richText } : {}),
      ...(branches && branches.length > 0 ? { branches } : {}),
      ...(s.due ? { sla: s.due } : {}),
    };
  });
}

export function templateToExportRow(template: SopTemplate): SopExportRow {
  const steps = templateSteps(template);
  const now = new Date().toISOString();

  return {
    id: template.slug,
    title: template.title,
    trigger: template.trigger,
    steps,
    roles: [...template.roles],
    // The procedure's own one-line description, in the field a saved SOP uses
    // for exactly that. The disclaimer, the adaptations, and the review cadence
    // used to be crammed in here too, which turned the opening line of every
    // downloaded file into a wall of caveats; they now get labelled sections of
    // their own at the end. See `templateExportSections`.
    notes: template.description,
    definitions: [],
    unattached_media: [],
    input_type: "manual",
    created_at: now,
    updated_at: now,
    content_version: 1,
  };
}

/**
 * The blocks that close out a downloaded template, after the roles.
 *
 * Review cadence sits directly below the roles, mirroring the page, because a
 * procedure with no stated review date goes stale invisibly and a template is
 * the most likely thing in a business to be adopted once and never looked at
 * again. The adaptations and the disclaimer follow, because someone who
 * downloads the file and never returns to the page would otherwise hold a
 * procedure with no indication it needs adapting.
 */
export function templateExportSections(template: SopTemplate): ExportSection[] {
  return [
    {
      label: "Review cadence",
      lines: [
        template.reviewCadence,
        "Name the person accountable for this procedure before you put it into use.",
      ],
    },
    {
      label: "Change these before you use it",
      lines: [
        ...template.adaptations.map((a) => `- ${a}`),
        "This is a free starting point from sendabrief.com, not compliance advice. It is written to be adapted.",
        `Source: https://sendabrief.com/templates/${template.slug}`,
      ],
    },
  ];
}
