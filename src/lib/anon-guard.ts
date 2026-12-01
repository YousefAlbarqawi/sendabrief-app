import { createHash } from "crypto";
import { headers } from "next/headers";
import { getAdminClient } from "@/lib/supabase/admin";
import { MAX_DOCUMENT_BYTES, MAX_AUDIO_BYTES } from "@/lib/upload-limits";

/**
 * Shared entry check for every anonymous (no-signup) SOP generation action.
 *
 * These actions are the only place in the app that spends money on a paid
 * model with no account behind the request, so they get their own guard
 * rather than reusing the REST API's limiter:
 *
 *  - the counter lives in Postgres, not an in-memory Map, because a
 *    per-process Map resets on cold start and isn't shared across serverless
 *    instances (see the note in src/lib/api-auth.ts) — it would not hold;
 *  - the check-and-increment is one atomic SQL statement, so firing N
 *    concurrent requests from one IP can't race past the limit;
 *  - the increment happens even when the request is rejected, so hammering
 *    the endpoint never resets the window.
 *
 * IPs are salted and hashed before storage. We never keep a raw visitor IP.
 */

/**
 * Free generations per IP per calendar day.
 *
 * Tuned for lead volume, not for thrift — this is the top of the funnel and a
 * visitor who hits a wall mid-evaluation is a lost lead. The structural
 * protections below (atomic increment, fail-closed) are what actually stop
 * abuse; this number just sets where a normal person stops being able to
 * browse for free.
 */
// TEMPORARY - raised from 10 to 1000 for local testing. REVERT BEFORE DEPLOY.
export const ANON_DAILY_LIMIT = 1000;

/**
 * Hard ceiling on input size, per method. This bounds the token cost of a
 * single unauthenticated request; without it one visitor can paste a novel.
 */
export const ANON_MAX_CHARS = {
  /** A typed/spoken description. Generous — a long voice note transcribes big. */
  text: 20_000,
  /** A pasted meeting transcript. Roughly a two-hour call. */
  transcript: 100_000,
} as const;

/**
 * Upload ceilings for anonymous input.
 *
 * Deliberately the same numbers the signed-in app uses (src/lib/upload-limits)
 * rather than a separate anonymous tier: /try exists so someone can evaluate
 * the real product, and a free generator that is quietly better or worse at
 * the thing being evaluated misleads either way.
 *
 * These are only reachable because the browser uploads straight to Supabase
 * Storage via a signed URL — Vercel rejects Serverless Function request
 * bodies over 4.5 MB, so anything routed through our own endpoint is capped
 * there regardless. See anon-upload-url.ts.
 */
export const ANON_MAX_DOCUMENT_BYTES = MAX_DOCUMENT_BYTES;
export const ANON_MAX_AUDIO_BYTES = MAX_AUDIO_BYTES;

export interface AnonGuardResult {
  ok: boolean;
  /** User-facing message, set only when `ok` is false. */
  error?: string;
  /** Salted IP hash, for attributing the resulting draft. */
  ipHash?: string;
  /** Generations remaining today after this one. */
  remaining?: number;
  /** True when refused for quota specifically, rather than an internal fault. */
  limited?: boolean;
}

/**
 * Best-effort client IP. Vercel sets x-forwarded-for; the left-most entry is
 * the original client. Falls back to a constant so a missing header fails
 * closed into one shared bucket rather than opening the endpoint up.
 */
function clientIp(): string {
  const h = headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip")?.trim() || "unknown";
}

