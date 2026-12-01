import type { BackgroundState, RecordingSessionSummary } from "./types";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const narrationToggle = $<HTMLInputElement>("narration-toggle");
const recordBtn = $<HTMLButtonElement>("record-btn");
const finishBtn = $<HTMLButtonElement>("finish-btn");
const cancelBtn = $<HTMLButtonElement>("cancel-btn");
const statusEl = $<HTMLDivElement>("status");
const recDot = $<HTMLSpanElement>("rec-dot");
const recLabel = $<HTMLSpanElement>("rec-label");
const stepsCard = $<HTMLDivElement>("steps-card");
const stepCountEl = $<HTMLSpanElement>("step-count");
const stepListEl = $<HTMLDivElement>("step-list");
const undoStepBtn = $<HTMLButtonElement>("undo-step-btn");
const redoStepBtn = $<HTMLButtonElement>("redo-step-btn");
const connDot = $<HTMLSpanElement>("conn-dot");
const connLabel = $<HTMLSpanElement>("conn-label");
const connectBtn = $<HTMLButtonElement>("connect-btn");
const recordingsCard = $<HTMLDivElement>("recordings-card");
const recordingsListEl = $<HTMLDivElement>("recordings-list");

// Used only until a dashboard has connected once: after that the extension
// has been handed a real token + apiBase automatically (see background.ts's
// onMessageExternal handshake) and this is never read again. It has to be
// production, because a Chrome Web Store install starts with empty storage
// and every link and fetch below would otherwise point at a dev server that
// isn't running. Keep it in step with background.ts's DEFAULT_API_BASE.
const DEFAULT_APP_URL = "https://sendabrief.com";

let isConnected = false;
let isAnonymousConn = false;
let currentApiBase = DEFAULT_APP_URL;
let currentToken = "";
let recordings: RecordingSessionSummary[] = [];
let isRecordingNow = false;
let narrationEnabledNow = false;
// True from the moment "Finish" is clicked until the upload settles.
// STOP_RECORDING flips background state to not-recording well before
// FINISH_UPLOAD resolves, and the STATE_UPDATE broadcast for that reaches
// render() in between — without this, render() reads state.recording=false
// and puts the record button right back up mid-upload, so a click starts a
// second recording session while the first is still being saved.
let isFinishingUpload = false;

async function loadConnectionStatus(): Promise<void> {
  const stored = await chrome.storage.local.get(["token", "apiBase", "isAnonymous"]);
  // Format check, not just existence — see the matching check in
  // background.ts's SB_PING handler for why.
  const token = stored.token as string | undefined;
  isConnected = Boolean(token?.startsWith("sbext_"));
  isAnonymousConn = Boolean(stored.isAnonymous);
  currentToken = token ?? "";
  currentApiBase = (stored.apiBase as string) ?? DEFAULT_APP_URL;
  renderConnection(currentApiBase);
  if (isConnected && !isAnonymousConn) {
    void refreshRecordings();
  } else {
    // No-account (/try) connections have no "Saved recordings" list here —
    // it's just the current session's own finished-and-uploaded recording,
    // which /try already opens straight into a draft on its own (see
    // finishBtn's handler). And "Open" on an entry below would dead-end an
    // anonymous visitor at /dashboard, which requires a signed-in account.
    recordings = [];
    renderRecordings();
  }
}

function renderConnection(appUrl: string): void {
  if (isConnected) {
    connDot.className = "dot green";
    connLabel.textContent = isAnonymousConn
      ? "Connected, no account (try.sendabrief.com)"
      : "Connected to your Sendabrief account";
    connectBtn.style.display = "none";
  } else {
    connDot.className = "dot";
    connLabel.textContent = "Not connected";
    connectBtn.style.display = "inline";
  }
  recordBtn.disabled = !isConnected;
  connectBtn.onclick = () =>
    chrome.tabs.create({
      // A signed-in visitor is bounced straight through to the recording
      // page by existing auth middleware (see src/lib/supabase/middleware.ts,
      // which honors `redirect` for an authenticated hit on /login). A
      // signed-out visitor lands on the login form itself, where `ext=1`
      // triggers a prompt offering the account-free /try flow instead of
      // dead-ending on a sign-in form (see ExtensionConnectPrompt.tsx).
      url: `${appUrl}/login?redirect=${encodeURIComponent("/dashboard/sops/new/recording")}&ext=1`,
    });
}

