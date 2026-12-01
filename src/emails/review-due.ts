import { emailBase, emailButton } from "./base";

/**
 * Sent to a SOP's assigned verifier (or an admin, triggered on demand) when
 * one or more SOPs have come due for their scheduled re-verification -
 * mirrors Guru's daily-digest "Cards due for review" notification.
 */
export function reviewDueEmail({
  sops,
  libraryUrl,
}: {
  sops: { title: string; url: string }[];
  libraryUrl: string;
}): string {
  const list = sops
    .map(
      (s) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;">
        <a href="${s.url}" style="font-size:14px;color:#0f172a;text-decoration:none;font-weight:600;">${s.title}</a>
      </td>
    </tr>`
    )
    .join("");

  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${sops.length} SOP${sops.length === 1 ? "" : "s"} due for review
    </h1>
    <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.7;">
      You're the assigned verifier for these procedures, and it's time to confirm they still reflect reality.
      Open each one and click "Mark as current" if it's still accurate, or update it first.
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:24px;">
      ${list}
    </table>
    ${emailButton(libraryUrl, "Open SOP library")}
  `;

  return emailBase({
    preheader: `${sops.length} SOP${sops.length === 1 ? " is" : "s are"} due for your review.`,
    content,
  });
}
