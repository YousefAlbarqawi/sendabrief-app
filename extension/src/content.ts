// Content script: watches clicks during an active recording session.
//
// Privacy rules enforced here (per SCREEN_RECORDING_INPUT_OVERVIEW.md):
//  - Only DOM labels are read (button text / aria-label / alt / title).
//    Keystrokes and the *value* of any input/textarea/contenteditable are
//    NEVER read or sent anywhere, for any field.
//  - Before a screenshot ever leaves the browser, visible text nodes in the
//    captured viewport are scanned with PII regexes (email, phone, SSN,
//    card number) and their on-screen rects are blacked out on the canvas.
//    This is DOM-based redaction (using live layout, not OCR) — always on,
//    no toggle.

// No imports in this file, on purpose: manifest.json loads content.js as a
// classic (non-module) script, since content_scripts don't support
// "type": "module". Even a type-only `import` gets compiled to a trailing
// `export {}` by tsc — which is a syntax error in a classic script and
// silently aborts the entire file before anything runs. Duplicating this
// tiny shape locally avoids that trap entirely.
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

let recordingActive = false;

const PII_PATTERNS: RegExp[] = [
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, // email
  /\b(?:\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, // phone
  /\b\d{3}-\d{2}-\d{4}\b/g, // SSN
  /\b(?:\d[ -]*?){13,19}\b/g, // card number (loose)
];

function isPii(text: string): boolean {
  return PII_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

// ── Frame geometry ──────────────────────────────────────────────────────────
//
// This script runs in every frame (manifest: all_frames), but
// chrome.tabs.captureVisibleTab only ever screenshots the TOP-level viewport.
// A rect measured inside an iframe is relative to that iframe's own viewport,
// so drawing it straight onto the screenshot puts the outline wherever the
// iframe's origin happens to be — i.e. in the wrong place on every embedded
// widget, editor, checkout frame, etc. The scale factor was wrong too, since
// it divided the screenshot width by the *iframe's* innerWidth.
//
// Fix: before annotating, each frame walks up the parent chain via
// postMessage, accumulating each iframe element's content-box origin, and
// learns the top frame's viewport size. Every rect is then translated into
// top-level viewport coordinates. postMessage works cross-origin, and the only
// data exchanged is geometry — no page content ever crosses a frame boundary.

interface FrameGeometry {
  /** Add to a local-viewport coordinate to get a top-viewport coordinate. */
  offsetX: number;
  offsetY: number;
  /** Top frame's viewport size in CSS px — what the screenshot actually shows. */
  viewportWidth: number;
  viewportHeight: number;
  /** False when the parent chain couldn't be fully resolved (best-effort draw). */
  exact: boolean;
}

const GEOMETRY_CHANNEL = "__sendabrief_frame_geometry__";
const GEOMETRY_TIMEOUT_MS = 500;

let geometryRequestSeq = 0;
const pendingGeometry = new Map<string, (geometry: FrameGeometry) => void>();

function localGeometry(exact: boolean): FrameGeometry {
  return {
    offsetX: 0,
    offsetY: 0,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    exact,
  };
}

function numeric(value: string | null | undefined): number {
  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Resolves this frame's offset into the top-level viewport. */
function getFrameGeometry(): Promise<FrameGeometry> {
  if (window === window.top) return Promise.resolve(localGeometry(true));

  const id = `${Date.now()}-${geometryRequestSeq++}`;
  return new Promise<FrameGeometry>((resolve) => {
    const timer = setTimeout(() => {
      pendingGeometry.delete(id);
      resolve(localGeometry(false));
    }, GEOMETRY_TIMEOUT_MS);

    pendingGeometry.set(id, (geometry) => {
      clearTimeout(timer);
      pendingGeometry.delete(id);
      resolve(geometry);
    });

    try {
      window.parent.postMessage({ channel: GEOMETRY_CHANNEL, kind: "request", id }, "*");
    } catch {
      clearTimeout(timer);
      pendingGeometry.delete(id);
      resolve(localGeometry(false));
    }
  });
}

/** `contentWindow` identity comparison is allowed cross-origin, so this finds
 *  the child frame element that sent a request regardless of its origin. */
function findFrameElement(source: Window): Element | null {
  const frames = document.querySelectorAll("iframe, frame");
  for (const frame of Array.from(frames)) {
    const candidate = frame as HTMLIFrameElement | HTMLFrameElement;
    if (candidate.contentWindow === source) return candidate;
  }
  return null;
}

async function answerGeometryRequest(event: MessageEvent, id: string): Promise<void> {
  const source = event.source as Window | null;
  if (!source) return;

  const frameEl = findFrameElement(source);
  const own = await getFrameGeometry();

  let offsetX = own.offsetX;
  let offsetY = own.offsetY;
  let exact = own.exact;

  if (frameEl) {
    // The child's viewport starts at the iframe's *content box*, so the
    // border and padding have to be added on top of the element's rect.
    const rect = frameEl.getBoundingClientRect();
    const style = window.getComputedStyle(frameEl);
    offsetX += rect.left + numeric(style.borderLeftWidth) + numeric(style.paddingLeft);
    offsetY += rect.top + numeric(style.borderTopWidth) + numeric(style.paddingTop);
  } else {
    exact = false;
  }

  source.postMessage(
    {
      channel: GEOMETRY_CHANNEL,
      kind: "response",
      id,
      offsetX,
      offsetY,
      viewportWidth: own.viewportWidth,
      viewportHeight: own.viewportHeight,
      exact,
    },
    "*"
  );
}

function handleGeometryMessage(event: MessageEvent): void {
  const data = event.data as Record<string, unknown> | null;
  if (!data || data.channel !== GEOMETRY_CHANNEL || typeof data.id !== "string") return;

  if (data.kind === "request") {
    void answerGeometryRequest(event, data.id);
    return;
  }

  if (data.kind === "response") {
    const resolve = pendingGeometry.get(data.id);
    if (!resolve) return;
    resolve({
      offsetX: typeof data.offsetX === "number" ? data.offsetX : 0,
      offsetY: typeof data.offsetY === "number" ? data.offsetY : 0,
      viewportWidth:
        typeof data.viewportWidth === "number" && data.viewportWidth > 0
          ? data.viewportWidth
          : window.innerWidth,
      viewportHeight:
        typeof data.viewportHeight === "number" && data.viewportHeight > 0
          ? data.viewportHeight
          : window.innerHeight,
      exact: data.exact === true,
    });
  }
}

function toTopViewport(rect: Rect, geometry: FrameGeometry): Rect {
  return {
    x: rect.x + geometry.offsetX,
    y: rect.y + geometry.offsetY,
    width: rect.width,
    height: rect.height,
  };
}

// ── Click target resolution ─────────────────────────────────────────────────
//
// event.target is the *deepest* node under the cursor: the <span> inside a
// button, the <path> inside an icon, a text wrapper inside a menu item. Its
// rect is a sliver of the control the person actually pressed, so the outline
// landed on the label or the icon rather than around the button. Resolve up to
// the nearest real control instead, with sanity checks so we don't jump to a
// wrapper that swallows half the page.

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "option",
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="option"]',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  "[onclick]",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/** A control taking more than this share of the viewport is almost certainly a
 *  layout wrapper that merely happens to match INTERACTIVE_SELECTOR. */
const MAX_TARGET_VIEWPORT_FRACTION = 0.5;
const MAX_ANCESTOR_HOPS = 8;

function rectOf(el: Element): Rect | null {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

function containsPoint(rect: Rect, point: Point, slack: number): boolean {
  return (
    point.x >= rect.x - slack &&
    point.x <= rect.x + rect.width + slack &&
    point.y >= rect.y - slack &&
    point.y <= rect.y + rect.height + slack
  );
}

/** Last-resort outline when nothing on the page yields a usable rect. */
function pointerBox(point: Point): Rect {
  return { x: point.x - 22, y: point.y - 14, width: 44, height: 28 };
}

/** Walks from the clicked node outward and picks the element whose box best
 *  represents "the thing that was pressed". Returns the element too, so the
 *  rect can be re-measured later against the same node. */
function resolveClickTarget(
  rawTarget: Element,
  point: Point | null
): { element: Element | null; rect: Rect } {
  const candidates: Element[] = [];

  const interactive =
    typeof rawTarget.closest === "function" ? rawTarget.closest(INTERACTIVE_SELECTOR) : null;
  if (interactive) candidates.push(interactive);

  let node: Element | null = rawTarget;
  for (let hop = 0; node && hop < MAX_ANCESTOR_HOPS; hop++) {
    if (!candidates.includes(node)) candidates.push(node);
    node = node.parentElement;
  }

  const measured = candidates
    .map((el) => ({ element: el, rect: rectOf(el) }))
    .filter((entry): entry is { element: Element; rect: Rect } => entry.rect !== null);

  const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
  const isSaneSize = (rect: Rect): boolean =>
    rect.width * rect.height <= viewportArea * MAX_TARGET_VIEWPORT_FRACTION;

  // 1. Right size and actually under the cursor.
  const best = measured.find(
    (entry) => isSaneSize(entry.rect) && (!point || containsPoint(entry.rect, point, 4))
  );
  if (best) return best;

  // 2. Under the cursor but oversized — e.g. a full-width clickable table row.
  //    Still the honest answer; better an accurate big box than a wrong small one.
  const containing = measured.find((entry) => point && containsPoint(entry.rect, point, 4));
  if (containing) return containing;

  // 3. Real coordinates that match nothing mean the rects are stale or the
  //    element is transformed out from under the cursor — the cursor is then
  //    the only trustworthy signal, so outline that instead of a box the
  //    person demonstrably did not press.
  if (point) return { element: null, rect: pointerBox(point) };

  // 4. Keyboard-driven or synthetic clicks have no coordinates at all.
  const sized = measured.find((entry) => isSaneSize(entry.rect));
  if (sized) return sized;
  return measured[0] ?? { element: null, rect: { x: 0, y: 0, width: 0, height: 0 } };
}

/** Never read input/textarea/contenteditable *values* — labels only. */
function getElementLabel(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria?.trim()) return aria.trim();

  const alt = el.getAttribute("alt");
  if (alt?.trim()) return alt.trim();

  const title = el.getAttribute("title");
  if (title?.trim()) return title.trim();

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    // For form fields, use the placeholder or associated <label>, never .value.
    const placeholder = el.getAttribute("placeholder");
    if (placeholder?.trim()) return placeholder.trim();
    const labelled = el.labels?.[0]?.textContent?.trim();
    if (labelled) return labelled;
    return el.type ? `${el.type} field` : "input field";
  }

  const text = (el.textContent ?? "").trim().replace(/\s+/g, " ");
  if (text) return text.slice(0, 120);

  return el.tagName.toLowerCase();
}

/** Finds visible text nodes near the click, in viewport coordinates, and
 *  returns rects for any that look like PII — to be redacted on the
 *  composited screenshot (which the background worker now builds; see
 *  ClickCapturedMessage in types.ts). */
function findPiiRects(): Rect[] {
  const rects: Rect[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const text = node.textContent?.trim();
      if (!text || text.length < 5) return NodeFilter.FILTER_SKIP;
      return isPii(text) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });

  let node: Node | null;
  while ((node = walker.nextNode())) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue; // off-screen
    rects.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
  }
  return rects;
}


