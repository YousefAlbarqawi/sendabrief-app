"use client";

import { useCallback, useState } from "react";
import { notFound } from "next/navigation";
import OnboardingInputStep from "@/features/onboarding/components/OnboardingInputStep";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import type { SopDraft } from "@/features/sop-generator/types";

/**
 * Dev harness for the pre-built template replay.
 *
 * Renders the same StreamingSopPreview onboarding renders, fed by the same
 * NDJSON reader, against /api/dev/template-stream (the auth-free twin of
 * /api/sops/template). Onboarding is behind auth, so without this there is no
 * way to watch the replay actually paint.
 */
export default function TemplatePreviewHarness(): JSX.Element {
  if (process.env.NODE_ENV === "production") notFound();

  const [progress, setProgress] = useState<SopGenerationProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState<SopDraft | null>(null);
  const [frames, setFrames] = useState(0);

  const run = useCallback(async () => {
    setRunning(true);
    setDraft(null);
    setProgress(null);
    setFrames(0);

    const response = await fetch("/api/dev/template-stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "new-client-onboarding", department: "Operations" }),
    });

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const message = JSON.parse(line);
        if (message.type === "progress") {
          setFrames((n) => n + 1);
          setProgress(message);
        } else if (message.type === "done") {
          setDraft(message.draft);
        }
      }
    }
    setRunning(false);
  }, []);

  const [mountReal, setMountReal] = useState(false);
  const [backCalls, setBackCalls] = useState(0);

  /**
   * The real component calls /api/sops/template, which requires a session.
   * The harness has none, so its requests are pointed at the auth-free twin
   * that serves the identical stream. Nothing about the component changes.
   */
  const mountRealComponent = useCallback(() => {
    const original = window.fetch;
    window.fetch = (input, init) =>
      original(
        typeof input === "string" && input.includes("/api/sops/template")
          ? "/api/dev/template-stream"
          : input,
        init
      );
    setMountReal(true);
  }, []);

  if (mountReal) {
    // The real screen, with the props WelcomeClient hands it after someone
    // taps a suggested process.
    return (
      <div style={{ maxWidth: "58rem", margin: "0 auto", padding: "2rem 1.5rem" }}>
        <p id="back-calls" style={{ fontSize: "0.8125rem" }}>onBack calls: {backCalls}</p>
        <OnboardingInputStep
          method="describe"
          plan="free"
          teams={[]}
          processLabel="New client onboarding"
          initialPrompt="Write a standard operating procedure for: New client onboarding for an agency or consultancy. It runs when: When a client returns a signed contract or statement of work."
          department="Operations"
          autoStart={false}
          templateSlug="new-client-onboarding"
          recordingSessionId={null}
          onBack={() => setBackCalls((n) => n + 1)}
          onSkip={() => {}}
          busy={false}
          onDraftShown={() => {}}
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "58rem", margin: "0 auto", padding: "2rem 1.5rem" }}>
      <button type="button" onClick={mountRealComponent} style={{ marginBottom: "1rem", padding: "0.5rem 1rem" }}>
        Mount real OnboardingInputStep
      </button>
      <button type="button" onClick={run} style={{ marginBottom: "1rem", padding: "0.5rem 1rem" }}>
        Replay template
      </button>
      <p style={{ marginBottom: "1rem", fontSize: "0.875rem" }}>
        frames: {frames} · running: {String(running)} · draft: {draft ? "yes" : "no"}
      </p>
      {running || progress ? (
        <StreamingSopPreview
          progress={progress}
          label="Opening your process"
          inputType="text"
          verb="Adding"
        />
      ) : null}
    </div>
  );
}
