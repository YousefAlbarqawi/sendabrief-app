import { emailBase, emailButton, emailHelperLink } from "./base";

/**
 * Sent to a guest when a specific procedure is assigned to them as a task.
 * This is the only email a guest ever receives - no separate "you've been
 * invited" email, matching SweetProcess's guest model exactly.
 */
export function guestTaskAssignmentEmail({
  taskUrl,
  assignerLabel,
  guestName,
  sopTitle,
}: {
  taskUrl: string;
  /** The assigner's name, or their email prefix when they have none. */
  assignerLabel: string;
  guestName?: string;
  sopTitle: string;
}): string {
  const greeting = guestName ? `Hi ${guestName},` : "Hi,";

  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${assignerLabel} assigned you a task
    </h1>
    <p style="margin:0 0 16px;font-size:14px;color:#0f172a;line-height:1.7;">
      ${greeting}
    </p>
    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      You've been asked to review and complete <strong style="color:#0f172a;">${sopTitle}</strong>.
      No account needed - just use the link below.
    </p>

    ${emailButton(taskUrl, "View Task")}
    ${emailHelperLink(taskUrl, taskUrl)}

    <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;line-height:1.6;">
      This link is unique to you - please don't forward it.
    </p>
  `;

  return emailBase({
    preheader: `${assignerLabel} assigned you "${sopTitle}" to complete.`,
    content,
  });
}
