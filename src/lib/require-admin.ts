import { createClient } from "@/lib/supabase/server";

/**
 * The admin gate, in one place.
 *
 * Previously the admin email was a `const` copied into four files (the
 * promo-codes page and its three server actions). Copies of a security check
 * drift: one gets updated and the others quietly keep granting access. This
 * module is the single definition.
 *
 * Configurable through `ADMIN_EMAILS` (comma separated) so adding a second
 * admin does not need a deploy of new code, but it falls back to the original
 * hardcoded address so behaviour is unchanged when the variable is absent.
 *
 * Both helpers verify against Supabase auth server-side on every call. Nothing
 * here trusts a cookie, a header, or anything the browser can set.
 */

const DEFAULT_ADMIN_EMAIL = "yo.khatib@gmail.com";

/**
 * The configured admin addresses, lowercased.
 *
 * Exported because the analytics feature needs them for a different purpose than
 * access control: it excludes admin-owned workspaces from the product metrics, so
 * founder testing does not appear as customer activity. Same list, one definition,
 * so adding an admin cannot fix the gate and leave the metrics counting them.
 */
export function adminEmails(): readonly string[] {
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (!raw) return [DEFAULT_ADMIN_EMAIL];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0);
}

/**
 * True when the current request is from an admin.
 *
 * Email comparison is case-insensitive: addresses are not case-sensitive in
 * practice, and a capitalised address should not silently fail the check.
 */
export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = user?.email?.toLowerCase();
  if (!email) return false;

  return adminEmails().includes(email);
}

/**
 * Gate for server actions. Returns an error string rather than throwing, to
 * match the `{ error }` shape the existing actions already return.
 *
 * Deliberately does not distinguish "not logged in" from "not an admin" in the
 * message, so the response does not confirm to a signed-in non-admin that an
 * admin surface exists.
 */
export async function requireAdmin(): Promise<{ error: string } | null> {
  return (await isAdmin()) ? null : { error: "Not authorised." };
}
