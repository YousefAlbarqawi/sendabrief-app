"use client";

import { useState, useCallback } from "react";
import styles from "./pricing.module.css";

const PLANS = ["Free", "Sendabrief Pro"] as const;
type PlanName = (typeof PLANS)[number];

const ROWS: [string, string, string][] = [
  ["SOPs",                          "3",       "Unlimited"],
  ["Team members",                  "1",       "Unlimited"],
  ["Free screen recording extension", "✓",     "✓"],
  ["All 5 SOP creation methods",    "✓",       "✓"],
  ["Inline editor",                 "✓",       "✓"],
  ["Draft approval workflow",       "No",      "✓"],
  ["Teams & roles",                 "No",      "✓"],
  ["Per-SOP access grants",         "No",      "✓"],
  ["Guest task assignments",        "No",      "✓"],
  ["Tags & folders",                "No",      "✓"],
  ["Scheduled review cycles",       "✓",       "✓"],
  ["Read-only share links",         "✓",       "✓"],
  ["PDF & Word export",             "✓",       "✓"],
  ["Embeds",                        "No",      "✓"],
  ["Client portal sharing",         "No",      "✓"],
  ["Version history",               "No",      "✓"],
  ["Version conflict detection",    "No",      "✓"],
  ["SOP view analytics",            "No",      "✓"],
  ["SOP translation",               "No",      "✓"],
  ["Export without the Sendabrief footer, with your own branding", "No", "✓"],
  ["API access",                    "No",      "✓"],
  ["Webhooks",                      "No",      "✓"],
  ["Support",                       "Email",   "Priority"],
  ["Per-seat fees",                 "None",    "None"],
];

const PLAN_INDEX: Record<PlanName, number> = {
  Free: 1,
  "Sendabrief Pro": 2,
};

function CellValue({ value }: { value: string }): JSX.Element {
  if (value === "✓") {
    return <span className={styles.mobileCheckYes}>✓</span>;
  }
  if (value === "No") {
    return <span className={styles.mobileCheckNo}>No</span>;
  }
  return <span className={styles.mobileCellValue}>{value}</span>;
}

export function ComparePlans(): JSX.Element {
  const [active, setActive] = useState<PlanName>("Sendabrief Pro");

  const handleSelect = useCallback((plan: PlanName) => {
    setActive(plan);
  }, []);

  const colIndex = PLAN_INDEX[active];

  return (
    <>
      {/* ── Desktop table ────────────────────────────────────────── */}
      <div className={styles.compareTableWrap}>
        <div className={styles.compareTable}>
          <div className={styles.compareHead}>
            <div />
            <div className={styles.compareHeadCell}>Free</div>
            <div className={styles.compareHeadCell}>Sendabrief Pro</div>
          </div>
          {ROWS.map(([feature, free, pro]) => (
            <div key={feature} className={styles.compareRow}>
              <div className={styles.compareFeature}>{feature}</div>
              <div className={styles.compareCell}>{free}</div>
              <div className={styles.compareCell}>{pro}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Mobile plan switcher ─────────────────────────────────── */}
      <div className={styles.mobileSwitcher}>
        <div className={styles.mobileTabs}>
          {PLANS.map((plan) => (
            <button
              key={plan}
              className={`${styles.mobileTab} ${active === plan ? styles.mobileTabActive : ""}`}
              onClick={() => handleSelect(plan)}
              type="button"
            >
              {plan}
              {plan === "Sendabrief Pro" && (
                <span className={styles.mobileTabPopular}>Popular</span>
              )}
            </button>
          ))}
        </div>

        <div className={styles.mobilePlanCard}>
          {ROWS.map(([feature, ...values]) => (
            <div key={feature} className={styles.mobilePlanRow}>
              <span className={styles.mobilePlanFeature}>{feature}</span>
              <CellValue value={values[colIndex - 1]} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
