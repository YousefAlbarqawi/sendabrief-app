import { emailBase, emailButton } from "./base";
import { displayName } from "@/lib/display-name";

/**
 * Sent after the first SOP goes live.
 *
 * The point is not congratulation for its own sake. It is the week-one
 * milestone: a SOP nobody outside the author ever opens has not changed
 * anything about how the business runs. So the CTA is the SOP itself, and the
 * body pushes the one action that turns a document into documentation.
 *
 * Share links and export are both on the free plan, so nothing here is a
 * teaser for something they cannot do.
 */
export function firstSopLiveEmail({
  email,
  name,
  sopTitle,
  sopId,
}: {
  email: string;
  name?: string | null;
  sopTitle: string;
  sopId: string;
}): string {
  const siteUrl = "https://sendabrief.com";
  const sopUrl = `${siteUrl}/dashboard/sops/${sopId}`;

  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${escapeHtml(sopTitle)} is written
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      Hi ${displayName(name, email)}, that is the first one done.
    </p>

    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      The part that actually changes anything is the next one: getting it in front of the
      person who needs it. A share link is a read-only page anyone can open with no account,
      and you can revoke it whenever you like. PDF and Word export both work too.
    </p>

    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      One thing worth doing first: read the steps as though you were the person following them
      for the first time. That is where you will spot the step everybody in your team already
      knows and nobody wrote down.
    </p>

    ${emailButton(sopUrl, "Open it and share it")}

    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">
      Two more SOPs are included on your free plan.
    </p>
  `;

  return emailBase({
    preheader: `${sopTitle} is in your library. Send it to whoever needs it.`,
    content,
  });
}

/** SOP titles are user content, and this one is interpolated into HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
