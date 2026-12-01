import type { ReviewCadence } from "@/types/supabase";

/** Days until the next review is due, per cadence. `none` never comes due. */
const CADENCE_DAYS: Record<Exclude<ReviewCadence, "none">, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 90,
  yearly: 365,
};

export const CADENCE_LABELS: Record<ReviewCadence, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
  none: "No scheduled review",
};

export const CADENCE_OPTIONS: ReviewCadence[] = ["none", "weekly", "monthly", "quarterly", "yearly"];

/** Computes the next `review_due_at` from a base timestamp and cadence, or `null` for `none`. */
export function computeReviewDueAt(fromIso: string, cadence: ReviewCadence): string | null {
  if (cadence === "none") return null;
  const days = CADENCE_DAYS[cadence];
  return new Date(new Date(fromIso).getTime() + days * 86_400_000).toISOString();
}

export function isReviewOverdue(reviewDueAt: string | null): boolean {
  if (!reviewDueAt) return false;
  return new Date(reviewDueAt).getTime() <= Date.now();
}
