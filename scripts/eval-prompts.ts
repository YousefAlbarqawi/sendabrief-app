/**
 * SOP Generation Prompt Evaluation Harness
 * Task 31 — runs 12 test cases through the generation pipeline and scores output.
 *
 * Usage: npm run eval:prompts
 * Requires ANTHROPIC_API_KEY in environment.
 *
 * Scoring rubric (each criterion 0–2, weighted):
 *   Title specificity      10%
 *   Trigger precision      10%
 *   Step completeness      25%
 *   Granularity match      15%
 *   Role coverage          15%
 *   Tool name usage        10%
 *   Notes quality          10%
 *   Active voice           5%
 *
 * Target: average weighted score ≥ 1.6 / 2.0 across all test inputs.
 */

import Anthropic from "@anthropic-ai/sdk";
import * as fs from "fs";
import * as path from "path";

// ─── Inlined from src/lib/sop-context.ts (avoid cross-package import issues) ─

interface SopGenerationContext {
  department?: string;
  category?: string;
  audience?: string;
  purpose?: "reference" | "training" | "compliance" | "handoff";
  tools?: string[];
  focusHint?: string;
  detailLevel?: "brief" | "standard" | "detailed";
  customPurpose?: string;
}

function buildContextInstructions(context: SopGenerationContext | undefined): string {
  if (!context) return "";
  const blocks: string[] = [];

  if (context.department || context.category) {
    const domain = [context.department, context.category].filter(Boolean).join(" / ");
    blocks.push(
      `DOMAIN: This SOP is for the "${domain}" domain.\n` +
      `- Apply standard professional best practices for this type of process.\n` +
      `- Assign role names typical and recognisable within this function.\n` +
      `- Include well-known domain steps even if not explicitly described.`
    );
  }

  if (context.audience) {
    blocks.push(
      `AUDIENCE: The intended executor is: "${context.audience}".\n` +
      `- Calibrate assumed knowledge level accordingly.`
    );
  }

  if (context.purpose === "compliance") {
    blocks.push(
      `PURPOSE — COMPLIANCE:\n` +
      `- Every decision/approval/handoff MUST note accountability and record-keeping.\n` +
      `- Append "(⚠ regulatory)" to steps touching regulated data.\n` +
      `- Notes MUST include: retention requirements, exception authorisation, relevant policy.`
    );
  } else if (context.purpose === "training") {
    blocks.push(
      `PURPOSE — TRAINING:\n` +
      `- Add "(Why: ...)" clause after each non-obvious step.\n` +
      `- Notes MUST include: common beginner mistakes, how to verify each critical step.`
    );
  } else if (context.purpose === "reference") {
    blocks.push(
      `PURPOSE — REFERENCE:\n` +
      `- Keep step text concise (10–15 words). Notes: exceptions only.`
    );
  } else if (context.purpose === "handoff") {
    blocks.push(
      `PURPOSE — HANDOFF:\n` +
      `- Notes MUST include: failure points, edge cases, escalation contacts, time estimates, access requirements.`
    );
  } else if (context.customPurpose) {
    blocks.push(`PURPOSE: ${context.customPurpose}`);
  }

  if (context.tools && context.tools.length > 0) {
    blocks.push(
      `TOOLS: ${context.tools.join(", ")}.\n` +
      `- Every tool MUST appear verbatim by name in at least one step.\n` +
      `- If a tool isn't naturally referenced, add the most likely touch point as an explicit step.`
    );
  }

  if (context.detailLevel === "brief") {
    blocks.push(`DETAIL LEVEL — BRIEF:\n- Generate 3 to 7 high-level milestone steps only.`);
  } else if (context.detailLevel === "detailed") {
    blocks.push(
      `DETAIL LEVEL — DETAILED:\n` +
      `- Generate 15 or more granular steps.\n` +
      `- Split every compound action. Include navigation steps and verification steps.`
    );
  } else {
    blocks.push(`DETAIL LEVEL — STANDARD:\n- Generate 8 to 15 well-defined steps.`);
  }

  if (context.focusHint) {
    blocks.push(`FOCUS: Pay particular attention to: ${context.focusHint}`);
  }

  return blocks.length > 0
    ? `\n\n── GENERATION CONSTRAINTS (MANDATORY) ──────────────────────────────────\n${blocks.join("\n\n")}`
    : "";
}

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ─── Types ───────────────────────────────────────────────────────────────────

