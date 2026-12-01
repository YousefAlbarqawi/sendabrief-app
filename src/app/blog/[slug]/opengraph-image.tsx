import { getPost, POSTS } from "@/lib/blog";
import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams(): Array<{ slug: string }> {
  return POSTS.map((p) => ({ slug: p.slug }));
}

export default function Image({ params }: { params: { slug: string } }) {
  const post = getPost(params.slug);
  if (!post) {
    return renderOgCard({
      eyebrow: "Writing",
      title: "On getting process knowledge out of people's heads",
    });
  }

  return renderOgCard({
    eyebrow: "Writing",
    title: post.title,
    chips: [`${post.readingMinutes} min read`],
  });
}
