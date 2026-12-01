"use server";

/**
 * Task 22 - SOP View Analytics
 *
 * Records a view event for a SOP. Called server-side when a SOP detail page
 * (or public share page) is rendered. Uses the service-role client so it works
 * both for authenticated users and anonymous share-link visitors.
 *
 * Designed to be fire-and-forget: caller should not block on this.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import type { Database } from "@/types/supabase";

function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

const THROTTLE_MINUTES = 30;

export async function trackSopView(
  sopId: string,
  workspaceId: string,
  viewerId: string | null
): Promise<void> {
  try {
    const supabase = createAdminClient();

    // Throttle: skip if the same authenticated user already has a view for this
    // SOP in the last THROTTLE_MINUTES - prevents row bloat on page refreshes.
    if (viewerId) {
      const since = new Date(Date.now() - THROTTLE_MINUTES * 60_000).toISOString();
      const { data: recent } = await supabase
        .from("sop_views")
        .select("id")
        .eq("sop_id", sopId)
        .eq("viewer_id", viewerId)
        .gte("viewed_at", since)
        .limit(1)
        .maybeSingle();

      if (recent) return; // Already recorded a view recently
    }

    await supabase.from("sop_views").insert({
      sop_id: sopId,
      workspace_id: workspaceId,
      viewer_id: viewerId ?? null,
    });

    void dispatchWebhookEvent(workspaceId, "sop.viewed", { sop_id: sopId, viewer_id: viewerId ?? null });
  } catch {
    // Tracking failure must never break the page render - swallow silently.
  }
}
