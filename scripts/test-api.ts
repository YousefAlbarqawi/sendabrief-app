#!/usr/bin/env node
/**
 * Sendabrief REST API smoke-test
 *
 * Usage:
 *   node --experimental-strip-types scripts/test-api.ts
 *
 * Environment variables (or .env.local):
 *   SB_API_KEY   — your sb_... API key  (required)
 *   SB_BASE_URL  — override base URL    (default: http://localhost:3000/api/v1)
 */

// ── Config ─────────────────────────────────────────────────────────────────

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

// Load .env.local so you don't have to export vars manually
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

const API_KEY  = process.env.SB_API_KEY ?? "";
const BASE_URL = (process.env.SB_BASE_URL ?? "http://localhost:3000/api/v1").replace(/\/$/, "");

if (!API_KEY) {
  console.error("\n  ✗ SB_API_KEY is not set.\n");
  console.error("  Add it to .env.local:\n    SB_API_KEY=sb_your_key_here\n");
  process.exit(1);
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const RESET  = "\x1b[0m";
const GREEN  = "\x1b[32m";
const RED    = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN   = "\x1b[36m";
const DIM    = "\x1b[2m";
const BOLD   = "\x1b[1m";

let passed = 0;
let failed = 0;

function pass(label: string, detail = ""): void {
  passed++;
  console.log(`  ${GREEN}✓${RESET} ${label}${detail ? `  ${DIM}${detail}${RESET}` : ""}`);
}

function fail(label: string, detail = ""): void {
  failed++;
  console.log(`  ${RED}✗${RESET} ${label}${detail ? `\n    ${DIM}${detail}${RESET}` : ""}`);
}

function section(title: string): void {
  console.log(`\n${CYAN}${BOLD}▸ ${title}${RESET}`);
}

async function req<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: T; headers: Headers }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: T;
  try {
    data = await res.json() as T;
  } catch {
    data = null as T;
  }
  return { status: res.status, data, headers: res.headers };
}

// ── Tests ──────────────────────────────────────────────────────────────────

console.log(`\n${BOLD}Sendabrief API smoke-test${RESET}`);
console.log(`${DIM}${BASE_URL}${RESET}`);

let createdId = "";

// ── 1. Auth guard ──────────────────────────────────────────────────────────
section("Auth guards");

{
  const { status } = await req("GET", "/sops", undefined);
  // We'll check validity in the actual tests; just confirm the key works
  if (status === 200 || status === 201) {
    pass("Bearer token accepted");
  } else if (status === 401 || status === 403) {
    fail("Bearer token rejected", `HTTP ${status} — check SB_API_KEY`);
    console.log(`\n  ${YELLOW}Aborting: cannot proceed without a valid key.${RESET}\n`);
    process.exit(1);
  } else {
    fail("Unexpected status on initial auth check", `HTTP ${status}`);
  }
}

{
  const { status, data } = await req<{ code: string }>("GET", "/sops");
  // Override auth with bad key
  const res = await fetch(`${BASE_URL}/sops`, {
    headers: { Authorization: "Bearer sb_bad_key_0000000000000000000000000000000000000000000000000000000000000000" },
  });
  const body = await res.json() as { code?: string };
  if (res.status === 401 && body.code === "INVALID_API_KEY") {
    pass("Invalid key → 401 INVALID_API_KEY");
  } else {
    fail("Invalid key should return 401 INVALID_API_KEY", `HTTP ${res.status}  code=${body.code}`);
  }
  void data; void status; // suppress unused-var
}

{
  const res = await fetch(`${BASE_URL}/sops`); // no auth header
  const body = await res.json() as { code?: string };
  if (res.status === 401 && body.code === "MISSING_AUTH") {
    pass("No auth header → 401 MISSING_AUTH");
  } else {
    fail("Missing auth header should return 401 MISSING_AUTH", `HTTP ${res.status}  code=${body.code}`);
  }
}

// ── 2. CORS ────────────────────────────────────────────────────────────────
section("CORS");

{
  const res = await fetch(`${BASE_URL}/sops`, { method: "OPTIONS" });
  const allow = res.headers.get("access-control-allow-origin");
  const methods = res.headers.get("access-control-allow-methods") ?? "";
  if (res.status === 204 && allow === "*") {
    pass("OPTIONS preflight → 204, Allow-Origin: *");
  } else {
    fail("OPTIONS preflight", `HTTP ${res.status}  Allow-Origin: ${allow}`);
  }
  if (["PATCH", "DELETE"].every((m) => methods.includes(m))) {
    pass("PATCH + DELETE in Access-Control-Allow-Methods");
  } else {
    fail("PATCH / DELETE missing from Allow-Methods", methods);
  }
}

// ── 3. POST /sops ──────────────────────────────────────────────────────────
section("POST /sops — create");

{
  const { status, data } = await req<{ data?: { id: string; title: string } }>("POST", "/sops", {
    title: "API Smoke-Test SOP",
    trigger: "Triggered by automated test",
    steps: [
      { text: "First step",  role: "Tester" },
      { text: "Second step", role: "Tester" },
    ],
    roles: ["Tester"],
    notes: "Created by test-api.ts — safe to delete",
    input_type: "transcript",
  });

  if (status === 201 && data?.data?.id) {
    createdId = data.data.id;
    pass("201 Created", `id=${createdId}`);
    if (data.data.title === "API Smoke-Test SOP") {
      pass("Title persisted correctly");
    } else {
      fail("Title mismatch", `got: ${data.data.title}`);
    }
  } else {
    fail("Expected 201 with data.id", `HTTP ${status}  ${JSON.stringify(data)}`);
  }
}

