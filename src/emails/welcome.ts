import { emailBase, emailButton } from "./base";
import { displayName } from "@/lib/display-name";

/**
 * Welcome email, sent immediately after signup.
 *
 * Rewritten 2026-08-09. The previous version said Sendabrief turns "meetings,
 * voice notes, and chat exports" into SOPs. There is no chat input and never
 * has been: it is one of the fabricated claims the product marketing doc
 * explicitly bans, alongside OAuth meeting import and multi-source merge. Its
 * three numbered steps also described a flow ("paste a transcript") that is
 * one of five inputs rather than the product's shape.
 *
 * The job of this email is narrow: get them back into the flow they just left,
 * or start it if they never did. One CTA, pointing at onboarding rather than
 * the raw picker, so the link lands somewhere that asks them a question rather
 * than presenting five options with no guidance.
 *
 * `name` is optional: accounts predating the signup name field, and any path
 * that does not collect one, fall back to the email prefix exactly as before.
 */
export function welcomeEmail({ email, name }: { email: string; name?: string | null }): string {
  const siteUrl = "https://sendabrief.com";
  const startUrl = `${siteUrl}/dashboard/welcome`;

  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      Your first SOP takes about a minute
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      Hi ${displayName(name, email)}, thanks for signing up.
    </p>
    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.7;">
      Most process documentation never gets written because it starts with a blank page.
      Sendabrief starts from whatever you already have, and gives you a full draft to
      correct instead.
    </p>

    <p style="margin:0 0 12px;font-size:14px;color:#0f172a;line-height:1.7;font-weight:600;">
      Five ways in, all of them ending in the same editor:
    </p>
    <ul style="margin:0 0 28px;padding-left:20px;font-size:14px;color:#475569;line-height:1.8;">
      <li><strong style="color:#0f172a;">Describe it.</strong> One sentence is enough. Or talk it through and let the mic fill the box.</li>
      <li><strong style="color:#0f172a;">Upload a document.</strong> PDF, Word, or PowerPoint you already wrote.</li>
      <li><strong style="color:#0f172a;">Paste a meeting transcript</strong>, or upload the recording.</li>
      <li><strong style="color:#0f172a;">Record your screen</strong> with the free Chrome extension. Every click becomes a numbered step with a screenshot, and no video is captured.</li>
      <li><strong style="color:#0f172a;">Write it yourself</strong> in the editor, with no AI involved.</li>
    </ul>

    ${emailButton(startUrl, "Write your first SOP")}

    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">
      Your free plan includes 5 SOPs, scheduled review cycles, share links, and PDF and Word export. No card needed.
    </p>
  `;

  return emailBase({
    preheader: "Start from a document, a transcript, or one sentence. Not a blank page.",
    content,
  });
}
