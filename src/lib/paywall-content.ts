import type { PlanLimits } from "@/lib/plan-gates";

/**
 * Per-feature copy for the in-app paywall modal.
 *
 * Written from the position the user is actually in when they hit it: they
 * clicked a specific locked control, so the modal answers "what would this
 * button have done for me", not "here is our plan". Generic plan copy belongs
 * on /pricing; this is the argument for one feature at the moment it is
 * wanted.
 *
 * Typed as an exhaustive Record so adding a flag to PlanLimits fails the build
 * until it has copy. A paywall with a blank headline is worse than none.
 *
 * Claims here must stay true and checkable. No invented customer counts, no
 * "teams love this", nothing the pricing page would contradict.
 */
export interface PaywallCopy {
  /** Benefit-led, names the outcome rather than the feature. */
  headline: string;
  /** One sentence on what changes for them. */
  body: string;
  /** Three concrete capabilities that arrive with it. */
  points: [string, string, string];
}

export const PAYWALL_COPY: Record<keyof PlanLimits, PaywallCopy> = {
  maxSops: {
    headline: "Document every process, not just the first three",
    body: "The Free plan covers five SOPs for their lifetime. Pro removes the cap so the awkward, undocumented parts of the business can go in too.",
    points: [
      "Unlimited SOPs, however many processes you run",
      "All five ways to create one, same as Free",
      "Everything you have already written stays exactly as it is",
    ],
  },
  maxMembers: {
    headline: "Bring the people who actually do the work",
    body: "One flat price for the whole workspace, however many people you add. No per-seat maths before every invite.",
    points: [
      "Unlimited members at $49/month total, no per-seat fees",
      "Roles that decide who can edit and who can only read",
      "Invite by email, or scope someone to a single team",
    ],
  },
  shareLinks: {
    headline: "Send a procedure without sending a file",
    body: "A read-only link anyone can open, always showing the current version.",
    points: [
      "No account needed for the person reading it",
      "Revoke the link whenever you want",
      "Edits appear instantly, so nobody follows an old copy",
    ],
  },
  versionHistory: {
    headline: "See what changed, and undo it",
    body: "Sendabrief already snapshots this SOP every time it is edited. Pro is what lets you open those snapshots and put one back.",
    points: [
      "Read any earlier version in full",
      "Compare two versions side by side to see exactly what moved",
      "Restore an earlier version in one click if an edit went wrong",
    ],
  },
  conflictDetection: {
    headline: "Stop the same process being written twice",
    body: "When a new SOP overlaps one you already have, Sendabrief flags it before you end up with two versions of the truth.",
    points: [
      "Overlaps caught at creation, not months later",
      "A plain-English explanation of why two procedures clash",
      "Update the existing SOP instead of adding a duplicate",
    ],
  },
  sopAnalytics: {
    headline: "Know whether anyone actually read it",
    body: "Writing the procedure is half the job. Pro tells you who has opened it, who confirmed it, and who is still working from memory.",
    points: [
      "Per-person view and acknowledgement status",
      "A coverage bar showing who has confirmed the current version",
      "Run and search insights on how procedures get used",
    ],
  },
  clientWorkspaceSharing: {
    headline: "Give clients a portal, not an attachment",
    body: "A branded, read-only workspace where a client can browse the procedures you choose, with no account and no login.",
    points: [
      "Scope each link to specific SOPs, or share the whole library",
      "Your logo, colour, and name on the portal",
      "Revoke any client's access the moment an engagement ends",
    ],
  },
  apiAccess: {
    headline: "Wire Sendabrief into everything else",
    body: "A REST API over your SOPs, so procedures can live inside the tools your team already has open.",
    points: [
      "Read and write SOPs programmatically",
      "Scoped API keys you can revoke individually",
      "Pull procedures into your intranet, help desk, or onboarding flow",
    ],
  },
  translations: {
    headline: "One procedure, every language your team speaks",
    body: "Machine-translate any SOP, review the result, then publish it alongside the original.",
    points: [
      "Translation drafted for you, then edited before it goes live",
      "Readers get the SOP in their language from the same link",
      "The original stays the source of truth",
    ],
  },
  teams: {
    headline: "Sales should not scroll past month-end close",
    body: "Teams split the library so each group sees the procedures that belong to them, and nothing else.",
    points: [
      "Group people by function, office, or client",
      "Scope which SOPs each team can open",
      "Team managers who can approve edits inside their own area",
    ],
  },
  sopGrants: {
    headline: "Access to one procedure, not the whole library",
    body: "Grant a single person access to a single SOP, for the cases where a whole team would be too broad.",
    points: [
      "Per-SOP access for one person at a time",
      "Read-only or edit, your choice per grant",
      "Revoke a grant without touching anything else",
    ],
  },
  guestTasks: {
    headline: "Hand a procedure to someone outside the company",
    body: "Assign an SOP as a task to a contractor or new starter who has no account, and see when they finish it.",
    points: [
      "Guests open the task from an email link, no signup",
      "Access expires on a date you set",
      "You see who completed which procedure, and when",
    ],
  },
  tagsAndFolders: {
    headline: "A library you can still navigate at fifty SOPs",
    body: "Folders and tags for when scrolling one long list stops being a workable way to find anything.",
    points: [
      "Nested folders that match how the business is organised",
      "Tags for the categories that cut across folders",
      "Filter the library by tag in one click",
    ],
  },
  reviewCycles: {
    headline: "Procedures that tell you when they have gone stale",
    body: "Put each SOP on a review cadence and Sendabrief chases the right person when it comes due.",
    points: [
      "Weekly through yearly cadences, set per SOP",
      "An assigned verifier who owns keeping it accurate",
      "Email reminders when a review is due, without you tracking it",
    ],
  },
  webhooks: {
    headline: "Tell your other tools when a procedure changes",
    body: "Signed webhooks on create, update, view, and acknowledge, so Slack, Zapier, or your own service can react.",
    points: [
      "Events delivered the moment they happen",
      "Signed payloads you can verify",
      "A delivery log for debugging what fired and when",
    ],
  },
  exportDocs: {
    headline: "Take the procedure with you",
    body: "Export any SOP to PDF or Word, formatted and ready to hand over.",
    points: [
      "PDF and Word, with images and step numbering intact",
      "Print-ready layout",
      "No copy and paste into a template",
    ],
  },
  embeds: {
    headline: "Put the procedure where the work happens",
    body: "Embed any SOP in your intranet, Notion, or help centre as a live iframe that updates itself.",
    points: [
      "Chrome-free rendering that fits inside your own page",
      "Always shows the current version, never a stale paste",
      "Revoking the share link disables the embed too",
    ],
  },
  draftApproval: {
    headline: "Let people edit without letting anything through unchecked",
    body: "Edits from people who cannot approve are held as drafts until a manager reviews them.",
    points: [
      "A pending queue with every proposed change",
      "See the exact diff before approving",
      "Approve or reject with a note back to the author",
    ],
  },
  sopLinks: {
    headline: "Stop repeating the same steps in five procedures",
    body: "Point a step at another SOP instead of copying it, so the shared part is written once and stays right everywhere.",
    points: [
      "Link any step to another SOP, in one click",
      "See which procedures link to this one before you change it",
      "Links follow the reader into share links, embeds, and client portals",
    ],
  },
  whiteLabelBranding: {
    headline: "Your brand on the work, not ours",
    body: "Exports and client portals carry your logo, colour, and name, with the Sendabrief footer removed.",
    points: [
      "Your logo and brand colour on every PDF and Word export",
      "The Sendabrief credit line removed",
      "Client portals branded as yours",
    ],
  },
};