// ── On-page recording indicator ─────────────────────────────────────────────
// A small always-on-top pill telling the person being recorded (or whoever's
// looking over their shoulder) that a capture is in progress. `pointer-events:
// none` keeps it from ever intercepting the very clicks it's announcing.
// It's hidden for the instant each screenshot is actually taken (see
// beginCapture/endCapture) so it never appears baked into a step's
// screenshot.

// ── Brand palette ──
// Values are the web app's design tokens from src/app/globals.css, so the
// on-page indicator and the annotated screenshots match the product the SOP
// ends up in. The app is light-only, hence no dark variants.
const BRAND_BACKGROUND = "hsl(0, 0%, 100%)"; // --background
const BRAND_FOREGROUND = "hsl(222, 84%, 5%)"; // --foreground
const BRAND_BORDER = "hsl(214, 32%, 91%)"; // --border
const BRAND_DESTRUCTIVE = "hsl(0, 84%, 60%)"; // --destructive

const OVERLAY_ID = "sendabrief-recording-indicator";
let overlayEl: HTMLDivElement | null = null;

/** Number of clicks currently mid-capture (hidden the overlay and are
 *  waiting on their CLICK_CAPTURED round trip to background). A plain
 *  boolean here used to let an OLDER click's "restore visibility" step fire
 *  while a NEWER click's screenshot was still being captured — two clicks
 *  close enough together (e.g. clicking through a quiz at a normal pace)
 *  would bake the indicator right into the newer click's screenshot. A
 *  count only re-shows the overlay once every in-flight capture has
 *  finished. */
