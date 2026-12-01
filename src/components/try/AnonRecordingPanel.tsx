"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Loader2, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateAnonExtensionToken } from "@/app/actions/anon/anon-extension-token";
import {
  listAnonRecordingSessions,
  buildAnonRecordingDraft,
  type AnonRecordingSession,
} from "@/app/actions/anon/anon-recording-draft";
import type { SopDraft } from "@/features/sop-generator/types";
import {
  ExtensionInstallPrompt,
  type ExtensionPromptStatus,
} from "@/components/extension/ExtensionInstallPrompt";
import { getExtensionId, isChromiumBrowser } from "@/lib/chrome-extension";
import styles from "@/app/try/try.module.css";

/**
 * Screen recording without an account.
 *
 * The Chrome extension already talks to any sendabrief.com page through
 * `externally_connectable`, so the only thing standing between it and an
 * anonymous visitor was the token — which used to require a user and a
 * workspace. This page mints a short-lived, user-less one and hands it over
 * the same messaging channel the dashboard uses.
 *
 * Handing the raw token to the extension is the whole handshake: everything
 * afterwards (capture, upload, narration transcription) goes through
 * /api/extension/* exactly as it does for a signed-in user.
 */

/** Everything ExtensionInstallPrompt renders, plus the state it doesn't: once
 *  connected, this panel takes over with the session list. */
type Status = ExtensionPromptStatus | "connected";

interface ChromeRuntimeLike {
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (response: unknown) => void
  ) => void;
  lastError?: { message?: string };
}

function getChromeRuntime(): ChromeRuntimeLike | null {
  return (
    (window as unknown as { chrome?: { runtime?: ChromeRuntimeLike } }).chrome?.runtime ?? null
  );
}

interface AnonRecordingPanelProps {
  onDraftReady: (draft: SopDraft, remaining?: number) => void;
  /** Set when the extension's "Finish & upload" sent the visitor straight
   *  here (?sessionId=...) — that exact recording is built into a draft and
   *  shown automatically instead of waiting for a click on "Turn into a
   *  SOP" in the list below. */
  requestedSessionId?: string;
}

