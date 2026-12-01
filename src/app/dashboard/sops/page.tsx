import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { getSops } from "@/app/actions/get-sops";
import { getFolders } from "@/app/actions/get-folders";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { createClient } from "@/lib/supabase/server";
import { getDueForReview } from "@/app/actions/get-due-for-review";
import { SopLibraryClient } from "@/features/sop-library/components/SopLibraryClient";
import { SopLibraryBodySkeleton } from "@/features/sop-library/components/SopLibrarySkeleton";
import { VerificationDueBanner } from "@/components/VerificationDueBanner";
import styles from "@/features/sop-library/components/SopLibrary.module.css";
import type { PlanTier } from "@/types/supabase";

export const metadata: Metadata = { title: "SOPs" };

async function SopLibraryData({
  canCreate,
  canDelete,
  canManageFolders,
  foldersLocked,
  plan,
}: {
  canCreate: boolean;
  canDelete: boolean;
  canManageFolders: boolean;
  foldersLocked: boolean;
  plan: PlanTier;
}): Promise<JSX.Element> {
  const [result, foldersResult] = await Promise.all([getSops(), getFolders()]);

  if (result.error) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>Something went wrong</p>
        <p className={styles.emptyBody}>{result.error}</p>
      </div>
    );
  }

  return (
    <SopLibraryClient
      sops={result.sops ?? []}
      folders={foldersResult.folders ?? []}
      canCreate={canCreate}
      canDelete={canDelete}
      canManageFolders={canManageFolders}
      foldersLocked={foldersLocked}
      plan={plan}
    />
  );
}

export default async function SopsPage(): Promise<JSX.Element> {
  const { workspace } = await getWorkspace();
  const plan: PlanTier = workspace?.plan ?? "free";
  const limits = getPlanLimits(plan);
  const atLimit =
    limits.maxSops !== "unlimited" &&
    (workspace?.total_sops_created ?? 0) >= limits.maxSops;

  const user = await getAuthedUser();
  const supabase = await createClient();
  const workspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  const canCreateSop = !!ctx?.isAccountWideViewer;
  const canDeleteSop = !!ctx?.isOwnerOrAdmin;
  const canManageFolders = !!ctx?.isOwnerOrAdmin && limits.tagsAndFolders;
  // Same person, plan without folders: they get the locked control instead.
  const foldersLocked = !!ctx?.isOwnerOrAdmin && !limits.tagsAndFolders;

  const myDueForReview = (await getDueForReview({ onlyMine: true })).sops ?? [];

  return (
    <div className={styles.page}>
      <VerificationDueBanner sops={myDueForReview} />
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>SOPs</h1>
          <p className={styles.pageSubtitle}>
            Browse, search, and manage your SOP library.
          </p>
        </div>
        {canCreateSop &&
          (atLimit ? (
            <Link
              href="/dashboard/sops/new"
              className={styles.limitedNewBtn}
              title={`Free plan limit: ${limits.maxSops} SOPs. Upgrade to add more.`}
            >
              + New SOP
            </Link>
          ) : (
            <Button asChild>
              <Link href="/dashboard/sops/new">+ New SOP</Link>
            </Button>
          ))}
      </div>

      <Suspense fallback={<SopLibraryBodySkeleton />}>
        <SopLibraryData canCreate={canCreateSop} canDelete={canDeleteSop} canManageFolders={canManageFolders} foldersLocked={foldersLocked} plan={plan} />
      </Suspense>
    </div>
  );
}
