/**
 * Generates one sample transcript file per supported format and writes them
 * to src/features/sop-generator/hooks/__tests__/fixtures/
 *
 * Run with:  node scripts/generate-test-fixtures.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Document, Paragraph, TextRun, Packer } from "docx";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(
  __dirname,
  "../src/features/sop-generator/hooks/__tests__/fixtures"
);

fs.mkdirSync(OUT, { recursive: true });

// ── Shared content ────────────────────────────────────────────────────────────
// A realistic-looking process discussion transcript that the parser should
// be able to extract steps from.

const PLAIN_TRANSCRIPT = `
Sarah: Okay so let me walk through the client onboarding process as we do it now.
Mike: Sure, go ahead.
Sarah: So when a new client signs the contract, the first thing is we send them a welcome email within 24 hours. That is non-negotiable.
Mike: Right. And who sends that, us or the account manager?
Sarah: The account manager sends it. They use the template in Notion.
Mike: Got it. Then what?
Sarah: Then we schedule the kickoff call. That should happen within the first week. The account manager books it through Calendly and sends the link to the client.
Mike: And if the client does not respond to the Calendly link?
Sarah: Follow up after two business days. If still no response after five days, escalate to the team lead.
Mike: Okay. What happens on the kickoff call itself?
Sarah: The account manager runs through the project scope, confirms timelines, and introduces the delivery team. After the call they send a recap email with the agreed next steps within the same day.
Mike: That's pretty clear. So the steps are: welcome email, schedule kickoff, run kickoff, send recap.
Sarah: Exactly. And all of this gets logged in HubSpot.
`.trim();

// ── .txt ──────────────────────────────────────────────────────────────────────

fs.writeFileSync(path.join(OUT, "sample.txt"), PLAIN_TRANSCRIPT, "utf-8");
console.log("✓  sample.txt");

// ── .vtt (WebVTT — Zoom / Google Meet format) ─────────────────────────────────

const VTT = `WEBVTT

1
00:00:01.000 --> 00:00:05.000
Sarah: Okay so let me walk through the client onboarding process as we do it now.

2
00:00:06.000 --> 00:00:07.500
Mike: Sure, go ahead.

3
00:00:08.000 --> 00:00:18.000
Sarah: So when a new client signs the contract, the first thing is we send them a welcome email within 24 hours. That is non-negotiable.

4
00:00:19.000 --> 00:00:23.000
Mike: Right. And who sends that, us or the account manager?

5
00:00:24.000 --> 00:00:28.000
Sarah: The account manager sends it. They use the template in Notion.

6
00:00:29.000 --> 00:00:30.500
Mike: Got it. Then what?

7
00:00:31.000 --> 00:00:42.000
Sarah: Then we schedule the kickoff call. That should happen within the first week. The account manager books it through Calendly and sends the link to the client.

8
00:00:43.000 --> 00:00:47.000
Mike: And if the client does not respond to the Calendly link?

9
00:00:48.000 --> 00:00:56.000
Sarah: Follow up after two business days. If still no response after five days, escalate to the team lead.

NOTE end of transcript
`;

fs.writeFileSync(path.join(OUT, "sample.vtt"), VTT.trim(), "utf-8");
console.log("✓  sample.vtt");

// ── .srt (SubRip — Otter / Rev format) ───────────────────────────────────────

const SRT = `1
00:00:01,000 --> 00:00:05,000
Sarah: Okay so let me walk through the client onboarding process as we do it now.

2
00:00:06,000 --> 00:00:07,500
Mike: Sure, go ahead.

3
00:00:08,000 --> 00:00:18,000
Sarah: So when a new client signs the contract, the first thing is we send them a welcome email within 24 hours.

4
00:00:19,000 --> 00:00:23,000
Mike: Right. And who sends that, us or the account manager?

5
00:00:24,000 --> 00:00:28,000
Sarah: The account manager sends it. They use the template in Notion.

6
00:00:31,000 --> 00:00:42,000
Sarah: Then we schedule the kickoff call within the first week. The account manager books it through Calendly.

7
00:00:48,000 --> 00:00:56,000
Sarah: Follow up after two business days. Escalate to the team lead after five days of no response.
`;

fs.writeFileSync(path.join(OUT, "sample.srt"), SRT.trim(), "utf-8");
console.log("✓  sample.srt");

// ── .docx (Microsoft Word — Teams / Otter / Fireflies export format) ──────────

const doc = new Document({
  sections: [
    {
      properties: {},
      children: PLAIN_TRANSCRIPT.split("\n").map(
        (line) =>
          new Paragraph({
            children: [new TextRun({ text: line })],
          })
      ),
    },
  ],
});

const docxBuffer = await Packer.toBuffer(doc);
fs.writeFileSync(path.join(OUT, "sample.docx"), docxBuffer);
console.log("✓  sample.docx");

// ── .pdf (Otter / Rev / Grain export format) ──────────────────────────────────

await new Promise((resolve, reject) => {
  const pdfDoc = new PDFDocument({ margin: 50 });
  const chunks = [];

  pdfDoc.on("data", (chunk) => chunks.push(chunk));
  pdfDoc.on("end", () => {
    fs.writeFileSync(path.join(OUT, "sample.pdf"), Buffer.concat(chunks));
    resolve();
  });
  pdfDoc.on("error", reject);

  pdfDoc
    .fontSize(14)
    .font("Helvetica-Bold")
    .text("Client Onboarding Process — Meeting Transcript", { align: "left" });

  pdfDoc.moveDown(0.5);
  pdfDoc.fontSize(10).font("Helvetica");

  for (const line of PLAIN_TRANSCRIPT.split("\n")) {
    if (line.trim()) {
      pdfDoc.text(line, { align: "left" });
      pdfDoc.moveDown(0.3);
    }
  }

  pdfDoc.end();
});

console.log("✓  sample.pdf");
console.log(`\nAll fixtures written to:\n  ${OUT}`);
