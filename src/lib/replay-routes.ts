/**
 * Routes where session replay must never run, because the content on screen
 * belongs to a customer or to their customers rather than to us.
 *
 * Analytics itself is no longer gated on consent: PostHog initialises for every
 * visitor. This exclusion list is therefore the only remaining boundary, which
 * makes it load-bearing rather than a nicety. It is checked before recording
 * starts and again on every navigation.
 *
 *  - `/dashboard` shows a workspace's own SOP library. Recording it would
 *    capture our customers' operational documents.
 *  - `/share`, `/embed`, `/client`, `/task` are token-gated views of a
 *    customer's SOP shown to *their* recipients, who have no relationship with
 *    us at all.
 *  - `/login`, `/signup`, `/reset-password`, `/update-password` involve
 *    credentials.
 *  - `/claim` carries a parked draft.
 */
const REPLAY_EXCLUDED = [
  "/dashboard",
  "/share",
  "/embed",
  "/client",
  "/task",
  "/login",
  "/signup",
  "/reset-password",
  "/update-password",
  "/claim",
  "/no-workspace",
  "/invite",
];

export function isReplayAllowed(pathname: string): boolean {
  return !REPLAY_EXCLUDED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
