# Chrome Web Store listing

**Source-controlled copy for the store listing.** The live listing lives only in
the Chrome Web Store Developer Dashboard, which means it can drift from the
product with nobody noticing. This file is the reviewable version. When you
change the listing, change it here too.

**Nothing here has been submitted.** The dashboard steps need a signed-in Google
account, so a person has to do them. Everything else is ready: the package, the
screenshots, and every field below.

Last revised: 2026-08-08. Copy revised against store-search mechanics; assets in
`store-assets/` are real product captures.

---

## Submit in this order

Roughly ten minutes at `https://chrome.google.com/webstore/devconsole`.

1. **Register as a developer.** One-time $5 fee. This is the only payment.
2. **Set the publisher support email** to `support@sendabrief.com`.
3. **Create a new item** and upload `build/sendabrief-extension-0.1.0.zip`.
4. **Store listing tab:** paste from "Fields to paste" below. Upload the five
   screenshots and the promo tile from `store-assets/`.
5. **Privacy tab:** paste the single purpose and permission justifications, tick
   the data-use disclosures, add the privacy policy URL.
6. **Distribution:** Public, all regions.
7. **Submit for review.** Expect a day to two weeks; `<all_urls>` plus a
   microphone permission lands in the slower queue.

After it is approved, two things must happen or the product is broken for
everyone who installs it. Both need the item ID from the dashboard:

- Set `NEXT_PUBLIC_SENDABRIEF_EXTENSION_ID` in production to the published ID.
  Until then the app tells every user with the extension installed that it is
  not installed.
- Replace the placeholder store URL in `src/components/try/AnonRecordingPanel.tsx`
  and add one to `ScreenRecordingImportForm.tsx`.

Copy the item's public key from the dashboard into `manifest.json`'s `key` so the
unpacked dev build keeps the same ID as production.

---

## How store search actually works

Worth knowing before editing any of the copy below, because it is not the same
as Apple's or Google Play's rules:

- **The name carries most of the search weight**, and the grid truncates it at
  roughly 45 characters. Everything that matters has to be in the first 45.
- **The full description is indexed**, unlike Apple's. Keywords belong in the
  prose, at a natural density, not in a keyword list at the bottom.
- **Uninstall rate feeds ranking.** This is why "screen recorder" is a trap term:
  most people searching it want video capture, which this deliberately does not
  do, so those installs churn and the churn costs ranking.
- There is no hidden keyword field, no promotional text field, and video does not
  autoplay, so screenshots do the persuading.

## Fields to paste

### Name (75 char limit, truncated around 45 in the grid)

Currently in `manifest.json`, 43 characters:

> Sendabrief: SOP Generator & Screen Recorder

This ranks for "SOP", "SOP generator" and "screen recorder". Compare the old
"Sendabrief Screen Recorder", which contained no term anyone searches for except
the most contested and least qualified one in the category.

**Recommended change, your call:**

> Sendabrief: SOP Generator & Process Docs

40 characters. It trades "screen recorder" for "process documentation", which is
both more qualified and cheaper to rank for, and it stops attracting the video
seekers who install and immediately uninstall. The mechanism is still explained
by the first line of the description and by the screenshots. Changing it means
editing `manifest.json` and repackaging, so it is a two-minute change if you want
it, and it also changes the name shown on the installed extension.

### Short description (132 char limit)

Currently in `manifest.json`, 127 characters:

> Turn any browser workflow into a step-by-step SOP. Click capture with screenshots and optional voice narration. No video, ever.

### Category

**Workflow & Planning.** Both Scribe and Tango sit there. "Productivity" is
broader and far more contested.

### Language

English (United Kingdom or United States, either is fine; the copy avoids
spellings that differ).

### Detailed description (ready to paste)

Opens with the outcome, then the mechanism, then the differentiators that are
genuinely unusual. "Standard operating procedure" appears in the first paragraph
in full and abbreviated, because the store indexes this text and that is the
phrase qualified buyers type. No invented statistics, no fabricated social proof,
nothing the extension does not do.

