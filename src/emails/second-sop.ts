import { emailBase, emailButton } from "./base";
import { displayName } from "@/lib/display-name";

/**
 * Day 7, to someone with exactly one SOP.
 *
 * One SOP is a document. Two is the beginning of a library, and it is the
 * point where the habit either forms or does not, which is why this is the
 * second-value push rather than an upgrade email.
 *
 * The angle is the question they are already answering repeatedly. "What do
 * people keep asking you" is a better prompt than "document your processes",
 * because the first has a specific answer they can think of immediately and
 * the second is a project.
 *
 * Pro gets exactly one mention, at the bottom, stated flatly. Value landed a
 * week ago, so mentioning the paid plan is honest rather than premature, but
 * this is not a sales email and should not read as one.
 */
export function secondSopEmail({
  email,
  name,
  suggestion,
}: {
  email: string;
  name?: string | null;
  /** A process from the function they said they run, so the example is theirs. */
  suggestion?: string | null;
}): string {
  const siteUrl = "https://sendabrief.com";
  const startUrl = `${siteUrl}/dashboard/sops/new`;
  const extensionNote = `${siteUrl}/dashboard/sops/new/recording`;

  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      What do people keep asking you?
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      Hi ${displayName(name, email)}, you wrote one SOP last week.
    </p>

    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      The most useful second one is usually not the most important process. It is whichever
      question you have answered three times this month. That is the one costing you time in
      small pieces you never notice.
      ${suggestion ? `For your team, <strong style="color:#0f172a;">${escapeHtml(suggestion)}</strong> is a common one.` : ""}
    </p>

    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      If the process is something you do on screen rather than something you can describe,
      the <a href="${extensionNote}" style="color:#0f172a;">Chrome extension</a> is worth the two
      minutes to install. You click through the workflow once and every click becomes a numbered
      step with a screenshot. No video is recorded, and it is free on every plan.
    </p>

    ${emailButton(startUrl, "Write the second one")}

    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">
      Your free plan covers 5 SOPs in total, and you can put each one on a review schedule so it
      does not quietly go out of date. Sendabrief Pro is $49/mo for unlimited SOPs, your whole
      team, and the approval workflow, with a 14-day trial.
    </p>
  `;

  return emailBase({
    preheader: "The best second SOP is whatever you have explained three times this month.",
    content,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
