import type { SopWithTags } from "@/app/actions/get-sops";
import type { WorkspaceRow } from "@/app/actions/get-workspace";
import type { ChecklistItem } from "./components/FirstRunChecklist";

/**
 * What the dashboard shows a new owner, decided in one place.
 *
 * Split out of the dashboard page because the decision has enough branches
 * (owner or not, has SOPs or not, started or not, dismissed or not) that
 * inlining it would bury the page's actual job, and because it needs testing
 * on its own: the failure mode here is showing a first-run prompt to an
 * established user, which reads as the product having forgotten who they are.
 */

export type FirstRunSurface =
  | { kind: "none" }
  | { kind: "resume"; processLabel: string | null; gap: "same_day" | "next_day" | "later" }
  | { kind: "checklist"; items: ChecklistItem[] };

interface FirstRunInput {
  workspace: WorkspaceRow;
  userId: string;
  sops: SopWithTags[];
  /** Roles that cannot create SOPs get no first-run prompting: every item on
   *  the list would lead them to a wall. */
  canCreateSops: boolean;
}

/** How cold a return is, for the resume analytics. */
function gapFrom(startedAt: string | null): "same_day" | "next_day" | "later" {
  if (!startedAt) return "later";
  const hours = (Date.now() - new Date(startedAt).getTime()) / 3_600_000;
  if (hours < 12) return "same_day";
  if (hours < 48) return "next_day";
  return "later";
}

export function resolveFirstRunSurface({
  workspace,
  userId,
  sops,
  canCreateSops,
}: FirstRunInput): FirstRunSurface {
  // Onboarding is the owner's. An invited member's dashboard is a library
  // someone else already built.
  if (workspace.owner_id !== userId || !canCreateSops) return { kind: "none" };

  const sopCount = sops.length;

  if (sopCount === 0) {
    // Nothing to check off yet. Offer the way back in, unless they have
    // already said no to it or never started.
    //
    // `onboarding_skipped` has to be checked here: pressing "Skip, take me to
    // my library" and landing on a dashboard still offering to resume makes
    // the skip look broken, which is worse than not having offered it. The
    // role they gave is deliberately kept and still personalises the empty
    // state, so skipping costs them the prompt and nothing else.
    if (workspace.onboarding_skipped) return { kind: "none" };
    if (workspace.resume_dismissed_at) return { kind: "none" };
    if (!workspace.onboarding_started_at) return { kind: "none" };
    return {
      kind: "resume",
      processLabel: workspace.onboarding_process,
      gap: gapFrom(workspace.onboarding_started_at),
    };
  }

  if (workspace.checklist_dismissed_at) return { kind: "none" };

  // Anyone with a real library has outgrown a three-item starter list; showing
  // it would be the product talking to a user it stopped paying attention to.
  if (sopCount > 3) return { kind: "none" };

  const shared = sops.some((s) => !!s.share_token);

  const items: ChecklistItem[] = [
    {
      id: "first_sop",
      label: "Write your first SOP",
      hint: "Done. It is in your library.",
      href: "/dashboard/sops",
      done: true,
    },
    {
      id: "share_it",
      label: "Create a share link",
      // Names what the recipient gets, not what the button does.
      hint: "A read-only page anyone can open, no account needed. Included on the free plan.",
      href: `/dashboard/sops/${sops[0].id}`,
      done: shared,
    },
    {
      id: "second_sop",
      label: "Write the second one",
      hint: "The first one proves it works. The second is where the library starts.",
      href: "/dashboard/sops/new",
      done: sopCount >= 2,
    },
  ];

  // Every item ticked, and they have seen it at least once. Stop.
  if (items.every((i) => i.done)) return { kind: "none" };

  return { kind: "checklist", items };
}
