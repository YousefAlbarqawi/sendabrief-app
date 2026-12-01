"use client";

import type { JSX } from "react";
import { trackOutboundClick } from "@/lib/analytics";

/**
 * An outbound link to a competitor's own site, instrumented.
 *
 * Comparison pages link to the competitor being compared, which is the honest
 * thing to do (the sourcing note tells readers to verify pricing themselves).
 * But it is worth knowing the rate: a comparison page whose main outcome is
 * sending people to the competitor is losing, and that is only visible if the
 * click is measured.
 *
 * Only the hostname is recorded, never a full URL with parameters.
 */
interface TrackedOutboundProps {
  readonly href: string;
  readonly children: React.ReactNode;
}

export function TrackedOutbound({ href, children }: TrackedOutboundProps): JSX.Element {
  let host = "unknown";
  try {
    host = new URL(href).hostname;
  } catch {
    // Leave as unknown rather than throwing on a malformed href.
  }
  return (
    <a
      href={href}
      rel="nofollow noopener"
      target="_blank"
      onClick={() => trackOutboundClick(host)}
    >
      {children}
    </a>
  );
}
