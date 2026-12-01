"use client";

import {
  Tag,
  PencilLine,
  Palette,
  CheckCircle2,
  ShieldCheck,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  MessageSquareQuote,
  Link as LinkIcon,
  Image as ImageIcon,
  type LucideIcon,
} from "lucide-react";
import ManualSopForm from "@/features/sop-generator/components/ManualSopForm";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import type { TeamListRow } from "@/app/actions/get-teams";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../new-sop.module.css";
import styles from "./explainer.module.css";
import NewSopBackLink from "@/features/sop-generator/components/NewSopBackLink";

interface AccordionItem {
  icon: LucideIcon;
  title: string;
  desc: string;
}

const ACCORDION: AccordionItem[] = [
  {
    icon: Tag,
    title: "Name it and set the owner",
    desc: "Title, a short description of what it's for, and who's accountable for the process overall, the same intake SweetProcess and Trainual collect before a single step is written.",
  },
  {
    icon: PencilLine,
    title: "Write each step: a title, plus optional detail",
    desc: "Every step gets a short, clear title. Need more? Click “+ Add details” to expand a full rich-text body for that one step: exceptions, a screenshot, a linked doc, without cluttering the ones that don't need it.",
  },
  {
    icon: Palette,
    title: "Format as you go",
    desc: "Bold key terms, add a numbered or bulleted list, drop in a callout box for warnings or exceptions, embed a screenshot inline, or link out to a related doc, right from the toolbar on each step's details.",
  },
  {
    icon: CheckCircle2,
    title: "Save to your library",
    desc: "Nothing publishes until you save. The same editor is where every AI-generated draft (document upload, screen recording) ends up too: one consistent finishing step for everything.",
  },
];

interface ManualNewSopClientProps {
  plan: PlanTier;
  teams: TeamListRow[];
}

export default function ManualNewSopClient({ plan, teams }: ManualNewSopClientProps): JSX.Element {
  const flow = useSopDraftFlow({ method: "manual" });

  return (
    <>
      {flow.conflictingSop && flow.pendingDraft && (
        <ConflictModal
          existing={flow.conflictingSop}
          draft={flow.pendingDraft}
          plan={plan}
          reason={flow.conflictReason}
          isUpdating={flow.isUpdating}
          onUpdateExisting={flow.handleUpdateExisting}
          onSaveAsNew={flow.handleSaveAsNew}
          onDiscard={flow.handleDiscardConflict}
        />
      )}

      <div className={pageStyles.wrapper}>
        <div className={pageStyles.header}>
          <NewSopBackLink />
        </div>

        {flow.draft ? (
          <>
            <h1 className={pageStyles.heading}>Review your SOP draft</h1>
            <p className={pageStyles.subheading}>
              Review and edit the draft. Adjust steps, roles, and notes before saving.
            </p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div style={{ marginTop: "1.5rem" }}>
              <SopDraftEditor
                draft={flow.draft}
                onStartOver={flow.handleStartOver}
                onSave={flow.handleSave}
                isSaving={flow.isSaving}
                showReviewSchedule
                savingLabel={flow.isDetecting ? "Checking for duplicates…" : "Saving…"}
                sopLinking={
                  getPlanLimits(plan).sopLinks ? { currentSopId: null } : undefined
                }
              />
            </div>
          </>
        ) : (
          <>
            {/* ── Hero ────────────────────────────────────────────────────── */}
            <div className={styles.hero}>
              <div className={styles.heroContent}>
                <span className={styles.eyebrow}>Write manually</span>
                <h1 className={styles.heroTitle}>
                  The most direct path, and the one every other input passes through anyway
                </h1>
                <p className={styles.heroBody}>
                  No recording, no upload, no AI drafting. Type the procedure yourself in a
                  full rich-text editor, step by step. If you already know the process cold,
                  this is the fastest way to get it out of your head and into something your
                  team can actually follow.
                </p>
              </div>

              <div className={styles.mockEditor} aria-hidden="true">
                <div className={styles.mockToolbar}>
                  <span className={styles.mockToolBtn}><Bold size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolBtn}><Italic size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolBtn}><Underline size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolDivider} />
                  <span className={styles.mockToolBtn}><List size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolBtn}><ListOrdered size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolDivider} />
                  <span className={styles.mockToolBtn}><MessageSquareQuote size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolBtn}><LinkIcon size={13} strokeWidth={2.25} /></span>
                  <span className={styles.mockToolBtn}><ImageIcon size={13} strokeWidth={2.25} /></span>
                </div>
                <div className={styles.mockBody}>
                  <div className={styles.mockLine} style={{ width: "70%" }} />
                  <div className={styles.mockLine} style={{ width: "45%" }} />
                  <div className={styles.mockCallout}>
                    <ShieldCheck size={13} strokeWidth={2.25} />
                    Never skip the approval step, even for repeat clients.
                  </div>
                  <div className={styles.mockLine} style={{ width: "60%" }} />
                </div>
              </div>
            </div>

            {/* ── How it works ────────────────────────────────────────────── */}
            <div className={styles.howItWorks}>
              <p className={styles.sectionLabel}>How it works</p>
              <div className={styles.accordionList}>
                {ACCORDION.map((item, index) => (
                  <div key={item.title} className={styles.accordionItem}>
                    <div className={styles.accordionHeader}>
                      <span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
                      <span className={styles.accordionIconBadge}>
                        <item.icon size={15} strokeWidth={1.75} />
                      </span>
                      <span className={styles.accordionTitle}>{item.title}</span>
                    </div>
                    <p className={styles.accordionDesc}>{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Actual form ─────────────────────────────────────────────── */}
            <p className={styles.formSectionLabel}>Get started</p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div className={pageStyles.panel}>
              <div className={pageStyles.panelContent}>
                <ManualSopForm onDraftReady={flow.handleDraftReady} teams={teams} />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
