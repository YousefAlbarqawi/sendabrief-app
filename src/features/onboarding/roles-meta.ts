/**
 * The client-safe half of the role model.
 *
 * Split from `roles.ts` for one concrete reason: `roles.ts` reads the whole
 * template library to build suggestions, and a client component importing it
 * would ship 20 complete procedures to the browser in order to render seven
 * button labels. Everything a client component needs lives here, and nothing
 * here imports template data.
 *
 * Keeping the ids and labels in one place also means the button label, the
 * stored value, and the analytics value cannot drift apart.
 */

/** Stable identifiers. Persisted to `workspaces.onboarding_role` and sent to
 *  analytics, so these strings must not be reworded casually. */
export type OnboardingRole =
  | "operations"
  | "people"
  | "finance"
  | "support"
  | "it"
  | "client_work"
  | "other";

export interface RoleMeta {
  readonly id: OnboardingRole;
  /** Shown on the button. Second person, plain, no jargon. */
  readonly label: string;
  /** The department string handed to Claude at generation time, where
   *  `buildContextInstructions` turns it into a mandatory prompt modifier
   *  that decides the role names in the generated steps. Empty means absent. */
  readonly department: string;
}

export const ROLE_META: ReadonlyArray<RoleMeta> = [
  { id: "operations", label: "Operations", department: "Operations" },
  { id: "people", label: "People and HR", department: "People and HR" },
  { id: "finance", label: "Finance", department: "Finance" },
  { id: "support", label: "Customer support", department: "Customer Support" },
  { id: "it", label: "IT", department: "IT" },
  { id: "client_work", label: "Client work", department: "Client Services" },
  { id: "other", label: "Something else", department: "" },
];

const BY_ID = new Map(ROLE_META.map((r) => [r.id, r]));

/** Narrows an arbitrary stored string back to a known role. Anything
 *  unrecognised is treated as no answer rather than trusted. */
export function parseRole(value: string | null | undefined): OnboardingRole | null {
  if (!value) return null;
  return BY_ID.has(value as OnboardingRole) ? (value as OnboardingRole) : null;
}

/** Empty string reads as absent, so "Something else" adds no prompt block
 *  rather than an empty one. */
export function departmentForRole(role: OnboardingRole | null): string | undefined {
  if (!role) return undefined;
  return BY_ID.get(role)?.department || undefined;
}

export interface ProcessSuggestion {
  readonly id: string;
  readonly title: string;
  /** When this procedure runs, taken from the template's own trigger. */
  readonly trigger: string;
}

/**
 * The prompt sent to the generator when someone taps a suggestion.
 *
 * Deliberately a plain-language instruction rather than the template's own
 * body: the point is a SOP for *their* business, using the template only as
 * the subject. Pasting the template content in would return a copy of a
 * generic procedure, which is exactly the "will this produce something
 * usable, or is it boilerplate" objection.
 *
 * Lives here, not in `roles.ts`, so the client and the server build the same
 * sentence from one function instead of two that drift.
 */
export function promptForSuggestion(suggestion: ProcessSuggestion): string {
  return `Write a standard operating procedure for: ${suggestion.title}. It runs when: ${suggestion.trigger}`;
}