/** The destination before the app started choosing one. Kept as the fallback
 *  for any deployment that does not send `reviewPath`, so an extension update
 *  never depends on an app deploy landing first (or at all: self-hosted and
 *  stale environments both hit this). */
const DEFAULT_REVIEW_PATH = "/dashboard/sops/new/recording";

/**
 * Resolves where a recording should be opened.
 *
 * The app decides, because the extension cannot: whether someone is midway
 * through onboarding is account state the extension never sees, and it changes
 * between one recording and the next. Shipping that decision as a hardcoded
 * path here would also mean a Chrome Web Store review every time the app wants
 * to move it.
 *
 * Only a path is accepted, and it is joined to the api base we are already
 * connected to. A server-supplied absolute URL would be an open redirect out
 * of a trusted extension surface.
 */
function reviewUrl(sessionId: string, reviewPath?: string): string {
  const path =
    reviewPath && reviewPath.startsWith("/") && !reviewPath.startsWith("//")
      ? reviewPath
      : `${DEFAULT_REVIEW_PATH}?sessionId=${encodeURIComponent(sessionId)}`;
  return `${currentApiBase}${path}`;
}

/**
 * Brings the visitor straight to the finished recording's SOP draft: reuses
 * an existing sendabrief.com/try tab if one's open (navigating it to this
 * session so it doesn't sit on a stale screen), or opens one if not. The
 * `sessionId` param is what makes AnonRecordingPanel build and show that
 * exact draft automatically instead of leaving the visitor to find it
 * themselves in a list and click "Turn into a SOP".
 */
async function focusOrOpenTryTab(sessionId: string): Promise<void> {
  const url = `${currentApiBase}/try?method=record&sessionId=${encodeURIComponent(sessionId)}`;
  const tabs = await chrome.tabs.query({ url: `${currentApiBase}/try*` });
  const existing = tabs[0];
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true, url });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
}

/** Kept in sync with ONBOARDING_PAGE in src/lib/recording-review-path.ts.
 *  Only used to decide whether to dedupe tabs below, not to build the URL. */
const ONBOARDING_REVIEW_PATH = "/dashboard/welcome";

/**
 * Opens the review URL for a signed-in upload. When it lands on the
 * onboarding page, an onboarding tab is very likely already open (that's
 * usually where the recording was started from), so this reuses it instead
 * of stacking a second tab that's also mid-onboarding — mirrors
 * focusOrOpenTryTab() above for the anonymous flow. Any other destination
 * (a normal review page) always opens fresh: two different sessions there
 * are two different drafts someone may genuinely want side by side.
 */
async function openReviewTab(url: string, reviewPath?: string): Promise<void> {
  if (reviewPath?.startsWith(ONBOARDING_REVIEW_PATH)) {
    const tabs = await chrome.tabs.query({ url: `${currentApiBase}${ONBOARDING_REVIEW_PATH}*` });
    const existing = tabs[0];
    if (existing?.id !== undefined) {
      await chrome.tabs.update(existing.id, { active: true, url });
      if (existing.windowId !== undefined) {
        await chrome.windows.update(existing.windowId, { focused: true });
      }
      return;
    }
  }
  await chrome.tabs.create({ url });
}

// Storage changes while the popup is open (e.g. the user just signed in and
// connected in another tab) update the status live, no reopen needed.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.token || changes.apiBase || changes.isAnonymous)) {
    void loadConnectionStatus();
  }
});

/** Saved recordings live only in the side panel now — past sessions aren't
 *  listed on the web dashboard's /dashboard/sops/new/recording page anymore,
 *  so this is the only place a user picks one up to import. Skipped for a
 *  no-account (/try) connection: see loadConnectionStatus for why. */
