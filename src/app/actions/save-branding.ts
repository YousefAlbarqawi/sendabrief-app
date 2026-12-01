"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

// ── Types ──────────────────────────────────────────────────────────────────────

export type SaveBrandingResult =
  | {
      success: true;
      brandLogoUrl: string | null;
      brandColor: string | null;
      brandName: string | null;
    }
  | { error: string };

// ── Helpers ────────────────────────────────────────────────────────────────────

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function isValidHex(value: string): boolean {
  return HEX_RE.test(value);
}

/** Normalise to 6-digit lowercase hex, e.g. "#abc" → "#aabbcc". */
function normaliseHex(value: string): string {
  const v = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    const r = v[1];
    const g = v[2];
    const b = v[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return v.toLowerCase();
}

// ── Action ─────────────────────────────────────────────────────────────────────

/**
 * Accepts a FormData payload so that File objects can be passed from a
 * Client Component without hitting the "plain objects only" restriction.
 *
 * FormData keys:
 *   brandName   string  - display name shown on the client portal (empty = clear)
 *   brandColor  string  - hex colour (empty = clear)
 *   logoFile    File    - new logo to upload (omit to keep existing)
 *   removeLogo  "true"  - set to delete the existing logo (omit otherwise)
 */
export async function saveBranding(
  formData: FormData
): Promise<SaveBrandingResult> {
  // ── Extract fields ────────────────────────────────────────────────────────────
  const brandName   = (formData.get("brandName")  as string | null) ?? "";
  const brandColor  = (formData.get("brandColor") as string | null) ?? "";
  const removeLogo  = formData.get("removeLogo") === "true";
  const logoFile    = formData.get("logoFile") as File | null;

  const supabase = await createClient();

  // ── Auth ─────────────────────────────────────────────────────────────────────
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Not authenticated." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  // ── Admin client - bypasses RLS for workspace read and storage ops ────────────
  // The workspace SELECT must use the admin client because RLS on workspaces
  // is scoped to my_workspace_id() (the user's default workspace). When the
  // active workspace was switched via cookie it no longer matches, so a
  // user-client query returns null even though membership is valid.
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // ── Plan gate ─────────────────────────────────────────────────────────────────
  const { data: workspace, error: wsError } = await admin
    .from("workspaces")
    .select("plan, owner_id, brand_logo_url, brand_color, brand_name")
    .eq("id", workspaceId)
    .single();

  if (wsError || !workspace) {
    console.error("[save-branding] workspace fetch failed:", wsError);
    return { error: "Could not load workspace." };
  }
  if (!getPlanLimits((workspace.plan ?? "free") as PlanTier).whiteLabelBranding) {
    return { error: "White-label branding is available on the Sendabrief Pro plan." };
  }
  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an admin can update branding." };
  }

  // ── Validate brand name ───────────────────────────────────────────────────────
  const normalisedName: string | null = brandName.trim() || null;
  if (normalisedName && normalisedName.length > 80) {
    return { error: "Brand name must be 80 characters or fewer." };
  }

  // ── Validate colour ───────────────────────────────────────────────────────────
  let normalisedColor: string | null = null;
  if (brandColor.trim()) {
    const raw = brandColor.trim().startsWith("#")
      ? brandColor.trim()
      : `#${brandColor.trim()}`;
    if (!isValidHex(raw)) {
      return { error: "Brand colour must be a valid hex colour (e.g. #1a2744)." };
    }
    normalisedColor = normaliseHex(raw);
  }

  // ── Logo upload / removal ─────────────────────────────────────────────────────
  let newLogoUrl: string | null = workspace.brand_logo_url;

  if (removeLogo) {
    if (workspace.brand_logo_url) {
      const url = new URL(workspace.brand_logo_url);
      const storagePath = url.pathname.replace(
        /^\/storage\/v1\/object\/public\/workspace-logos\//,
        ""
      );
      if (storagePath) {
        await admin.storage.from("workspace-logos").remove([storagePath]);
      }
    }
    newLogoUrl = null;
  } else if (logoFile && logoFile.size > 0) {
    if (logoFile.size > 1_048_576) {
      return { error: "Logo must be under 1 MB." };
    }
    const ext =
      logoFile.type === "image/svg+xml"
        ? "svg"
        : logoFile.type === "image/png"
        ? "png"
        : "jpg";
    const storagePath = `${workspaceId}/logo.${ext}`;
    const arrayBuffer = await logoFile.arrayBuffer();

    // Ensure bucket exists - create it if the migration hasn't been applied yet.
    const { data: buckets } = await admin.storage.listBuckets();
    const bucketExists = buckets?.some((b) => b.name === "workspace-logos");
    if (!bucketExists) {
      await admin.storage.createBucket("workspace-logos", {
        public: true,
        fileSizeLimit: 1_048_576,
        allowedMimeTypes: ["image/png", "image/svg+xml", "image/jpeg", "image/webp"],
      });
    }

    const { error: uploadError } = await admin.storage
      .from("workspace-logos")
      .upload(storagePath, arrayBuffer, { contentType: logoFile.type, upsert: true });

    if (uploadError) {
      return { error: `Logo upload failed: ${uploadError.message}` };
    }

    const { data: urlData } = admin.storage
      .from("workspace-logos")
      .getPublicUrl(storagePath);

    newLogoUrl = urlData.publicUrl;
  }

  // ── Persist ───────────────────────────────────────────────────────────────────
  const { error: updateError } = await supabase
    .from("workspaces")
    .update({
      brand_name: normalisedName,
      brand_color: normalisedColor,
      brand_logo_url: newLogoUrl,
    })
    .eq("id", workspaceId);

  if (updateError) {
    return { error: `Failed to save branding: ${updateError.message}` };
  }

  return {
    success: true,
    brandLogoUrl: newLogoUrl,
    brandColor: normalisedColor,
    brandName: normalisedName,
  };
}
