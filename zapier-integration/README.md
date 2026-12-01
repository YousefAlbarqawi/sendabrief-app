# Sendabrief — Zapier Integration

Sendabrief's official [Zapier Platform](https://platform.zapier.com/) app. Lives as a standalone
sub-project (like `../extension`) because Zapier apps are pushed to Zapier's own servers via the
`zapier` CLI, not deployed alongside the Next.js app.

It's a thin wrapper around Sendabrief's public REST API (`https://sendabrief.com/api/v1`) —
every trigger, search, and create here just calls an endpoint that already exists and is
documented at Settings → API / Settings → Webhooks in the app.

## What it exposes

**Triggers** (REST Hook — instant, not polling; each subscribes by registering a webhook via
`POST /api/v1/webhooks` scoped to one event, and unsubscribes via `DELETE /api/v1/webhooks/:id`
when the Zap is turned off):

- New SOP Created (`sop.created`)
- SOP Updated (`sop.updated`)
- SOP Deleted (`sop.deleted`)
- SOP Viewed (`sop.viewed`)
- SOP Acknowledged / Mark as Read (`sop.acknowledged`)

The last two are the ones worth calling out — they expose Sendabrief's read-confirmation and
staleness signal as first-class Zap triggers, not just CRUD.

**Creates:** Create SOP, Update SOP.
**Searches:** Find SOP (by ID — chain this before Update SOP to look up an ID first).

**Auth:** a single "Sendabrief API Key" field — the same `sb_...` key generated at
Settings → API (Sendabrief Pro required).

## Local development

```bash
cd zapier-integration
npm install
npm test
```

Tests stub all HTTP calls with `nock` — no live Sendabrief credentials or network access needed
to run them.

## Publishing (not done by this commit — requires your own Zapier account)

This code has not been pushed to Zapier's platform. That requires a Zapier developer account and
the `zapier` CLI logged in as you — neither of which an agent can do on your behalf. To ship it:

```bash
npm install -g zapier-platform-cli
zapier login
zapier register "Sendabrief"   # first time only — creates the app on Zapier's platform
zapier link                    # links this directory to the app it just created
zapier push                    # uploads this version
zapier promote 1.0.0           # after testing in the Zapier editor, promote out of draft
```

After `zapier register`, invite your own account as a tester (`zapier users:add <email> 1.0.0`)
so you can try it end-to-end in the Zap editor before promoting or submitting for public listing.

`npx zapier validate` passes with no structural errors and no blocking Publishing Tasks. It still
flags a few non-blocking Warnings worth addressing before a public App Directory submission
(none of these affect functionality):

- `sop_id` fields on Find SOP / Update SOP could use a dynamic dropdown instead of free text —
  would need a "list SOPs" search added first.
- `cleanInputData: false` recommended on each trigger/create for more predictable payloads.
- `zapier-platform-core` is pinned to `16.4.0`; bump to latest before submitting.