async function refreshRecordings(): Promise<void> {
  if (!isConnected || !currentToken || isAnonymousConn) return;
  try {
    const res = await fetch(`${currentApiBase}/api/extension/sessions`, {
      headers: { Authorization: `Bearer ${currentToken}` },
    });
    if (!res.ok) return;
    const body = (await res.json()) as { sessions?: RecordingSessionSummary[] };
    recordings = body.sessions ?? [];
  } catch {
    // Offline/unreachable — leave the last-known list in place.
    return;
  }
  renderRecordings();
}

function renderRecordings(): void {
  if (isRecordingNow || recordings.length === 0) {
    recordingsCard.style.display = "none";
    return;
  }
  recordingsCard.style.display = "flex";
  recordingsListEl.innerHTML = recordings
    .map(
      (s) => `<div class="recording-row" data-id="${escapeHtml(s.id)}">
        <button type="button" class="recording-open">
          <span class="recording-title">${escapeHtml(s.title)}</span>
          <span class="recording-meta">
            ${s.stepCount} step${s.stepCount === 1 ? "" : "s"} · ${new Date(s.createdAt).toLocaleDateString()}${s.imported ? " · imported" : ""}
          </span>
        </button>
        <button type="button" class="recording-delete" title="Delete recording" aria-label="Delete recording">&times;</button>
      </div>`
    )
    .join("");
  recordingsListEl.querySelectorAll<HTMLDivElement>(".recording-row").forEach((row) => {
    const id = row.dataset.id;
    if (!id) return;
    row.querySelector<HTMLButtonElement>(".recording-open")!.onclick = () => {
      const session = recordings.find((r) => r.id === id);
      void openReviewTab(reviewUrl(id, session?.reviewPath), session?.reviewPath);
    };
    row.querySelector<HTMLButtonElement>(".recording-delete")!.onclick = () => void deleteRecording(id);
  });
}

async function deleteRecording(id: string): Promise<void> {
  // Optimistic removal — the list is small and low-stakes enough that
  // waiting on the round trip before updating the UI would just feel laggy.
  const previous = recordings;
  recordings = recordings.filter((r) => r.id !== id);
  renderRecordings();
  try {
    const res = await fetch(
      `${currentApiBase}/api/extension/sessions/${encodeURIComponent(id)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${currentToken}` } }
    );
    if (!res.ok) throw new Error(`Delete failed (${res.status})`);
  } catch {
    // Roll back so a failed delete doesn't silently disappear the recording.
    recordings = previous;
    renderRecordings();
  }
}

