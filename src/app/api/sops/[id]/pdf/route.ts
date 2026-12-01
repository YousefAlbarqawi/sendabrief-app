import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { SopPdfDocument, type SopExportRow } from "@/lib/sop-pdf-template";
import { parseRichTextBlocks, collectBlockImageUrls } from "@/lib/rich-text-blocks";
import { fetchExportImages } from "@/lib/fetch-export-image";
import { getPlanLimits } from "@/lib/plan-gates";
import { resolveStepsWithLinks } from "@/lib/resolve-sop-content-links";
import { appBaseUrl } from "@/lib/sop-link-resolution";
import type { PlanTier } from "@/types/supabase";

// Allow up to 30 s for PDF rendering (including image fetches) on Vercel
export const maxDuration = 30;

/** Sanitise a string to a safe filename segment. */
function toFilename(title: string): string {
  return (
    title
      .trim()
      .replace(/[^a-z0-9\s\-_]/gi, "")
      .replace(/\s+/g, "-")
      .toLowerCase()
      .slice(0, 80) || "sop"
  );
}

/** Every image URL referenced anywhere in the SOP, for one shared prefetch pass. */
function collectImageUrls(sop: SopExportRow): string[] {
  const urls: string[] = [...(sop.unattached_media ?? [])];
  for (const step of sop.steps) {
    if (step.screenshotUrl) urls.push(step.screenshotUrl);
    if (step.extractedMediaUrl) urls.push(step.extractedMediaUrl);
    if (step.richText) urls.push(...collectBlockImageUrls(parseRichTextBlocks(step.richText)));
  }
  return urls;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  const { id } = params;

  // ── Auth ────────────────────────────────────────────────────────────────────
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return NextResponse.json({ error: "Could not determine workspace." }, { status: 403 });
  }

  // ── Fetch workspace (admin client bypasses RLS) ──────────────────────────────
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: workspace } = await admin
    .from("workspaces")
    .select("plan, brand_logo_url, brand_color, brand_name")
    .eq("id", workspaceId)
    .single();

  const plan = (workspace?.plan ?? "free") as PlanTier;

  if (!getPlanLimits(plan).exportDocs) {
    return NextResponse.json(
      { error: "PDF export is available on the Sendabrief Pro plan." },
      { status: 403 }
    );
  }

  // White-label branding - only applied on a plan that includes it, so a
  // workspace that downgrades stops exporting under its own brand.
  const branded = getPlanLimits(plan).whiteLabelBranding;
  const brandLogoUrl: string | null = branded ? (workspace?.brand_logo_url ?? null) : null;
  const brandColor: string | null   = branded ? (workspace?.brand_color   ?? null) : null;
  const brandName: string | null    = branded ? (workspace?.brand_name    ?? null) : null;

  // ── Fetch SOP (must belong to this workspace) ────────────────────────────────
  const { data: sop, error: sopError } = await supabase
    .from("sops")
    .select(
      "id, title, trigger, steps, roles, notes, definitions, unattached_media, input_type, created_at, updated_at, content_version"
    )
    .eq("id", id)
    .eq("workspace_id", workspaceId as string)
    .single();

  if (sopError || !sop) {
    return NextResponse.json({ error: "SOP not found." }, { status: 404 });
  }

  // A file that has left the app can only reach a linked SOP through a share
  // link, so shared targets become absolute share URLs and everything else
  // becomes plain text. Nothing in an export should point at a dashboard URL
  // the recipient cannot open.
  const sopRow = {
    ...(sop as SopExportRow),
    steps: await resolveStepsWithLinks((sop as SopExportRow).steps, {
      kind: "export",
      workspaceId: workspaceId as string,
      baseUrl: appBaseUrl(),
    }),
  } as SopExportRow;

  // ── Render PDF ───────────────────────────────────────────────────────────────
  try {
    const images = await fetchExportImages(collectImageUrls(sopRow));

    const buffer = await renderToBuffer(
      React.createElement(SopPdfDocument, {
        sop: sopRow,
        plan,
        brandLogoUrl,
        brandColor,
        brandName,
        images,
      }) as unknown as React.ReactElement<import("@react-pdf/renderer").DocumentProps>
    );

    const filename = `${toFilename(sop.title)}.pdf`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch (err) {
    console.error("[pdf/route] render failed:", err);
    return NextResponse.json({ error: "PDF generation failed." }, { status: 500 });
  }
}
