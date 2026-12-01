import { TEMPLATES } from "@/lib/templates-data";
import type { SopTemplate } from "@/lib/templates-data";
import { ROLE_META } from "./roles-meta";
import type { OnboardingRole, ProcessSuggestion } from "./roles-meta";

/**
 * Which processes each function gets offered on step 2.
 *
 * Server-side only: this reads the whole template library. Client components
 * import `roles-meta.ts` instead.
 *
 * Suggestions come from `templates-data.ts` deliberately rather than a list
 * written for onboarding. Those 20 procedures were each written to stand on
 * their own as complete, so the titles describe processes that genuinely
 * exist in a business. A separate onboarding-only list would be one more
 * thing to keep in sync, and would quietly rot into placeholder text.
 */

export * from "./roles-meta";

/** Best first. Each slug must resolve to a real template; `roles.test.ts`
 *  fails the build if one stops doing so. */
const SUGGESTIONS_BY_ROLE: Record<OnboardingRole, ReadonlyArray<string>> = {
  operations: [
    "new-client-onboarding",
    "incident-response-and-post-mortem",
    "supplier-onboarding-approval",
    "corrective-action-capa",
    "internal-audit-procedure",
  ],
  people: [
    "employee-onboarding-first-week",
    "employee-offboarding-access-removal",
    "recruitment-and-hiring",
    "it-account-provisioning",
    "expense-claim-approval",
  ],
  finance: [
    "month-end-close",
    "invoice-approval-and-payment",
    "expense-claim-approval",
    "purchase-order-approval",
    "supplier-onboarding-approval",
  ],
  support: [
    "support-ticket-escalation",
    "new-client-onboarding",
    "incident-response-and-post-mortem",
    "corrective-action-capa",
    "employee-onboarding-first-week",
  ],
  it: [
    "it-account-provisioning",
    "employee-offboarding-access-removal",
    "backup-and-restore-verification",
    "incident-response-and-post-mortem",
    "support-ticket-escalation",
  ],
  client_work: [
    "new-client-onboarding",
    "invoice-approval-and-payment",
    "support-ticket-escalation",
    "recruitment-and-hiring",
    "internal-audit-procedure",
  ],
  // "Something else" and anyone who skipped step 1 get the universal list.
  other: [],
};

/**
 * Backfill for "Something else", for a skipped step 1, and for any role whose
 * own list came up short.
 *
 * These five are the most universal of the 20: every business hires, fires,
 * pays invoices, takes on customers, and has something break.
 */
const UNIVERSAL: ReadonlyArray<string> = [
  "employee-onboarding-first-week",
  "new-client-onboarding",
  "employee-offboarding-access-removal",
  "invoice-approval-and-payment",
  "incident-response-and-post-mortem",
];

/** Exposed so the page can build the per-role map it hands the client. */
export const ROLE_OPTIONS = ROLE_META;

/** Exposed for the drift test only, which checks every hand-written slug
 *  still resolves. Not part of the runtime surface. */
export const SUGGESTION_SLUGS_FOR_TEST = SUGGESTIONS_BY_ROLE;

/**
 * The five processes offered on step 2.
 *
 * A slug that no longer resolves is skipped rather than rendered as a broken
 * card, and the universal list backfills to keep the count at five. Templates
 * get renamed and deleted; that must degrade to a slightly less tailored
 * screen, never to an empty one.
 */
export function suggestionsForRole(role: OnboardingRole | null): ProcessSuggestion[] {
  const bySlug = new Map<string, SopTemplate>(TEMPLATES.map((t) => [t.slug, t]));
  const ordered = [...(role ? SUGGESTIONS_BY_ROLE[role] : []), ...UNIVERSAL];

  const seen = new Set<string>();
  const out: ProcessSuggestion[] = [];

  for (const slug of ordered) {
    if (out.length >= 5) break;
    if (seen.has(slug)) continue;
    seen.add(slug);

    const template = bySlug.get(slug);
    if (!template) continue;

    out.push({ id: template.slug, title: template.title, trigger: template.trigger });
  }

  return out;
}
