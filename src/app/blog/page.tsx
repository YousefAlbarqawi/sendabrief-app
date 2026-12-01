import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildItemListSchema,
} from "@/components/JsonLd";
import { POSTS } from "@/lib/blog";
import styles from "./blog.module.css";

const URL = "https://sendabrief.com/blog";

/**
 * Retitled 2026-08-22, and the point of the change is what it stops chasing.
 *
 * The index draws 390 impressions at average position 64.6 (Search Console, 90
 * days to 2026-08-20) and almost all of it is product demand it cannot serve:
 * "sop builder" (35, position 85.1), "sop bots" (34, 60.1), "sop creator" (18,
 * 84.0), "generate sops" (7, 72.0), "sop automation" (6, 96.5). Google is
 * showing a blog index for those because nothing better existed on the site,
 * and every one of them belongs to /tools or /best-ai-sop-generators, which now
 * lead with those words. PLAYBOOK section 2's fourth move is to refuse terms
 * you cannot serve, so the handover is a real link block below rather than a
 * hint.
 *
 * The old title also led with "process documentation", 1,600/mo at KD 4
 * (DataForSEO 2026-08-20), against /blog/process-documentation-best-practices,
 * the post that should own it. A hub competing with the post it links to is the
 * same mistake in a quieter form.
 *
 * What is left is a hub label that no post competes for. That is deliberate:
 * an index page has no head term of its own worth taking off a post.
 */
export const metadata: Metadata = {
  title: "SOP questions answered, and longer guides",
  // Names both halves of the index. The earlier version described only the
  // five long pieces, while the page also lists ten short answer pages.
  description:
    "Short answers to SOP questions people ask, what one is and how they differ, plus longer pieces on capturing process knowledge before it walks out the door.",
  alternates: { canonical: URL },
  openGraph: {
    title: "SOP questions answered, plus guides on documenting work",
    description:
      "Short answers to the SOP questions people ask, plus longer writing on capturing process knowledge before it walks out the door.",
    url: URL,
    type: "website",
  },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function BlogIndexPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Writing", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "Sendabrief writing on process documentation",
            items: POSTS.map((p) => ({
              name: p.title,
              url: `https://sendabrief.com/blog/${p.slug}`,
            })),
          }),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-blog" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Writing" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Writing</span>
          <h1 className={styles.indexTitle}>
            SOP questions answered, plus longer guides on documenting work
          </h1>
          <p className={styles.indexSub}>
            Short answers to the questions that come up around SOPs, and a
            handful of long pieces on getting process knowledge out of
            people&apos;s heads. Each one should be worth reading even if you
            never buy anything.
          </p>
        </section>

        {/* The handover. A third of this page's impressions are people typing
            "sop builder", "sop creator" or "sop generator", which an index of
            articles cannot answer. Sending them one click onward is better for
            them and stops the index competing with the two pages that own
            those terms. */}
        <section className={styles.handover}>
          <p className={styles.handoverText}>
            Looking for a tool rather than an answer?{" "}
            <Link href="/tools" className={styles.handoverLink}>
              The free SOP tools
            </Link>{" "}
            include a generator and a format builder, and{" "}
            <Link href="/best-ai-sop-generators" className={styles.handoverLink}>
              SOP software compared
            </Link>{" "}
            prices six of them at a team of 30.
          </p>
        </section>

        <div className={styles.list}>
          {POSTS.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className={styles.postCard}
            >
              <span className={styles.postCardMeta}>
                {formatDate(post.datePublished)} · {post.readingMinutes} min read
              </span>
              <span className={styles.postCardTitle}>{post.title}</span>
              <span className={styles.postCardExcerpt}>{post.excerpt}</span>
            </Link>
          ))}
        </div>
      </main>

      <PublicFooter />
    </>
  );
}