export function AnonRecordingPanel({
  onDraftReady,
  requestedSessionId,
}: AnonRecordingPanelProps): JSX.Element {
  const [status, setStatus] = useState<Status>("checking");
  const [sessions, setSessions] = useState<AnonRecordingSession[]>([]);
  const [importing, setImporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const connecting = useRef(false);
  const autoImportedRef = useRef(false);

  /**
   * Connects to the extension, reusing whatever anonymous token it's
   * already holding rather than always minting a fresh one.
   *
   * That matters for the ?sessionId= landing above all: a recording just
   * finished under whatever token was active in the extension at the time,
   * and buildAnonRecordingDraft only returns a session to the exact token
   * it was saved under (see anon-recording-draft.ts). Minting a new token
   * here unconditionally — the old behavior — would silently 404 that
   * lookup on a fresh tab. Reusing the extension's existing anonymous token
   * keeps this page and the recording on the same id.
   */
  const connect = useCallback(async (manual = false) => {
    const extensionId = getExtensionId();
    const runtime = getChromeRuntime();
    if (!runtime) {
      // No runtime in a Chromium browser means the extension wasn't installed
      // when this document loaded — see isChromiumBrowser's note. A reload is
      // the only thing that fixes it, so say that instead of "needs Chrome".
      setStatus(isChromiumBrowser() ? "needs-reload" : "unsupported");
      return;
    }
    if (connecting.current) return;
    connecting.current = true;
    // A silent auto-attempt keeps the current view; an explicit retry has to
    // visibly do something, otherwise the button reads as broken when the
    // answer hasn't changed.
    if (manual) setStatus("checking");

    // try/finally, because a throw anywhere below (the Server Action fails,
    // the network drops) used to leave `connecting` stuck true and every
    // later retry returned at the guard above — a permanently dead button.
    try {
      const installed = await new Promise<boolean>((resolve) => {
        runtime.sendMessage(extensionId, { type: "SB_PING" }, (response) => {
          resolve(!runtime.lastError && !!response);
        });
      });
      if (!installed) {
        // The ping already failed once on load. If a deliberate "I've
        // installed it" also fails, the likeliest cause is a service worker
        // that hasn't attached to this tab yet, and a reload settles it.
        setStatus(manual ? "needs-reload" : "not-installed");
        return;
      }

      const existingToken = await new Promise<string | null>((resolve) => {
        runtime.sendMessage(extensionId, { type: "SB_GET_TOKEN" }, (response) => {
          resolve(!runtime.lastError ? (response as { token: string | null } | undefined)?.token ?? null : null);
        });
      });
      if (existingToken) {
        tokenRef.current = existingToken;
        setStatus("connected");
        return;
      }

      const result = await generateAnonExtensionToken();
      if (result.error || !result.rawToken) {
        setError(result.error ?? "Couldn't start a recording session.");
        setStatus("error");
        return;
      }
      tokenRef.current = result.rawToken;

      // SB_SET_TOKEN is the same message the dashboard's useExtensionConnection
      // hook sends; the extension stores one token at a time and adopts the
      // sending page's origin as its API base.
      //
      // This does overwrite a signed-in user's token if they happen to be on
      // /try. That self-heals the next time they load a dashboard page: the
      // isAnonymous flag below is what lets useExtensionConnection tell "some
      // token is connected" apart from "my token is connected" and reclaim it,
      // instead of seeing the anon token's sbext_ prefix and assuming all's
      // well.
      const accepted = await new Promise<boolean>((resolve) => {
        runtime.sendMessage(
          extensionId,
          { type: "SB_SET_TOKEN", token: result.rawToken, isAnonymous: true },
          (response) => {
            resolve(!runtime.lastError && !!(response as { ok?: boolean })?.ok);
          }
        );
      });
      if (!accepted) {
        setStatus(manual ? "needs-reload" : "not-installed");
        return;
      }
      setStatus("connected");
    } catch {
      setError("Couldn't reach the extension. Try again.");
      setStatus("error");
    } finally {
      connecting.current = false;
    }
  }, []);

  useEffect(() => {
    void connect();
  }, [connect]);

  const refreshSessions = useCallback(async () => {
    if (!tokenRef.current) return;
    const result = await listAnonRecordingSessions(tokenRef.current);
    setSessions(result.sessions ?? []);
  }, []);

  // The extension writes captures straight to the API, and there's no event
  // that tells this page when one lands — so poll while the tab is open.
  // Still runs even while a requested session is auto-importing: the
  // loading view below covers the list either way, and if the auto-import
  // fails, the list needs to already be populated for a manual retry.
  useEffect(() => {
    if (status !== "connected") return;
    void refreshSessions();
    const id = setInterval(refreshSessions, 5000);
    return () => clearInterval(id);
  }, [status, refreshSessions]);

  const handleImport = useCallback(
    async (sessionId: string) => {
      if (!tokenRef.current) return;
      setImporting(sessionId);
      setError(null);
      const result = await buildAnonRecordingDraft(sessionId, tokenRef.current);
      setImporting(null);
      if (result.error || !result.draft) {
        setError(result.error ?? "Couldn't build a SOP from that recording.");
        return;
      }
      onDraftReady(result.draft, result.remaining);
    },
    [onDraftReady]
  );

  // Auto-build the requested recording the moment the extension handshake
  // completes — no click needed, and no waiting on the poll above to notice
  // it. Guarded to run once: handleImport clears `importing` on both success
  // and failure, and a failure shouldn't retry itself forever.
  useEffect(() => {
    if (status !== "connected" || !requestedSessionId || autoImportedRef.current) return;
    autoImportedRef.current = true;
    void handleImport(requestedSessionId);
  }, [status, requestedSessionId, handleImport]);

  if (status !== "connected") {
    return (
      <ExtensionInstallPrompt
        status={status}
        error={error}
        onRetry={() => void connect(true)}
      />
    );
  }

  if (requestedSessionId && importing === requestedSessionId) {
    return (
      <div className={styles.extPrompt}>
        <Loader2 size={22} className={styles.spin} aria-hidden="true" />
        <p className={styles.extText}>Building your SOP from that recording…</p>
      </div>
    );
  }

  return (
    <div className={styles.extConnected}>
      <div className={styles.extStatus}>
        <span className={styles.extDot} aria-hidden="true" />
        Extension connected, no account needed
      </div>

      <ol className={styles.extSteps}>
        <li>Open the page where the process happens.</li>
        <li>Click the Sendabrief extension and hit record.</li>
        <li>Click through the process, narrating out loud if you want.</li>
        <li>Stop recording, then come back to this tab.</li>
      </ol>

      {error && <p className={styles.error}>{error}</p>}

      {sessions.length === 0 ? (
        <div className={styles.extWaiting}>
          <Loader2 size={14} className={styles.spin} aria-hidden="true" />
          Waiting for your first recording…
        </div>
      ) : (
        <ul className={styles.extSessions}>
          {sessions.map((s) => (
            <li key={s.id} className={styles.extSession}>
              <div className={styles.extSessionInfo}>
                <MousePointerClick size={14} aria-hidden="true" />
                <div>
                  <p className={styles.extSessionTitle}>{s.title}</p>
                  <p className={styles.extSessionMeta}>
                    {s.stepCount} step{s.stepCount === 1 ? "" : "s"} captured
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => void handleImport(s.id)}
                disabled={importing !== null}
              >
                {importing === s.id ? (
                  <>
                    <Loader2 size={13} className={styles.spin} aria-hidden="true" />
                    Building…
                  </>
                ) : (
                  "Turn into a SOP"
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.microcopy}>
        No video is ever recorded. Recordings you don&apos;t save are deleted
        after 30 days.
      </p>
    </div>
  );
}
