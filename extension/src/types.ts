// Shared types across background / content / popup / offscreen.
// Kept dependency-free (no imports from the Next.js app) since this is a
// separate build with its own toolchain.

export interface AnnotationBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CapturedStep {
  index: number;
  label: string;
  /** Final annotated + PII-redacted screenshot, data:image/png;base64,...
   *  Absent for the synthetic "Navigate to ..." step added at recording
   *  start, which has no click to screenshot. */
  screenshot?: string;
  annotationBox?: AnnotationBox;
  pageContext?: string;
  /** Marks the synthetic first step so the server skips Haiku rewriting and
   *  uses the label verbatim (see api/extension/sessions/route.ts). */
  isNavigation?: boolean;
}

export interface RecordingSettings {
  apiBase: string;
  token: string;
  /** True when `token` was minted anonymously on /try rather than by a
   *  signed-in dashboard session. */
  isAnonymous: boolean;
}

/** One row from GET /api/extension/sessions — shown in the popup/side panel's
 *  "Saved recordings" list. */
export interface RecordingSessionSummary {
  id: string;
  title: string;
  stepCount: number;
  createdAt: string;
  imported: boolean;
  /** Path the app wants this recording opened at, already carrying the
   *  sessionId. Lets the destination move (onboarding vs the standalone
   *  review page) without shipping a new extension build. Optional, because
   *  an older deployment of the app does not send it. */
  reviewPath?: string;
}

export type BackgroundState = {
  recording: boolean;
  narrationEnabled: boolean;
  steps: CapturedStep[];
  sessionTitle: string;
  /** Set whenever a click was seen but didn't turn into a step, and why —
   *  otherwise every failure point in the capture pipeline is silent. */
  lastSkipReason?: string;
  /** Steps taken off the end by "Remove last step", newest last, kept so
   *  they can be put back. Cleared as soon as a new click is captured, the
   *  usual undo-stack rule: once you've carried on recording, the thing you
   *  removed is no longer what "restore" should mean.
   *
   *  Removal is deliberately end-of-list only. Each step's number is drawn
   *  INTO its screenshot when it's captured (see compositeAnnotatedScreenshot
   *  in background.ts), so deleting from the middle would leave every later
   *  image showing a number that no longer matches its position, and the
   *  original un-numbered pixels are gone by then. Popping from the end
   *  keeps the burnt-in numbers correct by construction, and repeating it
   *  walks back as far as needed. */
  undoneSteps?: CapturedStep[];
  /** The whole session's narration, transcribed once as a single file when
   *  recording stops (see offscreen.ts). Sent to the server as-is; per-step
   *  assignment happens server-side, not here. Survives service worker
   *  restarts via persistState() like the rest of `state`, since it's set
   *  by stopRecording() but not consumed until a later FINISH_UPLOAD. */
  rawNarrationTranscript?: string;
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ── Messages: content script -> background ──────────────────────────────────

/** Reports a click and hands the background worker everything it needs to
 *  finish the step on its own: screenshot capture, highlight/PII compositing
 *  (via OffscreenCanvas — a service worker has no DOM/canvas element, but MV3
 *  service workers do support OffscreenCanvas), and pushing onto
 *  `state.steps`, all in this one message handler.
 *
 *  This used to be a two-step protocol: this message got a screenshot back,
 *  the content script composited the highlight/redaction itself on a canvas,
 *  then sent a second message with the finished image. That second message
 *  never arrived when the click navigated the tab — the content script's
 *  execution context is torn down by the navigation before it can send it,
 *  so the step silently vanished even though the background already had the
 *  raw screenshot. Doing the compositing in the background instead means the
 *  step only ever depends on this ONE message actually going out, which
 *  happens from `pointerdown` (see captureStep in content.ts) — well before
 *  the click that follows can navigate the tab and unload the page.
 *
 *  The rects below are measured at that same pointerdown, so they describe
 *  the screen the person was looking at when they pressed, which is the
 *  screen the screenshot should show. There is deliberately no "re-measure
 *  afterwards and reconcile" round trip: capturing this early is what makes
 *  the rect and the pixels agree, and re-measuring against a DOM the page
 *  has since rebuilt could only corrupt a rect that is already right. */
export interface ClickCapturedMessage {
  type: "CLICK_CAPTURED";
  label: string;
  pageContext: string;
  /** Already translated into top-level viewport coordinates. Null when
   *  nothing resolvable was under the click. */
  highlightRect: Rect | null;
  /** Rects of on-screen text that looked like PII at the moment of the
   *  click, also in top-level viewport coordinates. */
  piiRects: Rect[];
  /** Top frame's CSS viewport size, needed to scale these rects onto the
   *  device-pixel screenshot. */
  viewportWidth: number;
  viewportHeight: number;
}

export interface RecordingStateMessage {
  type: "RECORDING_STATE";
  recording: boolean;
}

// ── Messages: popup <-> background ───────────────────────────────────────────

export interface StartRecordingMessage {
  type: "START_RECORDING";
  narrationEnabled: boolean;
}

export interface StopRecordingMessage {
  type: "STOP_RECORDING";
}

export interface GetStateMessage {
  type: "GET_STATE";
}

export interface FinishUploadMessage {
  type: "FINISH_UPLOAD";
  title: string;
}

/** Takes the most recent step back off the session (see
 *  BackgroundState.undoneSteps for why only the most recent). */
export interface UndoStepMessage {
  type: "UNDO_STEP";
}

/** Puts the last removed step back. */
export interface RedoStepMessage {
  type: "REDO_STEP";
}

// ── Messages: background <-> offscreen (narration) ──────────────────────────
// STOP_NARRATION_CAPTURE is a request/response: the offscreen document
// stops the recorder, transcribes the whole session, and replies with the
// transcript — see stopRecording() in background.ts, which awaits it before
// FINISH_UPLOAD can send it to the server.

export interface StopNarrationCaptureReply {
  transcript: string;
}

// ── Messages: Sendabrief web app (external, cross-origin) -> background ─────
// Delivered via chrome.runtime.onMessageExternal, restricted to origins
// listed in manifest.json's externally_connectable.matches. Lets a logged-in
// dashboard page hand the extension a fresh token automatically — no manual
// copy/paste of a connection token.

export interface PingMessage {
  type: "SB_PING";
}

export interface PingReply {
  connected: boolean;
  /** True when the currently-stored token is anonymous (minted on /try). A
   *  signed-in dashboard page uses this to tell "connected to *some*
   *  account" apart from "connected to *me*" and re-provision its own token
   *  even though `connected` alone would already read true. */
  isAnonymous?: boolean;
}

export interface SetTokenMessage {
  type: "SB_SET_TOKEN";
  token: string;
  isAnonymous?: boolean;
}

/** Lets /try recover the extension's current token instead of always
 *  minting a fresh one — needed so a recording started before this /try tab
 *  existed (or before this one reloaded) is scoped under the same anon
 *  token id that /try then reads it back with. See AnonRecordingPanel. */
export interface GetTokenMessage {
  type: "SB_GET_TOKEN";
}

export interface GetTokenReply {
  /** Only ever populated for an anonymous token — a signed-in user's real
   *  token is never handed to a webpage this way. */
  token: string | null;
}
