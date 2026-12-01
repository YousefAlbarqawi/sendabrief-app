"use server";

import { cookies } from "next/headers";
import type { SopDraft } from "@/features/sop-generator/types";
import { getAdminClient } from "@/lib/supabase/admin";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient } from "@/lib/supabase/server";
import { applySopCreate } from "@/lib/apply-sop-update";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { hashIp, consumeAnonPark } from "@/lib/anon-guard";
import { stripJsonbUnsafe } from "@/lib/jsonb-safe";

/**
 * Parking and claiming for SOPs generated without an account.
 *
 * A visitor generates on /try, sees the whole thing, and is asked to sign up
 * to keep it. The draft is parked in `anonymous_sops` and referenced by an
 * httpOnly cookie holding its (unguessable) id, so it survives the signup
 * round-trip — including the OAuth redirect, where query params don't.
 */

/** Cookie holding the parked draft's id. Not readable from JS. */
const COOKIE = "sb_anon_draft";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days, matching the row's expiry

export interface ParkAnonDraftResult {
  id?: string;
  error?: string;
  /**
   * PostgreSQL SQLSTATE for a failed insert, e.g. "22P05" for a NUL in jsonb.
   *
   * Five characters from a fixed standard set. It carries no customer content,
   * which is why it is safe to hand to the browser and put in an analytics
   * event, and it is the single fact that would have made the 2026-08-25
   * failure diagnosable on the day instead of never. Absent when the failure
   * was not a database error.
   */
  code?: string;
}

/**
 * Parks a generated draft so signup can carry it into the new workspace.
 * Called right after a successful anonymous generation.
 */
export async function parkAnonDraft(draft: SopDraft): Promise<ParkAnonDraftResult> {
  // Metered independently of the generation quota. Manual writing reaches
  // this without a model call, so the generation limit doesn't bound it.
  const guard = await consumeAnonPark();
  if (!guard.ok) return { error: guard.error };

  const admin = getAdminClient();

  const forwarded = (await import("next/headers")).headers().get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";

  // This is the exact insert that failed six times for the 2026-08-25 visitor.
  // A document-derived draft carries whatever the PDF text layer contained,
  // and a NUL in any string aborts the whole row. See src/lib/jsonb-safe.ts.
  const safeDraft = stripJsonbUnsafe(draft);

  const { data, error } = await admin
    .from("anonymous_sops")
    .insert({
      draft: safeDraft as unknown as Record<string, unknown>,
      input_type: safeDraft.inputType,
      ip_hash: hashIp(ip),
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[parkAnonDraft] insert failed", error);
    return {
      error: "Couldn't hold on to that SOP. Try saving it again.",
      ...(error?.code ? { code: error.code } : {}),
    };
  }

  cookies().set(COOKIE, data.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: COOKIE_MAX_AGE,
    path: "/",
  });

  return { id: data.id };
}

export interface ClaimAnonDraftResult {
  /** Id of the newly created SOP, when one was claimed. */
  sopId?: string;
  title?: string;
  error?: string;
}

/**
 * Moves a parked anonymous draft into the signed-in user's workspace.
 *
 * Called once on the dashboard after signup. Everything here is deliberately
 * best-effort and idempotent: a failure to claim must never block someone
 * from reaching their dashboard, and a double-call must not create two SOPs
 * (the `claimed_at is null` guard on the update is what enforces that).
 */
export async function claimAnonDraft(): Promise<ClaimAnonDraftResult> {
  const cookieStore = cookies();
  const draftId = cookieStore.get(COOKIE)?.value;
  if (!draftId) return {};

  const user = await getAuthedUser();
  if (!user) return {};

  const admin = getAdminClient();

  // Atomically take ownership. If another request (or an earlier page load)
  // already claimed it, this matches zero rows and we stop.
  const { data: claimed, error: claimError } = await admin
    .from("anonymous_sops")
    .update({ claimed_at: new Date().toISOString(), claimed_by: user.id })
    .eq("id", draftId)
    .is("claimed_at", null)
    .select("draft")
    .maybeSingle();

  // Whatever happens from here, don't try again on the next page load.
  cookieStore.delete(COOKIE);

  if (claimError || !claimed) return {};

  const supabase = await createClient();
  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return {};

  // A claimed SOP counts against the plan's lifetime allowance like any
  // other, so the free tier stays 5 SOPs total rather than 5 plus however
  // many someone generated logged-out.
  const { workspace } = await getWorkspace();
  const limits = getPlanLimits(workspace?.plan ?? "free");
  if (limits.maxSops !== "unlimited" && (workspace?.total_sops_created ?? 0) >= limits.maxSops) {
    return { error: "at-limit" };
  }

  const draft = claimed.draft as unknown as SopDraft;
  const result = await applySopCreate(admin, workspaceId, draft);
  if (result.error || !result.id) return {};

  await admin
    .from("anonymous_sops")
    .update({ claimed_sop_id: result.id })
    .eq("id", draftId);

  return { sopId: result.id, title: draft.title };
}

/** Whether this visitor has a parked draft waiting to be claimed. */
export async function hasParkedAnonDraft(): Promise<boolean> {
  return !!cookies().get(COOKIE)?.value;
}
