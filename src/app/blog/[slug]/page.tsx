import type { Metadata } from "next";
import type { JSX } from "react";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { JsonLd, buildArticleSchema, buildBreadcrumbSchema, buildFaqSchema } from "@/components/JsonLd";
import { POSTS, getPost, type Block } from "@/lib/blog";
import styles from "../blog.module.css";
import { TrackedCtaLink } from "@/components/TrackedCtaLink";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { BlogExitPopup } from "./BlogExitPopup";

/**
 * Blog post template.
 *
 * Body content is a typed block list rather than MDX (see `lib/blog/types.ts`
 * for why), so rendering is an exhaustive switch. Adding a block kind to the
 * union without handling it here is a type error rather than a silently missing
 * section.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};

  const url = `https://sendabrief.com/blog/${post.slug}`;
  return {
    title: post.metaTitle,
    description: post.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      title: post.metaTitle,
      description: post.metaDescription,
      url,
      type: "article",
      publishedTime: post.datePublished,
      modifiedTime: post.dateModified ?? post.datePublished,
    },
    twitter: { title: post.metaTitle, description: post.metaDescription },
  };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function renderBlock(block: Block, i: number): JSX.Element {
  switch (block.kind) {
    case "p":
      return <p key={i}>{block.text}</p>;
    case "h2":
      return <h2 key={i}>{block.text}</h2>;
    case "h3":
      return <h3 key={i}>{block.text}</h3>;
    case "ul":
      return (
        <ul key={i}>
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={i}>
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      );
    case "note":
      return (
        <aside key={i} className={styles.note}>
          <p>{block.text}</p>
        </aside>
      );
  }
}

/**
 * Index of the block to place the inline CTA before: the last `h2` at or before
 * the halfway point. Anchoring to a heading keeps the CTA on a section boundary
 * instead of splitting a paragraph run. Returns -1 for a post too short to need
 * one, which renders no inline CTA at all.
 */
function findInlineCtaIndex(body: ReadonlyArray<Block>): number {
  if (body.length < 8) return -1;
  const midpoint = Math.floor(body.length / 2);
  for (let i = midpoint; i > 0; i--) {
    if (body[i].kind === "h2") return i;
  }
  return -1;
}

export default async function BlogPostPage({ params }: PageProps): Promise<JSX.Element> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const url = `https://sendabrief.com/blog/${post.slug}`;
  const others = POSTS.filter((p) => p.slug !== post.slug).slice(0, 3);
  const inlineCtaIndex = findInlineCtaIndex(post.body);

  return (
    <>
      <JsonLd
        data={[
          buildArticleSchema({
            url,
            headline: post.title,
            description: post.metaDescription,
            datePublished: post.datePublished,
            dateModified: post.dateModified,
            about: post.topics,
            keywords: post.topics,
          }),
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Writing", url: "https://sendabrief.com/blog" },
            { name: post.title, url },
          ]),
          ...(post.faqs && post.faqs.length > 0 ? [buildFaqSchema(post.faqs)] : []),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="blog-post" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Writing", href: "/blog" },
            { name: post.title },
          ]}
        />

        <header className={styles.articleHead}>
          <h1 className={styles.articleTitle}>{post.title}</h1>
          <p className={styles.articleMeta}>
            {formatDate(post.datePublished)} · {post.readingMinutes} min read
          </p>
        </header>

        <p className={styles.articleExcerpt}>{post.excerpt}</p>

        {/* One inline CTA at a natural break, not just at the end. These posts
            run 6 to 9 minutes, so a single CTA after the final paragraph is only
            offered to readers who finish. The break is chosen as the last h2
            boundary before the halfway point, so it lands between sections
            rather than interrupting an argument mid-thread. */}
        <article className={styles.article}>
          {post.body.map((block, i) => (
            <Fragment key={i}>
              {i === inlineCtaIndex && (
                <aside className={styles.inlineCta}>
                  <p className={styles.inlineCtaText}>
                    Documenting one of these right now? Generate a real SOP from a
                    recording, a document, or a two-minute description, with no
                    account needed.
                  </p>
                  <TrackedCtaLink href="/try" location="blog-inline-mid-post" className={styles.inlineCtaLink}>
                    Try it free, no signup
                  </TrackedCtaLink>
                </aside>
              )}
              {renderBlock(block, i)}
            </Fragment>
          ))}
        </article>

        {post.faqs && post.faqs.length > 0 && (
          <section className={styles.faqSection}>
            <p className={styles.relatedTitle}>Questions people actually ask</p>
            <div className={styles.faqList}>
              {post.faqs.map((f) => (
                <div key={f.q} className={styles.faqItem}>
                  <p className={styles.faqQ}>{f.q}</p>
                  <p className={styles.faqA}>{f.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <div id="blog-article-footer" className={styles.articleFooter}>
          {post.related && post.related.length > 0 && (
            <>
              <p className={styles.relatedTitle}>Related</p>
              <div className={styles.relatedGrid}>
                {post.related.map((r) => (
                  <TrackedInternalLink
                    key={r.href}
                    href={r.href}
                    component="blog-related-links"
                    className={styles.relatedLink}
                  >
                    {r.label}
                  </TrackedInternalLink>
                ))}
              </div>
            </>
          )}

          <CtaRow location="blog-end-of-post" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </div>

        {others.length > 0 && (
          <section className={styles.moreReading}>
            <p className={styles.relatedTitle}>More reading</p>
            <div className={styles.relatedGrid}>
              {others.map((o) => (
                <TrackedInternalLink
                  key={o.slug}
                  href={`/blog/${o.slug}`}
                  component="blog-more-reading"
                  className={styles.relatedLink}
                >
                  {o.title}
                </TrackedInternalLink>
              ))}
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
      <BlogExitPopup />
    </>
  );
}
