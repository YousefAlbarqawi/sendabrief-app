import { ImageResponse } from "next/og";

/**
 * Shared Open Graph card renderer for the marketing pages.
 *
 * Before this, every page shared the single root `/opengraph-image`, so pasting
 * a comparison page into Slack showed a generic product card with no indication
 * of which comparison it was. These pages are meant to be shared, so the card
 * should say what the page is.
 *
 * No custom font is loaded, matching the root OG image. Fetching a font at edge
 * render time is another failure mode on a route whose only job is to not fail,
 * and the system sans stack is legible at this size.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

/** Brand tokens, kept literal because edge OG rendering cannot read CSS vars. */
const C = {
  bg: "#0f172a",
  accent: "#6366f1",
  title: "#f8fafc",
  body: "#94a3b8",
  wordmark: "#e2e8f0",
  chipBg: "#1e293b",
  chipBorder: "#334155",
  chipText: "#cbd5e1",
} as const;

interface OgCardInput {
  /** Small uppercase label, e.g. "Comparison" or "Free template". */
  readonly eyebrow: string;
  /** The headline. Kept short; long strings shrink rather than overflow. */
  readonly title: string;
  /** Optional supporting line under the title. */
  readonly subtitle?: string;
  /** Optional pills along the bottom, e.g. the five input methods. */
  readonly chips?: ReadonlyArray<string>;
}

/**
 * Titles vary a lot in length across these pages (a competitor name versus a
 * blog headline), so the size steps down rather than letting a long title
 * overflow the card or wrap to five lines.
 */
function titleSize(title: string): number {
  if (title.length <= 28) return 76;
  if (title.length <= 48) return 62;
  if (title.length <= 72) return 52;
  return 44;
}

export function renderOgCard({ eyebrow, title, subtitle, chips }: OgCardInput): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          background: C.bg,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Brand row */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              background: C.accent,
              borderRadius: "12px",
              width: "44px",
              height: "44px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "22px",
              color: "#fff",
              fontWeight: 700,
            }}
          >
            S
          </div>
          <span
            style={{
              color: C.wordmark,
              fontSize: "26px",
              fontWeight: 700,
              letterSpacing: "-0.5px",
            }}
          >
            Sendabrief
          </span>
        </div>

        {/* Content */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              color: C.accent,
              fontSize: "20px",
              fontWeight: 700,
              letterSpacing: "2px",
              textTransform: "uppercase",
              marginBottom: "18px",
            }}
          >
            {eyebrow}
          </div>
          <div
            style={{
              color: C.title,
              fontSize: `${titleSize(title)}px`,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-1.5px",
              maxWidth: "1000px",
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div
              style={{
                color: C.body,
                fontSize: "26px",
                lineHeight: 1.4,
                marginTop: "22px",
                maxWidth: "900px",
              }}
            >
              {subtitle}
            </div>
          )}
        </div>

        {/* Chips, or an empty row to keep the vertical rhythm consistent */}
        <div style={{ display: "flex", gap: "12px" }}>
          {(chips ?? []).map((chip) => (
            <div
              key={chip}
              style={{
                background: C.chipBg,
                border: `1px solid ${C.chipBorder}`,
                borderRadius: "9999px",
                padding: "9px 18px",
                color: C.chipText,
                fontSize: "17px",
              }}
            >
              {chip}
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE
  );
}
