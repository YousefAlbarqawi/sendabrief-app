import type { Post } from "./types";

/**
 * Buying trigger: "a process broke and hurt a customer, leadership wants it
 * written down so it doesn't happen again" (see
 * `.agents/product-marketing.md`, use cases). The fourth documented trigger,
 * and the only one of the four not yet covered by a pillar post when this was
 * written. Written around the actual failure pattern (the fix ships, the
 * process stays undocumented, it recurs) rather than around the product.
 */
export const customerIncidentDocumentation: Post = {
  slug: "after-a-customer-incident",
  kind: "pillar",
  title: "A process just failed and a customer felt it. Fix the process, not just the ticket.",
  excerpt:
    "The ticket gets closed, the apology gets sent, and the process that caused it stays exactly as undocumented as it was yesterday. What to write down while everyone still remembers why it happened.",
  metaTitle: "Document a process after it fails a customer",
  metaDescription:
    "A customer-facing mistake is the best moment to document the process that caused it. What to capture, who owns it, and the fix that doesn't stick.",
  datePublished: "2026-08-13",
  readingMinutes: 6,
  topics: ["incident response", "process documentation", "standard operating procedures", "quality management"],
  body: [
    { kind: "p", text: "Something went wrong, a customer noticed, and someone spent the afternoon on damage control: an apology, a refund, a fix pushed through by whoever was closest to the problem. By evening the ticket is closed and everyone is relieved it's over." },
    { kind: "p", text: "It isn't over. The process that produced the mistake is exactly as undocumented as it was yesterday morning. The only thing that changed is that one specific instance of it got patched. The next person to touch that process, next week or next quarter, starts from the same gap." },

    { kind: "h2", text: "The fix and the documentation are two different jobs" },
    { kind: "p", text: "Under pressure, both get treated as one job, and the documentation part loses. That's understandable: the fix is urgent and visible, and writing down what actually happened feels like it can wait until things are calmer. Things are never calmer. A week later the details are fuzzy, the person who found the workaround has moved on to the next fire, and the write-up never happens." },
    { kind: "p", text: "The moment right after an incident is, counterintuitively, the best time to document the process, not the worst. Everyone involved still remembers the exact sequence, the specific step that had no written answer, and the workaround that actually worked. That detail decays fast. In a week it's gone." },

    { kind: "h2", text: "What to capture before the memory fades" },
    { kind: "ul", items: [
      "The exact step where the process broke. Not the general area, the specific point: which person or system was supposed to catch this and didn't.",
      "What the process assumed would never happen. Almost every incident traces back to a case nobody wrote a rule for, because it seemed unlikely. It just happened.",
      "Who actually fixed it, and how. The workaround someone improvised under pressure is usually the first draft of the real fix. Write it down before it's forgotten as \"we sorted it.\"",
      "What the customer was told, word for word. If it needs following up or contradicts what they'll be told later, this is the only record.",
      "Who else could hit the same gap. If one account manager improvised a fix, the other four are still exposed to the exact same undocumented step.",
    ]},

    { kind: "h2", text: "Ask why it happened, not just what happened" },
    { kind: "p", text: "A ticket log records what happened: the customer's order shipped to the wrong address. That's the symptom. The useful question is why the process allowed it: was there no step that verified the address against the account on file, or did that step exist and get skipped under a rush order?" },
    { kind: "p", text: "Keep asking why until the answer is a process or a missing check, not a person. \"Someone forgot to verify the address\" is not a root cause, it's where most teams stop. The real question is why forgetting was possible: was there no step, no prompt, no second check? A cause you can't design a fix around isn't a root cause yet." },
    { kind: "note", text: "Retraining the one person involved fixes nothing if the process still has no check where the failure happened. The next person under the same pressure makes the same call." },

    { kind: "h2", text: "Write the fix into the process, not into someone's memory" },
    { kind: "p", text: "A fix that lives as \"we all know to double-check that now\" survives until the person who said it moves teams. A fix that gets written into the actual procedure, as a step with a name attached, survives the next reorg." },
    { kind: "p", text: "That means the output of this isn't a postmortem doc that gets read once and archived. It's an edit to the process itself: a new step, a new decision branch for the case that wasn't covered, or a new escalation path for exactly this situation. If there was no written process at all before the incident, that's the actual finding, and the postmortem is the fastest cover you'll ever get to write one." },

    { kind: "h2", text: "Decide who owns the fix, not just who reported the bug" },
    { kind: "p", text: "An incident with no named owner for the follow-up gets a apology and nothing else. Someone specific needs to own updating the process, with a date, and someone else needs to confirm it actually happened rather than assuming it did because it was mentioned in a meeting." },
    { kind: "p", text: "The confirmation step is the one that gets skipped. A corrective action that was agreed verbally and never checked is indistinguishable, three months later, from one that was never agreed at all." },

    { kind: "h2", text: "Where Sendabrief fits" },
    { kind: "p", text: "The fastest way to lose this window is to schedule a formal review for next week. By then the detail is gone. If the incident already got talked through on a call, paste the transcript or upload the recording and get a structured draft of the fixed process out of it in minutes, roles, the new step, and the decision branch for the case that wasn't covered. If it's fresher in someone's head than it is on a recording, they can describe it out loud and get the same result." },
    { kind: "p", text: "Either way the draft goes through review before it replaces the old process, so what ends up live has been checked, not just typed up under pressure." },
  ],
  faqs: [
    {
      q: "What should you document after a process fails a customer?",
      a: "The exact step where the process broke, what it assumed would never happen, who actually fixed it and how, what the customer was told, and who else is exposed to the same gap. Capture it immediately, since the specific detail decays within days.",
    },
    {
      q: "Why does the fix from an incident usually not stick?",
      a: "Because it gets fixed as a one-off and remembered informally rather than written into the actual process. A fix that lives only as \"we know to check that now\" disappears when the person who said it moves on. Writing it into the procedure as a named step is what makes it survive.",
    },
    {
      q: "Who should own the corrective action after a customer incident?",
      a: "One named person, not a team, with a date. Someone else should separately confirm the process was actually updated, since a fix agreed verbally in a meeting and never checked is indistinguishable, months later, from one that never happened.",
    },
  ],
  related: [
    { label: "Incident response and post-mortem template", href: "/templates/incident-response-and-post-mortem" },
    { label: "Nonconformance and corrective action template", href: "/templates/corrective-action-capa" },
    { label: "Meeting recording to SOP", href: "/solutions/meeting-recording-to-sop" },
  ],
};
