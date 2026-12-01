import {
  FileText,
  MessageSquareText,
  MousePointerClick,
  PenLine,
  Video,
  GitMerge,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import { MAX_DOCUMENT_BYTES, MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";
import styles from "@/app/home.module.css";

/**
 * The five real creation methods. This is the page's main differentiation
 * claim, since competitors are built around one input type, so it sits high,
 * right after the hero, and every card names a concrete, checkable limit.
 */

interface InputMethod {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly text: string;
  readonly meta: string;
  /**
   * Solution page slug. The last card is the "they all converge" summary
   * rather than a method, so it points at the hub instead.
   */
  readonly href: string;
}

const METHODS: ReadonlyArray<InputMethod> = [
  {
    icon: MousePointerClick,
    title: "Click through it once",
    text: "The Chrome extension turns every click into a numbered step with an annotated screenshot. Narrate as you go and your voice gets attached to the right steps.",
    meta: "On the Chrome Web Store · No video recorded · Free on every plan",
    href: "/solutions/screen-recording-to-sop",
  },
  {
    icon: MessageSquareText,
    title: "Walk through it, in detail",
    text: "Talk or type your way through the process end to end: what starts it, who does each part, the tools, the approvals, the exceptions. The names and specifics you give are carried into the steps rather than generalised away.",
    meta: "Typed or spoken · Detail in, detail out",
    href: "/solutions/describe-a-process-to-sop",
  },
  {
    icon: FileText,
    title: "A document nobody reads",
    text: "Drop in the PDF, Word doc, or deck that half-covers the process today. Tables, headings, and links are parsed properly, not flattened into text.",
    meta: `PDF, DOCX, PPTX · up to ${megabytes(MAX_DOCUMENT_BYTES)} MB · multi-file`,
    href: "/solutions/document-to-sop",
  },
  {
    icon: Video,
    title: "A meeting you already had",
    text: "Paste the transcript, or upload the recording file and Sendabrief transcribes it first. The process gets pulled out; the small talk doesn't.",
    meta: `MP4, MOV, WEBM, MP3, M4A, WAV · up to ${megabytes(MAX_AUDIO_BYTES)} MB`,
    href: "/solutions/meeting-recording-to-sop",
  },
  {
    icon: PenLine,
    title: "Write it yourself",
    text: "Prefer to do it by hand? The editor does rich text, callouts, inline screenshots, and if/then decision steps. Zero AI involved.",
    meta: "No AI, full control",
    href: "/solutions/write-an-sop-manually",
  },
  {
    icon: GitMerge,
    title: "All five land in the same place",
    text: "Whichever way it starts, it hits one review pipeline: same draft editor, same duplicate detection, same approval gate, one searchable library.",
    meta: "",
    href: "/solutions",
  },
];

export function HomeInputs(): JSX.Element {
  return (
    <section className={styles.section}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>Five ways in</span>
            <h2 className={styles.sectionTitle}>
              Start from whatever you already have
            </h2>
            <p className={styles.sectionSub}>
              Process knowledge turns up in whatever shape it happens to be in:
              a call that already happened, a half-accurate doc, a click path,
              or something only one person knows. Sendabrief takes all five
              shapes and returns the same structured SOP.
            </p>
          </div>
        </FadeUp>

        <StaggerContainer className={styles.inputGrid}>
          {METHODS.map(({ icon: Icon, title, text, meta, href }, i) => (
            <StaggerItem
              key={title}
              className={`${styles.inputCard} ${
                i === METHODS.length - 1 ? styles.inputCardEnd : ""
              }`}
            >
              <Link href={href} className={styles.inputCardLink}>
                <span className={styles.inputCardIcon}>
                  <Icon size={16} aria-hidden="true" />
                </span>
                <h3 className={styles.inputCardTitle}>{title}</h3>
                <p className={styles.inputCardText}>{text}</p>
                {meta && <p className={styles.inputCardMeta}>{meta}</p>}
              </Link>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
