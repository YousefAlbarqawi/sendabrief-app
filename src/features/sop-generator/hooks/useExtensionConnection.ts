"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { generateExtensionToken } from "@/app/actions/generate-extension-token";
import { getExtensionId, isChromiumBrowser } from "@/lib/chrome-extension";

/**
 * Auto-connects the Chrome extension to the signed-in web session — no
 * manual token copy/paste, and no manual click. Addresses the published
 * store ID, overridable with NEXT_PUBLIC_SENDABRIEF_EXTENSION_ID for a local
 * unpacked build (the ID is stable, pinned via a "key" in
 * extension/manifest.json, so it doesn't change across reloads/machines).
 *
 * Flow: ping the extension via chrome.runtime.sendMessage(extensionId, ...).
 * If it replies "not connected" — or "connected" to an anonymous token
 * (minted by the no-account /try flow, see AnonRecordingPanel) — mint a real
 * token with the existing authenticated server action (this page's own
 * session cookie, never the extension's) and hand it straight to the
 * extension over the same external-messaging channel. See
 * extension/src/background.ts's onMessageExternal listener.
 *
 * The anonymous-token check matters because anon and real tokens share the
 * same `sbext_` prefix, so a visitor who recorded on /try and later signs in
 * would otherwise look "connected" forever on a token that isn't theirs and
 * silently expires in 30 days — their real dashboard would never reclaim it.
 *
 * Retries on an interval rather than checking once: the extension may be
 * installed, reloaded, or updated after this page already loaded, and there's
 * no event that tells the page when that happens — polling is how it
 * self-heals without the user doing anything.
 *
 * Backs off exponentially while disconnected instead of retrying at a fixed
 * interval forever: each failed attempt mints and revokes a real token via
 * a DB-writing Server Action (see generate-extension-token.ts), and this
 * hook is mounted on every dashboard page — a stuck handshake would
 * otherwise hit the DB every 4s from every open tab indefinitely.
 */

export type ExtensionConnectionStatus =
  | "checking"
  | "connected"
  | "not-installed"
  /** Installed after this tab loaded, so only a reload can connect it. */
  | "needs-reload"
  | "unsupported-browser"
  | "error";

const RETRY_INTERVAL_MS = 4000;
const MAX_RETRY_INTERVAL_MS = 60_000;

interface ChromeRuntimeLike {
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (response: unknown) => void
  ) => void;
  lastError?: { message?: string };
}

function getChromeRuntime(): ChromeRuntimeLike | null {
  const runtime = (window as unknown as { chrome?: { runtime?: ChromeRuntimeLike } }).chrome
    ?.runtime;
  return runtime ?? null;
}

/** Internal — runs the actual ping/provision flow. Consumers should use
 *  `useExtensionConnection` from ExtensionConnectionProvider instead, so the
 *  handshake only runs once per page load rather than once per component. */
export function useExtensionConnectionState(): {
  status: ExtensionConnectionStatus;
  recheck: () => void;
} {
  const [status, setStatus] = useState<ExtensionConnectionStatus>("checking");
  const inFlight = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  const failCount = useRef(0);
  /** Set only by `recheck`, i.e. a user pressing the retry control. */
  const manualRetry = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRef = useRef<(silent: boolean) => void>(() => {});

  const check = useCallback((silent = false) => {
    const extensionId = getExtensionId();
    const runtime = getChromeRuntime();

    if (!runtime) {
      // In Chrome, a missing runtime means the extension wasn't installed when
      // this document loaded — polling can't fix that, only a reload can (see
      // isChromiumBrowser). Anywhere else it really is an unsupported browser.
      setStatus(isChromiumBrowser() ? "needs-reload" : "unsupported-browser");
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    // Silent retries keep showing the last-known status instead of flashing
    // back to "checking" every few seconds.
    if (!silent) setStatus("checking");

    const settle = (next: ExtensionConnectionStatus): void => {
      inFlight.current = false;
      // A deliberate "I've installed it" that still can't find the extension
      // means the likeliest remaining cause is a service worker not attached
      // to this tab, which a reload settles. Matches /try's escalation, so the
      // shared prompt gives the same advice on both surfaces.
      if (next === "not-installed" && manualRetry.current) next = "needs-reload";
      manualRetry.current = false;
      setStatus(next);
      if (next === "connected") {
        failCount.current = 0;
      } else {
        failCount.current += 1;
        scheduleRef.current(true);
      }
    };

    runtime.sendMessage(extensionId, { type: "SB_PING" }, (response) => {
      if (runtime.lastError || !response) {
        // No listener at that ID — extension isn't installed (or a stale ID).
        settle("not-installed");
        return;
      }

      const pingReply = response as { connected?: boolean; isAnonymous?: boolean };
      const connected = Boolean(pingReply.connected);
      // A "connected" anon token isn't connected to *this* signed-in
      // session — fall through to mint and push a real one instead of
      // settling here (see the isAnonymous doc comment above).
      if (connected && !pingReply.isAnonymous) {
        settle("connected");
        return;
      }

      void (async () => {
        const result = await generateExtensionToken();
        if (!result.rawToken) {
          settle("error");
          return;
        }
        runtime.sendMessage(
          extensionId,
          { type: "SB_SET_TOKEN", token: result.rawToken, isAnonymous: false },
          (setResponse) => {
            settle(
              !runtime.lastError && (setResponse as { ok?: boolean })?.ok
                ? "connected"
                : "error"
            );
          }
        );
      })();
    });
  }, []);

  const recheck = useCallback(() => {
    failCount.current = 0;
    manualRetry.current = true;
    check(false);
  }, [check]);

  useEffect(() => {
    // Each retry mints/revokes a real token via a DB-writing Server Action
    // (when the extension is installed but not yet linked), so back off
    // exponentially instead of hammering it every RETRY_INTERVAL_MS forever.
    const schedule = (silent: boolean): void => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      const delay = Math.min(
        RETRY_INTERVAL_MS * 2 ** failCount.current,
        MAX_RETRY_INTERVAL_MS
      );
      retryTimer.current = setTimeout(() => {
        if (statusRef.current !== "connected") check(silent);
      }, delay);
    };
    scheduleRef.current = schedule;

    check(false);

    // Recheck immediately when the user tabs back — e.g. after installing
    // or reloading the extension in chrome://extensions. Resets backoff
    // since this is a deliberate signal something may have changed.
    const onFocus = (): void => {
      if (statusRef.current !== "connected") {
        failCount.current = 0;
        check(true);
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [check]);

  return { status, recheck };
}