let captureInFlight = 0;

function beginCapture(): void {
  captureInFlight += 1;
  if (overlayEl) overlayEl.style.visibility = "hidden";
}

/** Resolves after the browser has actually painted at least one frame —
 *  two rAF callbacks is the standard trick for this, since the first only
 *  guarantees a frame is ABOUT to render and the second only fires once
 *  that render has committed. A `visibility` mutation is invisible to
 *  chrome.tabs.captureVisibleTab (a real screenshot of composited pixels,
 *  not of the DOM) until the browser has actually painted it — awaiting a
 *  same-tick IPC round trip is not the same guarantee, and on at least one
 *  real page a click handled synchronously in the same task as our capture
 *  request `chrome.tabs.captureVisibleTab` came back with, still showed the
 *  overlay we'd just hidden. */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    requestAnimationFrame(() => requestAnimationFrame(done));
    // rAF never fires in a tab the browser has stopped rendering (hidden or
    // throttled). Without this the promise would hang forever and the step
    // would be silently dropped — the exact failure this whole pipeline is
    // built to make impossible. A capture in an unrendered tab is worthless
    // anyway, so time out and let it proceed rather than lose the step.
    setTimeout(done, 250);
  });
}

function endCapture(): void {
  captureInFlight = Math.max(0, captureInFlight - 1);
  if (captureInFlight === 0 && overlayEl && recordingActive) {
    overlayEl.style.visibility = "visible";
  }
}