// Validation: missing title
{
  const { status, data } = await req<{ code?: string }>("POST", "/sops", {
    steps: [{ text: "orphan step" }],
  });
  if (status === 400 && data?.code === "VALIDATION_ERROR") {
    pass("Missing title → 400 VALIDATION_ERROR");
  } else {
    fail("Missing title should be 400 VALIDATION_ERROR", `HTTP ${status}  code=${data?.code}`);
  }
}

// Validation: empty steps
{
  const { status, data } = await req<{ code?: string }>("POST", "/sops", {
    title: "No steps",
    steps: [],
  });
  if (status === 400 && data?.code === "VALIDATION_ERROR") {
    pass("Empty steps → 400 VALIDATION_ERROR");
  } else {
    fail("Empty steps should be 400 VALIDATION_ERROR", `HTTP ${status}  code=${data?.code}`);
  }
}

// ── 4. GET /sops ───────────────────────────────────────────────────────────
section("GET /sops — list");

{
  const { status, data } = await req<{ data?: unknown[]; meta?: { total: number; page: number } }>(
    "GET", "/sops?page=1&limit=5"
  );
  if (status === 200 && Array.isArray(data?.data) && typeof data?.meta?.total === "number") {
    pass("200 OK with data[] and meta", `total=${data.meta.total}`);
  } else {
    fail("Expected 200 with data[] and meta", `HTTP ${status}  ${JSON.stringify(data)}`);
  }
}

// ── 5. GET /sops/:id ───────────────────────────────────────────────────────
section("GET /sops/:id — fetch single");

if (createdId) {
  const { status, data } = await req<{ data?: { id: string } }>("GET", `/sops/${createdId}`);
  if (status === 200 && data?.data?.id === createdId) {
    pass("200 OK, correct id returned");
  } else {
    fail("Expected 200 with matching id", `HTTP ${status}  ${JSON.stringify(data)}`);
  }
}

{
  const { status, data } = await req<{ code?: string }>(
    "GET", "/sops/00000000-0000-0000-0000-000000000000"
  );
  if (status === 404 && data?.code === "NOT_FOUND") {
    pass("Non-existent id → 404 NOT_FOUND");
  } else {
    fail("Non-existent id should be 404 NOT_FOUND", `HTTP ${status}  code=${data?.code}`);
  }
}

// ── 6. PATCH /sops/:id ─────────────────────────────────────────────────────
section("PATCH /sops/:id — partial update");

if (createdId) {
  const { status, data } = await req<{ data?: { title: string; steps: unknown[] } }>(
    "PATCH", `/sops/${createdId}`,
    { title: "Updated by test-api.ts" }
  );
  if (status === 200 && data?.data?.title === "Updated by test-api.ts") {
    pass("200 OK, title updated");
  } else {
    fail("PATCH title failed", `HTTP ${status}  ${JSON.stringify(data)}`);
  }

  // Patch steps
  const { status: s2, data: d2 } = await req<{ data?: { steps: Array<{ text: string }> } }>(
    "PATCH", `/sops/${createdId}`,
    { steps: [{ text: "Patched step one" }, { text: "Patched step two" }] }
  );
  if (s2 === 200 && d2?.data?.steps?.[0]?.text === "Patched step one") {
    pass("200 OK, steps updated");
  } else {
    fail("PATCH steps failed", `HTTP ${s2}  ${JSON.stringify(d2)}`);
  }
}

// Validation: empty body
if (createdId) {
  const { status, data } = await req<{ code?: string }>("PATCH", `/sops/${createdId}`, {});
  if (status === 400 && data?.code === "VALIDATION_ERROR") {
    pass("Empty PATCH body → 400 VALIDATION_ERROR");
  } else {
    fail("Empty PATCH body should be 400 VALIDATION_ERROR", `HTTP ${status}  code=${data?.code}`);
  }
}

// ── 7. Rate-limit headers ──────────────────────────────────────────────────
section("Rate-limit response headers");

{
  const { headers } = await req("GET", "/sops");
  const remaining = headers.get("x-ratelimit-remaining");
  const limit     = headers.get("x-ratelimit-limit");
  const reset     = headers.get("x-ratelimit-reset");
  if (remaining !== null && limit !== null && reset !== null) {
    pass("X-RateLimit-Limit / Remaining / Reset present", `limit=${limit} remaining=${remaining}`);
  } else {
    fail("Missing X-RateLimit-* headers", `limit=${limit} remaining=${remaining} reset=${reset}`);
  }
}

// ── 8. DELETE /sops/:id ────────────────────────────────────────────────────
section("DELETE /sops/:id — cleanup");

if (createdId) {
  const { status, data } = await req<{ deleted?: boolean; id?: string }>(
    "DELETE", `/sops/${createdId}`
  );
  if (status === 200 && data?.deleted === true && data?.id === createdId) {
    pass("200 OK, deleted=true, id matches");
  } else {
    fail("DELETE failed", `HTTP ${status}  ${JSON.stringify(data)}`);
  }

  // Confirm gone
  const { status: s2 } = await req("GET", `/sops/${createdId}`);
  if (s2 === 404) {
    pass("Deleted SOP no longer accessible (404)");
  } else {
    fail("Deleted SOP should return 404", `HTTP ${s2}`);
  }
}

// ── Summary ────────────────────────────────────────────────────────────────

const total = passed + failed;
const allPassed = failed === 0;

console.log(
  `\n${allPassed ? GREEN : RED}${BOLD}` +
  `${allPassed ? "✓ All" : "✗"} ${passed}/${total} tests passed${failed ? ` (${failed} failed)` : ""}` +
  `${RESET}\n`
);

process.exit(allPassed ? 0 : 1);
