/**
 * Resend inbound email webhook.
 * Receives emails sent to support@sendabrief.com and forwards them to a fixed
 * internal address. Resend webhooks only send metadata - we fetch the full
 * email body via the API.
 *
 * Security: every request is authenticated with a Svix signature (Resend signs
 * webhooks with Svix). The signing secret lives in RESEND_WEBHOOK_SECRET. The
 * endpoint fails closed - if the secret is missing or the signature does not
 * verify, the request is rejected. Without this, anyone could POST here and use
 * the endpoint as a spam/abuse relay into our inbox.
 */

import { sendEmail } from "@/lib/resend";
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";

const FORWARD_TO = "yo.khatib@gmail.com";

// Reject webhooks whose timestamp is more than this far from now (replay guard).
const TOLERANCE_SECONDS = 5 * 60;

interface ResendWebhookEvent {
  type: string;
  data: {
    email_id: string;
    from: string;
    to: string[];
    subject?: string;
    created_at: string;
  };
}

interface ResendReceivedEmail {
  id: string;
  from: string;
  to: string[];
  subject?: string;
  html?: string;
  text?: string;
}

/** Escape a string for safe interpolation into HTML text context. */
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Verify a Svix-signed webhook (the scheme Resend uses).
 * Returns true only when one of the provided signatures matches.
 */
function verifySvixSignature(
  secret: string,
  svixId: string,
  svixTimestamp: string,
  svixSignatureHeader: string,
  body: string
): boolean {
  // Replay guard - reject stale or future-dated timestamps.
  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts)) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > TOLERANCE_SECONDS) return false;

  // Secret format: "whsec_<base64>" - the bytes after the prefix are the key.
  const secretBytes = Buffer.from(
    secret.startsWith("whsec_") ? secret.slice(6) : secret,
    "base64"
  );

  const signedContent = `${svixId}.${svixTimestamp}.${body}`;
  const expected = createHmac("sha256", secretBytes)
    .update(signedContent)
    .digest("base64");
  const expectedBuf = Buffer.from(expected);

  // Header is a space-separated list of "v1,<signature>" entries.
  for (const part of svixSignatureHeader.split(" ")) {
    const sig = part.includes(",") ? part.split(",")[1] : part;
    if (!sig) continue;
    const sigBuf = Buffer.from(sig);
    if (
      sigBuf.length === expectedBuf.length &&
      timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

async function fetchEmailBody(emailId: string): Promise<ResendReceivedEmail | null> {
  // Try both API keys - the email belongs to whichever account received it.
  const apiKeys = [
    process.env.RESEND_API_KEY,
    process.env.RESEND_API_KEY_TRY,
  ].filter(Boolean) as string[];

  for (const apiKey of apiKeys) {
    const res = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) return res.json() as Promise<ResendReceivedEmail>;
  }

  console.error("[inbound] Failed to fetch email body with any configured API key.");
  return null;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // ── Authenticate the webhook (fail closed) ──────────────────────────────────
  const secrets = [
    process.env.RESEND_WEBHOOK_SECRET,
    process.env.RESEND_WEBHOOK_SECRET_TRY,
  ].filter(Boolean) as string[];

  if (secrets.length === 0) {
    console.error("[inbound] No webhook secrets configured - rejecting.");
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const svixId = req.headers.get("svix-id") ?? "";
  const svixTimestamp = req.headers.get("svix-timestamp") ?? "";
  const svixSignature = req.headers.get("svix-signature") ?? "";

  // Read the raw body exactly once - signature is computed over the raw bytes.
  const rawBody = await req.text();

  const validSignature = secrets.some((secret) =>
    verifySvixSignature(secret, svixId, svixTimestamp, svixSignature, rawBody)
  );

  if (!svixId || !svixTimestamp || !svixSignature || !validSignature) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: ResendWebhookEvent;
  try {
    event = JSON.parse(rawBody) as ResendWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email_id, from, subject, to } = event.data;

  // Fetch full email content from Resend API (do NOT log the body - it is PII).
  const email = await fetchEmailBody(email_id);

  const recipient = (to?.[0] ?? "").toLowerCase();
  const isPersonal = recipient.startsWith("yousef@");
  const isTryDomain = recipient.endsWith("@trysendabrief.com");
  const domainLabel = isTryDomain ? "trysendabrief" : "sendabrief";
  const tag = isPersonal ? `Personal (${domainLabel})` : `Support (${domainLabel})`;
  const fromName = isPersonal ? "Sendabrief Personal" : "Sendabrief Support";

  const subjectLine = subject ? `[${tag}] ${subject}` : `[${tag}] (no subject)`;
  const senderFrom = email?.from ?? from ?? "Unknown sender";
  const safeSender = escapeHtml(senderFrom);
  const html = email?.html;
  const text = email?.text;

  const bodyHtml = html
    ? `<p><strong>From:</strong> ${safeSender}</p><hr />${html}`
    : `<p><strong>From:</strong> ${safeSender}</p><hr /><pre>${escapeHtml(text ?? "(no body)")}</pre>`;

  const result = await sendEmail({
    to: FORWARD_TO,
    from: `${fromName} <noreply@sendabrief.com>`,
    replyTo: senderFrom,
    subject: subjectLine,
    html: bodyHtml,
  });

  if (!result.ok) {
    console.error("[inbound] Failed to forward support email:", result.error);
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: result.id });
}
