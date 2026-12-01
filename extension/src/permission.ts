// Chrome's side panel surface cannot display the microphone permission
// prompt itself (getUserMedia() there rejects immediately with
// NotAllowedError: "Permission dismissed", with no dialog ever shown). The
// prompt only renders from a normal tab, so the side panel opens this page
// in a real tab to get the grant; once granted it's remembered for the
// extension's origin and the offscreen document's later getUserMedia() call
// (see offscreen.ts) succeeds without prompting again.

const statusEl = document.getElementById("status") as HTMLParagraphElement;

// Reports the result and waits for the round trip to finish before closing
// this tab. Closing right after firing sendMessage() (without awaiting it)
// races the response: if this document is torn down before the background
// service worker calls sendResponse(), Chrome logs an uncaught "message
// channel closed before a response was received" error.
async function reportResult(granted: boolean, error?: string): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: "MIC_PERMISSION_RESULT", granted, error });
  } catch {
    // Background may be asleep/restarting — popup.ts's own 30s timeout covers this.
  }
}

(async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    statusEl.textContent = "Microphone access granted. You can close this tab.";
    await reportResult(true);
  } catch (err) {
    statusEl.textContent =
      "Microphone access wasn't granted. Close this tab, then check chrome://settings/content/microphone and try again.";
    await reportResult(false, err instanceof Error ? err.message : String(err));
  }
  setTimeout(() => window.close(), 400);
})();
