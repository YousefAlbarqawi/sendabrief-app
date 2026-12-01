// Background service worker (MV3). Owns recording state, talks to the
// active tab's content script for click capture, and to an offscreen
// document for microphone narration (service workers can't call
// getUserMedia directly). Uploads the finished session to the web app's
// /api/extension/sessions route.

import type {
  AnnotationBox,
  BackgroundState,
  CapturedStep,
  ClickCapturedMessage,
  GetTokenMessage,
  PingMessage,
  Rect,
  RecordingSettings,
  SetTokenMessage,
} from "./types";

// Open the side panel (not a dropdown popup) when the toolbar icon is
// clicked, so it stays visible and in real time while the user clicks
// through the page being recorded, rather than closing on every click.
void chrome.sidePanel
  ?.setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

let state: BackgroundState = {
  recording: false,
  narrationEnabled: false,
  steps: [],
  sessionTitle: "",
};

// MV3 service workers are unloaded after ~30s idle and restart from scratch
// on the next event — anything kept only in a top-level `let` (like `state`
// used to be) silently resets to defaults mid-recording. `chrome.storage.
// local` survives worker restarts (and has no realistic quota ceiling once
// "unlimitedStorage" is granted — a long recording full of screenshots can
// get large), so it's the actual source of truth; `state` is just an
// in-memory cache of it that gets rehydrated on every wake-up before
// handling a message.
let stateLoaded = false;
// Concurrent messages (e.g. two clicks in quick succession right after a
// cold start) must not each independently read-then-overwrite `state` —
// share a single in-flight load so they all await the same result instead
// of racing.
let loadPromise: Promise<void> | null = null;

async function ensureStateLoaded(): Promise<void> {
  if (stateLoaded) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const stored = await chrome.storage.local.get("state");
      if (stored.state) state = stored.state as BackgroundState;
      stateLoaded = true;
    })();
  }
  await loadPromise;
}

async function persistState(): Promise<void> {
  await chrome.storage.local.set({ state });
}

// Only used before any dashboard has ever connected. It must be production:
// a store install has nothing in storage yet, and this is the URL the install
// hook opens to attempt the handshake. Local development is unaffected, since
// SB_SET_TOKEN overwrites apiBase with the connecting page's own origin, and
// hasOpenDashboardTab() below already matches an open localhost dashboard.
const DEFAULT_API_BASE = "https://sendabrief.com";

async function getSettings(): Promise<RecordingSettings> {
  const stored = await chrome.storage.local.get(["apiBase", "token", "isAnonymous"]);
  return {
    apiBase: (stored.apiBase as string) ?? DEFAULT_API_BASE,
    token: (stored.token as string) ?? "",
    isAnonymous: Boolean(stored.isAnonymous),
  };
}

// Must mirror manifest.json's externally_connectable.matches — used to check
// for an already-open dashboard tab before opening a new hidden one (see
// attemptAutoConnect).
const CONNECTABLE_APP_ORIGINS = [
  "http://localhost:3000/*",
  "http://localhost/*",
  "https://sendabrief.com/*",
];

let autoConnectAttempted = false;

/** Connects the extension to the user's Sendabrief account with no click
 *  required, as long as they're already logged in somewhere reachable.
 *
 *  The actual token minting still only ever happens on a real dashboard
 *  page (ExtensionConnectionProvider / useExtensionConnection.ts), using
 *  that page's own session cookie — the extension has no way to see or use
 *  that cookie itself, so this can't skip loading a real page. If a
 *  dashboard tab is already open anywhere, that page's own poll loop
 *  (every 4s) already handles connecting without any help; otherwise this
 *  opens one silently in the background, waits briefly for the resulting
 *  token, and closes it. If the user isn't logged in, the hidden tab just
 *  shows a login page and nothing happens — same as if they'd clicked
 *  "Connect" and given up, except no tab was left open for them to close. */
