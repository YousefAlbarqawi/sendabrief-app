import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/resend";
import { onboardingStallEmail } from "@/emails/onboarding-stall";
import { firstSopLiveEmail } from "@/emails/first-sop-live";
import { secondSopEmail } from "@/emails/second-sop";
import { reviewDueEmail } from "@/emails/review-due";
import { parseRole, suggestionsForRole } from "@/features/onboarding/roles";

/**
 * Daily lifecycle email run.
 *
 * Runs the three delayed onboarding emails and the weekly overdue-review
 * digest. The digest used to be owner-triggered only, because this project had
 * no scheduler at all; now that one exists, an overdue SOP chases its verifier
 * without anyone remembering to make it happen.
 *
 * Three properties this route has to have, in order of how badly each one
 * fails if missed:
 *
 *  1. **Idempotent.** A cron that fires twice must not email twice. Every
 *     send inserts into `lifecycle_emails` first and only sends if the insert
 *     wins the unique constraint, so a duplicate run conflicts instead of
 *     delivering. A crash between insert and send loses an email, which is
 *     the right way round to fail.
 *  2. **Authenticated.** It is a public URL that sends mail. Without the
 *     secret, anyone who guesses the path can trigger a run.
 *  3. **Bounded.** A batch limit, so a backlog cannot turn one invocation
 *     into thousands of sends and a serverless timeout halfway through.
 */

export const dynamic = "force-dynamic";
/** Vercel's hobby/pro function ceiling varies; keep the batch well inside it. */
export const maxDuration = 60;

/** Per email type, per run. A backlog drains over several days rather than
 *  timing out mid-way and leaving an unknown number sent. */
const BATCH = 50;

/** Cap on SOPs listed inside one review digest, so the email stays readable. */
const MAX_SOPS_PER_DIGEST = 20;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";

/** Constant-time compare, so the secret cannot be recovered by timing. */
function secretMatches(provided: string | null): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || !provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

interface Sent {
  stall: number;
  firstSop: number;
  secondSop: number;
  reviewDigest: number;
  skipped: number;
}