interface SopStep {
  order: number;
  text: string;
  role?: string;
}

interface SopOutput {
  title?: string;
  trigger?: string | null;
  steps?: SopStep[];
  roles?: string[];
  notes?: string | null;
  error?: string;
}

interface TestCase {
  id: string;
  label: string;
  mode: "extract" | "construct";
  inputType?: "transcript" | "audio" | "chat";
  content: string;
  context?: SopGenerationContext;
  /** Expected tool names that should appear in output */
  expectedTools?: string[];
  /** Minimum step count expected */
  minSteps?: number;
  /** Maximum step count expected */
  maxSteps?: number;
  /** If true, trigger should be non-null and actor-specific */
  requireSpecificTrigger?: boolean;
}

interface CriterionScore {
  name: string;
  score: 0 | 1 | 2;
  weight: number;
  reason: string;
}

interface EvalResult {
  testId: string;
  label: string;
  mode: string;
  weighted: number;
  criteria: CriterionScore[];
  output: SopOutput | null;
  error?: string;
}

// ─── Test suite ───────────────────────────────────────────────────────────────

const TEST_CASES: TestCase[] = [
  {
    id: "TC01",
    label: "Short focused walkthrough (baseline)",
    mode: "extract",
    inputType: "transcript",
    content: `
      So when we get a new support ticket, first the support agent checks if it's already in our backlog.
      If it's a duplicate, they merge it with the existing ticket and close it.
      If it's new, they assign it a priority — P1 for critical, P2 for high, P3 for normal.
      Then they assign it to the right team based on the category.
      Engineering gets bug reports, the product team gets feature requests.
      Once assigned, the assignee has to acknowledge it within two hours.
      They then investigate and post an update to the customer within four hours for P1, eight hours for P2.
    `,
    requireSpecificTrigger: true,
    minSteps: 5,
    maxSteps: 12,
  },
  {
    id: "TC02",
    label: "Long meeting transcript with tangents",
    mode: "extract",
    inputType: "transcript",
    content: `
      Good morning everyone. Before we start, did anyone catch the game last night? Anyway let's get going.
      So the main thing we need to document today is the monthly close process for finance.
      Actually wait, we also need to talk about the new expense policy but let's do that later.
      So for month-end close — Sarah, can you walk us through what you do?
      Yeah sure. So on the last business day of the month, I pull all the invoices from Xero.
      Then I reconcile them against the purchase orders in the system. This usually takes a morning.
      Any discrepancies I flag to the relevant department head — they need to approve or reject within two days.
      Then I prepare the P&L draft and send it to the CFO for review.
      The CFO usually comes back with questions or approvals within three days.
      Once approved, I post the final numbers to the board report template and archive everything in Google Drive.
      Oh and I also do payroll — but that's a separate process, maybe we document that another time.
      Great. Anyone have questions? No? Cool, let's grab a coffee.
    `,
    requireSpecificTrigger: true,
    minSteps: 5,
  },
  {
    id: "TC03",
    label: "Meeting with disagreement on a step",
    mode: "extract",
    inputType: "transcript",
    content: `
      So for the client approval process, when a proposal is ready we send it directly to the client.
      Actually, I think we should get internal sign-off first before sending externally.
      We do? I thought we stopped that last quarter.
      No we definitely still need the account director to approve before client sees it.
      Ok so step one: account manager finalises the proposal document.
      Then — and this is the bit we need to agree on — either we send to the client directly, or we route through the account director.
      Let's say we go with account director approval first, and they have 24 hours to respond.
      If they don't respond, the account manager can escalate to the VP.
      Once approved internally, the account manager sends it to the client with a two week response deadline.
    `,
    requireSpecificTrigger: false,
    minSteps: 4,
  },
  {
    id: "TC04",
    label: "Describe mode — vague input",
    mode: "construct",
    content: "we have a process for onboarding new clients",
    context: {
      department: "Sales",
      category: "Client Onboarding",
      detailLevel: "standard",
    },
    minSteps: 6,
  },
  {
    id: "TC05",
    label: "Describe mode — detailed description with roles and tools",
    mode: "construct",
    content: `
      When a new client signs, our account manager creates a folder in Google Drive and a project in Asana.
      They send a welcome email within 24 hours with the onboarding checklist attached.
      Then we schedule a kickoff call within the first week.
      The solutions engineer joins that call to walk through the technical setup.
      After the call, the solutions engineer provisions the client's account and sends access credentials.
      The account manager checks in at 30 days and 90 days for health scores.
    `,
    context: {
      department: "Customer Success",
      tools: ["Google Drive", "Asana"],
      detailLevel: "standard",
    },
    expectedTools: ["Google Drive", "Asana"],
    minSteps: 6,
  },
  {
    id: "TC06",
    label: "Compliance purpose — finance process",
    mode: "extract",
    inputType: "transcript",
    content: `
      For vendor payment approval, when an invoice comes in the AP clerk matches it to the purchase order.
      If they match and the amount is under five thousand, the finance manager can approve directly in Xero.
      For amounts over five thousand, we need the CFO's approval as well.
      The payment is processed on the next payment run — we do these every Friday.
      All invoices and approvals are archived in the shared drive under the vendor's folder.
    `,
    context: {
      purpose: "compliance",
      department: "Finance",
      tools: ["Xero"],
    },
    expectedTools: ["Xero"],
    requireSpecificTrigger: true,
  },
  {
    id: "TC07",
    label: "Training purpose — onboarding for new hires",
    mode: "construct",
    content: "how we onboard new employees — HR sends offer letter, IT sets up laptop and accounts, manager gives an intro, employee completes compliance training, 30-day check-in with manager",
    context: {
      purpose: "training",
      department: "HR",
      audience: "New HR coordinators",
      detailLevel: "detailed",
    },
    minSteps: 10,
  },
  {
    id: "TC08",
    label: "Audio transcription — voice note monologue",
    mode: "extract",
    inputType: "audio",
    content: `
      Um, so basically what I wanted to document is how we handle the, uh, the weekly team standup process.
      So every Monday morning, right, the team lead sends out the agenda the night before, like Sunday evening.
      Then at nine thirty everyone joins the call, we do a quick round of updates — each person has like two minutes max.
      The team lead notes down any blockers on the shared doc, and if something needs more than two minutes it goes into the parking lot.
      After the call, the team lead updates the project tracker with any new blockers or changes in priority.
      And then they send a summary Slack message to the channel so people who missed it are in the loop.
      That's pretty much it.
    `,
    minSteps: 4,
    requireSpecificTrigger: true,
  },
  {
    id: "TC09",
    label: "Detail level: detailed (same input as TC01)",
    mode: "extract",
    inputType: "transcript",
    content: `
      So when we get a new support ticket, first the support agent checks if it's already in our backlog.
      If it's a duplicate, they merge it with the existing ticket and close it.
      If it's new, they assign it a priority — P1 for critical, P2 for high, P3 for normal.
      Then they assign it to the right team based on the category.
      Once assigned, the assignee has to acknowledge it within two hours.
      They then investigate and post an update to the customer within four hours for P1, eight hours for P2.
    `,
    context: { detailLevel: "detailed" },
    minSteps: 10,
  },
  {
    id: "TC10",
    label: "Detail level: brief",
    mode: "extract",
    inputType: "transcript",
    content: `
      When a new hire starts, HR sends them the welcome pack and sets up their accounts.
      Their manager introduces them to the team on day one.
      By the end of week one they should have completed mandatory compliance training.
      At 30 days the manager does a check-in to review how they're settling in.
    `,
    context: { detailLevel: "brief" },
    maxSteps: 7,
  },
  {
    id: "TC11",
    label: "Tools in context — Salesforce and Jira",
    mode: "extract",
    inputType: "transcript",
    content: `
      When a deal closes, the account executive updates the opportunity status and creates a handoff note.
      Then they notify the implementation team who takes over. The implementation manager creates a project plan
      and schedules the kickoff call. After kickoff, they track all deliverables and client requests,
      escalating any blockers to the account executive weekly until go-live.
    `,
    context: {
      tools: ["Salesforce", "Jira"],
      department: "Sales",
    },
    expectedTools: ["Salesforce", "Jira"],
  },
  {
    id: "TC12",
    label: "Handoff purpose — engineering deployment process",
    mode: "construct",
    content: "how we deploy code to production — we use GitHub, run tests, need approval before merge, then deploy",
    context: {
      purpose: "handoff",
      department: "Engineering",
      tools: ["GitHub"],
      detailLevel: "detailed",
    },
    expectedTools: ["GitHub"],
    minSteps: 8,
  },
];

