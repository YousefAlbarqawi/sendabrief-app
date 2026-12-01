import { HeroReveal, FloatingCard } from "@/components/animations";
import { CtaRow } from "./CtaRow";
import { SopPreviewCard } from "./SopPreviewCard";
import styles from "@/app/home.module.css";
import type { SiteStats } from "@/app/actions/get-site-stats";

/**
 * Above the fold. Only two things have to land here: the headline (the
 * positioning statement, verbatim) and the product visual. Everything else is
 * support.
 *
 * A staleness-led h1 ("Your SOPs are quietly going out of date") was tried on
 * 2026-08-15 and reverted the same day. The demand research behind it still
 * holds, and re-confirmation is still the strongest differentiator we have,
 * but it belongs to the sections that can prove it rather than to the h1. The
 * headline's job is to say what this is; a cold visitor who lands on a pure
 * problem statement still has to work out what the product does. The third
 * verb, "kept current", carries the same idea and is proved immediately below
 * by HomeGovernance.
 *
 * Where re-confirmation now leads instead: the governance section, the
 * comparison table's staleness row, and the review-schedule field in the
 * creation flow, all of which can show the mechanism rather than assert it.
 *
 * The price note stays above the fold: per-seat billing is the most repeated
 * structural objection in that research ("paying $50 per person per month for
 * documentation tooling when half those people are going to log in twice"),
 * and two of the five competitors will not show a price at all.
 */

/**
 * Live counters are real numbers straight out of the database, so they only
 * help below a certain size. Under these thresholds the row is hidden
 * entirely rather than padded with a floor value. An inflated count is worse
 * than no count if a prospect ever checks.
 */
const MIN_WORKSPACES_TO_SHOW = 25;
const MIN_SOPS_TO_SHOW = 150;

function formatCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${n}`;
}

interface HomeHeroProps {
  stats: SiteStats;
}

export function HomeHero({ stats }: HomeHeroProps): JSX.Element {
  const showStats =
    stats.workspaceCount >= MIN_WORKSPACES_TO_SHOW &&
    stats.sopCount >= MIN_SOPS_TO_SHOW;

  return (
    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <HeroReveal delay={0}>
          <h1 className={styles.heroTitle}>
            Where your SOPs get written,
            <span className={styles.heroAccent}>
              approved, and kept current.
            </span>
          </h1>
        </HeroReveal>

        <HeroReveal delay={0.08}>
          <p className={styles.heroSub}>
            Click through it once in your browser, talk it through, upload the
            doc, paste the meeting transcript, or write it by hand. Whichever
            way you start, you end up with a <strong>numbered SOP with steps,
            roles, and decision branches</strong>, behind an approval gate and
            a review schedule so it doesn&apos;t quietly go stale.
          </p>
        </HeroReveal>

        <HeroReveal delay={0.16}>
          <CtaRow location="home-hero" secondary={{ label: "See how it works", href: "#how-it-works" }} />
        </HeroReveal>

        <HeroReveal delay={0.19}>
          <p className={styles.heroPriceNote}>
            <strong>$49/month flat, for the whole team.</strong> The same price
            at 5 people and at 80. Sign up yourself, in about a minute. 5 SOPs
            free without a card.
          </p>
        </HeroReveal>

        {showStats && (
          <HeroReveal delay={0.22}>
            <p className={styles.heroStats}>
              <span>
                <strong className={styles.heroStatNum}>
                  {formatCount(stats.sopCount)}
                </strong>{" "}
                SOPs documented
              </span>
              <span className={styles.heroStatDivider} aria-hidden="true">·</span>
              <span>
                <strong className={styles.heroStatNum}>
                  {formatCount(stats.workspaceCount)}
                </strong>{" "}
                teams using Sendabrief
              </span>
            </p>
          </HeroReveal>
        )}
      </div>

      <div className={styles.heroPreview}>
        <FloatingCard>
          <SopPreviewCard />
        </FloatingCard>
      </div>
    </section>
  );
}
