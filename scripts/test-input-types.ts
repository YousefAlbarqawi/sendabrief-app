#!/usr/bin/env node
/**
 * End-to-end test for Chat and Audio input types.
 *
 * Calls the Anthropic API directly with realistic sample content
 * for each input type and validates the returned SOP structure.
 *
 * Usage:
 *   node --experimental-strip-types scripts/test-input-types.ts
 *
 * Requires ANTHROPIC_API_KEY in .env.local
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

// Load .env.local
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

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
if (!ANTHROPIC_API_KEY) {
  console.error("\n  ✗ ANTHROPIC_API_KEY is not set in .env.local\n");
  process.exit(1);
}

// ── Colours ────────────────────────────────────────────────────────────────
const R = "\x1b[0m";
const G = "\x1b[32m";
const RED = "\x1b[31m";
const C = "\x1b[36m";
const B = "\x1b[1m";
const D = "\x1b[2m";

let passed = 0;
let failed = 0;

function ok(label: string, detail = "") {
  passed++;
  console.log(`  ${G}✓${R} ${label}${detail ? `  ${D}${detail}${R}` : ""}`);
}
function fail(label: string, detail = "") {
  failed++;
  console.log(`  ${RED}✗${R} ${label}${detail ? `\n    ${D}${detail}${R}` : ""}`);
}
function section(title: string) {
  console.log(`\n${C}${B}▸ ${title}${R}`);
}

// ── Sample fixtures ────────────────────────────────────────────────────────

const CHAT_SAMPLE = `
[Slack — #ops-team — 14 May 2025]

Jordan: hey team, quick reminder on how we handle incoming support tickets from enterprise clients

Alex: right — so first the support agent checks the ticket priority in Zendesk. P1 means response within 1 hour, P2 within 4 hours

Jordan: exactly. And for P1 the agent immediately pings the on-call engineer in the #incidents channel on Slack

Alex: the engineer then joins the Zoom bridge — link is always pinned in #incidents

Jordan: yes. Meanwhile the support agent updates the Zendesk ticket status to "In Progress" and notifies the client by email using the P1 acknowledgement template

Alex: once the engineer has a fix or workaround they post an update in #incidents and the support agent sends the resolution email to the client

Jordan: then close the Zendesk ticket and log the incident in Notion under the postmortems database

Alex: and for P2 it's the same but no engineer page, just the support agent handles it directly

Jordan: right. and we do a weekly review of all P1s every Monday at 10am
`.trim();

const AUDIO_SAMPLE = `
Okay so this is how we do the monthly invoice reconciliation.
Um, so at the start of each month, the finance manager exports all the invoices from Xero for the previous month.
That's usually done on the first business day.
Then they cross-reference that list against the payments received in the bank — we use Revolut for that.
Any invoices that are still showing as unpaid after 30 days get flagged.
So the finance manager puts those in a separate spreadsheet — it's in Google Sheets, called "Overdue Tracker".
Then they send a chaser email to each client with the outstanding amount.
We use a template for that, it's saved in our email client.
If there's still no payment after 7 days of the chaser, it gets escalated to the account manager who owns that client relationship.
The account manager then calls the client directly.
Um, all of this has to be wrapped up by the 10th of the month.
And everything gets logged — both the chaser emails and the calls — in HubSpot under the client record.
`.trim();

// ── System prompt (mirror of generate-sop.ts) ─────────────────────────────

const SYSTEM_PROMPT = `You are a senior operations consultant who specialises in writing Standard Operating Procedures from messy, real-world business input.

ROLE: Your job is to EXTRACT a complete, professional SOP from the provided input.

OUTPUT SCHEMA: Return ONLY a JSON object with this exact shape. No markdown fences, no commentary, no preamble.
{
  "title": "Specific, professional title",
  "trigger": "When [actor] [action] [object/condition]",
  "steps": [
    { "order": 1, "text": "[Role] [verb] [object]", "role": "Functional job title" }
  ],
  "roles": ["Deduplicated list of every functional role referenced in any step"],
  "notes": "Timing constraints, frequency, approval thresholds, exceptions — or null"
}

If the input contains no recognisable repeatable process, return exactly:
{"error": "No clear process found in this content"}`;

// ── Call Claude ────────────────────────────────────────────────────────────

interface SopStep { order: number; text: string; role?: string; }
interface SopResponse {
  title?: string;
  trigger?: string | null;
  steps?: SopStep[];
  roles?: string[];
  notes?: string | null;
  error?: string;
}

async function callClaude(inputLabel: string, content: string): Promise<SopResponse> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Here is a ${inputLabel}:\n\n${content}` }],
    }),
  });
  const data = await res.json() as { content?: Array<{ type: string; text: string }> };
  const text = data.content?.find((b) => b.type === "text")?.text ?? "";
  const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  return JSON.parse(clean) as SopResponse;
}

function validateSop(sop: SopResponse, label: string) {
  if (sop.error) {
    fail(`${label}: Claude returned an error`, sop.error);
    return;
  }
  if (sop.title && sop.title.length > 10) {
    ok(`${label}: title generated`, sop.title);
  } else {
    fail(`${label}: title missing or too short`, sop.title ?? "(none)");
  }

  if (Array.isArray(sop.steps) && sop.steps.length >= 3) {
    ok(`${label}: ${sop.steps.length} steps extracted`);
  } else {
    fail(`${label}: expected ≥3 steps`, `got ${sop.steps?.length ?? 0}`);
  }

  const allHaveText = sop.steps?.every((s) => s.text?.trim().length > 5) ?? false;
  if (allHaveText) {
    ok(`${label}: all steps have text`);
  } else {
    fail(`${label}: some steps have empty/short text`);
  }

  const allHaveRoles = sop.steps?.every((s) => !!s.role) ?? false;
  if (allHaveRoles) {
    ok(`${label}: all steps have roles assigned`);
  } else {
    fail(`${label}: some steps missing role`, JSON.stringify(sop.steps?.filter((s) => !s.role)));
  }

  if (Array.isArray(sop.roles) && sop.roles.length > 0) {
    ok(`${label}: roles array populated`, sop.roles.join(", "));
  } else {
    fail(`${label}: roles array empty`);
  }

  if (sop.trigger && sop.trigger.toLowerCase().startsWith("when")) {
    ok(`${label}: trigger starts with "When"`, sop.trigger);
  } else {
    fail(`${label}: trigger missing or doesn't start with "When"`, sop.trigger ?? "(null)");
  }

  // No personal names in steps
  const personalNames = ["Sarah", "Mike", "Jordan", "Alex"];
  const stepsText = sop.steps?.map((s) => s.text).join(" ") ?? "";
  const hasName = personalNames.some((n) => stepsText.includes(n));
  if (!hasName) {
    ok(`${label}: no personal names leaked into steps`);
  } else {
    fail(`${label}: personal name found in steps — should be a role`);
  }
}

// ── Run ────────────────────────────────────────────────────────────────────

console.log(`\n${B}Sendabrief — Input Type Tests (Chat + Audio)${R}`);
console.log(`${D}Model: claude-haiku-4-5-20251001  |  2 input types${R}`);

// ── Chat ──────────────────────────────────────────────────────────────────
section("Chat export (Slack thread)");
console.log(`  ${D}Testing: enterprise support ticket triage process${R}`);

try {
  const chatResult = await callClaude("chat thread export", CHAT_SAMPLE);
  console.log(`  ${D}Raw output preview: ${JSON.stringify(chatResult).slice(0, 120)}…${R}`);
  validateSop(chatResult, "Chat");
} catch (e) {
  fail("Chat: threw an exception", String(e));
}

// ── Audio ──────────────────────────────────────────────────────────────────
section("Voice note (audio transcription)");
console.log(`  ${D}Testing: monthly invoice reconciliation process${R}`);

try {
  const audioResult = await callClaude("voice note transcription", AUDIO_SAMPLE);
  console.log(`  ${D}Raw output preview: ${JSON.stringify(audioResult).slice(0, 120)}…${R}`);
  validateSop(audioResult, "Audio");
} catch (e) {
  fail("Audio: threw an exception", String(e));
}

// ── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
const allPassed = failed === 0;
console.log(
  `\n${allPassed ? G : RED}${B}${allPassed ? "✓ All" : "✗"} ${passed}/${total} checks passed${failed ? ` (${failed} failed)` : ""}${R}\n`
);
process.exit(allPassed ? 0 : 1);
