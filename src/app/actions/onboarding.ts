"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { parseRole } from "@/features/onboarding/roles";
import type { OnboardingRole } from "@/features/onboarding/roles";
import type { Database } from "@/types/supabase";

/**
 * Onboarding state writes.
 *
 * Every action re-authenticates and re-checks workspace ownership on its own.
 * Middleware does not protect Server Actions - they are POST endpoints
 * reachable directly with a forged action id - so a caller who is signed in
 * as someone else must not be able to rewrite this workspace's onboarding
 * state just because the page that normally calls this is gated.
 *
 * Writes go through the service-role client for the same reason
 * `skip-onboarding.ts` does: the workspaces RLS update policy is scoped to
 * `my_workspace_id()` (first-joined workspace), which silently no-ops after a
 * workspace switch. The `.eq("owner_id", user.id)` on every update is what
 * actually enforces authorisation here, so it must never be dropped.
 */

/** Everything a caller needs, resolved once. Null when not permitted. */
async function requireOwnedWorkspace(): Promise<
  { userId: string; workspaceId: string } | null
> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return null;

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return null;

  // Onboarding belongs to the person who created the workspace. An invited
  // member must not be able to move the owner's onboarding along.
  const { data, error } = await supabase
    .from("workspaces")
    .select("id")
    .eq("id", workspaceId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error || !data) return null;

  return { userId: user.id, workspaceId };
}

export interface OnboardingActionResult {
  error?: string;
}

/** Generic error text. The caller cannot act on the distinction between "not
 *  signed in" and "not the owner", and spelling it out tells a prober which
 *  of the two they got. */
const DENIED = "Could not save that. Please refresh and try again.";

type WorkspacePatch = Database["public"]["Tables"]["workspaces"]["Update"];

async function patchWorkspace(patch: WorkspacePatch): Promise<OnboardingActionResult> {
  const ctx = await requireOwnedWorkspace();
  if (!ctx) return { error: DENIED };

  const { error } = await getAdminClient()
    .from("workspaces")
    .update(patch)
    .eq("id", ctx.workspaceId)
    .eq("owner_id", ctx.userId);

  if (error) return { error: DENIED };
  return {};
}

/**
 * Step 1. Records the function they run and stamps the start of the flow.
 *
 * `started_at` is set here rather than on page load so it measures a real
 * intent to proceed, which is what the time-to-activation number should be
 * counting.
 */
export async function saveOnboardingRole(role: string): Promise<OnboardingActionResult> {
  const parsed: OnboardingRole | null = parseRole(role);
  if (!parsed) return { error: DENIED };

  return patchWorkspace({
    onboarding_role: parsed,
    onboarding_started_at: new Date().toISOString(),
  });
}

/**
 * Step 2. Records what they chose to write first.
 *
 * Stored so the resume card and the stall email can name it back instead of
 * asking twice. Trimmed and capped because it can be free text, and it is
 * rendered into an email body.
 */
export async function saveOnboardingProcess(process: string): Promise<OnboardingActionResult> {
  const clean = process.trim().replace(/\s+/g, " ").slice(0, 120);
  if (!clean) return { error: DENIED };

  return patchWorkspace({ onboarding_process: clean });
}

/** Marks the flow finished. Called on the first successful save, not on
 *  reaching the last screen, because the SOP is the completion. */
export async function completeOnboarding(): Promise<OnboardingActionResult> {
  return patchWorkspace({ onboarding_completed_at: new Date().toISOString() });
}

/**
 * "Skip for now" on either step.
 *
 * Deliberately does not clear the role or process already given: someone who
 * answers step 1 and then skips still gets a personalised empty state, which
 * is the whole reason the question was worth asking.
 */
export async function skipOnboardingFlow(): Promise<OnboardingActionResult> {
  return patchWorkspace({ onboarding_skipped: true });
}

/** "Not now" on the dashboard resume card. Stops the card, keeps the flow
 *  reachable at its own URL and keeps the checklist. */
export async function dismissOnboardingResume(): Promise<OnboardingActionResult> {
  return patchWorkspace({ resume_dismissed_at: new Date().toISOString() });
}

/** Hides the first-run checklist for good. */
export async function dismissChecklist(): Promise<OnboardingActionResult> {
  return patchWorkspace({ checklist_dismissed_at: new Date().toISOString() });
}