export async function GET(request: Request): Promise<NextResponse> {
  // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
  const header = request.headers.get("authorization");
  const provided = header?.startsWith("Bearer ") ? header.slice(7) : null;

  /**
   * `?dry=1` runs every query and grouping but sends nothing and claims
   * nothing, returning what *would* have gone out. This route's whole job is
   * to send mail on a timer, which makes it the one thing you cannot safely
   * test by running it. Still behind the same secret: the recipient list is
   * not public information.
   */
  const dryRun = new URL(request.url).searchParams.get("dry") === "1";

  if (!secretMatches(provided)) {
    // No detail. A 401 that explains itself tells a prober what to fix.
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.RESEND_API_KEY && !dryRun) {
    return NextResponse.json({ error: "Email not configured" }, { status: 503 });
  }

  const admin = getAdminClient();
  const sent: Sent = { stall: 0, firstSop: 0, secondSop: 0, reviewDigest: 0, skipped: 0 };

  /** Populated only on a dry run: everything that would have been delivered. */
  const wouldSend: Array<{ to: string; subject: string; kind: string; htmlBytes: number }> = [];

  /**
   * The single send path. Every email in this route goes through here so that
   * `dryRun` cannot be honoured in one branch and forgotten in another: the
   * first version of the dry run guarded only the digest, which would have
   * quietly delivered real onboarding mail on a test invocation.
   */
  async function deliver(kind: string, to: string, subject: string, html: string): Promise<void> {
    if (dryRun) {
      wouldSend.push({ to, subject, kind, htmlBytes: html.length });
      return;
    }
    await sendEmail({ to, subject, html });
  }

  /**
   * Claims the right to send. Returns false when this user already has this
   * email, which is what makes a repeated run a no-op.
   */
  async function claim(userId: string, key: string): Promise<boolean> {
    // A dry run must not consume the claim, or the real send that follows it
    // would find the key already taken and silently skip.
    if (dryRun) return true;
    const { error } = await admin.from("lifecycle_emails").insert({ user_id: userId, email_key: key });
    if (error) {
      // A unique violation is the normal, expected path on a repeat run.
      sent.skipped += 1;
      return false;
    }
    return true;
  }

  /** Owner email and name, resolved through the admin auth API. */
  async function ownerOf(ownerId: string): Promise<{ email: string; name: string | null } | null> {
    const { data, error } = await admin.auth.admin.getUserById(ownerId);
    if (error || !data.user?.email) return null;
    const meta = data.user.user_metadata as { full_name?: unknown } | undefined;
    return {
      email: data.user.email,
      name: typeof meta?.full_name === "string" ? meta.full_name : null,
    };
  }

  const now = Date.now();
  const dayAgo = new Date(now - 24 * 3_600_000).toISOString();
  const threeDaysAgo = new Date(now - 72 * 3_600_000).toISOString();
  const sevenDaysAgo = new Date(now - 7 * 24 * 3_600_000).toISOString();
  const fourteenDaysAgo = new Date(now - 14 * 24 * 3_600_000).toISOString();

  // ── 1. Stall nudge ────────────────────────────────────────────────────────
  // Signed up over a day ago, still nothing written. The lower bound stops a
  // first run from mailing every historical account that never activated:
  // someone who signed up two months ago and left does not want a nudge about
  // it today, and sending one would be the product pretending it just noticed.
  {
    const { data: stalled } = await admin
      .from("workspaces")
      .select("id, owner_id, onboarding_process, created_at")
      .eq("total_sops_created", 0)
      .lt("created_at", dayAgo)
      .gt("created_at", threeDaysAgo)
      .limit(BATCH);

    for (const ws of stalled ?? []) {
      if (!(await claim(ws.owner_id, "onboarding_stall"))) continue;
      const owner = await ownerOf(ws.owner_id);
      if (!owner) continue;

      await deliver(
        "onboarding_stall",
        owner.email,
        ws.onboarding_process
          ? `Still worth writing down: ${ws.onboarding_process}`
          : "Your first SOP takes about a minute",
        onboardingStallEmail({
          email: owner.email,
          name: owner.name,
          processLabel: ws.onboarding_process,
        })
      );
      sent.stall += 1;
    }
  }

  // ── 2. First SOP live ─────────────────────────────────────────────────────
  // Exactly one SOP, written in the last day. Queued rather than sent inline
  // at save time so the send path stays out of the user's request, and so a
  // failed send cannot surface as a failed save.
  {
    const { data: activated } = await admin
      .from("workspaces")
      .select("id, owner_id")
      .eq("total_sops_created", 1)
      .limit(BATCH);

    for (const ws of activated ?? []) {
      const { data: sops } = await admin
        .from("sops")
        .select("id, title, created_at")
        .eq("workspace_id", ws.id)
        .order("created_at", { ascending: true })
        .limit(1);

      const sop = sops?.[0];
      // Only the fresh ones. An old single-SOP workspace is not newly activated.
      if (!sop || sop.created_at < dayAgo) continue;

      if (!(await claim(ws.owner_id, "first_sop_live"))) continue;
      const owner = await ownerOf(ws.owner_id);
      if (!owner) continue;

      await deliver(
        "first_sop_live",
        owner.email,
        `${sop.title} is written`,
        firstSopLiveEmail({
          email: owner.email,
          name: owner.name,
          sopTitle: sop.title,
          sopId: sop.id,
        })
      );
      sent.firstSop += 1;
    }
  }

  // ── 3. Second-value push ──────────────────────────────────────────────────
  // A week in, still exactly one SOP. The habit has not formed.
  {
    const { data: single } = await admin
      .from("workspaces")
      .select("id, owner_id, onboarding_role, created_at")
      .eq("total_sops_created", 1)
      .lt("created_at", sevenDaysAgo)
      .gt("created_at", fourteenDaysAgo)
      .limit(BATCH);

    for (const ws of single ?? []) {
      if (!(await claim(ws.owner_id, "second_sop"))) continue;
      const owner = await ownerOf(ws.owner_id);
      if (!owner) continue;

      // A suggestion from their own function, so the example is theirs rather
      // than a generic one that reads as a mail merge.
      const suggestion = suggestionsForRole(parseRole(ws.onboarding_role))[0]?.title ?? null;

      await deliver(
        "second_sop",
        owner.email,
        "What do people keep asking you?",
        secondSopEmail({ email: owner.email, name: owner.name, suggestion })
      );
      sent.secondSop += 1;
    }
  }

  // ── 4. Overdue review digest ──────────────────────────────────────────────
  // The product's central promise is that a SOP stops being trusted on a
  // schedule rather than silently, but until this existed the reminder only
  // went out when an owner remembered to press a button, which inverts the
  // whole point: the owner who forgets the library exists is exactly the owner
  // whose library is rotting. `notifyReviewVerifiers` stays as the manual
  // "send it now" path; this is the automatic one.
  //
  // Weekly, not daily. The claim key buckets by the Monday of the current
  // week, so a verifier gets at most one digest every seven days no matter how
  // many times the cron runs or how long a SOP stays overdue. Daily mail about
  // the same unchanged list is how a reminder becomes a filter rule.
  {
    const weekStart = new Date(now);
    weekStart.setUTCHours(0, 0, 0, 0);
    // getUTCDay(): 0 = Sunday. Shift so Monday is the start of the bucket.
    weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
    const weekKey = `review_due:${weekStart.toISOString().slice(0, 10)}`;

    // Every plan, not just Pro. Review cycles moved to the Free tier because
    // this digest is the only thing that brings a dormant free user back, and
    // gating it meant the users most likely to drift away were the ones never
    // contacted. A SOP only reaches this query if someone deliberately set a
    // cadence and a verifier on it, so there is no unsolicited mail here.
    {
      const { data: overdue } = await admin
        .from("sops")
        .select("id, title, assigned_verifier_id")
        .not("review_due_at", "is", null)
        .not("assigned_verifier_id", "is", null)
        .lte("review_due_at", new Date(now).toISOString())
        .limit(BATCH * 10);

      const byVerifier = new Map<string, Array<{ title: string; url: string }>>();
      for (const sop of overdue ?? []) {
        const verifierId = sop.assigned_verifier_id as string;
        const list = byVerifier.get(verifierId) ?? [];
        list.push({ title: sop.title, url: `${SITE_URL}/dashboard/sops/${sop.id}` });
        byVerifier.set(verifierId, list);
      }

      for (const [verifierId, sops] of Array.from(byVerifier.entries()).slice(0, BATCH)) {
        if (!(await claim(verifierId, weekKey))) continue;
        const verifier = await ownerOf(verifierId);
        if (!verifier) continue;

        const subject = `${sops.length} SOP${sops.length === 1 ? "" : "s"} due for your review on Sendabrief`;
        // Rendered even on a dry run, so a template that throws is caught here
        // rather than at 09:00 on a Monday.
        const html = reviewDueEmail({
          // A digest longer than this is a to-do list, not an email.
          sops: sops.slice(0, MAX_SOPS_PER_DIGEST),
          libraryUrl: `${SITE_URL}/dashboard/sops`,
        });

        await deliver("review_due", verifier.email, subject, html);
        sent.reviewDigest += 1;
      }
    }
  }

  return NextResponse.json(dryRun ? { ok: true, dryRun: true, sent, wouldSend } : { ok: true, sent });
}