function showRecordingOverlay(): void {
  if (overlayEl) {
    overlayEl.style.visibility = "visible";
    return;
  }
  if (!document.getElementById(`${OVERLAY_ID}-style`)) {
    const style = document.createElement("style");
    style.id = `${OVERLAY_ID}-style`;
    style.textContent = "@keyframes sb-rec-pulse{0%,100%{opacity:1}50%{opacity:.35}}";
    document.head.appendChild(style);
  }

  overlayEl = document.createElement("div");
  overlayEl.id = OVERLAY_ID;
  overlayEl.style.cssText = [
    "position:fixed",
    "top:14px",
    "left:50%",
    "transform:translateX(-50%)",
    "z-index:2147483647",
    "pointer-events:none",
    "display:flex",
    "align-items:center",
    "gap:8px",
    `background:${BRAND_BACKGROUND}`,
    `color:${BRAND_FOREGROUND}`,
    `border:1px solid ${BRAND_BORDER}`,
    "font:500 12px/1 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
    "padding:8px 14px",
    "border-radius:999px",
    "box-shadow:0 4px 16px rgba(15,23,42,0.12)",
  ].join(";");

  // Brand mark so the pill is unmistakably Sendabrief's, not a generic
  // "this tab is being captured" chrome indicator. Original black-on-white
  // logo — the pill supplies the same white surface the app's cards do.
  const mark = document.createElement("img");
  mark.src = chrome.runtime.getURL("icons/mark.png");
  mark.alt = "";
  mark.style.cssText = "width:17px;height:14px;object-fit:contain;flex-shrink:0";

  const dot = document.createElement("span");
  dot.style.cssText = `width:7px;height:7px;border-radius:50%;background:${BRAND_DESTRUCTIVE};animation:sb-rec-pulse 1.4s ease-in-out infinite;flex-shrink:0`;

  const label = document.createElement("span");
  label.textContent = "Recording your workflow · Sendabrief";

  overlayEl.append(mark, dot, label);
  document.documentElement.appendChild(overlayEl);
}

