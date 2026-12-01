import Link from "next/link";
import ScrollForMoreHint from "@/features/sop-generator/components/ScrollForMoreHint";
import styles from "@/app/dashboard/sops/new/picker.module.css";

function ArrowIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function NewSopPickerContent(): JSX.Element {
  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <Link href="/dashboard/sops" className={styles.backLink}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          All SOPs
        </Link>
        <h1 className={styles.heading}>How do you want to create this SOP?</h1>
        <p className={styles.subheading}>
          Pick the input that matches how the process already lives today: a document
          you already have, a workflow you can click through, or one you&apos;d rather just
          type out yourself. Each works differently under the hood, so we&apos;ve given
          each one its own page.
        </p>
      </div>

      <div className={styles.grid}>
        {/* ── Screen recording ───────────────────────────────────────── */}
        <Link href="/dashboard/sops/new/recording" className={`${styles.card} ${styles.cardRecording}`}>
          <span className={styles.cardTopRow}>
            <span className={styles.cardEyebrow}>Show, don&apos;t write</span>
            <span className={styles.freeBadge}>Free extension</span>
          </span>
          <span className={styles.cardIconWrap}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
          </span>
          <h2 className={styles.cardTitle}>Screen recording</h2>
          <p className={styles.cardBody}>
            Click through the workflow with the Sendabrief Chrome extension. Every click
            becomes a numbered, screenshotted step automatically. Talk while you work
            and your narration gets transcribed onto each one live.
          </p>
          <div className={styles.cardMeta}>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              No video, ever. Just annotated screenshots
            </span>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Visible PII is auto-blurred before anything uploads
            </span>
          </div>
          <span className={styles.cardCta}>
            Set up recording <ArrowIcon />
          </span>
        </Link>

        {/* ── Document upload ────────────────────────────────────────── */}
        <Link href="/dashboard/sops/new/document" className={`${styles.card} ${styles.cardDocument}`}>
          <span className={styles.cardTopRow}>
            <span className={styles.cardEyebrow}>Already written down</span>
          </span>
          <span className={styles.cardIconWrap}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
          </span>
          <h2 className={styles.cardTitle}>Upload a document</h2>
          <p className={styles.cardBody}>
            Turn an existing PDF, Word doc, or PowerPoint into a structured SOP. Headings
            become sections, bullet points become steps, and nothing gets flattened into
            one wall of text.
          </p>
          <div className={styles.cardMeta}>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              PDF, Word (.docx), and PowerPoint (.pptx)
            </span>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Upload several at once, and each becomes its own SOP
            </span>
          </div>
          <span className={styles.cardCta}>
            Upload document <ArrowIcon />
          </span>
        </Link>

        {/* ── Describe it (text prompt / rough notes / voice note) ─────── */}
        <Link href="/dashboard/sops/new/text" className={`${styles.card} ${styles.cardText}`}>
          <span className={styles.cardTopRow}>
            <span className={styles.cardEyebrow}>Type it or talk it through</span>
          </span>
          <span className={styles.cardIconWrap}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </span>
          <h2 className={styles.cardTitle}>Describe it</h2>
          <p className={styles.cardBody}>
            Walk through the process in your own words, the way you would explain it to a new
            hire: who does what, in which tools, and what happens when it goes sideways. Type
            it, paste the notes you already have, or hit the mic and talk it through. It comes
            back as a structured SOP, not a restatement of what you wrote.
          </p>
          <div className={styles.cardMeta}>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              The more detail you give it, the less you edit afterwards
            </span>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Live in-app voice recording, no file upload needed
            </span>
          </div>
          <span className={styles.cardCta}>
            Get started <ArrowIcon />
          </span>
        </Link>

        {/* ── Manual writing ─────────────────────────────────────────── */}
        <Link href="/dashboard/sops/new/manual" className={`${styles.card} ${styles.cardManual}`}>
          <span className={styles.cardTopRow}>
            <span className={styles.cardEyebrow}>Write it yourself</span>
            <span className={styles.freeBadge}>No AI needed</span>
          </span>
          <span className={styles.cardIconWrap}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </span>
          <h2 className={styles.cardTitle}>Write manually</h2>
          <p className={styles.cardBody}>
            Type the procedure directly into a full rich-text editor, step by step,
            with no recording, no upload, no AI drafting. The most direct path when you
            already know the process cold.
          </p>
          <div className={styles.cardMeta}>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Bold, lists, callout boxes, links, and images
            </span>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Same editor every other input lands in for final review
            </span>
          </div>
          <span className={styles.cardCta}>
            Start writing <ArrowIcon />
          </span>
        </Link>

        {/* ── Meeting recording / transcript ─────────────────────────── */}
        <Link href="/dashboard/sops/new/meeting" className={`${styles.card} ${styles.cardMeeting}`}>
          <span className={styles.cardTopRow}>
            <span className={styles.cardEyebrow}>Already on a call about it</span>
          </span>
          <span className={styles.cardIconWrap}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </span>
          <h2 className={styles.cardTitle}>Meeting recording</h2>
          <p className={styles.cardBody}>
            Paste a transcript or upload the recording file. The process someone already
            walked through on a call becomes a structured SOP.
          </p>
          <div className={styles.cardMeta}>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Paste a transcript, or upload the recording file
            </span>
            <span className={styles.cardMetaRow}>
              <CheckIcon />
              Uploaded recordings are deleted right after transcription
            </span>
          </div>
          <span className={styles.cardCta}>
            Get started <ArrowIcon />
          </span>
        </Link>
      </div>
      <ScrollForMoreHint />
    </div>
  );
}
