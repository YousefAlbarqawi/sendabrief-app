import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSop } from "@/app/actions/get-sop";
import { getWorkspace } from "@/app/actions/get-workspace";
import { trackSopView } from "@/app/actions/track-sop-view";
import { getTeams } from "@/app/actions/get-teams";
import { getSopDraftStatus } from "@/app/actions/get-sop-draft-status";
import { getGuestMembers } from "@/app/actions/get-guest-members";
import { getFolders } from "@/app/actions/get-folders";
import { getTags } from "@/app/actions/get-tags";
import { getMembers } from "@/app/actions/get-members";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { canApproveSop, canEditSop } from "@/lib/sop-permissions";
import { resolveRichTextMap } from "@/lib/resolve-sop-content-links";
import { getSopBacklinks } from "@/app/actions/get-sop-backlinks";
import { getSopAccessRequests } from "@/app/actions/get-sop-access-requests";
import { SopDetailClient } from "@/features/sop-detail/components/SopDetailClient";
import { SopDetailSkeleton } from "@/features/sop-detail/components/SopDetailSkeleton";
import { getPlanLimits } from "@/lib/plan-gates";
import type { UserAck } from "@/features/sop-detail/components/SopDetailClient";
import type { PlanTier } from "@/types/supabase";
import { displayName } from "@/lib/display-name";
import FirstSopSuccess from "@/features/onboarding/components/FirstSopSuccess";

interface Props {
  params: { id: string };
  searchParams: { first?: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getSop(params.id);
  return {
    title: result.sop ? `${result.sop.title}, Sendabrief` : "SOP, Sendabrief",
  };
}

async function SopDetailData({
  id,
  showFirstSopPanel,
}: {
  id: string;
  showFirstSopPanel: boolean;
}): Promise<JSX.Element> {
  const supabase = await (await import("@/lib/supabase/server")).createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const [sopResult, workspaceResult, teamsResult, foldersResult, tagsResult, membersResult] = await Promise.all([
    getSop(id),
    getWorkspace(),
    getTeams(),
    getFolders(),
    getTags(),
    getMembers(),
  ]);

  if (sopResult.error || !sopResult.sop) {
    notFound();
  }

  const plan = workspaceResult.workspace?.plan ?? "free";
  const workspaceId = workspaceResult.workspace?.id;

  const activeWorkspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && activeWorkspaceId ? await getMemberContext(activeWorkspaceId, user.id) : null;

  const [{ data: sopTeamRows }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", sopResult.sop.id),
    ctx
      ? supabase.from("sop_grants").select("role").eq("sop_id", sopResult.sop.id).eq("user_id", ctx.userId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const sopTeamIds = (sopTeamRows ?? []).map((row) => row.team_id);
  const grantRole = grantRow?.role ?? null;
  const canApprove = ctx ? canApproveSop(ctx, sopTeamIds, grantRole) : false;
  const canEdit = ctx ? canEditSop(ctx, sopTeamIds, grantRole) : false;

  // SOP links are resolved against this reader: a team-scoped member sees a
  // link to another team's SOP as plain text, not as a link that would 404.
  // Kept beside the raw markup (never replacing it) so the editor still saves
  // the real anchors back, see resolve-sop-content-links.ts.
  const visibleSopIds = ctx ? await getVisibleSopIds(ctx) : [];
  const [resolvedRichText, backlinksResult] = await Promise.all([
    workspaceId
      ? resolveRichTextMap(sopResult.sop.steps, {
          kind: "member",
          workspaceId,
          visibleSopIds,
        })
      : Promise.resolve({}),
    getSopBacklinks(sopResult.sop.id),
  ]);

  const draftStatusResult = canEdit && !canApprove ? await getSopDraftStatus(sopResult.sop.id) : null;
  const guestsResult = ctx?.isOwnerOrAdmin ? await getGuestMembers() : null;
  // Only an owner/manager can decide these, so only they pay for the query.
  const accessRequestsResult = ctx?.isOwnerOrAdmin
    ? await getSopAccessRequests(sopResult.sop.id)
    : null;

  const { data: sopTagRows } = await supabase
    .from("sop_tags")
    .select("tag_id, tags(id, name)")
    .eq("sop_id", sopResult.sop.id);
  const initialTags = (sopTagRows ?? [])
    .map((row) => row.tags as unknown as { id: string; name: string } | null)
    .filter((tag): tag is { id: string; name: string } => !!tag);

  // Record the view, fire-and-forget, never blocks render
  if (workspaceId) {
    void trackSopView(sopResult.sop.id, workspaceId, user?.id ?? null);
  }

  // Fetch the current user's acknowledgement, only on Pro (feature is gated)
  let userAck: UserAck | null = null;
  if (user && getPlanLimits(plan as PlanTier).sopAnalytics) {
    const { data } = await supabase
      .from("sop_acknowledgements")
      .select("acknowledged_at, content_version")
      .eq("sop_id", sopResult.sop.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (data) {
      userAck = { acknowledgedAt: data.acknowledged_at, contentVersion: data.content_version };
    }
  }

  // The `?first=1` flag alone is not enough: it is a URL anyone can type, and
  // congratulating an established user on their first SOP reads as the
  // product not knowing who they are. Confirmed against the lifetime counter,
  // which is 1 only immediately after the genuine first save.
  const isGenuinelyFirst =
    showFirstSopPanel && (workspaceResult.workspace?.total_sops_created ?? 0) === 1;

  return (
    <>
      {isGenuinelyFirst && (
        <FirstSopSuccess
          sopId={sopResult.sop.id}
          initialShareToken={sopResult.sop.share_token ?? null}
          // Read from the row rather than assumed: the review field in the
          // creation flow defaults to on, but the user can untick it, and
          // telling someone their SOP re-checks itself when it does not would
          // be a false claim at the one moment they are deciding to trust this.
          reviewCadence={sopResult.sop.review_cadence ?? "none"}
          firstName={displayName(
            (user?.user_metadata?.full_name as string | undefined) ?? null,
            user?.email
          ).split(" ")[0]}
        />
      )}
      <SopDetailClient
      sop={sopResult.sop}
      plan={plan}
      initialUserAck={userAck}
      brandLogoUrl={workspaceResult.workspace?.brand_logo_url ?? null}
      brandColor={workspaceResult.workspace?.brand_color ?? null}
      brandName={workspaceResult.workspace?.brand_name ?? null}
      teams={teamsResult.teams ?? []}
      canManageTeams={!!ctx?.isOwnerOrAdmin}
      canDelete={!!ctx?.isOwnerOrAdmin}
      canApprove={canApprove}
      canEdit={canEdit}
      initialPendingDraft={draftStatusResult?.pendingDraft ?? null}
      guests={guestsResult?.guests ?? []}
      folders={foldersResult.folders ?? []}
      allTags={tagsResult.tags ?? []}
      initialTags={initialTags}
      members={membersResult.members ?? []}
      resolvedRichText={resolvedRichText}
      backlinks={backlinksResult.backlinks ?? []}
      accessRequests={accessRequestsResult?.requests ?? []}
      currentUserId={user?.id ?? null}
      />
    </>
  );
}

export default function SopDetailPage({ params, searchParams }: Props): JSX.Element {
  return (
    <Suspense fallback={<SopDetailSkeleton />}>
      <SopDetailData id={params.id} showFirstSopPanel={searchParams?.first === "1"} />
    </Suspense>
  );
}
