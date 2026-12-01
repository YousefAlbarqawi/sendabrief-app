import type { Post } from "./types";
import { keyPersonLeaving } from "./key-person-leaving";
import { howToWriteAnSop } from "./how-to-write-an-sop";
import { onboardingHiringWave } from "./onboarding-hiring-wave";
import { auditAndFundingReadiness } from "./audit-and-funding-readiness";
import { customerIncidentDocumentation } from "./customer-incident-documentation";
import { COMPARISON_ANSWERS } from "./answers/comparisons";
import { DEFINITION_ANSWERS } from "./answers/definitions";

export type { Post, Block, PostKind } from "./types";

/**
 * Published posts, newest intent-first rather than strictly by date since they
 * all launched together.
 *
 * Deliberately a small set. The previous blog was retired in ba176e4 partly for
 * being thin, so the bar here is that each post has to be worth reading by
 * someone who never buys anything. Prefer improving these over adding more.
 *
 * Four of the five map onto documented buying triggers from
 * `.agents/product-marketing.md` (a key person leaving, a hiring wave,
 * investor or audit pressure, a process failure that reached a customer).
 * `howToWriteAnSop` is the definitional pillar, included only because it can
 * beat the page-one norm: most such articles hand over a template and never
 * address decision branching.
 */
export const POSTS: ReadonlyArray<Post> = [
  keyPersonLeaving,
  onboardingHiringWave,
  howToWriteAnSop,
  auditAndFundingReadiness,
  customerIncidentDocumentation,
  // Short answer pages, each targeting one both-engine validated query. See
  // competitor-profiles/keywords/FINDINGS.md for the evidence per slug.
  ...COMPARISON_ANSWERS,
  ...DEFINITION_ANSWERS,
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}
