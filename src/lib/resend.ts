/**
 * Shared Resend email helper.
 * All transactional emails go through this function.
 */

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  /** Defaults to "Sendabrief <noreply@sendabrief.com>" */
  from?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function sendEmail(opts: SendEmailOptions): Promise<SendEmailResult> {
  const fromAddress = opts.from ?? "Sendabrief <noreply@sendabrief.com>";
  const isTryDomain = fromAddress.includes("trysendabrief.com");
  const apiKey = isTryDomain
    ? process.env.RESEND_API_KEY_TRY
    : process.env.RESEND_API_KEY;

  if (!apiKey) {
    const varName = isTryDomain ? "RESEND_API_KEY_TRY" : "RESEND_API_KEY";
    console.warn(`[resend] ${varName} not configured - email skipped.`);
    return { ok: false, error: `${varName} not configured.` };
  }

  const payload: Record<string, unknown> = {
    from: fromAddress,
    to: Array.isArray(opts.to) ? opts.to : [opts.to],
    subject: opts.subject,
    html: opts.html,
  };
  if (opts.replyTo) payload.reply_to = opts.replyTo;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const body = await res.text();

    if (!res.ok) {
      console.error(`[resend] Send failed (${res.status}):`, body);
      return { ok: false, error: `${res.status}: ${body}` };
    }

    let id: string | undefined;
    try {
      id = (JSON.parse(body) as { id?: string }).id;
    } catch {
      // non-JSON success body - ok
    }

    return { ok: true, id };
  } catch (err) {
    console.error("[resend] Fetch error:", err);
    return { ok: false, error: String(err) };
  }
}