async function attemptAutoConnect(): Promise<void> {
  const settings = await getSettings();
  if (settings.token?.startsWith("sbext_")) return; // already connected
  if (autoConnectAttempted) return;
  if (await hasOpenDashboardTab()) return; // that tab's own polling will connect it

  autoConnectAttempted = true;
  let tab: chrome.tabs.Tab | undefined;
  try {
    tab = await chrome.tabs.create({ url: `${settings.apiBase}/dashboard`, active: false });
  } catch {
    autoConnectAttempted = false; // allow retrying next time this is called
    return;
  }

  const connected = await waitForTokenStored(15000);
  if (tab.id != null) await chrome.tabs.remove(tab.id).catch(() => {});
  // Not logged in (or some other failure) — allow a fresh attempt later
  // (e.g. next time the side panel is opened) instead of giving up forever.
  if (!connected) autoConnectAttempted = false;
}

async function hasOpenDashboardTab(): Promise<boolean> {
  try {
    const tabs = await chrome.tabs.query({ url: CONNECTABLE_APP_ORIGINS });
    return tabs.length > 0;
  } catch {
    return false;
  }
}

function waitForTokenStored(timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.storage.onChanged.removeListener(listener);
      resolve(result);
    };
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ): void => {
      if (area === "local" && changes.token?.newValue) finish(true);
    };
    chrome.storage.onChanged.addListener(listener);
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}

// Try right away on browser startup and on install/update — the earliest
// possible moments — in addition to whenever the side panel is opened
// (see the GET_STATE case below).
chrome.runtime.onStartup.addListener(() => void attemptAutoConnect());
chrome.runtime.onInstalled.addListener(() => void attemptAutoConnect());

function broadcastState(): void {
  chrome.runtime.sendMessage({ type: "STATE_UPDATE", state }).catch(() => {
    // No listener (popup closed) — fine, ignore.
  });
}

async function startRecording(narrationEnabled: boolean): Promise<void> {
  const activeTab = await getActiveTab();
  const initialSteps = buildInitialSteps(activeTab);
  state = { recording: true, narrationEnabled, steps: initialSteps, sessionTitle: "" };
  await persistState();

  broadcastState();
  const stateMsg = { type: "RECORDING_STATE" as const, recording: true };
  chrome.runtime.sendMessage(stateMsg).catch(() => {});

  // Tell the tab the user is actually about to click through *first* and
  // directly — it almost certainly already has the content script wired
  // from its normal page load, so this is enough for that tab's very first
  // click to be captured immediately. Re-injecting into every open tab
  // (below) can take a noticeable moment with several tabs open, and
  // waiting on that before arming the active tab meant clicks made right
  // after pressing Record could land before the content script knew
  // recording had started, and were silently dropped.
  if (activeTab?.id != null) {
    chrome.tabs.sendMessage(activeTab.id, stateMsg).catch(() => {});
  }

  if (narrationEnabled) {
    await ensureOffscreenDocument();
    chrome.runtime.sendMessage({ type: "START_NARRATION_CAPTURE" }).catch(() => {});
  }

  // Reloading/updating the extension does NOT retroactively inject
  // content.js into tabs that were already open — only tabs loaded after
  // the reload get it automatically. Force-inject into every open tab here
  // so clicks are captured regardless of when the tab was opened; the
  // content script's own guard (see content.ts) makes re-injecting into a
  // tab that already has it a harmless no-op. Runs in the background rather
  // than being awaited before arming the active tab (see above).
  void injectContentScriptEverywhere().then(() => broadcastToAllTabs(stateMsg));
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tab;
  } catch {
    return undefined;
  }
}

/** Seeds the session with a "Navigate to <url>" step for the tab the user is
 *  about to record, before they've clicked anything — so the SOP has a
 *  starting point instead of opening mid-workflow on step 1. */
