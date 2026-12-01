import Link from "next/link";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { createClient } from "@/lib/supabase/server";
import type { PlanTier } from "@/types/supabase";
import styles from "@/app/dashboard/sops/new/new-sop.module.css";

interface SopCreationGateProps {
  children: (plan: PlanTier) => JSX.Element;
}

/**
 * Shared plan-limit and role check for every SOP-creation route (picker +
 * all dedicated input pages). Each route wraps its content in this instead
 * of re-implementing the same workspace/limit/role lookup.
 */
export default async function SopCreationGate({ children }: SopCreationGateProps): Promise<JSX.Element> {
  const { workspace } = await getWorkspace();
  const plan: PlanTier = workspace?.plan ?? "free";
  const limits = getPlanLimits(plan);
  const atLimit =
    limits.maxSops !== "unlimited" && (workspace?.total_sops_created ?? 0) >= limits.maxSops;

  // Only Owner/Manager/Editor can create new SOPs. Regular members (with or
  // without a team) are read/edit-scoped participants, not creators - see
  // sop-permissions.ts for the same isAccountWideViewer split used on edits.
  const user = await getAuthedUser();
  const supabase = await createClient();
  const workspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  const canCreate = !!ctx?.isAccountWideViewer;

  if (!canCreate) {
    return (
      <div className={styles.gatePage}>
        <div className={styles.gateContent}>
          <h1 className={styles.gateTitle}>You can&apos;t create SOPs</h1>
          <p className={styles.gateBody}>
            Only the workspace owner, a Manager, or an Editor can create new SOPs. Ask one of them
            to create it, or to upgrade your role if you need this access.
          </p>
          <Link href="/dashboard/sops" className={styles.backLink}>
            ← Back to library
          </Link>
        </div>
      </div>
    );
  }

  if (atLimit) {
    return (
      <div className={styles.gatePage}>
        <div className={styles.gateContent}>
          <h1 className={styles.gateTitle}>SOP limit reached</h1>
          <p className={styles.gateBody}>
            Your Free plan includes up to {limits.maxSops} SOPs. Upgrade to create unlimited SOPs.
          </p>
          <UpgradePrompt feature="maxSops" requiredPlan="pro" />
          <Link href="/dashboard/sops" className={styles.backLink}>
            ← Back to library
          </Link>
        </div>
      </div>
    );
  }

  return children(plan);
}
