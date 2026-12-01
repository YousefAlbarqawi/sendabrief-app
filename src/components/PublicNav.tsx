import { PublicNavClient } from "./PublicNavClient";

/**
 * Marketing-site header.
 *
 * Deliberately does no auth work. It used to `await supabase.auth.getUser()`
 * here, which cost a round trip to Supabase Auth before anything could render
 * and, because that reads cookies, opted every page rendering this nav out of
 * static generation. This component is on 23 marketing pages, so that single
 * call made the entire public surface dynamic and uncacheable, and put an auth
 * round trip in front of first paint for visitors who are not logged in at all
 * (which is nearly all search traffic).
 *
 * The signed-in state is resolved in the browser instead, in PublicNavClient.
 * The trade is that the nav renders its logged-out links for a moment before
 * swapping. That is the right trade on marketing pages: a logged-in visitor
 * seeing "Try it free" for one frame costs nothing, while a blocking auth call
 * cost every visitor time to first paint.
 */
export function PublicNav(): JSX.Element {
  return <PublicNavClient />;
}
