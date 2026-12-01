import { emailBase, emailButton, emailHelperLink } from "./base";

/**
 * Sent when a workspace member invites someone (by name + email) directly
 * to a specific team, with a customizable greeting message.
 */
export function teamInviteEmail({
  inviteUrl,
  inviterLabel,
  inviteeName,
  teamName,
  message,
}: {
  inviteUrl: string;
  /** The inviter's name, or their email prefix when they have none. */
  inviterLabel: string;
  inviteeName?: string;
  teamName: string;
  message: string;
}): string {
  const greeting = inviteeName ? `Hi ${inviteeName},` : "Hi,";

  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${inviterLabel} added you to ${teamName}
    </h1>
    <p style="margin:0 0 16px;font-size:14px;color:#0f172a;line-height:1.7;">
      ${greeting}
    </p>
    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      ${message}
    </p>

    ${emailButton(inviteUrl, "Accept Invitation")}
    ${emailHelperLink(inviteUrl, inviteUrl)}

    <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;line-height:1.6;">
      This invitation expires in 7 days. If you weren't expecting this, you can safely ignore it.
    </p>
  `;

  return emailBase({
    preheader: `${inviterLabel} added you to the ${teamName} team on Sendabrief.`,
    content,
  });
}
