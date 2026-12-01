/**
 * Shared SOP generation context - used by all server actions that call Claude.
 * Defines what optional hints the user can provide to improve output quality.
 *
 * v2 (Task 31): buildContextBlock() now produces conditional instruction blocks
 * that are injected directly into the system prompt, making them mandatory
 * modifiers rather than advisory metadata.
 */

export interface SopGenerationContext {
  /** Team or business unit this SOP belongs to */
  department?: string;
  /** Type of business process (e.g. "Onboarding", "Incident Response") */
  category?: string;
  /** Who will execute this SOP (e.g. "New sales reps", "All team members") */
  audience?: string;
  /** Intended use of the SOP - shapes Claude's tone and emphasis */
  purpose?: "reference" | "training" | "compliance" | "handoff";
  /** Specific tools / software used in this process - Claude names them in steps */
  tools?: string[];
  /** One-line hint about what Claude should pay special attention to */
  focusHint?: string;
  /** Controls how many steps Claude generates */
  detailLevel?: "brief" | "standard" | "detailed";
  /** Free-text purpose written by the user when none of the presets fit */
  customPurpose?: string;
}

// ─── v1 flat-text helpers (kept for reference, no longer called) ─────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _PURPOSE_HINTS_V1: Record<NonNullable<SopGenerationContext["purpose"]>, string> = {
  reference:
    "Write as a practical day-to-day team reference - concise, scannable, no unnecessary explanation.",
  training:
    "Write as a training guide - include enough detail and rationale that someone new to the process can follow it confidently from day one.",
  compliance:
    "Write as formal compliance documentation - use precise language, be explicit about role accountability at every step, and flag any regulatory or audit-relevant considerations in the notes field.",
  handoff:
    "Write as a process handoff document - include context, edge cases, common pitfalls, and enough depth that someone taking over ownership of this process can run it independently.",
};

// ─── v2 conditional instruction builders ─────────────────────────────────────

/**
 * Returns conditional instruction blocks for the system prompt based on the
 * SopGenerationContext. Each block is a mandatory modifier - not advisory metadata.
 *
 * Intended to be injected at the end of the system prompt, BEFORE the OUTPUT
 * section, so Claude treats them as generation constraints.
 */
