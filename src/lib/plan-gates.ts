import type { PlanTier } from "@/types/supabase";

// ── Plan limits config ────────────────────────────────────────────────────────

export interface PlanLimits {
  maxSops: number | "unlimited";
  maxMembers: number | "unlimited";
  shareLinks: boolean;
  versionHistory: boolean;
  conflictDetection: boolean;
  sopAnalytics: boolean;
  clientWorkspaceSharing: boolean;
  apiAccess: boolean;
  translations: boolean;
  teams: boolean;
  sopGrants: boolean;
  guestTasks: boolean;
  tagsAndFolders: boolean;
  reviewCycles: boolean;
  webhooks: boolean;
  exportDocs: boolean;
  embeds: boolean;
  draftApproval: boolean;
  whiteLabelBranding: boolean;
  /** Linking one SOP to another from inside its rich text (branching). */
  sopLinks: boolean;
}

const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  free: {
    maxSops: 5,
    maxMembers: 1,
    shareLinks: true,
    versionHistory: false,
    conflictDetection: false,
    sopAnalytics: false,
    clientWorkspaceSharing: false,
    apiAccess: false,
    translations: false,
    teams: false,
    sopGrants: false,
    guestTasks: false,
    tagsAndFolders: false,
    // Free on purpose. Review cycles are the mechanism behind the product's
    // central claim (a library that does not quietly go out of date), and a
    // claim a free user cannot experience is one they have to take on faith at
    // the exact moment they are deciding. It also costs almost nothing to give
    // away here: Free is one member and five SOPs, so the verifier can only
    // ever be the user themselves and there is no team behaviour being handed
    // over. It is also the only mechanism that brings a dormant free user back
    // into the product, which makes it a conversion tool rather than a paid
    // feature. Pro's differentiation is unlimited SOPs and members, approval,
    // teams, analytics, and the rest of this list.
    reviewCycles: true,
    webhooks: false,
    exportDocs: true,
    embeds: false,
    draftApproval: false,
    whiteLabelBranding: false,
    sopLinks: false,
  },
  pro: {
    maxSops: "unlimited",
    maxMembers: "unlimited",
    shareLinks: true,
    versionHistory: true,
    conflictDetection: true,
    sopAnalytics: true,
    clientWorkspaceSharing: true,
    apiAccess: true,
    translations: true,
    teams: true,
    sopGrants: true,
    guestTasks: true,
    tagsAndFolders: true,
    reviewCycles: true,
    webhooks: true,
    exportDocs: true,
    embeds: true,
    draftApproval: true,
    whiteLabelBranding: true,
    sopLinks: true,
  },
};

export function getPlanLimits(plan: PlanTier): PlanLimits {
  return PLAN_LIMITS[plan];
}

// ── Upgrade gate error ────────────────────────────────────────────────────────

export interface UpgradeRequiredError {
  error: "upgrade_required";
  requiredPlan: PlanTier;
  feature: keyof PlanLimits;
}

export function upgradeRequired(
  feature: keyof PlanLimits,
  requiredPlan: PlanTier
): UpgradeRequiredError {
  return { error: "upgrade_required", requiredPlan, feature };
}

// ── Human-readable feature labels ────────────────────────────────────────────

export const FEATURE_LABELS: Record<keyof PlanLimits, string> = {
  maxSops: "Unlimited SOPs",
  maxMembers: "Unlimited team members",
  shareLinks: "Share links",
  versionHistory: "Version history",
  conflictDetection: "Conflict detection",
  sopAnalytics: "SOP analytics",
  clientWorkspaceSharing: "Client portal sharing",
  apiAccess: "API access",
  translations: "SOP translation",
  teams: "Teams & roles",
  sopGrants: "Per-SOP access grants",
  guestTasks: "Guest task assignments",
  tagsAndFolders: "Tags & folders",
  reviewCycles: "Scheduled review cycles",
  webhooks: "Webhooks",
  exportDocs: "PDF & Word export",
  embeds: "Embeddable SOPs",
  draftApproval: "Draft approval workflow",
  whiteLabelBranding: "White-label branding",
  sopLinks: "Links between SOPs",
};

export const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  pro: "Sendabrief Pro",
};
