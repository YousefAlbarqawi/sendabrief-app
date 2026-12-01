"use client";

import { useReportWebVitals } from "next/web-vitals";

export function WebVitalsReporter(): null {
  useReportWebVitals((metric) => {
    if (typeof window === "undefined") return;
    const w = window as Window & {
      gtag?: (cmd: string, action: string, params: Record<string, unknown>) => void;
    };
    if (typeof w.gtag === "function") {
      w.gtag("event", metric.name, {
        value: Math.round(metric.name === "CLS" ? metric.value * 1000 : metric.value),
        metric_id: metric.id,
        metric_value: metric.value,
        metric_delta: metric.delta,
        non_interaction: true,
      });
    }
  });
  return null;
}

export default WebVitalsReporter;
