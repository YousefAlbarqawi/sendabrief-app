"use server";

/**
 * Task 22 - SOP View Analytics (member awareness + acknowledgements)
 *
 * Returns per-member status for a SOP with four tiers:
 *   confirmed - acknowledged the current content_version
 *   stale     - acknowledged an older version (SOP has since been edited)
 *   seen      - has viewed the SOP but never confirmed
 *   unseen    - has never opened the SOP
 *
 * Only available on Sendabrief Pro (sopAnalytics gate).
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getPlanLimits } from "@/lib/plan-gates";
import type { Database } from "@/types/supabase";

// ── Admin client ───────────────────────────────────────────────────────────

function adminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// ── Types ──────────────────────────────────────────────────────────────────

export type MemberViewTier = "confirmed" | "stale" | "seen" | "unseen";

export interface MemberViewStatus {
  userId: string;
  email: string;
  /** Null for accounts created before the signup name field. */
  name: string | null;
  /** Most recent view timestamp, null if never opened */
  seenAt: string | null;
  /** Acknowledgement timestamp, null if never confirmed */
  acknowledgedAt: string | null;
  /** The content_version that was acknowledged, null if never confirmed */
  acknowledgedVersion: number | null;
  /** Computed tier based on views + acks vs current content_version */
  tier: MemberViewTier;
}

export interface SopAnalyticsResult {
  members: MemberViewStatus[];
  /** Members who confirmed the current version */
  confirmedCount: number;
  /** Members who confirmed but the SOP has since been edited */
  staleCount: number;
  /** Members who viewed but never confirmed */
  seenCount: number;
  /** Total workspace members */
  totalMembers: number;
  /** Current content_version of the SOP */
  contentVersion: number;
  error?: string;
  upgradeRequired?: boolean;
}

// ── Action ─────────────────────────────────────────────────────────────────

export async function getSopAnalytics(
  sopId: string
): Promise<SopAnalyticsResult> {
  const empty = { members: [], confirmedCount: 0, staleCount: 0, seenCount: 0, totalMembers: 0, contentVersion: 1 };

  const { workspace } = await getWorkspace();
  const plan = workspace?.plan ?? "free";

  if (!getPlanLimits(plan).sopAnalytics) {
    return { ...empty, upgradeRequired: true };
  }

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return { ...empty, error: "Not authenticated." };

  const admin = adminClient();
  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { ...empty, error: "Could not determine workspace." };

  // 1. Current SOP content_version
  const { data: sopRow, error: sopErr } = await supabase
    .from("sops")
    .select("content_version")
    .eq("id", sopId)
    .single();

  if (sopErr || !sopRow) return { ...empty, error: "SOP not found." };
  const contentVersion = sopRow.content_version;

  // 2. All workspace members
  const { data: memberRows, error: membersErr } = await admin
    .from("workspace_members")
    .select("user_id, joined_at")
    .eq("workspace_id", workspaceId)
    .order("joined_at", { ascending: true });

  if (membersErr || !memberRows) return { ...empty, error: "Failed to load members." };

  // 3. Last view per viewer (all time)
  const { data: viewRows, error: viewsErr } = await admin
    .from("sop_views")
    .select("viewer_id, viewed_at")
    .eq("sop_id", sopId)
    .not("viewer_id", "is", null)
    .order("viewed_at", { ascending: false });

  if (viewsErr) return { ...empty, error: "Failed to load views." };

  const lastSeenMap = new Map<string, string>();
  for (const row of viewRows ?? []) {
    if (row.viewer_id && !lastSeenMap.has(row.viewer_id)) {
      lastSeenMap.set(row.viewer_id, row.viewed_at);
    }
  }

  // 4. Acknowledgements for this SOP
  const { data: ackRows, error: ackErr } = await admin
    .from("sop_acknowledgements")
    .select("user_id, acknowledged_at, content_version")
    .eq("sop_id", sopId);

  if (ackErr) return { ...empty, error: "Failed to load acknowledgements." };

  const ackMap = new Map<string, { acknowledgedAt: string; contentVersion: number }>();
  for (const row of ackRows ?? []) {
    ackMap.set(row.user_id, {
      acknowledgedAt: row.acknowledged_at,
      contentVersion: row.content_version,
    });
  }

  // 5. Resolve emails and names - parallel getUserById (all fired concurrently, not sequentially)
  const members: MemberViewStatus[] = await Promise.all(
    memberRows.map(async (row) => {
      const { data: { user: u } } = await admin.auth.admin.getUserById(row.user_id);
      const seenAt = lastSeenMap.get(row.user_id) ?? null;
      const ack    = ackMap.get(row.user_id) ?? null;

      let tier: MemberViewTier;
      if (ack) {
        tier = ack.contentVersion >= contentVersion ? "confirmed" : "stale";
      } else if (seenAt) {
        tier = "seen";
      } else {
        tier = "unseen";
      }

      return {
        userId: row.user_id,
        email: u?.email ?? row.user_id,
        name: (u?.user_metadata?.full_name as string | undefined)?.trim() || null,
        seenAt,
        acknowledgedAt: ack?.acknowledgedAt ?? null,
        acknowledgedVersion: ack?.contentVersion ?? null,
        tier,
      };
    })
  );

  const confirmedCount = members.filter((m) => m.tier === "confirmed").length;
  const staleCount     = members.filter((m) => m.tier === "stale").length;
  const seenCount      = members.filter((m) => m.tier === "seen").length;

  return {
    members,
    confirmedCount,
    staleCount,
    seenCount,
    totalMembers: members.length,
    contentVersion,
  };
}
