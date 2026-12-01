/**
 * Catches mistyped email domains at the point of entry.
 *
 * Why this is worth the code: with email confirmation switched on, a typo is
 * not a recoverable error, it is a silent dead end. The signup "succeeds", the
 * confirmation goes to an address that does not exist, and the person waits for
 * a mail that will never arrive. No error is ever shown, so it never appears in
 * failure metrics either. Catching it before submit is the only cheap fix.
 *
 * Deliberately narrow: a fixed list of the domains that actually generate
 * typos, matched by edit distance of 1. A general-purpose corrector would start
 * "correcting" legitimate company domains, which is far worse than missing a
 * typo, so anything not within one character of a known consumer domain is left
 * alone.
 */

const COMMON_DOMAINS = [
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "msn.com",
  "yandex.com",
  "zoho.com",
];

/**
 * Real domains that sit within one edit of a domain above and must never be
 * "corrected".
 *
 * This list is the safety valve on the whole feature. `mail.com` is one
 * deletion from `gmail.com`, and telling a `mail.com` user their own address is
 * wrong is a worse outcome than never catching a typo at all, because it makes
 * every future suggestion look untrustworthy.
 */
const NEVER_CORRECT = new Set([
  "mail.com",
  "mail.ru",
  "gmx.com",
  "gmx.de",
  "mac.com",
  "aim.com",
  "web.de",
  "qq.com",
  "163.com",
]);

/**
 * Damerau-Levenshtein (optimal string alignment), bailing out once it exceeds
 * `max`.
 *
 * Plain Levenshtein is not enough here: the single most common email typo is a
 * transposition (`gmial` for `gmail`), which plain Levenshtein scores as 2 and
 * a threshold of 1 therefore misses entirely. Counting an adjacent swap as one
 * edit is the difference between catching that case and not.
 */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;

  // Three rows: i-2, i-1, and the one being built. i-2 is what makes
  // transposition detection possible.
  let twoBack: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, twoBack[j - 2] + 1);
      }
      row.push(value);
      if (value < best) best = value;
    }
    // Every remaining path can only grow, so a whole row above the threshold
    // means the final distance is too.
    if (best > max) return max + 1;
    twoBack = prev;
    prev = row;
  }

  return prev[b.length];
}

/**
 * Returns a corrected address, or `null` when the input is already fine, is not
 * yet a complete address, or is too far from any known domain to guess at.
 *
 * Exact matches return `null` on purpose: suggesting `gmail.com` to someone who
 * typed `gmail.com` is the fastest way to make people distrust the suggestion.
 */
export function suggestEmailCorrection(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return null;

  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (!domain.includes(".")) return null;
  if (COMMON_DOMAINS.includes(domain)) return null;
  if (NEVER_CORRECT.has(domain)) return null;

  for (const candidate of COMMON_DOMAINS) {
    if (editDistance(domain, candidate, 1) <= 1) {
      return `${local}@${candidate}`;
    }
  }

  return null;
}