export function hashIp(ip: string): string {
  // Salted with a server-only secret so the table never contains anything
  // that can be reversed to an IP by someone who obtains a dump of it.
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "sendabrief";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

/**
 * Consumes one generation from this IP's daily quota.
 *
 * Call at the top of every anonymous action that hits a paid model, BEFORE
 * doing any work. Returns `ok: false` with a user-facing message when the
 * visitor is over quota.
 */
export async function consumeAnonGeneration(): Promise<AnonGuardResult> {
  const ipHash = hashIp(clientIp());

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("claim_anonymous_generation", {
    p_ip_hash: ipHash,
  });

  if (error || typeof data !== "number") {
    console.error("[anon-guard] rate limit check failed", error);
    // Fail closed. An unauthenticated paid-model endpoint that falls open
    // when its limiter breaks is exactly the failure worth avoiding.
    return {
      ok: false,
      error: "We couldn't start a free generation right now. Please try again shortly.",
    };
  }

  if (data > ANON_DAILY_LIMIT) {
    return {
      ok: false,
      error: `You've used your ${ANON_DAILY_LIMIT} free SOPs for today. Create a free account to keep going.`,
      limited: true,
    };
  }

  return { ok: true, ipHash, remaining: Math.max(0, ANON_DAILY_LIMIT - data) };
}

/**
 * Daily cap on parked drafts per IP.
 *
 * Separate from the generation quota because manual writing reaches
 * parkAnonDraft without ever calling a model — the generation quota bounds
 * every other path to it, but not that one. Without this, a script could
 * park unlimited rows for free. Set well above the generation limit since a
 * park is one cheap row, not a model call.
 */
export const ANON_DAILY_PARK_LIMIT = 25;

/**
 * Consumes one parked-draft slot for this IP.
 *
 * Reuses claim_anonymous_generation against a prefixed bucket rather than a
 * second table: same atomic check-and-increment guarantees, separate counter,
 * no migration. The prefix is applied to the already-hashed IP, so nothing
 * reversible is stored either way.
 */
export async function consumeAnonPark(): Promise<AnonGuardResult> {
  const ipHash = `park:${hashIp(clientIp())}`;

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("claim_anonymous_generation", {
    p_ip_hash: ipHash,
  });

  if (error || typeof data !== "number") {
    console.error("[anon-guard] park limit check failed", error);
    return {
      ok: false,
      error: "We couldn't hold on to that SOP right now. Please try again shortly.",
    };
  }

  if (data > ANON_DAILY_PARK_LIMIT) {
    return {
      ok: false,
      error: "You've saved a lot from this network today. Create a free account to keep going.",
      limited: true,
    };
  }

  return { ok: true, ipHash, remaining: Math.max(0, ANON_DAILY_PARK_LIMIT - data) };
}

/**
 * Daily cap on signed upload URLs per IP.
 *
 * A minted URL is a write into Storage, so it needs its own ceiling even
 * though it costs no model spend. Generous relative to the generation quota,
 * since a visitor may legitimately retry a failed upload.
 */
export const ANON_DAILY_UPLOAD_LIMIT = 30;

/** Consumes one signed-upload-URL slot for this IP. */
export async function consumeAnonUpload(): Promise<AnonGuardResult> {
  const ipHash = `upload:${hashIp(clientIp())}`;

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("claim_anonymous_generation", {
    p_ip_hash: ipHash,
  });

  if (error || typeof data !== "number") {
    console.error("[anon-guard] upload limit check failed", error);
    return { ok: false, error: "Couldn't start the upload right now. Please try again shortly." };
  }

  if (data > ANON_DAILY_UPLOAD_LIMIT) {
    return {
      ok: false,
      error: "You've uploaded a lot from this network today. Create a free account to keep going.",
      limited: true,
    };
  }

  return { ok: true, ipHash, remaining: Math.max(0, ANON_DAILY_UPLOAD_LIMIT - data) };
}

/** Validates anonymous text input against the per-method ceiling. */
export function checkAnonLength(
  content: string,
  kind: keyof typeof ANON_MAX_CHARS
): string | null {
  const max = ANON_MAX_CHARS[kind];
  if (content.length > max) {
    return `That's longer than the free generator accepts (${max.toLocaleString()} characters). Create a free account to work with the full-size input.`;
  }
  return null;
}
