"use client";

import { useExtensionConnection } from "@/features/sop-generator/hooks/ExtensionConnectionProvider";
import { ExtensionInstallPrompt } from "@/components/extension/ExtensionInstallPrompt";
import { CHROME_STORE_URL as STORE_URL } from "@/lib/chrome-extension";
import styles from "./ScreenRecordingImportForm.module.css";

/**
 * Setup and status for the screen-recording flow.
 *
 * Until the handshake succeeds this renders the shared ExtensionInstallPrompt,
 * the same component /try uses, so the install experience is identical on both
 * surfaces rather than two half-matching versions of the same advice. The
 * numbered setup steps only appear once the extension is actually connected,
 * where they are instructions to follow rather than noise wrapped around a
 * problem the user is currently stuck on.
 */
export default function ScreenRecordingImportForm(): JSX.Element {
  const { status: connectionStatus, recheck: recheckConnection } = useExtensionConnection();

  if (connectionStatus !== "connected") {
    return (
      <div className={styles.wrap}>
        <ExtensionInstallPrompt
          // The hook's "unsupported-browser" and the prompt's "unsupported"
          // are the same state under two names, since the prompt is also used
          // where there is no dashboard session to speak of.
          status={
            connectionStatus === "unsupported-browser" ? "unsupported" : connectionStatus
          }
          error="Couldn't connect the extension."
          onRetry={recheckConnection}
        />
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.setupCard}>
        <p className={styles.setupTitle}>Set up the Sendabrief Chrome extension</p>
        <ol className={styles.setupSteps}>
          <li>
            Install it from the{" "}
            <a href={STORE_URL} target="_blank" rel="noopener noreferrer">
              Chrome Web Store
            </a>
            .
          </li>
          <li>That&apos;s it. Being signed in here connects it automatically.</li>
          <li>Click &quot;Record&quot; in the extension, turn on voice narration if you want it, and perform your workflow.</li>
          <li>Click &quot;Finish &amp; upload&quot; in the extension. It opens this page for review, and every past recording stays available in the extension&apos;s side panel.</li>
        </ol>

        <div className={styles.tokenRow}>
          <span className={styles.connectedText}>
            Extension connected. Recordings will upload to your account automatically.
          </span>
        </div>
      </div>
    </div>
  );
}
