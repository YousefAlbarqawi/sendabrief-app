/**
 * How a person is shown to themselves and to their colleagues.
 *
 * Every identity surface in the app derived its label from the email prefix
 * independently: the dashboard header, the team member list, the welcome email.
 * Now that a real name is collected at signup there are two sources instead of
 * one, and the fallback ordering has to be identical everywhere or the same
 * person appears under two different labels on two different screens.
 *
 * The fallback matters more than it looks. Every account created before the
 * name field existed has no name, and Google accounts carry one automatically,
 * so a mixed population is the permanent normal case, not a migration window.
 */

/** Trimmed name, or `null` when there is nothing usable. */
function cleanName(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  return trimmed ? trimmed : null;
}

/**
 * The label to show for a person.
 *
 * Falls back to the email prefix, which is what every surface displayed before
 * names existed, so accounts without one look exactly as they always did rather
 * than suddenly rendering a raw address.
 */
export function displayName(
  name: string | null | undefined,
  email: string | null | undefined
): string {
  const clean = cleanName(name);
  if (clean) return clean;

  const address = email?.trim();
  if (!address) return "Someone";

  const at = address.indexOf("@");
  return at > 0 ? address.slice(0, at) : address;
}

/**
 * The label for a Supabase auth user record.
 *
 * Server-side attribution ("Submitted by …", "Assigned to …") resolves users
 * through `auth.admin`, and every one of those call sites was reaching for
 * `u.email` directly. This keeps the name-then-email-prefix ordering identical
 * to what the client-side helpers do, so the same person is not "Jamie Smith"
 * on the team page and "j.smith" on the draft they submitted.
 */
export function userLabel(
  user: { email?: string | null; user_metadata?: { full_name?: unknown } } | null | undefined
): string {
  if (!user) return "";
  const name = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;
  return displayName(name, user.email);
}

/**
 * Up to two letters for an avatar.
 *
 * A real name gives first-plus-last ("Jamie Smith" to "JS"), which is the point
 * of collecting it. Anything else falls back to the first two characters of the
 * label, matching the previous behaviour.
 */
export function displayInitials(
  name: string | null | undefined,
  email: string | null | undefined
): string {
  const clean = cleanName(name);

  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  return displayName(null, email).slice(0, 2).toUpperCase();
}
