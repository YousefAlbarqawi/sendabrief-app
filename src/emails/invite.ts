import { emailBase, emailButton, emailHelperLink } from "./base";

/**
 * Team invitation email sent when a workspace owner invites a teammate.
 */
export function inviteEmail({
  inviteUrl,
  inviterLabel,
  workspaceName,
}: {
  inviteUrl: string;
  /** The inviter's name, or their email prefix when they have none. */
  inviterLabel: string;
  workspaceName: string;
}): string {
  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      You're invited to join ${workspaceName}
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      <strong style="color:#0f172a;">${inviterLabel}</strong> has invited you to collaborate on
      <strong style="color:#0f172a;">${workspaceName}</strong> on Sendabrief - the tool that turns
      meetings, voice notes, and chat exports into clean, structured SOPs.
    </p>
    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      Accept the invitation to access your shared SOP library, contribute new procedures, and keep your team's knowledge documented and searchable.
    </p>

    ${emailButton(inviteUrl, "Accept invitation")}
    ${emailHelperLink(inviteUrl, inviteUrl)}

    <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;line-height:1.6;">
      This invitation expires in 7 days. If you weren't expecting this, you can safely ignore it.
    </p>
  `;

  return emailBase({
    preheader: `${inviterLabel} invited you to join ${workspaceName} on Sendabrief.`,
    content,
  });
}
