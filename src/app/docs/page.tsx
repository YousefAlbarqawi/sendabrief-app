import type { Metadata } from "next";
import { Key } from "lucide-react";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { JsonLd, buildBreadcrumbSchema } from "@/components/JsonLd";
import { WEBHOOK_EVENTS, WEBHOOK_EVENT_LABELS } from "@/lib/webhook-events";
import { INPUT_TYPES } from "@/types/supabase";
import styles from "./docs.module.css";
import { PageAnalytics } from "@/components/PageAnalytics";

const docsArticleSchema = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "Sendabrief REST API Documentation",
  description:
    "Reference for the Sendabrief REST API. Manage SOPs programmatically with Bearer token authentication.",
  url: "https://sendabrief.com/docs",
  inLanguage: "en-US",
  author: { "@type": "Organization", name: "Sendabrief" },
  publisher: { "@id": "https://sendabrief.com/#organization" },
  proficiencyLevel: "Expert",
} as const;

export const metadata: Metadata = {
  // No brand suffix here: the root layout's title template appends
  // " | Sendabrief" already, and spelling it out twice rendered
  // "API Documentation | Sendabrief | Sendabrief".
  title: "API Documentation",
  description:
    "Sendabrief REST API reference. Create, read, update, and delete SOPs programmatically. Bearer token auth, JSON responses, available on Sendabrief Pro.",
  alternates: { canonical: "https://sendabrief.com/docs" },
  openGraph: {
    title: "API Documentation | Sendabrief",
    description:
      "Sendabrief REST API reference. CRUD SOPs programmatically with Bearer token auth. Available on Sendabrief Pro. Full endpoint reference with curl examples.",
    url: "https://sendabrief.com/docs",
    type: "website",
    // Next.js replaces the whole `openGraph` object rather than merging it, so
    // `images` has to be restated here or the page ships with no og:image at
    // all. Points at the root card since this page has no bespoke one.
    images: ["/opengraph-image"],
  },
  twitter: {
    title: "API Documentation | Sendabrief",
    description:
      "Sendabrief REST API: create, read, update, and delete SOPs programmatically. Sendabrief Pro. Full curl examples.",
  },
};

// ── Static data ────────────────────────────────────────────────────────────

const BASE_URL = "https://sendabrief.com/api/v1";

interface Endpoint {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  summary: string;
  description: string;
  queryParams?: Array<{ name: string; type: string; required: boolean; desc: string }>;
  requestBody?: string;
  /** Compact single-line body for the curl example, when it differs from requestBody. */
  curlBody?: string;
  responseBody: string;
  errorCodes?: Array<{ status: number; code: string; reason: string }>;
}

const SOP_RESPONSE_EXAMPLE = `{
  "id": "uuid",
  "title": "Onboard a new client",
  "trigger": "When a contract is signed",
  "steps": [
    { "id": "step-uuid", "order": 1, "type": "step", "text": "Send welcome email" },
    { "id": "step-uuid-2", "order": 2, "type": "end", "text": "Client onboarded" }
  ],
  "roles": ["Account Manager"],
  "description": null,
  "definitions": [],
  "input_type": "transcript",
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T00:00:00Z",
  "verified_at": "2024-01-01T00:00:00Z",
  "share_token": "shr_abc123",
  "content_version": 1,
  "unattached_media": [],
  "folder_id": null,
  "review_cadence": "none",
  "assigned_verifier_id": null,
  "review_due_at": null,
  "require_review": false,
  "tags": [{ "id": "uuid", "name": "Onboarding" }]
}`;

const ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: "/sops",
    summary: "List SOPs",
    description: "Returns a paginated list of all SOPs in your workspace, ordered by last-updated descending.",
    queryParams: [
      { name: "page",  type: "integer", required: false, desc: "Page number (default: 1)" },
      { name: "limit", type: "integer", required: false, desc: "Results per page, 1–100 (default: 20)" },
    ],
    responseBody: `{
  "data": [
${SOP_RESPONSE_EXAMPLE.split("\n").map((l) => "    " + l).join("\n")}
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}`,
    errorCodes: [
      { status: 401, code: "MISSING_AUTH",    reason: "No Authorization header provided" },
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 403, code: "PLAN_REQUIRED",   reason: "Workspace is not on the Sendabrief Pro plan" },
      { status: 429, code: "RATE_LIMITED",    reason: "100 req/min exceeded" },
    ],
  },
  {
    method: "POST",
    path: "/sops",
    summary: "Create a SOP",
    description: "Creates a new SOP from structured JSON. Does not use AI generation, steps are stored exactly as provided. Goes through the same create path as the dashboard, so it's versioned and counted the same way.",
    requestBody: `{
  "title": "Onboard a new client",          // required
  "steps": [                                 // required, non-empty - see "Step object" below
    { "text": "Send welcome email" },
    { "text": "Schedule kickoff call" }
  ],
  "trigger": "When a contract is signed",   // optional
  "roles": ["Account Manager"],             // optional
  "description": "Free-text description",   // optional
  "definitions": [],                        // optional, glossary entries: [{ "term", "definition" }]
  "input_type": "transcript"                // optional, default "transcript" - see allowed values below
}`,
    curlBody: `'{"title":"My SOP","steps":[{"text":"First step"}]}'`,
    responseBody: `{
  "data": ${SOP_RESPONSE_EXAMPLE.split("\n").map((l, i) => (i === 0 ? l : "  " + l)).join("\n")}
}`,
    errorCodes: [
      { status: 400, code: "VALIDATION_ERROR", reason: "title missing, steps empty/invalid, or input_type not recognized" },
      { status: 401, code: "INVALID_API_KEY",  reason: "Key not found or revoked" },
      { status: 403, code: "PLAN_REQUIRED",    reason: "Sendabrief Pro plan required" },
      { status: 429, code: "RATE_LIMITED",     reason: "100 req/min exceeded" },
    ],
  },
  {
    method: "GET",
    path: "/sops/:id",
    summary: "Get a SOP",
    description: "Fetches a single SOP by its UUID. The SOP must belong to the authenticated workspace.",
    responseBody: `{
  "data": ${SOP_RESPONSE_EXAMPLE.split("\n").map((l, i) => (i === 0 ? l : "  " + l)).join("\n")}
}`,
    errorCodes: [
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",       reason: "SOP does not exist or belongs to a different workspace" },
    ],
  },
  {
    method: "PATCH",
    path: "/sops/:id",
    summary: "Update a SOP",
    description: "Partially updates a SOP. Only the fields you include are changed, omit any field to leave it unchanged. Snapshots the current content into version history before applying, same as an edit made from the dashboard.",
    requestBody: `{
  "title": "Updated title",           // optional
  "trigger": "New trigger text",      // optional, pass null to clear
  "steps": [                          // optional, replaces all steps - see "Step object" below
    { "text": "Updated step one" }
  ],
  "roles": ["Manager"],               // optional, replaces roles array
  "description": "Updated description", // optional, pass null to clear
  "definitions": [],                  // optional, replaces definitions array
  "input_type": "meeting"             // optional - see allowed values below
}`,
    curlBody: `'{"title":"Updated title"}'`,
    responseBody: `{
  "data": ${SOP_RESPONSE_EXAMPLE.split("\n").map((l, i) => (i === 0 ? l : "  " + l)).join("\n")}
}`,
    errorCodes: [
      { status: 400, code: "VALIDATION_ERROR", reason: "Request body empty, or a provided field is invalid" },
      { status: 401, code: "INVALID_API_KEY",  reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",        reason: "SOP does not exist in this workspace" },
      { status: 409, code: "REVIEW_REQUIRED",  reason: "SOP has require_review set - update it from the dashboard instead" },
    ],
  },
  {
    method: "DELETE",
    path: "/sops/:id",
    summary: "Delete a SOP",
    description: "Permanently deletes a SOP. This action cannot be undone.",
    responseBody: `{
  "deleted": true,
  "id": "uuid"
}`,
    errorCodes: [
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",       reason: "SOP does not exist in this workspace" },
    ],
  },
  {
    method: "GET",
    path: "/webhooks",
    summary: "List webhooks",
    description: "Returns every webhook endpoint registered in your workspace. The signing secret is never included here, only at creation time.",
    responseBody: `{
  "data": [
    {
      "id": "uuid",
      "name": "Zapier",
      "url": "https://hooks.zapier.com/...",
      "events": ["sop.created", "sop.updated"],
      "enabled": true,
      "created_at": "2024-01-01T00:00:00Z",
      "last_triggered_at": "2024-01-02T00:00:00Z"
    }
  ]
}`,
    errorCodes: [
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 403, code: "PLAN_REQUIRED",   reason: "Workspace is not on the Sendabrief Pro plan" },
    ],
  },
  {
    method: "POST",
    path: "/webhooks",
    summary: "Register a webhook",
    description: "Registers a new webhook endpoint. This is what lets an automation platform (Zapier, Make, your own service) subscribe itself instead of a human clicking through the dashboard - see the Webhooks section below for the event catalog and signature verification.",
    requestBody: `{
  "url": "https://your-endpoint.example.com/hooks",  // required (Zapier's "targetUrl" also accepted)
  "events": ["sop.created", "sop.updated"],           // required, at least one - see event catalog below
  "name": "My integration"                            // optional, defaults to "API-registered webhook"
}`,
    curlBody: `'{"url":"https://your-endpoint.example.com/hooks","events":["sop.created"]}'`,
    responseBody: `{
  "data": {
    "id": "uuid",
    "name": "My integration",
    "url": "https://your-endpoint.example.com/hooks",
    "events": ["sop.created"],
    "enabled": true,
    "created_at": "2024-01-01T00:00:00Z",
    "last_triggered_at": null,
    "secret": "whsec_..."
  }
}`,
    errorCodes: [
      { status: 400, code: "VALIDATION_ERROR", reason: "url missing, events empty/unrecognized, or the URL fails validation (e.g. points at a private/internal address)" },
      { status: 401, code: "INVALID_API_KEY",  reason: "Key not found or revoked" },
      { status: 403, code: "PLAN_REQUIRED",    reason: "Sendabrief Pro plan required" },
    ],
  },
  {
    method: "GET",
    path: "/webhooks/:id",
    summary: "Get a webhook",
    description: "Fetches a single webhook by its UUID. Never includes the signing secret.",
    responseBody: `{
  "data": {
    "id": "uuid",
    "name": "Zapier",
    "url": "https://hooks.zapier.com/...",
    "events": ["sop.created"],
    "enabled": true,
    "created_at": "2024-01-01T00:00:00Z",
    "last_triggered_at": null
  }
}`,
    errorCodes: [
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",       reason: "Webhook does not exist in this workspace" },
    ],
  },
  {
    method: "PATCH",
    path: "/webhooks/:id",
    summary: "Update a webhook",
    description: "Partially updates a webhook's name, URL, subscribed events, or enabled state.",
    requestBody: `{
  "name": "New name",                     // optional
  "url": "https://new-endpoint.example",  // optional, re-validated
  "events": ["sop.deleted"],              // optional, replaces the events array
  "enabled": false                        // optional, pause without deleting
}`,
    curlBody: `'{"enabled":false}'`,
    responseBody: `{
  "data": {
    "id": "uuid",
    "name": "New name",
    "url": "https://new-endpoint.example",
    "events": ["sop.deleted"],
    "enabled": false,
    "created_at": "2024-01-01T00:00:00Z",
    "last_triggered_at": null
  }
}`,
    errorCodes: [
      { status: 400, code: "VALIDATION_ERROR", reason: "Request body empty, or a provided field is invalid" },
      { status: 401, code: "INVALID_API_KEY",  reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",        reason: "Webhook does not exist in this workspace" },
    ],
  },
  {
    method: "DELETE",
    path: "/webhooks/:id",
    summary: "Delete a webhook",
    description: "Unsubscribes and permanently deletes a webhook. This is the \"unsubscribe\" half of the Zapier REST Hook contract.",
    responseBody: `{
  "deleted": true,
  "id": "uuid"
}`,
    errorCodes: [
      { status: 401, code: "INVALID_API_KEY", reason: "Key not found or revoked" },
      { status: 404, code: "NOT_FOUND",       reason: "Webhook does not exist in this workspace" },
    ],
  },
];

