import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import styles from "@/app/home.module.css";

/**
 * The price objection, handled on the page rather than deferred to /pricing.
 * A visitor who has to leave to find out what it costs often doesn't come
 * back. The explicit guarantee sits directly under both CTAs, where doubt
 * peaks; a vague "satisfaction guaranteed" badge would do nothing here.
 */

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "",
    line: "For seeing whether the output is any good before you commit.",
    features: [
      "5 SOPs, yours forever",
      "All five ways to create one, including the Chrome extension",
      "Review cycles: put any SOP on a schedule so it can't quietly go stale",
      "Share any SOP by link and export it to PDF or Word",
      "No credit card, no trial clock",
    ],
    cta: "Generate one free, no signup",
    note: "Try it with no account, then sign up to keep it.",
    highlight: false,
  },
  {
    name: "Sendabrief Pro",
    price: "$49",
    period: "/month",
    line: "For the whole team. One flat price, no per-seat fees, ever.",
    features: [
      "Unlimited SOPs and unlimited members",
      "Approval workflow, teams, roles, and per-SOP access",
      "Version history, duplicate detection, and guest task assignments",
      "Embeds, a branded client portal, and export under your own brand",
      "Translations, analytics, API, and webhooks",
    ],
    cta: "Start your 14-day free trial",
    note: "Card required to start. Nothing charged until day 14.",
    highlight: true,
  },
] as const;

export function HomePricing(): JSX.Element {
  return (
    <section className={styles.section}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>Pricing</span>
            <h2 className={styles.sectionTitle}>
              Two plans. The free one isn&apos;t a demo.
            </h2>
            <p className={styles.sectionSub}>
              Five real SOPs, built any of the five ways, using the same model
              paying customers use. Keep them whether or not you upgrade.
            </p>
          </div>
        </FadeUp>

        <StaggerContainer className={styles.priceGrid}>
          {PLANS.map((plan) => (
            <StaggerItem
              key={plan.name}
              className={`${styles.priceCard} ${
                plan.highlight ? styles.priceCardHighlight : ""
              }`}
            >
              <p className={styles.priceName}>{plan.name}</p>
              <p className={styles.priceAmount}>
                <span className={styles.priceNumber}>{plan.price}</span>
                {plan.period && (
                  <span className={styles.pricePeriod}>{plan.period}</span>
                )}
              </p>
              <p className={styles.priceLine}>{plan.line}</p>

              <ul className={styles.priceFeatures}>
                {plan.features.map((f) => (
                  <li key={f} className={styles.priceFeature}>
                    <Check size={14} className={styles.priceCheck} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>

              <div className={styles.priceCta}>
                <Button
                  asChild
                  size="lg"
                  variant={plan.highlight ? "default" : "outline"}
                  className={styles.priceCtaBtn}
                >
                  <Link href={plan.highlight ? "/signup" : "/try"}>{plan.cta}</Link>
                </Button>
                <p className={styles.priceNote}>{plan.note}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <FadeUp>
          <p className={styles.guarantee}>
            <strong>The specific promise:</strong> cancel before day 14 and you
            are not charged a cent. No form, no email, one button in your
            billing settings. Your SOPs stay yours either way, and you can keep
            reading them on the free plan.{" "}
            <Link href="/pricing">See the full plan comparison →</Link>
          </p>
        </FadeUp>
      </div>
    </section>
  );
}
