import { emailBase, emailButton } from "./base";
import { displayName } from "@/lib/display-name";

/**
 * Sent roughly 24 hours after signup to someone with no SOP yet.
 *
 * The whole value of this email is the process name. A generic "you have not
 * finished setting up" asks the reader to reconstruct what they were doing;
 * naming the exact procedure they chose puts them back where they left off in
 * one line, and reopens the loop they left open.
 *
 * It also answers the blocker directly rather than repeating the pitch. The
 * reason people stall here is not that they forgot, it is that writing
 * documentation feels like an afternoon's work, so the email's job is to say
 * that it is not.
 */
export function onboardingStallEmail({
  email,
  name,
  processLabel,
}: {
  email: string;
  name?: string | null;
  /** The process they picked, when they got that far. */
  processLabel?: string | null;
}): string {
  const siteUrl = "https://sendabrief.com";
  const startUrl = `${siteUrl}/dashboard/welcome`;

  const opening = processLabel
    ? `You picked <strong style="color:#0f172a;">${escapeHtml(processLabel)}</strong> as the first process to write down, and then the day happened.`
    : `You created your account and then the day happened. It does that.`;

  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      ${processLabel ? "Still worth writing down" : "One sentence is enough to start"}
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      Hi ${displayName(name, email)}, ${opening}
    </p>

    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      Worth knowing before you set aside time for this: <strong style="color:#0f172a;">you do not
      have to write it.</strong> Describe the process in a sentence and you get a full draft with
      steps, roles, and a trigger. Your job is to correct it, which is a different and much
      shorter task.
    </p>

    <p style="margin:0 0 28px;font-size:14px;color:#475569;line-height:1.7;">
      If you already have something written, that is faster still: upload the document, or paste
      a transcript of a call where someone explained it.
    </p>

    ${emailButton(startUrl, processLabel ? `Write ${escapeHtml(processLabel)}` : "Write your first SOP")}

    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">
      If Sendabrief is not what you need, no problem, and you can ignore this. We will not chase you.
    </p>
  `;

  return emailBase({
    preheader: processLabel
      ? `${processLabel} is still one click from being written.`
      : "You do not have to write it. Describe it in a sentence.",
    content,
  });
}

/** The process label is user-supplied free text landing in an HTML email. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
