"use server";

import { createHash, randomBytes } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import { hashIp } from "@/lib/anon-guard";
import { headers } from "next/headers";

/**
 * Mints a short-lived extension token for a visitor with no account, so the
 * Chrome extension can capture a screen recording straight from /try.
 *
 * Deliberately NOT metered against the daily generation quota: connecting the
 * extension costs nothing, and a visitor who reloads the page or reconnects
 * shouldn't burn a free SOP doing it. The spend happens later, when the
 * captured session is turned into a SOP — that call goes through
 * consumeAnonGeneration() like every other anonymous generation.
 *
 * What this does cost is Storage (one screenshot per click), so the token is
 * capped in three ways: it expires, its captures expire with it, and the
 * number of concurrently live tokens per IP is bounded.
 */

/** How long an anonymous extension token stays valid. */
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

/** Live tokens allowed per IP. Bounds Storage exposure per visitor. */
const MAX_LIVE_TOKENS_PER_IP = 5;

export interface AnonExtensionTokenResult {
  rawToken?: string;
  expiresAt?: string;
  error?: string;
}

export async function generateAnonExtensionToken(): Promise<AnonExtensionTokenResult> {
  const forwarded = headers().get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || headers().get("x-real-ip") || "unknown";
  const ipHash = hashIp(ip);

  const admin = getAdminClient();

  // Opportunistic cleanup. There's no cron in this project, so expired
  // anonymous tokens and their captures are swept whenever someone new
  // connects — cheap, and it keeps Storage from accumulating quietly.
  void admin.rpc("purge_expired_anonymous_recordings");

  const { count } = await admin
    .from("extension_tokens")
    .select("id", { count: "exact", head: true })
    .is("user_id", null)
    .eq("anon_ip_hash", ipHash)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString());

  // Local dev has no reverse proxy setting x-forwarded-for, so every local
  // request collapses onto the same "unknown" IP hash and shares one quota —
  // a handful of test reconnects trips this in minutes. Real deployments
  // always sit behind a proxy that sets a real forwarded IP, so this only
  // ever loosens the cap outside of a production build.
  if (process.env.NODE_ENV === "production" && (count ?? 0) >= MAX_LIVE_TOKENS_PER_IP) {
    return {
      error:
        "Too many recording sessions open from this network. Close one, or create a free account for unlimited recording.",
    };
  }

  const rawToken = `sbext_${randomBytes(24).toString("hex")}`;
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

  const { error } = await admin.from("extension_tokens").insert({
    user_id: null,
    workspace_id: null,
    token_hash: tokenHash,
    name: "Anonymous /try session",
    anon_ip_hash: ipHash,
    expires_at: expiresAt,
  });

  if (error) {
    console.error("[generateAnonExtensionToken] insert failed", error);
    return { error: "Couldn't start a recording session. Please try again." };
  }

  return { rawToken, expiresAt };
}