// ─── Prompt builders ──────────────────────────────────────────────────────────

function stripFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

const EXTRACT_BASE = `You are a senior operations consultant who specialises in writing Standard Operating Procedures from messy, real-world business input.

ROLE: Your job is to EXTRACT a complete, professional SOP from the provided input.

OUTPUT SCHEMA: Return ONLY a JSON object with this exact shape. No markdown fences.
{
  "title": "Specific, professional title including department if inferable",
  "trigger": "Specific event AND actor that initiates this process. Not generic. Not null unless truly impossible.",
  "steps": [{ "order": 1, "text": "[Role] [verb] [object with specifics]", "role": "Functional role — must appear in roles array" }],
  "roles": ["Deduplicated list of every functional role referenced in any step"],
  "notes": "Timing, frequency, approvals, failure modes, exceptions. NEVER null if any apply."
}

STEP RULES:
1. Subject-first active voice: "[Role] [verb] [object]"
2. One action per step — never compound
3. Name tools explicitly when stated or implied
4. Explicit steps: always include. Implied steps: include only when process would be incoherent without them — append "(implied)"
5. The roles array must match exactly every role in steps — no extras, no omissions
6. NEVER use personal names — functional roles only

TRIGGER: "When [actor] [action] [condition]" format. Specific, not generic.
NOTES: Must include all inferable: timing constraints, frequency, approval thresholds, failure modes, exceptions.
ERROR: If no recognisable process, return {"error": "No clear process found in this content"}`;

