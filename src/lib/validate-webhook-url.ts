/**
 * Best-effort SSRF guard for user-supplied webhook URLs. Since the delivery
 * path (webhooks.ts) fetches whatever URL a workspace registers, we reject
 * obviously internal/private targets up front (https-only, no loopback/
 * link-local/RFC1918 hostnames or resolved IPs). This is checked at
 * create/update/test time, not on every delivery - it doesn't defend against
 * DNS rebinding, only against pointing the field at internal infrastructure.
 */

import { promises as dns } from "dns";
import { isIP } from "net";

const BLOCKED_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  return lower === "::1" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd");
}

function isPrivateIp(ip: string): boolean {
  return isIP(ip) === 4 ? isPrivateIPv4(ip) : isPrivateIPv6(ip);
}

export type ValidateWebhookUrlResult = { ok: true } | { ok: false; error: string };

export async function validateWebhookUrl(rawUrl: string): Promise<ValidateWebhookUrlResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Enter a valid URL." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Webhook URL must use https://." };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local")) {
    return { ok: false, error: "This URL isn't reachable from Sendabrief's servers." };
  }

  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      return { ok: false, error: "This URL isn't reachable from Sendabrief's servers." };
    }
    return { ok: true };
  }

  try {
    const results = await dns.lookup(hostname, { all: true });
    if (results.some((r) => isPrivateIp(r.address))) {
      return { ok: false, error: "This URL resolves to a private/internal address and can't be used." };
    }
  } catch {
    return { ok: false, error: "Could not resolve this URL's hostname." };
  }

  return { ok: true };
}
