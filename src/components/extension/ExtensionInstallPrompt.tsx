"use client";

import { useEffect, useState } from "react";
import { Loader2, Puzzle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHROME_STORE_URL, offOriginHint } from "@/lib/chrome-extension";
import styles from "./ExtensionInstallPrompt.module.css";

/**
 * Everything the extension handshake shows before it succeeds: install CTA,
 * retry, the reload-after-install case, and the failure states.
 *
 * Shared by /try (AnonRecordingPanel) and the dashboard's screen recording
 * page (ScreenRecordingImportForm). Those two surfaces reach the same states
 * through different plumbing — an anonymous token flow versus a polling,
 * session-bound one — but the thing a stuck user sees has to be the same, and
 * the reload/retry rules are subtle enough that a second copy would drift.
 *
 * The caller owns detection and retrying; this component owns only what is
 * rendered and the one bit of state that has to outlive a reload.
 */

export type ExtensionPromptStatus =
  | "checking"
  | "not-installed"
  /** Installed after this tab loaded, so only a reload can connect it. */
  | "needs-reload"
  | "unsupported"
  | "error";

/** Marks that the reload advice was acted on, so a reload that doesn't help is
 *  not offered a second time. sessionStorage because the reload wipes React
 *  state, which is exactly what made the advice loop forever. */
const RELOAD_ATTEMPT_KEY = "sb_ext_reload_attempted";

interface ExtensionInstallPromptProps {
  status: ExtensionPromptStatus;
  /** Shown in the error state. */
  error?: string | null;
  /** Re-runs the handshake. Wired to "I've installed it" and "Try again". */
  onRetry: () => void;
}

export function ExtensionInstallPrompt({
  status,
  error,
  onRetry,
}: ExtensionInstallPromptProps): JSX.Element {
  const [reloadFailed, setReloadFailed] = useState(false);

  // Runs once on mount: surviving flag means the reload happened and the
  // extension is still unreachable.
  useEffect(() => {
    if (sessionStorage.getItem(RELOAD_ATTEMPT_KEY)) {
      sessionStorage.removeItem(RELOAD_ATTEMPT_KEY);
      setReloadFailed(true);
    }
  }, []);

  if (status === "checking") {
    return (
      <div className={styles.prompt}>
        <Loader2 size={22} className={styles.spin} aria-hidden="true" />
        <p className={styles.text}>Connecting to the extension…</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={styles.prompt}>
        <p className={styles.error}>{error ?? "Couldn't connect the extension."}</p>
        <button type="button" className={styles.retry} onClick={onRetry}>
          <RefreshCw size={13} aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  const unsupported = status === "unsupported";

  return (
    <div className={styles.prompt}>
      <Puzzle size={28} aria-hidden="true" className={styles.icon} />
      <h3 className={styles.title}>
        {unsupported ? "Screen recording needs Chrome" : "Add the Chrome extension first"}
      </h3>
      <p className={styles.text}>
        {unsupported
          ? "Open this page in Chrome or Edge to record a walkthrough. Every other option here works in any browser."
          : "It captures one annotated screenshot per click. No video, and emails, phone numbers, card numbers, and SSNs are blacked out in your browser before anything is uploaded."}
      </p>

      {!unsupported && (
        <>
          <Button asChild size="lg" className={styles.btn}>
            <a href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer">
              Get it on the Chrome Web Store
            </a>
          </Button>

          {reloadFailed ? (
            // The reload already happened and changed nothing, so repeating
            // that advice is the one thing guaranteed not to help.
            <p className={styles.hint}>
              Still not detected after a reload.{" "}
              {offOriginHint() ??
                "Check the extension is enabled at chrome://extensions, then try again. If it is enabled and this keeps happening, email support@sendabrief.com."}
            </p>
          ) : status === "needs-reload" ? (
            // Chrome hands a page its `chrome.runtime` bridge at load time, so
            // a tab that was open before the install can never see the
            // extension no matter how many times it pings.
            <>
              {offOriginHint() ? (
                <p className={styles.hint}>{offOriginHint()}</p>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.retry}
                    onClick={() => {
                      sessionStorage.setItem(RELOAD_ATTEMPT_KEY, "1");
                      window.location.reload();
                    }}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    Installed it? Reload this page
                  </button>
                  <p className={styles.hint}>
                    Chrome only connects an extension to tabs opened after it was
                    installed, so this one needs a reload.
                  </p>
                </>
              )}
            </>
          ) : (
            <button type="button" className={styles.retry} onClick={onRetry}>
              <RefreshCw size={13} aria-hidden="true" />
              I&apos;ve installed it
            </button>
          )}
        </>
      )}
    </div>
  );
}
