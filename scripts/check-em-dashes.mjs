#!/usr/bin/env node
/**
 * Fails if an em dash or en dash appears in user-visible text.
 *
 * Em dashes are banned in Sendabrief copy. Manual review kept missing them
 * (they turned up in pricing FAQ answers, legal pages, PDF/Word export
 * separators, and the LLM prompts that write SOP content), so this runs as a
 * check instead.
 *
 * Deliberately allowed:
 *   - comments, including block-comment bodies and trailing `//` comments,
 *     since they are never shown to a user
 *   - an en dash between digits (`1–100`, `5–10 business days`), which is
 *     correct typography for a numeric range
 *   - the prompt lines that literally instruct the model "never use an em
 *     dash", which have to name the character in order to forbid it
 *   - test files, which are never user-visible and which have to contain the
 *     characters in order to assert that content data does not
 *
 * Usage: node scripts/check-em-dashes.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

// `extension/` is included because the manifest description and popup copy
// ship to the Chrome Web Store listing, which is as user-visible as the site.
const ROOTS = ["src", "public", "extension"];
const EXTS = new Set([".ts", ".tsx", ".css", ".txt", ".md", ".json", ".html"]);

/** An en dash between digits is a numeric range, which is fine. */
const NUMERIC_RANGE = /(?<=\d)\s?–\s?(?=\d)/g;

/** Test code is never user-visible copy. */
const IS_TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry === "build" || entry.startsWith(".")) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (EXTS.has(extname(full)) && !IS_TEST.test(entry)) yield full;
  }
}

/**
 * Strips comments so only user-visible text is left. Tracks `/* *\/` block
 * state across lines, because a wrapped comment's continuation lines have no
 * marker of their own and would otherwise read as code.
 */
function stripComments(source) {
  const out = [];
  let inBlock = false;

  for (const raw of source.split("\n")) {
    let line = raw;

    if (inBlock) {
      const end = line.indexOf("*/");
      if (end === -1) {
        out.push("");
        continue;
      }
      line = line.slice(end + 2);
      inBlock = false;
    }

    // Repeatedly remove complete and opening block comments on this line.
    for (;;) {
      const start = line.indexOf("/*");
      if (start === -1) break;
      const end = line.indexOf("*/", start + 2);
      if (end === -1) {
        line = line.slice(0, start);
        inBlock = true;
        break;
      }
      line = line.slice(0, start) + line.slice(end + 2);
    }

    // Trailing line comment. Not string-aware, which is acceptable here: the
    // only cost is missing a dash that sits after a "//" inside a string.
    const slashes = line.indexOf("//");
    if (slashes !== -1) line = line.slice(0, slashes);

    out.push(line);
  }

  return out;
}

/** The prompt rules that must name the character in order to ban it. */
function isTheRuleItself(line) {
  return /never use an em dash/i.test(line);
}

const violations = [];
for (const root of ROOTS) {
  for (const file of walk(root)) {
    stripComments(readFileSync(file, "utf8")).forEach((line, i) => {
      if (isTheRuleItself(line)) return;
      const checked = line.replace(NUMERIC_RANGE, "");
      if (!/[—–]/.test(checked)) return;
      violations.push(`${file}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
}

if (violations.length > 0) {
  console.error(`Found ${violations.length} em/en dash(es) in user-visible text:\n`);
  for (const v of violations) console.error(`  ${v}`);
  console.error("\nUse a colon, comma, parentheses, or full stop instead.");
  process.exit(1);
}

console.log("No em dashes in user-visible text.");