function buildInitialSteps(tab: chrome.tabs.Tab | undefined): CapturedStep[] {
  if (!tab?.url || !/^https?:\/\//.test(tab.url)) return [];
  let hostname = tab.url;
  try {
    hostname = new URL(tab.url).hostname;
  } catch {
    // Keep the raw URL as a fallback label context.
  }
  return [
    {
      index: 0,
      label: `Navigate to ${tab.url}`,
      pageContext: tab.title ? `${tab.title} (${hostname})` : hostname,
      isNavigation: true,
    },
  ];
}

async function injectContentScriptEverywhere(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs
      .filter((t) => t.id != null && /^https?:\/\//.test(t.url ?? ""))
      .map((t) =>
        chrome.scripting
          .executeScript({
            target: { tabId: t.id as number, allFrames: true },
            files: ["dist/content.js"],
          })
          .catch(() => {
            // Not injectable (e.g. Chrome Web Store pages block all extensions) — ignore.
          })
      )
  );
}

async function stopRecording(): Promise<void> {
  state.recording = false;
  // Awaited (not fire-and-forget): the offscreen document stops the
  // recorder and transcribes the whole session before replying, so the
  // transcript is in `state` — and persisted, surviving a service worker
  // restart — before FINISH_UPLOAD can send it to the server.
  if (state.narrationEnabled) {
    const reply = (await chrome.runtime
      .sendMessage({ type: "STOP_NARRATION_CAPTURE" })
      .catch(() => undefined)) as { transcript?: string } | undefined;
    state.rawNarrationTranscript = reply?.transcript || undefined;
  }
  await persistState();
  broadcastState();
  chrome.runtime.sendMessage({ type: "RECORDING_STATE", recording: false }).catch(() => {});
  await broadcastToAllTabs({ type: "RECORDING_STATE", recording: false });
}

/** Discards the in-progress recording without uploading anything — nothing
 *  is created server-side until FINISH_UPLOAD, so this is just a local
 *  state reset (mirrors stopRecording, but also clears captured steps). */
async function cancelRecording(): Promise<void> {
  if (state.narrationEnabled) {
    chrome.runtime.sendMessage({ type: "STOP_NARRATION_CAPTURE" }).catch(() => {});
  }
  state = { recording: false, narrationEnabled: false, steps: [], sessionTitle: "" };
  await persistState();
  broadcastState();
  chrome.runtime.sendMessage({ type: "RECORDING_STATE", recording: false }).catch(() => {});
  await broadcastToAllTabs({ type: "RECORDING_STATE", recording: false });
}

/** chrome.runtime.sendMessage does not reach content scripts in tabs that
 *  aren't the sender — message each tab directly so recording state is
 *  consistent across every open tab. */
async function broadcastToAllTabs(message: unknown): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs
      .filter((t) => t.id != null)
      .map((t) => chrome.tabs.sendMessage(t.id as number, message).catch(() => {}))
  );
}

async function ensureOffscreenDocument(): Promise<void> {
  const existing = await chrome.runtime.getContexts?.({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (existing && existing.length > 0) return;

  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Capture microphone audio for live SOP narration during a recording session.",
  });
}

/** Requests a viewport screenshot of the tab that reported the click. */
async function captureScreenshot(
  tabId: number
): Promise<{ dataUrl: string | null; error?: string }> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.windowId == null) return { dataUrl: null, error: "Tab has no windowId." };
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    return { dataUrl };
  } catch (err) {
    // Surface the real Chrome error (permission/rate-limit/focus issue etc.)
    // instead of a generic "returned nothing" — that's the only way to tell
    // these failure modes apart from the outside.
    return { dataUrl: null, error: err instanceof Error ? err.message : String(err) };
  }
}

// ── Screenshot compositing ──────────────────────────────────────────────────
// Moved here from content.ts (see ClickCapturedMessage in types.ts for why):
// a service worker has no <canvas> element, but MV3 service workers do
// support OffscreenCanvas/createImageBitmap, which is all this needs.

// Same brand tokens content.ts uses for the on-page indicator — kept in sync
// by hand since these two scripts deliberately don't share imports (content
// scripts can't use ES module imports; see content.ts's file header).
const BRAND_PRIMARY = "hsl(222, 47%, 11%)"; // --primary
const BRAND_ON_PRIMARY = "hsl(210, 40%, 98%)"; // --primary-foreground

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed."));
    reader.readAsDataURL(blob);
  });
}

/** Encoding for the finished step images.
 *
 *  captureVisibleTab hands back PNG at device-pixel resolution, so on a
 *  retina screen each step is a 2108x1362 PNG. Every one of those is held in
 *  chrome.storage.local for the whole session, re-serialised on each new
 *  step, base64'd into the upload body (+33%), and pushed to Storage
 *  server-side, so the size is paid for several times over.
 *
 *  Measured on a real captured step (2108x1362): PNG 353KB, WebP q0.9 184KB,
 *  WebP q0.9 capped to 1600px wide 130KB. Hence both settings below. The cap
 *  is still well above the ~900px these are ever displayed at, so it costs
 *  nothing visible while removing about two thirds of the bytes. Legibility
 *  is the constraint that matters here: someone reads these images to follow
 *  the steps. */
