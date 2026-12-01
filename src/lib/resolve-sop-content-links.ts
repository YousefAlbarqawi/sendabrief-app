import type { SopStep } from "@/types/supabase";
import { applySopLinkResolution, extractSopLinkIdsFromContent } from "@/lib/sop-links";
import { resolveSopLinks, type SopLinkViewer } from "@/lib/sop-link-resolution";
import type { ResolvedRichTextMap } from "@/lib/resolved-rich-text";

export type { ResolvedRichText, ResolvedRichTextMap } from "@/lib/resolved-rich-text";

/**
 * Server-side entry points for rendering a SOP's links for one reader.
 *
 * The rewrite is deliberately kept on the server. Doing it in the client
 * components would ship an HTML parser to every page that renders a SOP,
 * including the public share page, and would need the reader's access rules
 * in the browser - which is exactly where they should not be.
 */

function stepKey(step: SopStep, index: number): string {
  return step.id ?? `idx-${index}`;
}

async function resolutionsForSteps(
  steps: SopStep[],
  viewer: SopLinkViewer
): Promise<Awaited<ReturnType<typeof resolveSopLinks>> | null> {
  const targetIds = extractSopLinkIdsFromContent({ steps });
  if (targetIds.length === 0) return null;
  return resolveSopLinks(targetIds, viewer);
}

/**
 * Steps with every SOP link rewritten in place. For read-only surfaces
 * (share links, embeds, client portals, exports) that never hand the same
 * HTML back to an editor.
 */
export async function resolveStepsWithLinks(
  steps: SopStep[],
  viewer: SopLinkViewer
): Promise<SopStep[]> {
  const resolutions = await resolutionsForSteps(steps, viewer);
  if (!resolutions) return steps;
  return steps.map((step) =>
    step.richText
      ? { ...step, richText: applySopLinkResolution(step.richText, resolutions) }
      : step
  );
}

/**
 * Same resolution, kept beside the original markup instead of replacing it.
 * For the SOP detail page, where the raw anchors must survive into the
 * editor: a link the current user cannot open renders as plain text for
 * them, and overwriting the stored markup with that would silently delete
 * the link the next time they saved.
 */
export async function resolveRichTextMap(
  steps: SopStep[],
  viewer: SopLinkViewer
): Promise<ResolvedRichTextMap> {
  const resolutions = await resolutionsForSteps(steps, viewer);
  if (!resolutions) return {};

  const map: ResolvedRichTextMap = {};
  steps.forEach((step, index) => {
    if (!step.richText) return;
    map[stepKey(step, index)] = {
      raw: step.richText,
      resolved: applySopLinkResolution(step.richText, resolutions),
    };
  });
  return map;
}
