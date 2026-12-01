# SendABrief

SendABrief turns the way a team already explains its work into SOPs people can actually follow. You can type a rough description, record your voice, paste a meeting transcript, upload a PDF, Word file or slide deck, or click through the task in your browser with the Chrome extension. A few seconds later you have a step by step procedure with screenshots, ready to edit, assign, translate and share.

It's live at [sendabrief.com](https://sendabrief.com) with registered users.

## Stack

- Next.js 14 (App Router) and TypeScript, deployed on Vercel
- Supabase for Postgres, auth and storage, with Row Level Security on every table
- Anthropic API for generation (Claude Sonnet for full SOPs, Haiku for the smaller jobs)
- Groq Whisper large v3 for transcribing voice notes and recordings
- Lemon Squeezy for subscriptions, Resend for email, PostHog for product analytics
- Tailwind, Radix UI and Framer Motion on the front end
- Vitest for tests
- A Manifest V3 Chrome extension written in TypeScript
- A Zapier integration on top of the public API

## Repository layout

```
src/
  app/            routes: marketing pages, dashboard, public share pages, API
    actions/      server actions, one per user action (create-team, approve-sop-draft...)
    api/          route handlers: generation, extension, public v1 API, webhooks, cron
  features/       one folder per product area: sop-generator, sop-library,
                  sop-review, sop-translation, conflict-resolution, billing,
                  client-sharing, webhooks, api-keys, admin-analytics...
  lib/            generation core, streaming parser, API auth, plan gates,
                  document parsers, Lemon Squeezy helpers
supabase/
  migrations/     63 ordered migrations: schema, RLS policies, functions
extension/        the Chrome extension (background, content script, offscreen, popup)
zapier-integration/
scripts/          eval and test scripts for prompts and input types
```

## How an SOP gets generated

Every text shaped input (a typed description, a transcribed voice note, a meeting transcript) goes through one module, `src/lib/sop-generation.ts`. Uploaded files go through `document-extraction.ts` first, which has its own parsers for PDF, DOCX and PPTX and keeps the embedded images within a size budget.

The model is asked to answer through a tool call with a fixed schema instead of free text, so the output is always structured: title, purpose, steps, warnings and so on. The response is streamed, and `partial-json.ts` parses the tool input while it's still incomplete. That's how the UI can show steps appearing one by one instead of a spinner for 30 seconds.

`sop-generation.ts` is deliberately a plain module and not a `"use server"` file. In Next.js every export of a server action file becomes a POST endpoint anyone can call from the browser, so putting an unauthenticated generation function there would give the whole internet free access to a paid model. Each caller does its own gate first: signed-in users go through an auth check, and the public `/try` page goes through a per IP quota.

## The Chrome extension

The extension records a workflow as clicks and screenshots, not video. The content script captures each click and the element it hit, the background worker takes the screenshot, and an offscreen document handles audio when the user narrates. The session is uploaded and turned into an SOP with one image per step. The web app talks to the extension through `externally_connectable`, which is limited to sendabrief.com.

## Security decisions

- **RLS on every table.** Workspaces, teams and SOPs are isolated in Postgres, not just hidden in the UI.
- **API keys are stored as SHA-256 hashes.** The raw key is shown once when you create it. The public API looks up the hash and applies a rate limit of 100 requests per minute per key.
- **Billing webhooks are verified.** Lemon Squeezy events are checked against their HMAC signature before any plan changes.
- **Outgoing webhooks are signed.** Customers get an HMAC SHA-256 signature with each event so they can check it came from SendABrief.
- **Plan limits are enforced on the server** in `plan-gates.ts`, never only in the UI.

## Other features

- Team workspaces with roles, invites and guest access
- Review queue: AI drafts wait for approval before they reach the team
- Conflict detection when a new SOP contradicts an existing one
- Translations that go through the same approval flow
- Assigning SOPs as tasks and tracking who acknowledged them
- Client sharing with tokens and public share pages
- PDF and DOCX export
- A daily Vercel cron that sends lifecycle emails through Resend, like onboarding nudges

## Running it locally

```bash
npm install
# .env.local needs the Supabase URL and keys, ANTHROPIC_API_KEY, GROQ_API_KEY,
# Lemon Squeezy keys and the PostHog key
npm run dev
```

```bash
npm test        # vitest
npm run lint    # next lint plus a copy check
```

To build the extension, run `npm install` and `npm run build` inside `extension/`, then load the folder as an unpacked extension in Chrome.
