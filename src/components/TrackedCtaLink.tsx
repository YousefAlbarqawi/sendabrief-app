"use client";

import type { JSX } from "react";
import Link from "next/link";
import { trackCtaClick } from "@/lib/analytics";

/**
 * A tracked link to /try (or anywhere), for CTAs that are not a full `CtaRow`.
 *
 * Exists so a server-rendered page can have one instrumented link without the
 * whole page becoming a client component. Added after browser testing found five
 * untracked `/try` links: the blog inline CTA, the tool page closer, the footer,
 * and both CTAs on shared-SOP pages, which are seen by every recipient of a
 * shared link and were completely invisible.
 */
interface TrackedCtaLinkProps {
  readonly href: string;
  readonly location: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

export function TrackedCtaLink({
  href,
  location,
  className,
  children,
}: TrackedCtaLinkProps): JSX.Element {
  return (
    <Link href={href} className={className} onClick={() => trackCtaClick(location, href)}>
      {children}
    </Link>
  );
}
