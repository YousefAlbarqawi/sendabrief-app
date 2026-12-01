import { emailBase, emailButton } from "./base";

/**
 * Sent immediately after someone submits the /try exit-intent/scroll popup.
 *
 * `link` carries the actual draft back (see capture-popup-lead.ts and
 * get-popup-lead-draft.ts) — a `/try?draft=<lead id>` URL that restores the
 * exact SOP that was on screen when the popup fired, on any device, not
 * just the browser that generated it. Falls back to a bare `/try` only when
 * no draft could be captured at submission time.
 */
export function popupLeadEmail(link: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";

  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      Here's your link back
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      Pick up your SOP right where you left it, no account needed. When
      you're ready to keep what you made, a free account saves 5 SOPs, and
      Pro saves unlimited.
    </p>

    ${emailButton(link, "Back to Your Draft")}

    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">
      Already know you want an account?
      <a href="${siteUrl}/signup" style="color:#64748b;">Sign up free</a>.
    </p>
  `;

  return emailBase({
    preheader: "Your link back to the free SOP generator.",
    content,
  });
}