const CONSTRUCT_BASE = `You are an expert SOP writer and senior operations consultant with deep domain knowledge.

ROLE: CONSTRUCT (not extract) a complete professional SOP from the user's description. Fill gaps intelligently — apply domain best practices even when not mentioned.

OUTPUT SCHEMA: Return ONLY a JSON object. No markdown fences.
{
  "title": "Specific professional title including domain/department",
  "trigger": "Specific event and actor that starts this process. Not null unless impossible.",
  "steps": [{ "order": 1, "text": "[Verb] [object with specifics]", "role": "Functional role — must appear in roles array" }],
  "roles": ["Deduplicated list of every functional role in any step"],
  "notes": "Typical duration, common mistakes, sign-off requirements. NEVER null."
}

CONSTRUCTION RULES:
1. Fill gaps intelligently — include standard steps a well-run team would use even if not mentioned
2. Apply domain best practices for the department and process type
3. Assign roles based on department context even when not mentioned
4. Write specific title — not generic
5. One action per step, imperative voice, name tools explicitly
6. Notes: typical duration + most common mistake + who approves
ERROR: {"error": "Too vague"} if fewer than 2 identifiable process steps.`;

async function callClaude(systemPrompt: string, userMessage: string): Promise<SopOutput | null> {
  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  });

  const textBlock = message.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") return null;

  try {
    return JSON.parse(stripFences(textBlock.text)) as SopOutput;
  } catch {
    return null;
  }
}

