import { emailBase, emailButton } from "./base";

/**
 * Sent to the workspace owner and managers when someone asks for access to a
 * SOP they hit through a link inside another SOP.
 *
 * Deliberately names the SOP they were reading when they hit the wall: the
 * decision is almost always "does this person need the linked procedure to
 * finish the one they are on", and without that context the request is just
 * a name and a title.
 */
export function sopAccessRequestEmail({
  requesterName,
  sopTitle,
  reviewUrl,
}: {
  requesterName: string;
  sopTitle: string;
  reviewUrl: string;
}): string {
  const content = `
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${requesterName} asked for access to a SOP
    </h1>
    <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.7;">
      They followed a link to <strong style="color:#0f172a;">${sopTitle}</strong> from a procedure
      they can already open, and it is outside their teams. Approving gives them read access to
      that one SOP, nothing else.
    </p>
    ${emailButton(reviewUrl, "Review the request")}
  `;

  return emailBase({
    preheader: `${requesterName} requested access to ${sopTitle}.`,
    content,
  });
}
