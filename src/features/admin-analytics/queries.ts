import { getAdminClient } from "@/lib/supabase/admin";
import { adminEmails } from "@/lib/require-admin";
import { analyticsWindow, type AnalyticsWindow } from "./epoch";
import {
  MIN_FOR_RATE,
  type DailyPoint,
  type FirstPartyMetrics,
  type FunnelStep,
  type LabelledCount,
  type RangeDays,
} from "./types";

/**
 * First-party metrics, straight from Postgres.
 *
 * This is the half of the panel worth trusting. PostHog only ever sees visitors
 * who accepted the consent banner, so it structurally undercounts; these
 * numbers cover everyone. They are also the ones tied to revenue.
 *
 * Uses the service-role client because these are cross-workspace aggregates
 * that RLS is specifically designed to prevent. Server-only, and the route that
 * calls it checks `isAdmin()` first.
 *
 * Two filters apply to everything below, both aimed at the same problem, which is
 * that a pre-revenue product's tables are mostly full of its founder:
 *
 *  - Windows start at the analytics epoch (see epoch.ts), so the build-and-test
 *    period is not counted.
 *  - Workspaces owned by an admin account are excluded, including from the
 *    "all time" panels. That is a deliberate reading of "all time" as "all time
 *    for real users", since counting our own test workspaces in activation makes
 *    the number describe us rather than customers.
 *
 * Neither filter deletes anything. The rows stay; only these aggregates skip them.
 */

/**
 * Row cap per series. Daily buckets are computed in JS rather than SQL, which
 * keeps this file free of migrations and is comfortably fast at present volume
 * (tens of rows). If a series ever hits this cap the panel says so rather than
 * quietly showing a partial chart. Move the bucketing into a SQL function
 * before that becomes routine.
 */
const ROW_CAP = 5000;

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Every day in the window, so gaps render as zero instead of disappearing.
 *
 * Built from the window's effective length rather than the selected range, so a
 * chart drawn shortly after a reset shows the days that exist instead of padding
 * the front with zeroes that would read as a collapse in traffic.
 */
function emptySeries(period: AnalyticsWindow): Map<string, DailyPoint> {
  const out = new Map<string, DailyPoint>();
  const today = new Date();
  for (let i = period.effectiveDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    const day = isoDay(d);
    if (day < period.sinceDay) continue;
    out.set(day, { day, signups: 0, sops: 0, anonGenerations: 0 });
  }
  return out;
}

/**
 * Workspaces owned by an admin account.
 *
 * These are the founder's own: created while building and testing the product,
 * indistinguishable in the tables from a customer's, and at present volume a
 * large fraction of every count on the page. Excluding them is what makes
 * "activation" mean something about other people.
 *
 * Matched through `auth.users` rather than a column on `workspaces`, because
 * there is no "internal" flag to set and adding one would need a migration plus
 * backfill to say something the admin list already knows.
 *
 * Returns an empty array on any failure, which means nothing is excluded and the
 * numbers are merely noisy. The alternative, failing the whole page because a
 * user lookup broke, would be worse.
 */
interface AdminIdentity {
  /** Auth user ids for the admin accounts. */
  userIds: string[];
  /** Workspaces those accounts own. */
  workspaceIds: string[];
}

const NO_ADMINS: AdminIdentity = { userIds: [], workspaceIds: [] };

async function adminIdentity(
  db: ReturnType<typeof getAdminClient>
): Promise<AdminIdentity> {
  try {
    const emails = new Set(adminEmails());
    // One page is enough by a wide margin at this scale, and a missed admin
    // costs a slightly noisier metric rather than a wrong access decision.
    const { data, error } = await db.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (error) return NO_ADMINS;

    const userIds = (data?.users ?? [])
      .filter((u) => u.email && emails.has(u.email.toLowerCase()))
      .map((u) => u.id);
    if (userIds.length === 0) return NO_ADMINS;

    const { data: owned } = await db
      .from("workspaces")
      .select("id")
      .in("owner_id", userIds);

    return { userIds, workspaceIds: (owned ?? []).map((w) => w.id) };
  } catch {
    return NO_ADMINS;
  }
}