const STEP_IMAGE_TYPE = "image/webp";
const STEP_IMAGE_QUALITY = 0.9;
const STEP_IMAGE_MAX_WIDTH = 1600;

/** Encodes the finished canvas, downscaling first if it's wider than a step
 *  image ever needs to be. Annotation geometry is stored as viewport
 *  fractions, so it is unaffected by this. */
async function encodeStepImage(canvas: OffscreenCanvas): Promise<Blob> {
  const encode = (c: OffscreenCanvas): Promise<Blob> =>
    c.convertToBlob({ type: STEP_IMAGE_TYPE, quality: STEP_IMAGE_QUALITY });

  if (canvas.width <= STEP_IMAGE_MAX_WIDTH) return encode(canvas);

  const scale = STEP_IMAGE_MAX_WIDTH / canvas.width;
  const scaled = new OffscreenCanvas(
    Math.round(canvas.width * scale),
    Math.round(canvas.height * scale)
  );
  const ctx = scaled.getContext("2d");
  if (!ctx) return encode(canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
  return encode(scaled);
}

/** Redacts PII, draws the numbered highlight box, and returns the finished
 *  image plus the highlight's position as a viewport-relative fraction (for
 *  the review UI). Mirrors the pixel math the content script used to do in
 *  its own canvas-based annotateScreenshot. */
async function compositeAnnotatedScreenshot(
  screenshotDataUrl: string,
  highlightRect: Rect | null,
  piiRects: Rect[],
  viewportWidth: number,
  viewportHeight: number,
  badgeNumber: number
): Promise<{ dataUrl: string; annotationBox: AnnotationBox | null } | null> {
  try {
    const sourceBlob = await (await fetch(screenshotDataUrl)).blob();
    const bitmap = await createImageBitmap(sourceBlob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(bitmap, 0, 0);

    // captureVisibleTab returns the image at device pixel resolution while
    // rects are in CSS px — scale by the ratio between the two.
    const scaleX = bitmap.width / viewportWidth;
    const scaleY = bitmap.height / viewportHeight;

    ctx.fillStyle = "#000000";
    for (const r of piiRects) {
      ctx.fillRect(r.x * scaleX, r.y * scaleY, r.width * scaleX, r.height * scaleY);
    }

    if (!highlightRect) {
      const outBlob = await encodeStepImage(canvas);
      return { dataUrl: await blobToDataUrl(outBlob), annotationBox: null };
    }

    const padX = Math.max(4, highlightRect.width * 0.08) * scaleX;
    const padY = Math.max(4, highlightRect.height * 0.08) * scaleY;
    const left = clamp(highlightRect.x * scaleX - padX, 0, bitmap.width);
    const top = clamp(highlightRect.y * scaleY - padY, 0, bitmap.height);
    const right = clamp((highlightRect.x + highlightRect.width) * scaleX + padX, 0, bitmap.width);
    const bottom = clamp(
      (highlightRect.y + highlightRect.height) * scaleY + padY,
      0,
      bitmap.height
    );
    const boxX = left;
    const boxY = top;
    const boxW = Math.max(0, right - left);
    const boxH = Math.max(0, bottom - top);

    const stroke = Math.max(3, bitmap.width * 0.0025);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = stroke * 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = BRAND_PRIMARY;
    ctx.lineWidth = stroke;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    const badgeRadius = Math.max(14, bitmap.width * 0.012);
    const badgeInset = badgeRadius + stroke;
    const badgeCx = clamp(boxX, badgeInset, bitmap.width - badgeInset);
    const badgeCy = clamp(boxY, badgeInset, bitmap.height - badgeInset);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeRadius + stroke, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BRAND_PRIMARY;
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BRAND_ON_PRIMARY;
    ctx.font = `bold ${Math.round(badgeRadius * 1.1)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(badgeNumber), badgeCx, badgeCy + 1);

    const outBlob = await encodeStepImage(canvas);
    const annotationBox: AnnotationBox = {
      x: boxX / bitmap.width,
      y: boxY / bitmap.height,
      width: boxW / bitmap.width,
      height: boxH / bitmap.height,
    };
    return { dataUrl: await blobToDataUrl(outBlob), annotationBox };
  } catch {
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      await ensureStateLoaded();
      await handleMessage(message, sender, sendResponse);
    } catch (err) {
      // If a handler throws before calling sendResponse, the sender's
      // chrome.runtime.sendMessage(...) promise never resolves — from the
      // popup that reads as a click that silently does nothing until the
      // panel is closed and reopened. Always resolve the channel so the UI
      // can never get stuck this way.
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true; // keep the message channel open for the async response
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function handleMessage(
  message: any,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void
): Promise<void> {
  switch (message?.type) {
      case "GET_STATE": {
        sendResponse({ type: "STATE_UPDATE", state });
        // Best-effort, doesn't block the response: whenever the side panel
        // is opened (this is its first call on load), try to connect
        // silently if not already connected.
        void attemptAutoConnect();
        break;
      }

      case "GET_SETTINGS": {
        sendResponse(await getSettings());
        break;
      }

      case "START_RECORDING": {
        await startRecording(Boolean(message.narrationEnabled));
        sendResponse({ ok: true });
        break;
      }

      case "STOP_RECORDING": {
        await stopRecording();
        sendResponse({ ok: true });
        break;
      }

      case "CANCEL_RECORDING": {
        await cancelRecording();
        sendResponse({ ok: true });
        break;
      }

      case "IS_RECORDING_QUERY": {
        // Content script asks on page load whether a session is live.
        sendResponse({ recording: state.recording });
        break;
      }

      case "CLICK_CAPTURED": {
        // The step depends on this ONE message and nothing after it (see
        // ClickCapturedMessage in types.ts) — a click that navigates the tab
        // tears down the content script's execution context before any
        // later message could go out. The rects arrive already measured, at
        // the pointerdown that triggered this, so no round trip back to the
        // page is needed (or wanted) before compositing.
        const msg = message as ClickCapturedMessage;

        const skip = async (reason: string): Promise<void> => {
          state.lastSkipReason = reason;
          await persistState();
          broadcastState();
          sendResponse({ ok: false });
        };

        if (!state.recording) {
          await skip("Background worker thinks recording is off (state out of sync).");
          break;
        }
        if (!sender.tab?.id) {
          await skip("Click message had no sender tab id.");
          break;
        }

        const { dataUrl, error } = await captureScreenshot(sender.tab.id);
        if (!dataUrl) {
          await skip(error ?? "chrome.tabs.captureVisibleTab returned nothing.");
          break;
        }

        const composited = await compositeAnnotatedScreenshot(
          dataUrl,
          msg.highlightRect,
          msg.piiRects,
          msg.viewportWidth,
          msg.viewportHeight,
          state.steps.length + 1
        );
        if (!composited) {
          await skip("Failed to annotate the captured screenshot (canvas/image error).");
          break;
        }

        const step: CapturedStep = {
          index: state.steps.length,
          label: msg.label,
          screenshot: composited.dataUrl,
          annotationBox: composited.annotationBox ?? undefined,
          pageContext: msg.pageContext,
        };
        state.steps.push(step);
        state.lastSkipReason = undefined;
        // Carrying on recording retires whatever was removed earlier: the
        // usual undo-stack rule, and required here anyway, since this step's
        // number is already drawn into its image and re-inserting an older
        // one behind it would duplicate that number.
        state.undoneSteps = [];
        await persistState();
        broadcastState();
        sendResponse({ ok: true, stepIndex: step.index });
        break;
      }

      case "UNDO_STEP": {
        const removed = state.steps.pop();
        if (removed) {
          state.undoneSteps = [...(state.undoneSteps ?? []), removed];
          await persistState();
          broadcastState();
        }
        sendResponse({ ok: Boolean(removed) });
        break;
      }

      case "REDO_STEP": {
        const restored = state.undoneSteps?.pop();
        if (restored) {
          // Reassert the position rather than trusting the stored index:
          // steps only ever leave and re-enter at the end, so this is the
          // number already drawn into the step's screenshot.
          state.steps.push({ ...restored, index: state.steps.length });
          await persistState();
          broadcastState();
        }
        sendResponse({ ok: Boolean(restored) });
        break;
      }

      case "FINISH_UPLOAD": {
        const result = await uploadSession(message.title || "Untitled recording");
        state = { recording: false, narrationEnabled: false, steps: [], sessionTitle: "" };
        await persistState();
        sendResponse(result);
        break;
      }

      default:
        sendResponse(undefined);
    }
}

async function uploadSession(
  title: string
): Promise<{
  ok: boolean;
  error?: string;
  sessionId?: string;
  isAnonymous?: boolean;
  /** App-chosen path to open this recording at, e.g. the onboarding flow for
   *  someone who has not finished it. Absent when the app predates it. */
  reviewPath?: string;
}> {
  const settings = await getSettings();
  if (!settings.token?.startsWith("sbext_")) {
    return {
      ok: false,
      error: "Not connected to a Sendabrief account. Open the Sendabrief dashboard in a tab first.",
    };
  }
  if (state.steps.length === 0) {
    return { ok: false, error: "No steps were captured." };
  }

  try {
    const res = await fetch(`${settings.apiBase}/api/extension/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.token}`,
      },
      body: JSON.stringify({
        title,
        sourceUrl: state.steps[0]?.pageContext ?? "",
        rawNarrationTranscript: state.rawNarrationTranscript,
        steps: state.steps.map((s) => ({
          label: s.label,
          screenshot: s.screenshot,
          annotationBox: s.annotationBox,
          pageContext: s.pageContext,
          isNavigation: s.isNavigation,
        })),
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error ?? `Upload failed (${res.status}).` };
    }
    const body = (await res.json()) as {
      sessionId: string;
      isAnonymous?: boolean;
      reviewPath?: string;
    };
    return {
      ok: true,
      sessionId: body.sessionId,
      isAnonymous: body.isAnonymous,
      reviewPath: body.reviewPath,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Upload failed." };
  }
}

// Re-export the type import so `ClickCapturedMessage` isn't flagged unused
// (used implicitly via the message shape from content.ts).
export type { ClickCapturedMessage };

/** Handshake with the Sendabrief web app itself (a different origin than any
 *  page being recorded). Restricted at the manifest level to
 *  `externally_connectable.matches`, so only the real dashboard can reach
 *  this listener. A logged-in dashboard page pings on load; if we don't
 *  already have a token, it mints one (using its own session cookie — the
 *  extension never sees or handles that cookie) and hands it over directly.
 *  This replaces asking the user to copy/paste a connection token. */
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  (async () => {
    switch ((message as PingMessage | SetTokenMessage | GetTokenMessage | undefined)?.type) {
      case "SB_GET_TOKEN": {
        const settings = await getSettings();
        const hasToken = Boolean(settings.token?.startsWith("sbext_"));
        sendResponse({ token: hasToken && settings.isAnonymous ? settings.token : null });
        break;
      }

      case "SB_PING": {
        const settings = await getSettings();
        // Format check, not just existence — a leftover value from the old
        // manual-paste UI (or any other stale non-sbext_ string) would
        // otherwise report "connected" and let Record proceed, only for the
        // server to reject it at upload time since it never actually minted
        // that token. Same prefix check the server itself uses to fail fast.
        sendResponse({
          connected: Boolean(settings.token?.startsWith("sbext_")),
          isAnonymous: settings.isAnonymous,
        });
        break;
      }

      case "SB_SET_TOKEN": {
        const token = (message as SetTokenMessage).token?.trim();
        if (!token) {
          sendResponse({ ok: false });
          break;
        }
        // The sending page's own origin becomes the API base — no hardcoded
        // localhost default needed once a real dashboard has connected.
        const apiBase = sender.origin ?? new URL(sender.url ?? "").origin;
        const isAnonymous = Boolean((message as SetTokenMessage).isAnonymous);
        await chrome.storage.local.set({ token, apiBase, isAnonymous });
        sendResponse({ ok: true });
        break;
      }

      default:
        sendResponse(undefined);
    }
  })();
  return true;
});