// ─── Scoring ──────────────────────────────────────────────────────────────────

function scoreOutput(tc: TestCase, output: SopOutput | null): CriterionScore[] {
  if (!output || output.error) {
    // All zeros
    return [
      { name: "Title specificity", score: 0, weight: 0.10, reason: "No output or error returned" },
      { name: "Trigger precision", score: 0, weight: 0.10, reason: "No output or error returned" },
      { name: "Step completeness", score: 0, weight: 0.25, reason: "No output or error returned" },
      { name: "Granularity match", score: 0, weight: 0.15, reason: "No output or error returned" },
      { name: "Role coverage", score: 0, weight: 0.15, reason: "No output or error returned" },
      { name: "Tool name usage", score: 0, weight: 0.10, reason: "No output or error returned" },
      { name: "Notes quality", score: 0, weight: 0.10, reason: "No output or error returned" },
      { name: "Active voice", score: 0, weight: 0.05, reason: "No output or error returned" },
    ];
  }

  const steps = output.steps ?? [];
  const stepCount = steps.length;
  const roles = output.roles ?? [];

  // 1. Title specificity
  const title = output.title ?? "";
  let titleScore: 0 | 1 | 2 = 0;
  let titleReason = "Generic title";
  if (title.length > 15 && (title.match(/process|procedure|workflow/i) || title.includes("—") || title.includes("-"))) {
    titleScore = 2;
    titleReason = "Specific title with process type";
  } else if (title.length > 10) {
    titleScore = 1;
    titleReason = "Moderately specific title";
  }

  // 2. Trigger precision
  const trigger = output.trigger ?? null;
  let triggerScore: 0 | 1 | 2 = 0;
  let triggerReason = "Null or missing trigger";
  if (trigger && trigger.length > 20) {
    const hasActor = /when (the|a|an) \w/i.test(trigger) || /upon /i.test(trigger);
    triggerScore = hasActor ? 2 : 1;
    triggerReason = hasActor ? "Actor-specific trigger" : "Trigger present but generic actor";
  } else if (trigger && trigger.length > 0) {
    triggerScore = 1;
    triggerReason = "Trigger present but short";
  }

  // 3. Step completeness
  let completenessScore: 0 | 1 | 2 = 1;
  let completenessReason = "Reasonable coverage";
  if (tc.minSteps && stepCount < tc.minSteps) {
    completenessScore = 0;
    completenessReason = `Only ${stepCount} steps — expected ≥${tc.minSteps}`;
  } else if (stepCount >= (tc.minSteps ?? 5)) {
    completenessScore = 2;
    completenessReason = `${stepCount} steps — meets or exceeds minimum`;
  }

  // 4. Granularity match
  let granularityScore: 0 | 1 | 2 = 1;
  let granularityReason = "Approximate match";
  if (tc.context?.detailLevel === "detailed" && tc.minSteps && stepCount >= tc.minSteps) {
    granularityScore = 2;
    granularityReason = `Detailed: ${stepCount} steps ≥ ${tc.minSteps}`;
  } else if (tc.context?.detailLevel === "brief" && tc.maxSteps && stepCount <= tc.maxSteps) {
    granularityScore = 2;
    granularityReason = `Brief: ${stepCount} steps ≤ ${tc.maxSteps}`;
  } else if (tc.context?.detailLevel === "brief" && tc.maxSteps && stepCount > tc.maxSteps) {
    granularityScore = 0;
    granularityReason = `Brief requested but ${stepCount} steps > ${tc.maxSteps}`;
  } else if (tc.context?.detailLevel === "detailed" && tc.minSteps && stepCount < tc.minSteps) {
    granularityScore = 0;
    granularityReason = `Detailed requested but only ${stepCount} steps`;
  }

  // 5. Role coverage
  const stepsWithRole = steps.filter((s) => s.role && s.role.length > 0).length;
  const rolePct = stepCount > 0 ? stepsWithRole / stepCount : 0;
  let roleScore: 0 | 1 | 2 = 0;
  let roleReason = `${Math.round(rolePct * 100)}% steps have roles`;
  if (rolePct > 0.8) { roleScore = 2; }
  else if (rolePct >= 0.5) { roleScore = 1; }

  // 6. Tool name usage
  let toolScore: 0 | 1 | 2 = 2;
  let toolReason = "No tools specified — N/A (full marks)";
  if (tc.expectedTools && tc.expectedTools.length > 0) {
    const allText = steps.map((s) => s.text).join(" ").toLowerCase();
    const found = tc.expectedTools.filter((t) => allText.includes(t.toLowerCase()));
    if (found.length === tc.expectedTools.length) {
      toolScore = 2;
      toolReason = `All tools found: ${found.join(", ")}`;
    } else if (found.length > 0) {
      toolScore = 1;
      toolReason = `Some tools found: ${found.join(", ")} — missing: ${tc.expectedTools.filter((t) => !found.includes(t)).join(", ")}`;
    } else {
      toolScore = 0;
      toolReason = `No expected tools found: ${tc.expectedTools.join(", ")}`;
    }
  }

  // 7. Notes quality
  const notes = output.notes ?? null;
  let notesScore: 0 | 1 | 2 = 0;
  let notesReason = "Notes null or empty";
  if (notes && notes.length > 100) {
    const hasTiming = /hour|day|week|minute|within|deadline|frequency|period/i.test(notes);
    const hasException = /except|if |when |escalat|edge case|approval|sign.off/i.test(notes);
    notesScore = hasTiming && hasException ? 2 : 1;
    notesReason = hasTiming && hasException
      ? "Notes include timing and exceptions/approvals"
      : "Notes present but missing timing or exceptions";
  } else if (notes && notes.length > 20) {
    notesScore = 1;
    notesReason = "Notes present but brief";
  }

  // 8. Active voice
  const passivePattern = /\b(is|are|was|were|be|been|being)\s+\w+ed\b/i;
  const passiveSteps = steps.filter((s) => passivePattern.test(s.text));
  let voiceScore: 0 | 1 | 2 = 2;
  let voiceReason = "All steps active voice";
  if (passiveSteps.length > stepCount * 0.2) {
    voiceScore = 0;
    voiceReason = `${passiveSteps.length}/${stepCount} steps use passive voice`;
  } else if (passiveSteps.length > 0) {
    voiceScore = 1;
    voiceReason = `${passiveSteps.length} step(s) with passive voice`;
  }

  return [
    { name: "Title specificity", score: titleScore, weight: 0.10, reason: titleReason },
    { name: "Trigger precision", score: triggerScore, weight: 0.10, reason: triggerReason },
    { name: "Step completeness", score: completenessScore, weight: 0.25, reason: completenessReason },
    { name: "Granularity match", score: granularityScore, weight: 0.15, reason: granularityReason },
    { name: "Role coverage", score: roleScore, weight: 0.15, reason: roleReason },
    { name: "Tool name usage", score: toolScore, weight: 0.10, reason: toolReason },
    { name: "Notes quality", score: notesScore, weight: 0.10, reason: notesReason },
    { name: "Active voice", score: voiceScore, weight: 0.05, reason: voiceReason },
  ];
}