function render(state: BackgroundState): void {
  isRecordingNow = state.recording;
  narrationEnabledNow = state.narrationEnabled;
  renderRecordings();
  disarmCancelButton();

  if (state.recording) {
    recDot.className = "dot red";
    recLabel.textContent = "Recording";
    recordBtn.style.display = "none";
    finishBtn.style.display = "block";
    cancelBtn.style.display = "block";
    narrationToggle.disabled = true;

    // Surfaces exactly why a click didn't turn into a step, instead of
    // failing silently — see state.lastSkipReason in background.ts.
    statusEl.textContent = state.lastSkipReason
      ? `Click not captured: ${state.lastSkipReason}`
      : "Recording. Click through your workflow.";
  } else {
    recDot.className = "dot";
    recLabel.textContent = isFinishingUpload ? "Finishing…" : "Ready to record";
    recordBtn.style.display = "block";
    recordBtn.disabled = isFinishingUpload || !isConnected;
    finishBtn.style.display = "none";
    cancelBtn.style.display = "none";
    narrationToggle.disabled = isFinishingUpload;
  }

  const undoneCount = state.undoneSteps?.length ?? 0;

  // Kept open at zero steps while recording, so the controls stay reachable
  // after removing everything — otherwise "put back" would vanish with the
  // last step and there'd be no way to undo an over-eager removal.
  if (state.recording || state.steps.length > 0) {
    stepsCard.style.display = "flex";
    stepCountEl.textContent =
      `${state.steps.length} step${state.steps.length === 1 ? "" : "s"} captured` +
      (undoneCount > 0 ? ` · ${undoneCount} removed` : "");

    // Only meaningful mid-session: the list stays on screen for a moment
    // after Finish while the upload settles, and editing it then would
    // change nothing.
    undoStepBtn.style.display = state.recording ? "" : "none";
    redoStepBtn.style.display = state.recording ? "" : "none";
    undoStepBtn.disabled = state.steps.length === 0;
    redoStepBtn.disabled = undoneCount === 0;

    stepListEl.innerHTML = state.steps
      .map(
        (s) => `<div class="step">
          ${
            s.screenshot
              ? `<img class="step-thumb" src="${s.screenshot}" alt="" />`
              : `<span class="step-thumb step-thumb-nav" aria-hidden="true">&#8599;</span>`
          }
          <span class="step-text">${s.index + 1}. ${escapeHtml(s.label)}</span>
        </div>`
      )
      .join("");
    // Live feed — keep the newest captured step in view as it arrives.
    stepListEl.scrollTop = stepListEl.scrollHeight;
  } else {
    stepsCard.style.display = "none";
  }
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

// Neither the offscreen document nor the side panel can show the
// microphone permission prompt themselves: offscreen documents can't show
// prompts at all (see offscreen.ts), and the side panel surface auto-dismisses
// getUserMedia() with no dialog ever appearing. Only a normal tab can. So the
// grant is bootstrapped via permission.html opened as a real tab
// (see permission.ts); once granted it's remembered for the extension's
// origin and later getUserMedia() calls from the offscreen document succeed
// without prompting again.
async function ensureMicPermission(): Promise<string | null> {
  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    if (status.state === "granted") return null;
  } catch {
    // navigator.permissions.query({name:"microphone"}) isn't supported
    // everywhere — fall through and just open the permission tab.
  }

  // The permission tab takes over as the active tab — remember which tab
  // the user actually wants to record so it can be restored afterward.
  // Otherwise startRecording()'s "Navigate to..." seed step (and the user's
  // focus) is left on the permission tab instead of their workflow tab.
  const [originalTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  return new Promise((resolve) => {
    let settled = false;
    const finish = async (result: string | null): Promise<void> => {
      if (settled) return;
      settled = true;
      chrome.runtime.onMessage.removeListener(listener);
      if (originalTab?.id != null) {
        await chrome.tabs.update(originalTab.id, { active: true }).catch(() => {});
      }
      resolve(result);
    };
    const listener = (message: { type?: string; granted?: boolean; error?: string }): void => {
      if (message?.type !== "MIC_PERMISSION_RESULT") return;
      void finish(message.granted ? null : message.error ?? "Microphone permission was not granted.");
    };
    chrome.runtime.onMessage.addListener(listener);

    chrome.tabs.create({ url: chrome.runtime.getURL("permission.html") }).catch(() => {
      void finish("Couldn't open the microphone permission tab.");
    });

    // The user might just close the tab without granting or denying —
    // don't leave the Record button waiting forever.
    setTimeout(() => {
      void finish("Timed out waiting for microphone permission.");
    }, 30000);
  });
}

recordBtn.addEventListener("click", async () => {
  try {
    if (narrationToggle.checked) {
      statusEl.textContent = "Requesting microphone access in a new tab…";
      const micError = await ensureMicPermission();
      if (micError) {
        statusEl.textContent = `Couldn't start recording: microphone access is required for narration (${micError}).`;
        return;
      }
    }
    const result = await chrome.runtime.sendMessage({
      type: "START_RECORDING",
      narrationEnabled: narrationToggle.checked,
    });
    statusEl.textContent =
      result?.ok === false
        ? `Recording started, but narration failed: ${result.error ?? "unknown error"}`
        : "Recording. Click through your workflow.";
  } catch (err) {
    // A thrown/rejected sendMessage (e.g. the service worker was mid-restart)
    // must not leave the button looking stuck with no feedback and no way
    // to tell recording never actually started.
    statusEl.textContent = `Couldn't start recording: ${err instanceof Error ? err.message : "unknown error"}. Try again.`;
  } finally {
    refresh();
  }
});

// Both re-render off the STATE_UPDATE the background broadcasts once it has
// changed and persisted the step list, so there's no local copy of the
// session here that could drift out of step with it.
undoStepBtn.addEventListener("click", () => {
  void chrome.runtime.sendMessage({ type: "UNDO_STEP" }).catch(() => {});
});