```
Click through a process once. Get a written SOP.

Sendabrief turns a browser walkthrough into a standard operating procedure: numbered steps, each with an annotated screenshot showing exactly what was clicked. Talk while you work and your narration is transcribed and attached to the steps it belongs to, so the process documentation comes with the explanation instead of just the pixels.

Free on every plan, including the free tier.

NO VIDEO, EVER
This is not a screen recorder in the usual sense. It captures one still screenshot per click and annotates it. The result is a document you can skim, search, edit, translate, and export, rather than a recording someone has to sit through at 1.5x looking for the one part they needed.

SENSITIVE DATA IS REDACTED IN YOUR BROWSER
Emails, phone numbers, card numbers, and social security or national insurance numbers are detected and blacked out before the screenshot is uploaded. The redaction happens locally, on your machine, not on our servers. Available on every plan, not gated behind an enterprise contract.

FOUR MORE WAYS IN
Most process knowledge is not a clean browser walkthrough. It is in a call that already happened, a document that half-covers the process, or in the head of the person about to go on leave. So the web app also builds an SOP from:
- A spoken or typed description, even a single line
- An uploaded PDF, Word, or PowerPoint file
- A pasted meeting transcript or an uploaded recording
- Writing it by hand, with no AI involved at all

All five land in the same review pipeline and the same searchable library.

IT STAYS ACCURATE
Draft approval, where nobody approves their own change. Per-team and per-SOP access. Scheduled re-verification so procedures do not go quietly stale. Version history with restore. Analytics showing which searches returned nothing, so you can see what is still undocumented.

WHAT IT COSTS
Free plan: 5 SOPs, no credit card, screen recording included, and scheduled review cycles so your procedures do not go quietly stale.
Sendabrief Pro: $49/month flat, unlimited SOPs and unlimited members. No per-seat fee, and no AI credits to run out of.

TRY IT WITHOUT AN ACCOUNT
Generate a complete SOP at sendabrief.com/try with no signup and no card, and read the whole thing before deciding anything.

WHAT PEOPLE USE IT FOR
- Writing standard operating procedures (SOPs)
- New hire onboarding documentation
- Step-by-step how-to guides and work instructions
- Software instructions and internal tool walkthroughs
- Process documentation for audits and due diligence
- Capturing a leaver's knowledge before their last day
- Client onboarding for agencies and consultancies
- Handover documentation

REQUIREMENTS
Chrome, and browser-based workflows. Desktop applications outside the browser are not captured.
```

### Homepage URL

`https://sendabrief.com/solutions/screen-recording-to-sop`

Not the homepage. It matches the intent of someone reading a screen-capture
listing and it sets accurate expectations about what is captured and what is not.
Add a UTM once a convention exists so store traffic is attributable; see
`docs/measurement-gaps.md`.

### Support URL

`https://sendabrief.com/solutions/screen-recording-to-sop` or
`mailto:support@sendabrief.com`.

---

## Privacy tab

### Single purpose

> Records a browser workflow as a sequence of annotated screenshots, one per click, with optional voice narration, and turns it into a written standard operating procedure in the user's Sendabrief account.

### Permission justifications

- **activeTab, tabs:** to know which tab is being recorded and to capture a
  screenshot of it on each click.
- **scripting:** to inject the click listener that identifies the element the
  user clicked, so the screenshot can be annotated.
- **storage, unlimitedStorage:** to hold the in-progress recording, its
  screenshots, and the account connection token locally until upload.
- **sidePanel:** the recording controls are a side panel so they do not obstruct
  the workflow being recorded.
- **offscreen:** microphone recording for optional narration needs a document
  that outlives the side panel.
- **host permissions (`<all_urls>`):** the user chooses which site to document,
  and that can be any internal tool or web app. The extension only activates
  during a recording the user explicitly starts. Broad host permissions are a
  common cause of rejection and review delay, so this justification matters.

### Data use disclosures

Tick **Website content** (screenshots and narration audio), **User activity**
(which elements were clicked), and **Personally identifiable information**, since
a screenshot can incidentally contain it. The local redaction is best effort, so
disclose it rather than claim it cannot happen. Then tick all three
certifications.

### Privacy policy URL

`https://sendabrief.com/privacy`

---

## Screenshots

All five are in `store-assets/`, already at 1280x800, generated from real product
output rather than mockups. Upload in this order, because most people look at the
first one and nothing else.

| Order | File | Shows |
|---|---|---|
| 1 | `screenshot-1-the-output.png` | The finished SOP. The output is the product, so it leads. |
| 2 | `screenshot-2-annotated-step.png` | One captured step at full resolution, box and badge on the clicked control. |
| 3 | `screenshot-3-redaction.png` | Email, phone, card and tax ID blacked out. Nobody expects this from a free tool. |
| 4 | `screenshot-4-five-inputs.png` | The five input methods, showing the extension is one path into something larger. |
| 5 | `screenshot-5-decision-branches.png` | If/then branches, which competitors gate behind Enterprise. |

Promo tile: `store-assets/promo-tile-440x280.png`.

`store-assets/screenshot-extension-connected.png` is a spare if you want to swap
one out. Five is the store maximum.

---

## Do not claim

- Any user count, rating, or customer logo. There are none yet, and inventing
  them is both a policy violation and the exact problem that got the old
  marketing copy deleted.
- Video recording of any kind.
- Desktop or non-browser capture.
- That it is the only tool that turns a meeting into an SOP. Whale, Hinto, and
  Guidde do that too.
- Any competitor statistic as if it were ours. Scribe's "94% of the Fortune 500"
  and "35 hours saved" are Scribe's claims about Scribe.

## Why this channel is worth the effort

The Chrome Web Store is a search engine with its own ranking, and it is the
fastest real traffic channel available to Sendabrief right now:

- The extension is free on every plan, including the free tier, so there is no
  paywall between a store visitor and the product working.
- Store search intent is high: someone typing "SOP generator" is looking for
  exactly this.
- Competitors are winning here at scale. Scribe's listing reports 1,000,000 users
  and 4.8 from 832 ratings, and Tango is reportedly past 400,000 installs. That
  is proof of category demand, not a reason to give up.
