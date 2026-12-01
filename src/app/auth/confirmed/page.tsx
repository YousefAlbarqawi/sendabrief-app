import type { Metadata } from "next";
import ConfirmedClient from "./ConfirmedClient";

export const metadata: Metadata = {
  title: "Email confirmed",
  robots: { index: false, follow: false },
};

/**
 * Where the confirmation link lands.
 *
 * The mail client opens this in whatever browser it likes, which leaves the
 * person with two tabs: the one they signed up in, and this one. Sending this
 * tab into onboarding would make that worse, because then both tabs are
 * plausibly the real one.
 *
 * So this tab's whole job is to end. It tries to close itself, and the tab
 * they signed up in notices the session and carries on into onboarding on its
 * own (see ConfirmEmailNotice's poll).
 *
 * Only the plain post-signup path comes here. An invitation or a parked /try
 * draft passes its own `next` through `/auth/callback` and is redirected
 * straight there, because those have somewhere specific to be.
 */
export default function ConfirmedPage(): JSX.Element {
  return <ConfirmedClient />;
}