function removeRecordingOverlay(): void {
  overlayEl?.remove();
  overlayEl = null;
}

/**
 * Records one step: measures the page, then hands everything to the
 * background worker, which captures the screenshot, composites the
 * highlight/redaction, and stores the step.
 *
 * Driven by `pointerdown`, NOT `click`, and that is the entire point.
 *
 * A page reacts to a click inside its own click handler, which runs
 * synchronously and is free to rebuild the DOM outright. The quiz this was
 * debugged against does exactly that — `test-content.innerHTML = ...`,
 * destroying the very button that was pressed and painting the next
 * question in its place, all before the click event has finished
 * dispatching. But chrome.tabs.captureVisibleTab is asynchronous: the frame
 * Chrome actually samples is whatever is on screen once the browser process
 * reaches the request, which on that page was already the NEXT screen. The
 * step read "Click NEXT QUESTION" over a screenshot of the question after
 * it, with the highlight box stranded in blank space.
 *
 * No amount of re-measuring fixes that, because the wrong thing is the
 * pixels, not the rect. pointerdown fires when the button goes DOWN, before
 * the page has run any click handler at all, so the whole time the person
 * holds the mouse (typically 80-150ms) is head start for the capture to
 * sample a frame that still shows the screen they were looking at. The rect
 * and the pixels then come from the same moment by construction — which is
 * also why the old "re-measure afterwards and reconcile" round trip is gone
 * rather than fixed: against a DOM the page has since rebuilt, it could
 * only corrupt a rect that was already correct.
 *
 * Everything the background worker needs still travels in ONE message, so a
 * click that goes on to navigate the tab (destroying this script's
 * execution context an instant later) can't lose the step.
 */
async function captureStep(target: Element, point: Point | null): Promise<void> {
  if (!recordingActive) return;

  // Hide the indicator first, so its disappearance is already in the frame
  // the browser is about to paint while the measurements below run.
  // Ref-counted (see beginCapture/endCapture) so an overlapping capture
  // can't put it back on screen while this one is still pending.
  beginCapture();

  const label = getElementLabel(target);
  const clickTarget = resolveClickTarget(target, point);
  const pageContext = `${document.title} (${location.hostname})`;
  const piiRectsLocal = findPiiRects();

  // The cross-frame postMessage round trip only applies inside an iframe —
  // resolve the identity case with zero delay so top-level presses (the vast
  // majority) never wait on anything before the message below goes out.
  const geometry = window === window.top ? localGeometry(true) : await getFrameGeometry();

  // captureVisibleTab photographs composited pixels, not the DOM, so the
  // overlay is still in the shot until the browser has actually painted it
  // hidden — see nextPaint.
  await nextPaint();

  try {
    await chrome.runtime.sendMessage({
      type: "CLICK_CAPTURED",
      label,
      pageContext,
      highlightRect: clickTarget.rect ? toTopViewport(clickTarget.rect, geometry) : null,
      piiRects: piiRectsLocal.map((r) => toTopViewport(r, geometry)),
      viewportWidth: geometry.viewportWidth,
      viewportHeight: geometry.viewportHeight,
    });
  } catch {
    // Extension context invalidated: this tab predates the last extension
    // reload/update and its content script is now orphaned from the current
    // background worker. Nothing to do but stop; a page refresh gets a
    // fresh, valid content script.
    recordingActive = false;
    removeRecordingOverlay();
    captureInFlight = 0;
    return;
  }

  endCapture();
}

