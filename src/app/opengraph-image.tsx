import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Sendabrief: where your SOPs get written, approved, and kept current.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#0f172a",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "80px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Brand badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "40px",
          }}
        >
          <div
            style={{
              background: "#6366f1",
              borderRadius: "12px",
              width: "48px",
              height: "48px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              color: "#fff",
              fontWeight: 700,
            }}
          >
            S
          </div>
          <span
            style={{
              color: "#e2e8f0",
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.5px",
            }}
          >
            Sendabrief
          </span>
        </div>

        {/* Headline */}
        <div
          style={{
            color: "#f8fafc",
            fontSize: "64px",
            fontWeight: 800,
            lineHeight: 1.1,
            letterSpacing: "-2px",
            marginBottom: "28px",
            maxWidth: "900px",
          }}
        >
          Where your SOPs get written, approved, and kept current.
        </div>

        {/* Subline */}
        <div
          style={{
            color: "#94a3b8",
            fontSize: "28px",
            fontWeight: 400,
            lineHeight: 1.4,
            maxWidth: "760px",
          }}
        >
          Write it, upload a document, describe it, paste a meeting
          transcript, or record your screen. Get a structured, reviewed SOP.
        </div>

        {/* Pills */}
        <div
          style={{
            display: "flex",
            gap: "16px",
            marginTop: "48px",
          }}
        >
          {["Manual", "Document", "Describe", "Meeting", "Screen recording"].map((t) => (
            <div
              key={t}
              style={{
                background: "#1e293b",
                border: "1px solid #334155",
                borderRadius: "9999px",
                padding: "10px 20px",
                color: "#cbd5e1",
                fontSize: "18px",
              }}
            >
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
