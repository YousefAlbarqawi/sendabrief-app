#!/usr/bin/env node
/**
 * Audio upload pipeline test
 *
 * Tests every layer of the audio → transcript → SOP flow:
 *  1. File extension validation (accepted + rejected formats)
 *  2. File size guard (2 GB limit)
 *  3. buildWhisperPrompt output
 *  4. Groq Whisper transcription with a real audio file
 *  5. Transcript → SOP generation via Claude
 *
 * Usage:
 *   node --experimental-strip-types scripts/test-audio-pipeline.ts
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

// ── Load .env.local ────────────────────────────────────────────────────────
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

const GROQ_API_KEY = process.env.GROQ_API_KEY ?? "";
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? "";

// ── Colours ────────────────────────────────────────────────────────────────
const R = "\x1b[0m";
const G = "\x1b[32m";
const RED = "\x1b[31m";
const C = "\x1b[36m";
const B = "\x1b[1m";
const D = "\x1b[2m";
const Y = "\x1b[33m";

let passed = 0;
let failed = 0;
let skipped = 0;

function ok(label: string, detail = "") {
  passed++;
  console.log(`  ${G}✓${R} ${label}${detail ? `  ${D}${detail}${R}` : ""}`);
}
function fail(label: string, detail = "") {
  failed++;
  console.log(`  ${RED}✗${R} ${label}${detail ? `\n    ${D}${detail}${R}` : ""}`);
}
function skip(label: string, reason = "") {
  skipped++;
  console.log(`  ${Y}–${R} ${label}${reason ? `  ${D}${reason}${R}` : ""}`);
}
function section(title: string) {
  console.log(`\n${C}${B}▸ ${title}${R}`);
}

// ── Mirror constants from AudioUploadForm.tsx ─────────────────────────────
const ACCEPTED_EXTS = new Set(["mp3", "mp4", "m4a", "wav", "webm", "mov"]);
const MAX_SIZE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

function getExt(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

function validateFile(name: string, size: number): string | null {
  const ext = getExt(name);
  if (!ACCEPTED_EXTS.has(ext)) {
    return `".${ext}" files are not supported.`;
  }
  if (size > MAX_SIZE_BYTES) {
    return `File too large (${size} bytes).`;
  }
  return null;
}

// ── Mirror buildWhisperPrompt from transcribe-audio.ts ────────────────────
interface SopGenerationContext {
  department?: string;
  category?: string;
  tools?: string[];
  audience?: string;
}

function buildWhisperPrompt(context?: SopGenerationContext): string {
  const dept = context?.department ? `${context.department} team` : "business team";
  const topic = context?.category
    ? ` discussing ${context.category.toLowerCase()} procedures`
    : " discussing an operational workflow";
  const parts: string[] = [`This is a ${dept} meeting or voice note${topic}.`];
  if (context?.tools && context.tools.length > 0) {
    parts.push(`Tools referenced: ${context.tools.join(", ")}.`);
  }
  if (context?.audience) {
    parts.push(`Intended for: ${context.audience}.`);
  }
  return parts.join(" ");
}

// ── 1. File validation ─────────────────────────────────────────────────────
section("File extension validation");

// Accepted formats
for (const ext of ["mp3", "mp4", "m4a", "wav", "webm", "mov"]) {
  const err = validateFile(`recording.${ext}`, 1024 * 1024);
  if (err === null) {
    ok(`.${ext} accepted`);
  } else {
    fail(`.${ext} should be accepted`, err);
  }
}

// Rejected formats
for (const ext of ["png", "jpg", "txt", "pdf", "xlsx", "avi", "mkv"]) {
  const err = validateFile(`file.${ext}`, 1024 * 1024);
  if (err !== null) {
    ok(`.${ext} correctly rejected`);
  } else {
    fail(`.${ext} should be rejected but was accepted`);
  }
}

// ── 2. File size guard ─────────────────────────────────────────────────────
section("File size guard");

{
  const err = validateFile("recording.mp3", MAX_SIZE_BYTES - 1);
  err === null
    ? ok("File just under 2 GB — accepted")
    : fail("File under 2 GB should be accepted", err);
}
{
  const err = validateFile("recording.mp3", MAX_SIZE_BYTES + 1);
  err !== null
    ? ok("File over 2 GB — rejected")
    : fail("File over 2 GB should be rejected");
}

// ── 3. buildWhisperPrompt ─────────────────────────────────────────────────
section("Whisper prompt builder");

{
  const p = buildWhisperPrompt();
  p.includes("business team") && p.includes("operational workflow")
    ? ok("No context → generic prompt", p)
    : fail("Generic prompt missing expected text", p);
}
{
  const p = buildWhisperPrompt({ department: "Finance", category: "Invoicing", tools: ["Xero", "Revolut"] });
  p.includes("Finance team") && p.includes("invoicing") && p.includes("Xero") && p.includes("Revolut")
    ? ok("Full context → prompt includes department, category, tools", p)
    : fail("Context not reflected in prompt", p);
}
{
  const p = buildWhisperPrompt({ audience: "New team members" });
  p.includes("New team members")
    ? ok("Audience included in prompt")
    : fail("Audience missing from prompt", p);
}

// ── 4. Groq Whisper transcription ─────────────────────────────────────────
section("Groq Whisper transcription (real API call)");

if (!GROQ_API_KEY) {
  skip("Transcription test", "GROQ_API_KEY not set");
} else {
  const audioPath = "/tmp/test_sop_audio.m4a";
  if (!existsSync(audioPath)) {
    skip("Transcription test", "Audio fixture not found at /tmp/test_sop_audio.m4a");
  } else {
    const audioBuffer = readFileSync(audioPath);
    const fileSizeKb = (audioBuffer.byteLength / 1024).toFixed(0);
    console.log(`  ${D}Audio fixture: ${audioPath} (${fileSizeKb} KB)${R}`);

    try {
      // Call Groq Whisper via multipart form (OpenAI-compatible)
      const formData = new FormData();
      const blob = new Blob([audioBuffer], { type: "audio/x-m4a" });
      formData.append("file", blob, "test_audio.m4a");
      formData.append("model", "whisper-large-v3");
      formData.append("language", "en");
      formData.append("response_format", "text");
      formData.append("prompt", buildWhisperPrompt({ department: "Operations", tools: ["Notion", "Calendly", "HubSpot"] }));

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
        body: formData,
      });

      if (!res.ok) {
        const body = await res.text();
        fail("Groq API call failed", `HTTP ${res.status}: ${body.slice(0, 200)}`);
      } else {
        const transcript = (await res.text()).trim();
        console.log(`  ${D}Transcript preview: "${transcript.slice(0, 120)}…"${R}`);

        transcript.length > 30
          ? ok("Transcript returned", `${transcript.split(/\s+/).length} words`)
          : fail("Transcript too short", transcript);

        // Check key content was recognised
        const lower = transcript.toLowerCase();
        const hits = ["account manager", "email", "client", "calendly", "hubspot"].filter(k => lower.includes(k));
        hits.length >= 3
          ? ok(`Key terms recognised (${hits.length}/5)`, hits.join(", "))
          : fail("Too few key terms recognised", `Only found: ${hits.join(", ") || "none"}`);

        // No timestamps or metadata leaked in
        !transcript.match(/\d{2}:\d{2}:\d{2}/)
          ? ok("No timestamp artifacts in transcript")
          : fail("Timestamp artifacts found in transcript");

        // ── 5. Transcript → SOP ────────────────────────────────────────────
        section("SOP generation from transcript (real API call)");

        if (!ANTHROPIC_API_KEY) {
          skip("SOP generation", "ANTHROPIC_API_KEY not set");
        } else {
          try {
            const sopRes = await fetch("https://api.anthropic.com/v1/messages", {
              method: "POST",
              headers: {
                "x-api-key": ANTHROPIC_API_KEY,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model: "claude-haiku-4-5-20251001",
                max_tokens: 1024,
                system: `You are a senior operations consultant. Extract a structured SOP from this voice note transcription. Return ONLY valid JSON: {"title":"...","trigger":"When ...","steps":[{"order":1,"text":"[Role] [verb] [object]","role":"..."}],"roles":["..."],"notes":null}. No markdown, no preamble.`,
                messages: [{ role: "user", content: `Here is a voice note transcription:\n\n${transcript}` }],
              }),
            });

            const sopData = await sopRes.json() as { content?: Array<{ type: string; text: string }> };
            const raw = sopData.content?.find(b => b.type === "text")?.text ?? "";
            const sop = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim()) as {
              title?: string; steps?: Array<{ text: string; role?: string }>; roles?: string[]; trigger?: string;
            };

            sop.title && sop.title.length > 5
              ? ok("SOP title generated", sop.title)
              : fail("SOP title missing");

            Array.isArray(sop.steps) && sop.steps.length >= 2
              ? ok(`${sop.steps.length} steps extracted from transcript`)
              : fail("Expected ≥2 steps", `got ${sop.steps?.length ?? 0}`);

            sop.steps?.every(s => s.role)
              ? ok("All steps have roles assigned")
              : fail("Some steps missing roles");

            sop.trigger?.toLowerCase().startsWith("when")
              ? ok("Trigger starts with 'When'", sop.trigger)
              : fail("Trigger format wrong", sop.trigger ?? "(null)");

          } catch (e) {
            fail("SOP generation threw", String(e));
          }
        }
      }
    } catch (e) {
      fail("Transcription threw an exception", String(e));
    }
  }
}

// ── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
const allPassed = failed === 0;
console.log(
  `\n${allPassed ? G : RED}${B}${allPassed ? "✓" : "✗"} ${passed}/${total} checks passed${failed ? ` (${failed} failed)` : ""}${skipped ? ` · ${skipped} skipped` : ""}${R}\n`
);
process.exit(allPassed ? 0 : 1);
