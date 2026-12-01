import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSopByShareToken, type SharedSopRow } from "@/app/actions/get-sop-by-share-token";
import { SopContentPreview } from "@/features/sop-detail/components/SopContentPreview";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./embed.module.css";

interface Props {
  params: { token: string };
}

function sopToDraft(sop: SharedSopRow): SopDraft {
  return {
    title: sop.title,
    trigger: sop.trigger,
    steps: sop.steps,
    roles: sop.roles,
    notes: sop.notes,
    definitions: sop.definitions,
    inputType: sop.input_type,
    rawContent: "",
    unattachedMedia: sop.unattached_media,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getSopByShareToken(params.token, "embed");
  if (!result.sop || !result.embedsAllowed) {
    return { title: "Shared SOP", robots: { index: false, follow: false } };
  }
  const { sop } = result;
  const stepCount = sop.steps.length;
  // Tools that can't render an arbitrary iframe (Slack messages, most chat
  // apps) fall back to unfurling this URL from its Open Graph tags instead -
  // without these the pasted link shows no preview at all.
  const description = sop.trigger
    ? `Trigger: ${sop.trigger} · ${stepCount} ${stepCount === 1 ? "step" : "steps"}`
    : `${stepCount} ${stepCount === 1 ? "step" : "steps"}${sop.roles.length > 0 ? ` · ${sop.roles.join(", ")}` : ""}`;

  return {
    title: sop.title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title: sop.title,
      description,
      type: "article",
      siteName: "Sendabrief",
    },
    twitter: {
      card: "summary",
      title: sop.title,
      description,
    },
  };
}

/**
 * Chrome-free, iframe-embeddable rendering of a shared SOP. Reads the same
 * live `share_token` lookup as /share/[token] on every request (not a
 * frozen snapshot), so edits propagate to every embed instance automatically,
 * and revoking the share token disables this route too - both resolve
 * through the same token, unlike a separately-issued embed key would.
 *
 * Embeds are Pro-only while share links are not, so the owning workspace's
 * plan is re-checked here on every request: hiding the "Embed" button in the
 * SOP detail page is not a gate, and a Free workspace's share token must not
 * resolve as an embed.
 */
export default async function EmbedPage({ params }: Props): Promise<JSX.Element> {
  const result = await getSopByShareToken(params.token, "embed");

  if (result.error || !result.sop || !result.embedsAllowed) {
    notFound();
  }

  return (
    <div className={styles.root}>
      <SopContentPreview draft={sopToDraft(result.sop)} linkSurface="embed" />
    </div>
  );
}