const ERROR_CODES = [
  { code: "MISSING_AUTH",    status: 401, desc: "No Authorization header was sent." },
  { code: "INVALID_KEY_FORMAT", status: 401, desc: "Key does not start with sb_ or is the wrong length." },
  { code: "INVALID_API_KEY", status: 401, desc: "Key not found in database or has been revoked." },
  { code: "KEY_REVOKED",     status: 401, desc: "Key exists but was explicitly revoked." },
  { code: "PLAN_REQUIRED",   status: 403, desc: "The workspace is not on the Sendabrief Pro plan." },
  { code: "RATE_LIMITED",    status: 429, desc: "More than 100 requests in the last 60 seconds." },
  { code: "NOT_FOUND",       status: 404, desc: "The requested resource does not exist in this workspace." },
  { code: "VALIDATION_ERROR",status: 400, desc: "The request body failed validation." },
  { code: "REVIEW_REQUIRED", status: 409, desc: "The SOP has require_review set and can't be updated directly." },
  { code: "INTERNAL_ERROR",  status: 500, desc: "Unexpected server error." },
];

const STEP_FIELDS: Array<{ name: string; type: string; desc: string }> = [
  { name: "id",                  type: "string",  desc: "Stable identity for the step. Generated for you if omitted - required if a decision step's branch needs to target this step." },
  { name: "text",                type: "string",  desc: "Required. Plain-text instruction for this step." },
  { name: "type",                type: "string",  desc: "\"step\" (default), \"decision\", or \"end\"." },
  { name: "richText",            type: "string",  desc: "Optional rich-text HTML rendered instead of text when present." },
  { name: "branches",            type: "array",   desc: "Only meaningful when type is \"decision\": [{ id, label, targetStepId }]. targetStepId: null ends the procedure on that answer." },
  { name: "sla",                 type: "string",  desc: "Free-text timing expectation, e.g. \"Within 24 hours\"." },
  { name: "screenshotUrl",       type: "string",  desc: "Annotated screenshot URL for this step." },
  { name: "annotationBox",       type: "object",  desc: "{ x, y, width, height } in fractional (0-1) coordinates, paired with screenshotUrl." },
  { name: "narrationTranscript", type: "string",  desc: "Voice narration captured for this step during a screen recording." },
  { name: "sourceDocRef",        type: "object",  desc: "{ fileName, page?, section? } - which uploaded document this step came from." },
  { name: "extractedMediaUrl",   type: "string",  desc: "Image/diagram carried over from a source document." },
];