export function buildContextInstructions(context: SopGenerationContext | undefined): string {
  if (!context) return "";

  const blocks: string[] = [];

  // ── Domain / department ──────────────────────────────────────────────────
  if (context.department || context.category) {
    const domain = [context.department, context.category].filter(Boolean).join(" / ");
    blocks.push(
      `DOMAIN: This SOP is for the "${domain}" domain.\n` +
      `- Apply standard professional best practices for this type of process.\n` +
      `- Assign role names that are typical and recognisable within this function (e.g. for Sales: Account Executive, Sales Manager, Account Manager; for Finance: Finance Manager, Controller, AP Clerk).\n` +
      `- If the domain implies well-known process steps (e.g. "Client Onboarding" → CRM record creation, welcome email, kickoff call, access provisioning), include them even if not explicitly described.`
    );
  }

  // ── Audience ─────────────────────────────────────────────────────────────
  if (context.audience) {
    blocks.push(
      `AUDIENCE: The intended executor of this SOP is: "${context.audience}".\n` +
      `- If the audience is new or junior (e.g. "new hires", "trainees"), write steps with enough context that someone unfamiliar with the process can follow without additional guidance. Add rationale in parentheses where it aids understanding.\n` +
      `- If the audience is experienced (e.g. "senior team", "managers"), keep steps concise and skip self-evident context.`
    );
  }

  // ── Purpose ──────────────────────────────────────────────────────────────
  if (context.purpose === "compliance" || context.customPurpose?.toLowerCase().includes("compliance")) {
    blocks.push(
      `PURPOSE - COMPLIANCE:\n` +
      `- Every step involving a decision, approval, or handoff MUST include a note about who is accountable and what record must be kept.\n` +
      `- Append "(⚠ regulatory)" to any step that touches regulated data (PII, financial records, legal documents, contracts).\n` +
      `- The "notes" field MUST include: record retention requirements or policy reference, who can authorise exceptions, and any relevant regulation or internal policy if inferable.\n` +
      `- Use formal, precise language throughout - avoid colloquialisms.`
    );
  } else if (context.purpose === "training") {
    blocks.push(
      `PURPOSE - TRAINING:\n` +
      `- After each non-obvious step, add a "(Why: ...)" clause explaining the rationale in plain language.\n` +
      `- The "notes" field MUST include: common mistakes beginners make, how to verify each critical step was done correctly, and what to do if something goes wrong.\n` +
      `- Err on the side of more steps rather than fewer - a new hire should never be left wondering what to do next.`
    );
  } else if (context.purpose === "reference") {
    blocks.push(
      `PURPOSE - REFERENCE:\n` +
      `- Write for speed and scannability - a team member referencing this mid-task should be able to find the right step instantly.\n` +
      `- Keep step text concise: 10–15 words per step where possible. Omit rationale unless absolutely necessary.\n` +
      `- The "notes" field should focus on exceptions and edge cases only - skip general context.`
    );
  } else if (context.purpose === "handoff") {
    blocks.push(
      `PURPOSE - HANDOFF:\n` +
      `- Write for someone taking over ownership cold - include enough context that they can run this process independently without asking questions.\n` +
      `- The "notes" field MUST include: common failure points, known edge cases, who to escalate to, any quirks of the tools or process, and approximate time each step or the full process takes.\n` +
      `- Flag any steps that require access, credentials, or permissions to be set up in advance.`
    );
  } else if (context.customPurpose) {
    blocks.push(`PURPOSE: ${context.customPurpose}\n- Apply this purpose to calibrate tone, depth, and what information to include in step notes.`);
  }

  // ── Tools ─────────────────────────────────────────────────────────────────
  if (context.tools && context.tools.length > 0) {
    const toolList = context.tools.join(", ");
    blocks.push(
      `TOOLS: The following tools are used in this process: ${toolList}.\n` +
      `- Every tool MUST appear verbatim by name in at least one step. Use the exact tool name, not a generic description: "Create a ticket in Jira" not "log the issue"; "Send via Slack" not "notify the team"; "Update the record in Salesforce" not "update the CRM".\n` +
      `- If a tool is listed here but no step naturally references it, add the most likely touch point as an explicit step.\n` +
      `- Do not invent tools that are not in this list.`
    );
  }

  // ── Detail level ──────────────────────────────────────────────────────────
  if (context.detailLevel === "brief") {
    blocks.push(
      `DETAIL LEVEL - BRIEF:\n` +
      `- Generate 3 to 7 high-level milestone steps only.\n` +
      `- Each step should represent a major phase, not a granular action.\n` +
      `- Do not split sub-actions into separate steps.`
    );
  } else if (context.detailLevel === "detailed") {
    blocks.push(
      `DETAIL LEVEL - DETAILED:\n` +
      `- Generate 15 or more granular steps - every discrete action is its own step.\n` +
      `- Split every compound action: "Create the folder and share it" → two steps.\n` +
      `- Include system navigation steps explicitly: "Open Salesforce → navigate to Accounts → click New" counts as up to three steps.\n` +
      `- After every critical action, add a verification step: "Verify [expected outcome]".\n` +
      `- Include conditional steps for common decision points: "If [condition], [action]; otherwise, [alternative]".`
    );
  } else {
    // standard (default)
    blocks.push(
      `DETAIL LEVEL - STANDARD:\n` +
      `- Generate 8 to 15 well-defined steps.\n` +
      `- Each step should represent one clear, actionable task.\n` +
      `- Split compound actions but do not over-atomise navigation details.`
    );
  }

  // ── Focus hint ────────────────────────────────────────────────────────────
  if (context.focusHint) {
    blocks.push(
      `FOCUS: Pay particular attention to: ${context.focusHint}\n` +
      `- This aspect should be reflected clearly in the steps and/or notes.`
    );
  }

  return blocks.length > 0
    ? `\n\n── GENERATION CONSTRAINTS (MANDATORY) ──────────────────────────────────\n${blocks.join("\n\n")}`
    : "";
}

/**
 * @deprecated Use buildContextInstructions() instead.
 * Kept for compatibility with any legacy call sites.
 */
export function buildContextBlock(context: SopGenerationContext | undefined): string {
  return buildContextInstructions(context);
}
