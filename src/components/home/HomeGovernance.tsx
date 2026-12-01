import {
  CalendarClock,
  Languages,
  Search,
  UserCheck,
  Users,
  Webhook,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import { CtaRow } from "./CtaRow";
import styles from "@/app/home.module.css";

/**
 * Differentiation, part two: what happens after the SOP exists. This is what
 * the financial buyer ("will this get used or become one more dead tool?") is
 * actually buying.
 *
 * This section carries the re-confirmation argument for the whole site. The
 * homepage h1 stays on the positioning statement (see HomeHero for why the
 * staleness-led headline was reverted), which means the case for scheduled
 * re-verification has to be made here, in the one place that can show the
 * mechanism instead of asserting it. It is also the strongest thing we have:
 * across the August 2026 demand research, "who actually keeps these updated"
 * was the most-upvoted complaint in the category.
 *
 * The h2 states our own standard ("every SOP has an owner, a cadence, and a
 * date it was last verified") rather than what other tools fail to do. The
 * previous version ("every other tool stops the moment the document is
 * written") made a competitor's shortcoming carry our strongest section, which
 * is a claim a reader can only check by going and looking at the competitor.
 */

interface GovItem {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly text: string;
}

const ITEMS: ReadonlyArray<GovItem> = [
  {
    icon: Users,
    title: "People see only their SOPs",
    text: "Group SOPs into teams, or grant one person access to a single sensitive procedure. Owner, Manager, Editor, Member, plus a separate role per team.",
  },
  {
    icon: CalendarClock,
    title: "Re-confirmed on a schedule, by email",
    text: "Weekly through yearly, set per SOP with a named owner. When it comes due they get an email listing what needs checking. Confirming is one click; the SOP is stamped with the date it was last verified, so anyone reading it can see how current it is. Included on the free plan.",
  },
  {
    icon: Search,
    title: "See what's missing",
    text: "Every library search is logged, including the ones that return nothing, so you find out what your team needed documented before they ask you twice.",
  },
  {
    icon: UserCheck,
    title: "Assign it to someone with no account",
    text: "Send a contractor or new hire a magic link to one SOP. They read it, mark it complete, and the link expires. No seat, no login.",
  },
  {
    icon: Languages,
    title: "Ten languages, still governed",
    text: "Translate a SOP and it stays hidden until an approver publishes it, and it goes stale automatically when the source changes.",
  },
  {
    icon: Webhook,
    title: "Wired into everything else",
    text: "REST API, signed webhooks on create/update/view/acknowledge, share links, iframe embeds, and a branded client portal.",
  },
];

export function HomeGovernance(): JSX.Element {
  return (
    <section className={styles.section}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>After the SOP exists</span>
            <h2 className={styles.sectionTitle}>
              Every SOP has an owner, a cadence, and a date it was last verified
            </h2>
            <p className={styles.sectionSub}>
              Writing it down is the easy half. Steps change, nobody updates the
              doc, and months later someone follows the old version. A SOP that
              is quietly wrong does more damage than one that was never written,
              so here re-confirmation is part of the document rather than
              something a person has to remember: give a SOP a cadence and an
              owner, and when it comes due that person gets an email to check
              it. One click if nothing changed, and the clock resets.
            </p>
          </div>
        </FadeUp>

        <StaggerContainer className={styles.govGrid}>
          {ITEMS.map(({ icon: Icon, title, text }) => (
            <StaggerItem key={title} className={styles.govCard}>
              <Icon size={20} className={styles.govIcon} aria-hidden="true" />
              <h3 className={styles.govTitle}>{title}</h3>
              <p className={styles.govText}>{text}</p>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <FadeUp>
          <CtaRow location="home-governance" centered />
        </FadeUp>
      </div>
    </section>
  );
}