/** When the last pointerdown-driven capture started. Lets the click listener
 *  below tell a genuine keyboard activation apart from a synthetic click the
 *  page re-dispatched as a consequence of the press we already recorded —
 *  clicking a <label>, for instance, forwards a second click to its control
 *  with detail 0, which would otherwise duplicate the step. */
let lastPointerCaptureAt = 0;
const SYNTHETIC_CLICK_WINDOW_MS = 700;

// ── Wire up ───────────────────────────────────────────────────────────────
//
// Reloading the extension does NOT retroactively inject this content script
// into tabs that were already open — Chrome only auto-injects into tabs
// loaded after the extension (re)starts. So background.ts forcibly
// re-injects dist/content.js into every open tab when a recording starts
// (via chrome.scripting.executeScript), to guarantee a listener is present
// regardless of when the tab was opened. That forced re-injection can run
// this same script a second time in a tab that already had it from the
// normal declarative injection — guard with a flag on `window` (shared
// across separate script executions in the same document, unlike each
// execution's own module-scope variables) so listeners are only ever wired
// once per document.

const ALREADY_WIRED_FLAG = "__sendabriefContentScriptWired";

if (!(window as unknown as Record<string, boolean>)[ALREADY_WIRED_FLAG]) {
  (window as unknown as Record<string, boolean>)[ALREADY_WIRED_FLAG] = true;

  // Primary-button presses only: secondary/middle clicks open menus and
  // background tabs rather than performing the step being documented.
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!recordingActive) return;
      if (!e.isPrimary || e.button !== 0) return;
      const target = e.target as Element | null;
      if (!target) return;
      lastPointerCaptureAt = Date.now();
      void captureStep(
        target,
        e.clientX !== 0 || e.clientY !== 0 ? { x: e.clientX, y: e.clientY } : null
      );
    },
    true
  );

  // Real pointer presses are already recorded above, on the way DOWN, while
  // the page still showed the screen the person was looking at. This
  // listener exists only for activations that never produce a pointerdown:
  // keyboard Enter/Space on a focused control, and library-dispatched
  // clicks. Both report detail 0, as does a click the page re-dispatched
  // off one we just recorded — hence the window check.
  document.addEventListener(
    "click",
    (e) => {
      if (!recordingActive) return;
      if (e.detail !== 0) return;
      if (Date.now() - lastPointerCaptureAt < SYNTHETIC_CLICK_WINDOW_MS) return;
      const target = e.target as Element | null;
      if (!target) return;
      // No coordinates to speak of, so resolution falls back to the element
      // rather than outlining the top-left corner of the page.
      void captureStep(target, null);
    },
    true
  );

  // Answers frame-offset requests from child frames, and receives this
  // frame's own answer from its parent. Registered in every frame, including
  // ones that never see a click, since they still have to relay for frames
  // nested below them.
  window.addEventListener("message", handleGeometryMessage);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "RECORDING_STATE") {
      recordingActive = Boolean(message.recording);
      // A session boundary invalidates any capture still counted as in
      // flight; leaving a stale count would keep the indicator hidden for
      // the whole of the next recording.
      captureInFlight = 0;
      if (recordingActive) {
        showRecordingOverlay();
      } else {
        removeRecordingOverlay();
      }
    }
  });

  // Ask background whether recording is already active (e.g. content script
  // injected into a new tab mid-session, or a full page reload/navigation).
  chrome.runtime
    .sendMessage({ type: "IS_RECORDING_QUERY" })
    .then((reply) => {
      recordingActive = Boolean(reply?.recording);
      if (recordingActive) showRecordingOverlay();
    })
    .catch(() => {});
}
