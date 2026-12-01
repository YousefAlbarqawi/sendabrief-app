"use server";

import { getAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getPlanLimits } from "@/lib/plan-gates";
import { resolveStepsWithLinks } from "@/lib/resolve-sop-content-links";
import type { SopStep, SopDefinition, InputType, PlanTier } from "@/types/supabase";
import type { SharedSopTranslation } from "@/lib/shared-sop-translation";

// UUID v4 pattern - prevents DB queries for obviously malformed tokens
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ClientWorkspaceData {
  workspaceName: string;
  brandLogoUrl: string | null;
  brandColor: string | null;
  brandName: string | null;
  sops: Array<{
    id: string;
    title: string;
    trigger: string | null;
    steps: SopStep[];
    roles: string[];
    notes: string | null;
    definitions: SopDefinition[];
    input_type: InputType;
    unattached_media: string[];
    created_at: string;
    updated_at: string;
    translations: SharedSopTranslation[];
  }>;
}

export interface GetWorkspaceByClientTokenResult {
  data?: ClientWorkspaceData;
  error?: string;
}

export async function getWorkspaceByClientToken(
  token: string
): Promise<GetWorkspaceByClientTokenResult> {
  // Reject obviously malformed tokens before touching the DB
  if (!UUID_RE.test(token)) {
    return { error: "This client link is invalid or has been revoked." };
  }

  // Step 1: validate the token with the anon client (public RLS policy allows this)
  const anonClient = await createClient();
  const { data: tokenRow, error: tokenError } = await anonClient
    .from("client_access_tokens")
    .select("id, workspace_id")
    .eq("token", token)
    .is("revoked_at", null)
    .single();

  if (tokenError || !tokenRow) {
    return { error: "This client link is invalid or has been revoked." };
  }

  const workspaceId = tokenRow.workspace_id;

  // Step 2: use the admin client (bypasses RLS) to fetch workspace + SOPs.
  // This is safe because we have already validated the token above.
  const admin = getAdminClient();

  const [workspaceResult, scopeResult] = await Promise.all([
    admin
      .from("workspaces")
      .select("name, brand_logo_url, brand_color, brand_name, plan")
      .eq("id", workspaceId)
      .single(),
    admin
      .from("client_access_token_sops")
      .select("sop_id")
      .eq("client_access_token_id", tokenRow.id),
  ]);

  // Empty scope rows = unscoped token = full workspace access (default/legacy behavior)
  const scopedSopIds = (scopeResult.data ?? []).map((r) => r.sop_id);

  let sopsQuery = admin
    .from("sops")
    .select(
      "id, title, trigger, steps, roles, notes, definitions, input_type, unattached_media, created_at, updated_at"
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (scopedSopIds.length > 0) {
    sopsQuery = sopsQuery.in("id", scopedSopIds);
  }

  const sopsResult = await sopsQuery;

  if (workspaceResult.error || !workspaceResult.data) {
    return { error: "Workspace not found." };
  }

  const ws = workspaceResult.data;

  // The portal is Pro-only, and a live token outlives a downgrade. Re-checked
  // on every read so an expired plan closes the portal instead of serving the
  // whole SOP library to a client indefinitely.
  const limits = getPlanLimits((ws.plan ?? "free") as PlanTier);
  if (!limits.clientWorkspaceSharing) {
    return { error: "This client link is invalid or has been revoked." };
  }

  const sopRows = sopsResult.data ?? [];
  const sopIds = sopRows.map((s) => s.id);

  // SOP links resolve only within what this token can already see: a link to
  // a SOP outside the token's scope renders as plain text, never as a way
  // into the rest of the library. Resolved targets point at this same portal
  // (?sop=<id>), which the client opens in its own panel.
  const resolvedSopRows = await Promise.all(
    sopRows.map(async (sop) => ({
      ...sop,
      steps: await resolveStepsWithLinks(sop.steps as SopStep[], {
        kind: "client",
        workspaceId,
        visibleSopIds: sopIds,
      }),
    }))
  );

  // This path already reads sops with the admin client (token validated
  // above, no share_token dependency), so translations are fetched the
  // same way rather than relying on the public RLS policy.
  const { data: translationRows } = sopIds.length && limits.translations
    ? await admin
        .from("sop_translations")
        .select("sop_id, locale, title, trigger, steps, roles, notes, definitions")
        .in("sop_id", sopIds)
        .eq("status", "published")
    : { data: [] };

  const translationsBySopId = new Map<string, SharedSopTranslation[]>();
  for (const row of translationRows ?? []) {
    const list = translationsBySopId.get(row.sop_id) ?? [];
    list.push({
      locale: row.locale,
      title: row.title,
      trigger: row.trigger,
      steps: row.steps,
      roles: row.roles,
      notes: row.notes,
      definitions: row.definitions,
    });
    translationsBySopId.set(row.sop_id, list);
  }

  return {
    data: {
      workspaceName: ws.name,
      brandLogoUrl: ws.brand_logo_url ?? null,
      brandColor: ws.brand_color ?? null,
      brandName: ws.brand_name ?? null,
      sops: resolvedSopRows.map((sop) => ({
        ...sop,
        translations: translationsBySopId.get(sop.id) ?? [],
      })) as ClientWorkspaceData["sops"],
    },
  };
}