redoStepBtn.addEventListener("click", () => {
  void chrome.runtime.sendMessage({ type: "REDO_STEP" }).catch(() => {});
});

finishBtn.addEventListener("click", async () => {
  if (isFinishingUpload) return;
  isFinishingUpload = true;
  finishBtn.disabled = true;
  recordBtn.disabled = true;
  try {
    // STOP_RECORDING now waits on the offscreen document transcribing the
    // whole session's narration audio before it resolves (see
    // background.ts's stopRecording) — surface that instead of leaving the
    // button looking stuck with no feedback for however long that takes.
    statusEl.textContent = narrationEnabledNow
      ? "Transcribing narration…"
      : "Stopping…";
    await chrome.runtime.sendMessage({ type: "STOP_RECORDING" });
    statusEl.textContent = "Uploading…";
    // No naming prompt here — the web app's review page asks for a title and
    // description (with an AI-generate option) right after this session opens.
    const result = await chrome.runtime.sendMessage({ type: "FINISH_UPLOAD", title: "Untitled recording" });
    if (result?.ok && result.sessionId) {
      if (result.isAnonymous) {
        // No-account tokens (minted on the public /try page) have no
        // dashboard to land in — /dashboard/* redirects straight to /login
        // for them, which used to dead-end this flow. /try builds and shows
        // this exact draft automatically once it sees ?sessionId= (see
        // AnonRecordingPanel), so this is a one-click landing on the editor,
        // same as the signed-in path below.
        statusEl.textContent = "Uploaded! Building your SOP…";
        void focusOrOpenTryTab(result.sessionId);
      } else {
        statusEl.textContent = "Uploaded! Opening it for review…";
        // Land the user straight in the editor for this session (edit / save /
        // discard) instead of making them find it in the saved-recordings list.
        // Which editor is the app's call: someone still in onboarding gets it
        // inside that flow rather than being dropped onto a separate page
        // mid-setup. See reviewUrl().
        void openReviewTab(reviewUrl(result.sessionId, result.reviewPath), result.reviewPath);
      }
      void refreshRecordings();
    } else {
      statusEl.textContent = `Upload failed: ${result?.error ?? "unknown error"}`;
    }
  } catch (err) {
    statusEl.textContent = `Upload failed: ${err instanceof Error ? err.message : "unknown error"}`;
  } finally {
    isFinishingUpload = false;
    finishBtn.disabled = false;
    refresh();
  }
});

// Two-click arm/disarm instead of window.confirm() — side panels don't
// reliably support blocking confirm() dialogs (it can return immediately
// without ever showing a prompt), which left this button looking broken
// and, worse, the panel's state stuck since the click handler never
// finished. This keeps the "are you sure" UX without a native dialog.
let cancelArmed = false;
let cancelArmTimeout: ReturnType<typeof setTimeout> | undefined;

function armCancelButton(): void {
  cancelArmed = true;
  cancelBtn.textContent = "Click again to discard";
  cancelBtn.classList.add("armed");
  clearTimeout(cancelArmTimeout);
  cancelArmTimeout = setTimeout(disarmCancelButton, 3000);
}

function disarmCancelButton(): void {
  cancelArmed = false;
  cancelBtn.textContent = "Cancel recording";
  cancelBtn.classList.remove("armed");
  clearTimeout(cancelArmTimeout);
}

cancelBtn.addEventListener("click", async () => {
  if (!cancelArmed) {
    armCancelButton();
    return;
  }
  disarmCancelButton();
  try {
    await chrome.runtime.sendMessage({ type: "CANCEL_RECORDING" });
    statusEl.textContent = "Recording discarded.";
  } catch (err) {
    statusEl.textContent = `Couldn't discard: ${err instanceof Error ? err.message : "unknown error"}. Try again.`;
  } finally {
    refresh();
  }
});

async function refresh(): Promise<void> {
  const reply = await chrome.runtime.sendMessage({ type: "GET_STATE" });
  if (reply?.state) render(reply.state as BackgroundState);
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "STATE_UPDATE") render(message.state as BackgroundState);
});

void loadConnectionStatus();
void refresh();