function tally(rows: readonly { value: string | null }[]): LabelledCount[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = r.value ?? "unknown";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/** Rate of `count` against `previous`, or null when `previous` is too small. */
function rateOf(count: number, previous: number): number | null {
  if (previous < MIN_FOR_RATE) return null;
  return Math.round((count / previous) * 1000) / 10;
}

export async function getFirstPartyMetrics(
  rangeDays: RangeDays
): Promise<FirstPartyMetrics> {
  const db = getAdminClient();

  // Windowed at the analytics epoch, so the pre-launch period spent testing is
  // not counted. See epoch.ts for why this is a floor rather than a deletion.
  const period = analyticsWindow(rangeDays);
  const sinceIso = period.sinceIso;

  const admins = await adminIdentity(db);
  const excludedIds = admins.workspaceIds;
  const adminUserIds = new Set(admins.userIds);

  /**
   * PostgREST list for `not.in`. Always non-empty: `not in ()` is a syntax
   * error, so with no admin workspaces the list holds the nil UUID, which
   * matches nothing. That keeps the filter unconditional and every query below
   * identical in shape, rather than each one branching on whether to apply it.
   */
  const excludeList = `(${(excludedIds.length > 0
    ? excludedIds
    : ["00000000-0000-0000-0000-000000000000"]
  ).join(",")})`;

  const [anon, workspaces, sops, views, members, recordings] = await Promise.all([
    // No workspace to exclude by: an anonymous /try generation has no account
    // behind it, so founder drafts made on /try are indistinguishable from a
    // visitor's. The epoch floor is what handles those, and the per-device flag
    // stops the matching events being recorded going forward.
    db
      .from("anonymous_sops")
      .select("created_at, claimed_at, claimed_by, input_type")
      .gte("created_at", sinceIso)
      .limit(ROW_CAP),
    db
      .from("workspaces")
      .select("created_at, plan, trial_ends_at, lemonsqueezy_subscription_id")
      .gte("created_at", sinceIso)
      .not("id", "in", excludeList)
      .limit(ROW_CAP),
    db
      .from("sops")
      .select("created_at, input_type")
      .gte("created_at", sinceIso)
      .not("workspace_id", "in", excludeList)
      .limit(ROW_CAP),
    db
      .from("sop_views")
      .select("viewed_at", { count: "exact", head: true })
      .gte("viewed_at", sinceIso)
      .not("workspace_id", "in", excludeList),
    db
      .from("workspace_members")
      .select("joined_at", { count: "exact", head: true })
      .gte("joined_at", sinceIso)
      .not("workspace_id", "in", excludeList),
    db
      .from("recording_sessions")
      .select("created_at, imported_at")
      .gte("created_at", sinceIso)
      .not("workspace_id", "in", excludeList)
      .limit(ROW_CAP),
  ]);

  const anonRows = anon.data ?? [];
  const workspaceRows = workspaces.data ?? [];
  const sopRows = sops.data ?? [];
  const recordingRows = recordings.data ?? [];

  const truncated =
    anonRows.length >= ROW_CAP ||
    workspaceRows.length >= ROW_CAP ||
    sopRows.length >= ROW_CAP ||
    recordingRows.length >= ROW_CAP;

  // ── Daily series ────────────────────────────────────────────────────
  const series = emptySeries(period);
  const bump = (iso: string | null, key: keyof Omit<DailyPoint, "day">): void => {
    if (!iso) return;
    const point = series.get(iso.slice(0, 10));
    if (point) point[key] += 1;
  };
  for (const r of workspaceRows) bump(r.created_at, "signups");
  for (const r of sopRows) bump(r.created_at, "sops");
  for (const r of anonRows) bump(r.created_at, "anonGenerations");

  // ── Funnel ──────────────────────────────────────────────────────────
  // Ordered as the visitor actually moves: an anonymous generation on /try,
  // claiming it (which requires signing up), then trial, then paid.
  const generated = anonRows.length;
  /**
   * Claims made by an admin account do not count.
   *
   * "Workspaces created" already excludes admin-owned workspaces, so counting
   * every claim here made the two rows contradict each other: the funnel could
   * report drafts claimed while showing zero workspaces created, which reads as
   * a broken signup flow when it was only us testing. `claimed_by` holds the
   * auth user id that claimed the draft, which is exactly the account whose
   * workspace the row below is filtering out.
   *
   * Note the remaining asymmetry, which is a cohort effect rather than a bug:
   * a row is counted in the window its draft was *created* in, so a draft made
   * near the end of one window and claimed in the next is counted here while
   * its workspace is counted in the later window.
   */
  const claimed = anonRows.filter(
    (r) => r.claimed_at !== null && !(r.claimed_by && adminUserIds.has(r.claimed_by))
  ).length;
  const signups = workspaceRows.length;
  const trials = workspaceRows.filter((r) => r.trial_ends_at !== null).length;
  const paid = workspaceRows.filter(
    (r) => r.lemonsqueezy_subscription_id !== null
  ).length;
  // Distinct from `paid` on purpose. Promo codes grant Pro without creating a
  // Lemon Squeezy subscription, so counting only subscriptions understates how
  // many workspaces are actually on Pro, while counting only the plan column
  // overstates revenue. Both numbers are shown rather than picking one.
  const onPro = workspaceRows.filter((r) => r.plan !== "free").length;

  const funnel: FunnelStep[] = [
    {
      label: "Generated on /try",
      count: generated,
      rate: null,
      hint: "Anonymous SOPs created with no account",
    },
    {
      label: "Claimed (signed up to keep it)",
      count: claimed,
      rate: rateOf(claimed, generated),
      hint: "Kept the draft, which requires creating an account. Claims by an admin account are excluded, so this cannot exceed the row below on our own testing",
    },
    {
      label: "Workspaces created",
      count: signups,
      rate: null,
      hint: "All new workspaces in range, including signups that skipped /try",
    },
    {
      label: "Trial started",
      count: trials,
      rate: rateOf(trials, signups),
      hint: "Workspaces with a trial end date set",
    },
    {
      label: "On Pro plan",
      count: onPro,
      rate: rateOf(onPro, signups),
      hint: "Plan is not free, including Pro granted by promo code",
    },
    {
      label: "Paying (subscription)",
      count: paid,
      rate: rateOf(paid, signups),
      hint: "Has a Lemon Squeezy subscription, so this is the revenue number",
    },
  ];

  // ── Input mix ───────────────────────────────────────────────────────
  // Worth watching against the assumed priority order (screen recording,
  // describe, document, meeting, manual): this is what people actually pick.
  const inputMix = tally(sopRows.map((r) => ({ value: r.input_type })));
  const anonInputMix = tally(anonRows.map((r) => ({ value: r.input_type })));

  const importedRecordings = recordingRows.filter(
    (r) => r.imported_at !== null
  ).length;

  const engagement: LabelledCount[] = [
    { label: "SOP views", count: views.count ?? 0 },
    { label: "Members joined", count: members.count ?? 0 },
    { label: "Screen recordings started", count: recordingRows.length },
    { label: "Recordings imported", count: importedRecordings },
  ];

  // ── Plan mix ────────────────────────────────────────────────────────
  const planMix = tally(
    workspaceRows.map((r) => ({ value: r.plan as string | null }))
  );

  // ── Activation, feature adoption, sharing ───────────────────────────
  // These are all-time rather than windowed: "has this workspace ever created
  // an SOP" is not a question about the last 30 days, and windowing it would
  // make a healthy old workspace look inactive.
  const [
    allWorkspaces,
    sopsPerWorkspace,
    webhooks,
    apiKeys,
    translations,
    folders,
    tags,
    grants,
    clientTokens,
    acks,
    versions,
    teams,
    guests,
    shareTokens,
  ] = await Promise.all([
    db
      .from("workspaces")
      .select("id", { count: "exact", head: true })
      .not("id", "in", excludeList),
    db
      .from("sops")
      .select("workspace_id")
      .not("workspace_id", "in", excludeList)
      .limit(ROW_CAP),
    db
      .from("webhooks")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("api_keys")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("sop_translations")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("folders")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("tags")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    // The one table with no workspace column: sop_grants is keyed on sop_id and
    // user_id only. Filtering it would mean fetching every admin-owned SOP id
    // first, which is a second round trip for a single number on a minor panel.
    // Left as a total, so it can read slightly high after a reset.
    db.from("sop_grants").select("id", { count: "exact", head: true }),
    db
      .from("client_access_tokens")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("sop_acknowledgements")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("sop_versions")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("teams")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("guest_members")
      .select("id", { count: "exact", head: true })
      .not("workspace_id", "in", excludeList),
    db
      .from("sops")
      .select("share_token")
      .not("share_token", "is", null)
      .not("workspace_id", "in", excludeList)
      .limit(ROW_CAP),
  ]);

  const perWorkspace = new Map<string, number>();
  for (const r of sopsPerWorkspace.data ?? []) {
    const id = r.workspace_id;
    if (id) perWorkspace.set(id, (perWorkspace.get(id) ?? 0) + 1);
  }
  const totalWorkspaces = allWorkspaces.count ?? 0;
  const withAtLeastOne = perWorkspace.size;
  const withThreePlus = Array.from(perWorkspace.values()).filter(
    (n) => n >= 3
  ).length;

  const activation: FunnelStep[] = [
    {
      label: "Workspaces (all time)",
      count: totalWorkspaces,
      rate: null,
      hint: "Every workspace ever created, excluding admin-owned ones",
    },
    {
      label: "Created at least 1 SOP",
      count: withAtLeastOne,
      rate: rateOf(withAtLeastOne, totalWorkspaces),
      hint: "Reached first value. A workspace with none has had none.",
    },
    {
      label: "Created 3 or more",
      count: withThreePlus,
      rate: rateOf(withThreePlus, totalWorkspaces),
      hint: "Repeat use, which is where the habit forms",
    },
  ];

  const featureAdoption: LabelledCount[] = [
    { label: "SOP versions", count: versions.count ?? 0 },
    { label: "Folders", count: folders.count ?? 0 },
    { label: "Tags", count: tags.count ?? 0 },
    { label: "Translations", count: translations.count ?? 0 },
    { label: "Teams", count: teams.count ?? 0 },
    { label: "Webhooks", count: webhooks.count ?? 0 },
    { label: "API keys", count: apiKeys.count ?? 0 },
  ];

  const sharing: LabelledCount[] = [
    { label: "Public share links", count: (shareTokens.data ?? []).length },
    { label: "Client portal tokens", count: clientTokens.count ?? 0 },
    { label: "Direct SOP grants", count: grants.count ?? 0 },
    { label: "Guest members", count: guests.count ?? 0 },
    { label: "Acknowledgements", count: acks.count ?? 0 },
  ];

  return {
    rangeDays,
    funnel,
    daily: Array.from(series.values()),
    inputMix,
    anonInputMix,
    engagement,
    planMix,
    activation,
    featureAdoption,
    sharing,
    truncated,
    excludedAdminWorkspaces: excludedIds.length,
    since: period.sinceDay,
    clampedToEpoch: period.clampedToEpoch,
    startsInFuture: period.startsInFuture,
    effectiveDays: period.effectiveDays,
  };
}
