/**
 * Blog post model.
 *
 * Posts are structured data rather than MDX on purpose: it avoids adding an MDX
 * pipeline and its dependencies, keeps every post typed and greppable, and
 * makes `buildArticleSchema` trivial to populate accurately. The tradeoff is
 * that authoring is more verbose than prose in a .mdx file, which is acceptable
 * for a small number of long pillar posts and would not be for a high-volume
 * blog.
 *
 * Content rules, inherited from why the previous blog was deleted in ba176e4:
 *  - Product facts only from `sendabrief-product.md`. No invented features.
 *  - No em dashes (enforced by `npm run check:copy`).
 *  - A post has to be genuinely useful to someone who never buys anything. A
 *    thin post that exists to hold a keyword is what got the last blog retired.
 *  - Mention the product where it is actually relevant and skip it where it is
 *    not. Every post already ends with a CTA.
 */

/** A block of body content. Kept minimal on purpose. */
export type Block =
  | { readonly kind: "p"; readonly text: string }
  | { readonly kind: "h2"; readonly text: string }
  | { readonly kind: "h3"; readonly text: string }
  | { readonly kind: "ul"; readonly items: ReadonlyArray<string> }
  | { readonly kind: "ol"; readonly items: ReadonlyArray<string> }
  /** Pulled-out aside. Use sparingly, for a genuine caveat or warning. */
  | { readonly kind: "note"; readonly text: string };

/**
 * Content shape.
 *
 * `pillar` posts are long-form essays (6 to 9 minutes) aimed at a situation.
 * `answer` posts are short, direct responses to one specific validated query
 * ("work instructions vs sop", "sop format"). The split exists because the
 * keyword data shows two genuinely different intents: someone reading about a
 * departing colleague wants an essay, someone typing "work instructions vs sop"
 * wants the distinction in the first paragraph and nothing else. Padding an
 * answer page to essay length would make it worse, not more valuable.
 */
export type PostKind = "pillar" | "answer";

export interface Post {
  readonly slug: string;
  readonly kind: PostKind;
  readonly title: string;
  /** Shown on the index and used as the meta description if none is set. */
  readonly excerpt: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  /** ISO date. Used for Article schema and the visible byline. */
  readonly datePublished: string;
  readonly dateModified?: string;
  /** Minutes, rounded. Honest estimate, not inflated. */
  readonly readingMinutes: number;
  /** Schema `about` topics. */
  readonly topics: ReadonlyArray<string>;
  readonly body: ReadonlyArray<Block>;
  /**
   * Rendered as a visible FAQ section and mirrored into FAQPage schema.
   * Answers restate points already made in `body`, not new claims, so the
   * schema never says something the page doesn't.
   */
  readonly faqs?: ReadonlyArray<{ readonly q: string; readonly a: string }>;
  /** Related solution or comparison pages, for internal linking. */
  readonly related?: ReadonlyArray<{ readonly label: string; readonly href: string }>;
}