const METHOD_CLASS: Record<string, string> = {
  GET:    styles.methodGet,
  POST:   styles.methodPost,
  PATCH:  styles.methodPatch,
  DELETE: styles.methodDelete,
};

// ── Page ───────────────────────────────────────────────────────────────────

export default function DocsPage(): JSX.Element {
  return (
    <>
      <JsonLd data={docsArticleSchema} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", url: "https://sendabrief.com" },
          { name: "API Documentation", url: "https://sendabrief.com/docs" },
        ])}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="docs" />
      <main className={styles.main}>
        {/* ── Sidebar nav ── */}
        <aside className={styles.sidebar}>
          <nav aria-label="Documentation navigation">
            <p className={styles.sidebarSection}>Overview</p>
            <a href="#introduction"   className={styles.sidebarLink}>Introduction</a>
            <a href="#authentication" className={styles.sidebarLink}>Authentication</a>
            <a href="#base-url"       className={styles.sidebarLink}>Base URL</a>
            <a href="#rate-limiting"  className={styles.sidebarLink}>Rate limiting</a>
            <a href="#cors"           className={styles.sidebarLink}>CORS</a>
            <a href="#step-object"    className={styles.sidebarLink}>Step object</a>
            <a href="#webhooks"       className={styles.sidebarLink}>Webhooks</a>
            <a href="#errors"         className={styles.sidebarLink}>Errors</a>

            <p className={styles.sidebarSection}>Endpoints</p>
            {ENDPOINTS.map((ep) => (
              <a
                key={`${ep.method}-${ep.path}`}
                href={`#${ep.method.toLowerCase()}-${ep.path.replace(/[/:]/g, "-").replace(/^-|-$/g, "")}`}
                className={styles.sidebarLink}
              >
                <span className={`${styles.sidebarBadge} ${METHOD_CLASS[ep.method]}`}>{ep.method}</span>
                {ep.path}
              </a>
            ))}
          </nav>
        </aside>

        {/* ── Content ── */}
        <div className={styles.content}>

          {/* ── Introduction ── */}
          <section id="introduction" className={styles.section}>
            <h1 className={styles.pageTitle}>API Documentation</h1>
            <p className={styles.lead}>
              The Sendabrief REST API lets you manage SOPs programmatically, create, read, update, and delete
              SOPs from any language or tool. It&apos;s available on the{" "}
              <Link href="/pricing" className={styles.link}>Sendabrief Pro plan</Link>.
            </p>
            <div className={styles.callout}>
              <span className={styles.calloutIcon}><Key size={18} aria-hidden="true" /></span>
              <p>
                You need an API key to use this API.{" "}
                <Link href="/dashboard/settings/api" className={styles.link}>
                  Generate one in your settings →
                </Link>
              </p>
            </div>
          </section>

          {/* ── Authentication ── */}
          <section id="authentication" className={styles.section}>
            <h2 className={styles.h2}>Authentication</h2>
            <p className={styles.body}>
              Every request must include an <code className={styles.code}>Authorization</code> header with a Bearer token:
            </p>
            <pre className={styles.codeBlock}>{`Authorization: Bearer sb_your_api_key_here`}</pre>
            <p className={styles.body}>
              API keys are scoped to a workspace and carry Sendabrief Pro permissions. Keys are shown only once
              when created, store them securely (e.g. an environment variable). You can revoke a key at any
              time from{" "}
              <Link href="/dashboard/settings/api" className={styles.link}>Settings → API</Link>.
            </p>
          </section>

          {/* ── Base URL ── */}
          <section id="base-url" className={styles.section}>
            <h2 className={styles.h2}>Base URL</h2>
            <pre className={styles.codeBlock}>{BASE_URL}</pre>
            <p className={styles.body}>All endpoints are relative to this base URL.</p>
          </section>

          {/* ── Rate limiting ── */}
          <section id="rate-limiting" className={styles.section}>
            <h2 className={styles.h2}>Rate limiting</h2>
            <p className={styles.body}>
              Each API key is limited to <strong>100 requests per 60-second window</strong> (sliding). Every response
              includes the following headers:
            </p>
            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <span>Header</span>
                <span>Description</span>
              </div>
              {[
                { h: "X-RateLimit-Limit",     d: "Maximum requests allowed per window (100)" },
                { h: "X-RateLimit-Remaining", d: "Requests remaining in the current window" },
                { h: "X-RateLimit-Reset",     d: "Unix timestamp (ms) when the window resets" },
              ].map(({ h, d }) => (
                <div key={h} className={styles.tableRow}>
                  <code className={styles.code}>{h}</code>
                  <span>{d}</span>
                </div>
              ))}
            </div>
            <p className={styles.body}>
              When the limit is exceeded, the API returns <code className={styles.code}>429 Too Many Requests</code>{" "}
              with error code <code className={styles.code}>RATE_LIMITED</code>.
            </p>
          </section>

          {/* ── CORS ── */}
          <section id="cors" className={styles.section}>
            <h2 className={styles.h2}>CORS</h2>
            <p className={styles.body}>
              All API endpoints support cross-origin requests from any origin. The API returns the following CORS headers:
            </p>
            <pre className={styles.codeBlock}>{`Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Authorization, Content-Type`}</pre>
            <p className={styles.body}>
              Preflight <code className={styles.code}>OPTIONS</code> requests are handled automatically on all routes.
            </p>
          </section>

          {/* ── Step object ── */}
          <section id="step-object" className={styles.section}>
            <h2 className={styles.h2}>Step object</h2>
            <p className={styles.body}>
              Each entry in a SOP&apos;s <code className={styles.code}>steps</code> array accepts the following fields.
              Only <code className={styles.code}>text</code> is required, everything else is optional and passed
              through as-is when present, this is the same step shape the dashboard editor writes.
            </p>
            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <span>Field</span>
                <span>Type</span>
                <span>Description</span>
              </div>
              {STEP_FIELDS.map((f) => (
                <div key={f.name} className={styles.tableRow}>
                  <code className={styles.code}>{f.name}</code>
                  <span className={styles.typeChip}>{f.type}</span>
                  <span>{f.desc}</span>
                </div>
              ))}
            </div>
            <p className={styles.body}>
              <code className={styles.code}>order</code> is always recomputed from the step&apos;s position in the
              array, it isn&apos;t settable directly.
            </p>
            <h3 className={styles.h3}>Allowed <code className={styles.code}>input_type</code> values</h3>
            <pre className={styles.codeBlock}>{INPUT_TYPES.join(", ")}</pre>
          </section>

          {/* ── Webhooks ── */}
          <section id="webhooks" className={styles.section}>
            <h2 className={styles.h2}>Webhooks</h2>
            <p className={styles.body}>
              Subscribe to SOP lifecycle events using the endpoints below, or from{" "}
              <Link href="/dashboard/settings/webhooks" className={styles.link}>Settings → Webhooks</Link>.
              Each event fires regardless of whether the change came from the dashboard or the API.
            </p>
            <h3 className={styles.h3}>Event catalog</h3>
            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <span>Event</span>
                <span>Description</span>
              </div>
              {WEBHOOK_EVENTS.map((event) => (
                <div key={event} className={styles.tableRow}>
                  <code className={styles.code}>{event}</code>
                  <span>{WEBHOOK_EVENT_LABELS[event]}</span>
                </div>
              ))}
            </div>
            <h3 className={styles.h3}>Payload</h3>
            <pre className={styles.codeBlock}>{`{
  "id": "uuid",
  "event": "sop.created",
  "created_at": "2024-01-01T00:00:00Z",
  "data": { /* the resource, same shape as the REST response */ }
}`}</pre>
            <h3 className={styles.h3}>Verifying the signature</h3>
            <p className={styles.body}>
              Every delivery includes an <code className={styles.code}>X-Sendabrief-Signature</code> header:
              <code className={styles.code}>sha256=&lt;hex digest&gt;</code>, an HMAC-SHA256 of the raw request
              body using the webhook&apos;s signing secret (returned once, at creation time). Recompute the HMAC
              over the exact bytes you received and compare, don&apos;t re-serialize the parsed JSON first.
            </p>
            <p className={styles.body}>
              Failed deliveries are retried once. Delivery history (status code, success/failure) is visible from{" "}
              <Link href="/dashboard/settings/webhooks" className={styles.link}>Settings → Webhooks</Link>.
            </p>
          </section>

          {/* ── Errors ── */}
          <section id="errors" className={styles.section}>
            <h2 className={styles.h2}>Errors</h2>
            <p className={styles.body}>
              All errors follow a consistent JSON shape:
            </p>
            <pre className={styles.codeBlock}>{`{
  "error": "Human-readable message",
  "code":  "MACHINE_READABLE_CODE"
}`}</pre>
            <p className={styles.body}>Use the <code className={styles.code}>code</code> field for programmatic error handling:</p>
            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <span>Code</span>
                <span>Status</span>
                <span>Meaning</span>
              </div>
              {ERROR_CODES.map(({ code, status, desc }) => (
                <div key={code} className={styles.tableRow}>
                  <code className={styles.code}>{code}</code>
                  <span className={styles.statusChip}>{status}</span>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </section>

          {/* ── Endpoints ── */}
          {ENDPOINTS.map((ep) => {
            const id = `${ep.method.toLowerCase()}-${ep.path.replace(/[/:]/g, "-").replace(/^-|-$/g, "")}`;
            return (
              <section key={id} id={id} className={styles.section}>
                <div className={styles.endpointHeader}>
                  <span className={`${styles.methodBadgeLg} ${METHOD_CLASS[ep.method]}`}>{ep.method}</span>
                  <code className={styles.endpointPath}>{ep.path}</code>
                  <h2 className={styles.endpointTitle}>{ep.summary}</h2>
                </div>

                <p className={styles.body}>{ep.description}</p>

                {ep.queryParams && (
                  <>
                    <h3 className={styles.h3}>Query parameters</h3>
                    <div className={styles.table}>
                      <div className={styles.tableHeader}>
                        <span>Parameter</span>
                        <span>Type</span>
                        <span>Required</span>
                        <span>Description</span>
                      </div>
                      {ep.queryParams.map((p) => (
                        <div key={p.name} className={styles.tableRow}>
                          <code className={styles.code}>{p.name}</code>
                          <span className={styles.typeChip}>{p.type}</span>
                          <span>{p.required ? "Yes" : "No"}</span>
                          <span>{p.desc}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {ep.requestBody && (
                  <>
                    <h3 className={styles.h3}>Request body</h3>
                    <pre className={styles.codeBlock}>{ep.requestBody}</pre>
                  </>
                )}

                <h3 className={styles.h3}>Response</h3>
                <pre className={styles.codeBlock}>{ep.responseBody}</pre>

                {ep.errorCodes && (
                  <>
                    <h3 className={styles.h3}>Error codes</h3>
                    <div className={styles.table}>
                      <div className={styles.tableHeader}>
                        <span>Status</span>
                        <span>Code</span>
                        <span>Reason</span>
                      </div>
                      {ep.errorCodes.map((e) => (
                        <div key={e.code} className={styles.tableRow}>
                          <span className={styles.statusChip}>{e.status}</span>
                          <code className={styles.code}>{e.code}</code>
                          <span>{e.reason}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <h3 className={styles.h3}>Example</h3>
                <pre className={styles.codeBlock}>{buildCurlExample(ep)}</pre>
              </section>
            );
          })}

        </div>
      </main>

      <PublicFooter />
    </>
  );
}

// ── Curl example builder ───────────────────────────────────────────────────

function buildCurlExample(ep: Endpoint): string {
  const url = `${BASE_URL}${ep.path.replace(":id", "<id>")}`;
  const lines: string[] = [
    `curl -X ${ep.method} "${url}" \\`,
    `  -H "Authorization: Bearer sb_your_key_here"`,
  ];
  if (ep.requestBody) {
    lines[lines.length - 1] += " \\";
    lines.push(`  -H "Content-Type: application/json" \\`);
    lines.push(`  -d ${ep.curlBody ?? "'{}'"}`);
  }
  return lines.join("\n");
}
