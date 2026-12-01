#!/usr/bin/env node
/**
 * Posts a signed Lemon Squeezy webhook fixture to the local webhook route.
 * Exists because trial→paid conversion, expiry, and payment-failure paths
 * can't be exercised end-to-end without waiting on real Lemon Squeezy
 * billing cycles - this signs a fixture payload the same way LS does and
 * posts it directly.
 *
 * Usage:
 *   node --experimental-strip-types scripts/ls-webhook-fixture.ts <preset>
 *
 * Presets:
 *   trial-created       subscription_created, status on_trial, trial_ends_at +14d
 *   paid-created         subscription_created, status active, no trial
 *   trial-converted      subscription_updated, status active, trial_ends_at in the past
 *   cancelled-mid-trial  subscription_cancelled, ends_at ≈ trial end (still in the future)
 *   expired               subscription_expired
 *   unknown-variant       subscription_created with a variant_id that resolves to nothing
 *
 * Environment variables (or .env.local):
 *   WORKSPACE_ID       — target workspace id (required)
 *   LS_WEBHOOK_SECRET  — must match the running server's secret (required)
 *   LS_VARIANT_ID_PRO  — used for every preset except unknown-variant
 *   BASE_URL           — override target (default: http://localhost:3000)
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { createHmac } from "crypto";

const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = val;
  }
}

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const CYAN = "\x1b[36m";

const WORKSPACE_ID = process.env.WORKSPACE_ID ?? "";
const SECRET = process.env.LS_WEBHOOK_SECRET ?? "";
const VARIANT_ID = process.env.LS_VARIANT_ID_PRO ?? "";
const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

const preset = process.argv[2];
const PRESETS = [
  "trial-created",
  "paid-created",
  "trial-converted",
  "cancelled-mid-trial",
  "subscription-updated-cancelled-mid-trial",
  "expired",
  "unknown-variant",
] as const;

if (!preset || !(PRESETS as readonly string[]).includes(preset)) {
  console.error(`\n  ${RED}✗${RESET} Usage: node --experimental-strip-types scripts/ls-webhook-fixture.ts <preset>\n`);
  console.error(`  Presets: ${PRESETS.join(", ")}\n`);
  process.exit(1);
}

if (!WORKSPACE_ID) {
  console.error(`\n  ${RED}✗${RESET} WORKSPACE_ID is not set. Add it to .env.local or pass inline.\n`);
  process.exit(1);
}
if (!SECRET) {
  console.error(`\n  ${RED}✗${RESET} LS_WEBHOOK_SECRET is not set.\n`);
  process.exit(1);
}
if (preset !== "unknown-variant" && !VARIANT_ID) {
  console.error(`\n  ${RED}✗${RESET} LS_VARIANT_ID_PRO is not set - required for every preset except unknown-variant.\n`);
  process.exit(1);
}

const now = Date.now();
const plus14d = new Date(now + 14 * 24 * 60 * 60 * 1000).toISOString();
const minus1d = new Date(now - 24 * 60 * 60 * 1000).toISOString();
const subscriptionId = "fixture-sub-1";

type Attrs = {
  status: string;
  customer_id: number;
  variant_id: number;
  product_id: number;
  cancelled: boolean;
  ends_at: string | null;
  renews_at: string | null;
  trial_ends_at: string | null;
  test_mode: boolean;
  user_email?: string | null;
};

function payloadFor(eventName: string, attrs: Attrs) {
  return {
    meta: { event_name: eventName, custom_data: { workspace_id: WORKSPACE_ID } },
    data: { type: "subscriptions", id: subscriptionId, attributes: attrs },
  };
}

const base: Omit<Attrs, "status" | "cancelled" | "ends_at" | "renews_at" | "trial_ends_at"> = {
  customer_id: 999999,
  variant_id: Number(VARIANT_ID) || 0,
  product_id: 888888,
  test_mode: true,
  user_email: "fixture@example.com",
};

const FIXTURES: Record<(typeof PRESETS)[number], ReturnType<typeof payloadFor>> = {
  "trial-created": payloadFor("subscription_created", {
    ...base,
    status: "on_trial",
    cancelled: false,
    ends_at: null,
    renews_at: plus14d,
    trial_ends_at: plus14d,
  }),
  "paid-created": payloadFor("subscription_created", {
    ...base,
    status: "active",
    cancelled: false,
    ends_at: null,
    renews_at: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    trial_ends_at: null,
  }),
  "trial-converted": payloadFor("subscription_updated", {
    ...base,
    status: "active",
    cancelled: false,
    ends_at: null,
    renews_at: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    trial_ends_at: minus1d,
  }),
  "cancelled-mid-trial": payloadFor("subscription_cancelled", {
    ...base,
    status: "cancelled",
    cancelled: true,
    ends_at: plus14d,
    renews_at: null,
    trial_ends_at: plus14d,
  }),
  // Regression test for the real-world bug: Lemon Squeezy fires
  // subscription_updated with cancelled: true immediately after every
  // cancellation (in addition to, or instead of, subscription_cancelled).
  // This must land on plan: 'free', not get treated as an activation.
  "subscription-updated-cancelled-mid-trial": payloadFor("subscription_updated", {
    ...base,
    status: "cancelled",
    cancelled: true,
    ends_at: plus14d,
    renews_at: null,
    trial_ends_at: plus14d,
  }),
  expired: payloadFor("subscription_expired", {
    ...base,
    status: "expired",
    cancelled: true,
    ends_at: minus1d,
    renews_at: null,
    trial_ends_at: null,
  }),
  "unknown-variant": payloadFor("subscription_created", {
    ...base,
    variant_id: 1, // deliberately not LS_VARIANT_ID_PRO/_TEST
    status: "active",
    cancelled: false,
    ends_at: null,
    renews_at: plus14d,
    trial_ends_at: null,
  }),
};

async function main(): Promise<void> {
  const body = JSON.stringify(FIXTURES[preset as (typeof PRESETS)[number]]);
  const signature = createHmac("sha256", SECRET).update(body).digest("hex");

  console.log(`\n  ${CYAN}→${RESET} POST ${BASE_URL}/api/lemonsqueezy/webhook  (preset: ${preset})\n`);

  const res = await fetch(`${BASE_URL}/api/lemonsqueezy/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Signature": signature },
    body,
  });

  const text = await res.text();
  const ok = res.status >= 200 && res.status < 300;
  console.log(`  ${ok ? GREEN + "✓" : RED + "✗"}${RESET} ${res.status} ${res.statusText}`);
  console.log(`  ${text}\n`);
  process.exit(ok ? 0 : 1);
}

main();
