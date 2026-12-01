import { emailBase, emailButton } from "./base";

/**
 * Sent to whoever assigned a task when the guest marks it complete.
 *
 * Without it, completion lived only in the database: the assigner would have
 * to open the SOP and the assign panel on the off chance something changed,
 * which is not a thing anyone does. A task nobody hears back about is an
 * unanswered question, not a workflow.
 */
export function guestTaskCompletedEmail({
  guestLabel,
  sopTitle,
  sopUrl,
}: {
  guestLabel: string;
  sopTitle: string;
  sopUrl: string;
}): string {
  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${guestLabel} completed their task
    </h1>
    <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.7;">
      They marked <strong style="color:#0f172a;">${sopTitle}</strong> as complete.
    </p>
    ${emailButton(sopUrl, "Open the SOP")}
  `;

  return emailBase({
    preheader: `${guestLabel} completed ${sopTitle}.`,
    content,
  });
}