function weightedScore(criteria: CriterionScore[]): number {
  return criteria.reduce((sum, c) => sum + c.score * c.weight, 0);
}

// ─── Runner ───────────────────────────────────────────────────────────────────

async function runTestCase(tc: TestCase): Promise<EvalResult> {
  console.log(`  Running ${tc.id}: ${tc.label}...`);

  const contextInstructions = buildContextInstructions(tc.context);
  const systemPrompt = tc.mode === "extract"
    ? EXTRACT_BASE + contextInstructions
    : CONSTRUCT_BASE + contextInstructions;

  const userMessage = tc.mode === "extract"
    ? `Here is a ${tc.inputType ?? "transcript"}:\n\n${tc.content.trim()}`
    : `Please create a complete SOP for this process:\n\n${tc.content.trim()}`;

  let output: SopOutput | null = null;
  let error: string | undefined;

  try {
    output = await callClaude(systemPrompt, userMessage);
    if (output === null) {
      error = "callClaude returned null — likely a JSON parse failure on Claude's raw response";
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const criteria = scoreOutput(tc, output);
  const weighted = weightedScore(criteria);

  return {
    testId: tc.id,
    label: tc.label,
    mode: tc.mode,
    weighted,
    criteria,
    output,
    error,
  };
}

// ─── Report generation ────────────────────────────────────────────────────────

function formatReport(results: EvalResult[]): string {
  const avg = results.reduce((s, r) => s + r.weighted, 0) / results.length;
  const passed = results.filter((r) => r.weighted >= 1.6).length;

  const lines: string[] = [
    "# SOP Prompt Evaluation Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Target: ≥ 1.6 / 2.0 weighted average`,
    `Results: **${avg.toFixed(2)} / 2.00** average — ${passed}/${results.length} test cases passed (≥1.6)`,
    "",
    "---",
    "",
    "## Summary Table",
    "",
    "| ID | Label | Mode | Score | Pass? |",
    "|---|---|---|---|---|",
  ];

  for (const r of results) {
    lines.push(
      `| ${r.testId} | ${r.label} | ${r.mode} | ${r.weighted.toFixed(2)} | ${r.weighted >= 1.6 ? "✅" : "❌"} |`
    );
  }

  lines.push("", "---", "", "## Detailed Results", "");

  for (const r of results) {
    lines.push(`### ${r.testId} — ${r.label}`);
    lines.push("");
    lines.push(`**Mode:** ${r.mode} | **Score:** ${r.weighted.toFixed(2)} / 2.00 ${r.weighted >= 1.6 ? "✅" : "❌"}`);
    lines.push("");

    if (r.error) {
      lines.push(`**Error:** ${r.error}`);
    }

    lines.push("| Criterion | Score | Weight | Reason |");
    lines.push("|---|---|---|---|");
    for (const c of r.criteria) {
      lines.push(`| ${c.name} | ${c.score}/2 | ${Math.round(c.weight * 100)}% | ${c.reason} |`);
    }

    if (r.output && !r.output.error) {
      lines.push("");
      lines.push(`**Title:** ${r.output.title ?? "(none)"}`);
      lines.push(`**Trigger:** ${r.output.trigger ?? "(null)"}`);
      lines.push(`**Steps:** ${r.output.steps?.length ?? 0}`);
      lines.push(`**Roles:** ${(r.output.roles ?? []).join(", ") || "(none)"}`);
      lines.push(`**Notes:** ${r.output.notes ? r.output.notes.substring(0, 120) + (r.output.notes.length > 120 ? "..." : "") : "(null)"}`);
    }

    lines.push("");
  }

  return lines.join("\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("❌ ANTHROPIC_API_KEY is not set");
    process.exit(1);
  }

  console.log("🧪 SOP Prompt Evaluation Harness");
  console.log(`   ${TEST_CASES.length} test cases | Target: ≥ 1.6 / 2.0`);
  console.log("");

  const results: EvalResult[] = [];

  for (const tc of TEST_CASES) {
    const result = await runTestCase(tc);
    results.push(result);
    const status = result.weighted >= 1.6 ? "✅" : "❌";
    console.log(`    ${status} ${result.weighted.toFixed(2)} / 2.00`);
  }

  const avg = results.reduce((s, r) => s + r.weighted, 0) / results.length;
  const passed = results.filter((r) => r.weighted >= 1.6).length;

  console.log("");
  console.log("─".repeat(50));
  console.log(`Average: ${avg.toFixed(2)} / 2.00 — ${passed}/${results.length} passed`);
  console.log(avg >= 1.6 ? "✅ Target met!" : "❌ Below target — review criteria");

  const report = formatReport(results);
  const reportPath = path.join(process.cwd(), "docs", "eval-results.md");
  fs.writeFileSync(reportPath, report, "utf8");
  console.log(`\n📄 Report saved to ${reportPath}`);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
