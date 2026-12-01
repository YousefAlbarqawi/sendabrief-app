/**
 * Free SOP template library, at /templates and /templates/[slug].
 *
 * Why this and not another calculator: the ROI calculator deleted in ba176e4
 * redirects to /pricing and is not coming back, because an ROI calculator
 * invents a number and presents it as a finding. That is the same
 * credibility problem as the fabricated feature copy this whole rebuild exists
 * to clean up.
 *
 * `/try` is already the strongest free tool on the site (a real SOP, no signup,
 * no card), so the job here is not to compete with it but to feed it. Each
 * template is a genuinely complete, usable procedure someone can copy today,
 * which makes it worth linking to, and it also demonstrates the output shape
 * the product produces: a trigger, roles, numbered steps, step-level detail,
 * and decision branches.
 *
 * The bar for adding one: it has to stand on its own as the best free version
 * of that procedure you could find. Four good templates beat forty thin ones,
 * which is the lesson of the pages that had to be deleted.
 *
 * These are starting points, not compliance advice. Every template says so on
 * the page, because a procedure that touches access control or money needs to
 * be adapted to the business that runs it.
 */

export interface TemplateBranch {
  readonly label: string;
  /** Step number this answer routes to, or null when it ends the procedure. */
  readonly targetStep: number | null;
}

export interface TemplateStep {
  readonly n: number;
  /** Subject-first active imperative, matching the product's own step rules. */
  readonly text: string;
  readonly role: string;
  /** Step-level exceptions, thresholds, and failure modes. */
  readonly detail?: string;
  /** Present when this is a decision step. */
  readonly branches?: ReadonlyArray<TemplateBranch>;
  readonly due?: string;
}

export interface SopTemplate {
  readonly slug: string
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  /**
   * The procedure's own one-sentence description: what this process is and who
   * it is for. Distinct from `metaDescription`, which is search-result copy
   * written for someone who has not opened the page, and from `why`, which
   * argues for the procedure existing. This is the line that belongs at the top
   * of the document itself, and it is what the exports put under the title,
   * matching the `description` field a generated SOP carries.
   */
  readonly description: string;
  /** Why this procedure matters and what goes wrong without it. */
  readonly why: string;
  readonly trigger: string;
  readonly roles: ReadonlyArray<string>;
  readonly steps: ReadonlyArray<TemplateStep>;
  /** Things to change before using it in a real business. */
  readonly adaptations: ReadonlyArray<string>;
  readonly reviewCadence: string;
}

export const TEMPLATES: ReadonlyArray<SopTemplate> = [
  {
    slug: "employee-offboarding-access-removal",
    title: "Employee offboarding and access removal",
    metaTitle: "Employee offboarding checklist template",
    metaDescription:
      "A free, complete offboarding procedure covering access revocation, asset return, and knowledge handover, with branches for involuntary departures.",
    description:
      "How HR, IT, and the departing person's manager remove access, recover assets, and capture handover when someone leaves.",
    why: "This is the procedure most often requested in diligence and most often missing. An ex-employee who still has access to a customer database three months after leaving is both a security incident waiting to happen and an immediate finding in any audit. It is also cheap to document and easy to evidence, which makes it the best place to start.",
    trigger:
      "When a resignation is accepted, or when a manager confirms an involuntary departure date with HR.",
    roles: ["HR Lead", "Line Manager", "IT Administrator", "Finance"],
    steps: [
      { n: 1, text: "HR Lead records the confirmed last working day in the HR system and notifies the Line Manager, IT Administrator, and Finance in a single message.", role: "HR Lead", detail: "One notification to all three at once, not a chain. A sequential handoff is where offboarding stalls, because each party waits on the previous one.", due: "Within one working day of confirmation" },
      { n: 2, text: "HR Lead confirms whether the departure is voluntary or involuntary.", role: "HR Lead", detail: "This determines the access-removal timing, which is the single most consequential decision in this procedure.", branches: [ { label: "Involuntary", targetStep: 3 }, { label: "Voluntary", targetStep: 4 } ] },
      { n: 3, text: "IT Administrator revokes all system access immediately, before or at the moment the departure is communicated to the employee.", role: "IT Administrator", detail: "For an involuntary departure, access removal happens first and is coordinated with the conversation itself. Continue to step 5 afterwards.", due: "Immediately, coordinated with the notification meeting" },
      { n: 4, text: "Line Manager and the departing employee agree a handover plan covering the processes only that person performs.", role: "Line Manager", detail: "Prioritise anything with an external deadline, anything where they are the sole approver or account holder, and recovery procedures for rare failures. Do not attempt to cover everything.", due: "Within three working days of notification" },
      { n: 5, text: "IT Administrator produces a written list of every system, account, shared credential, and physical access method held by the departing person.", role: "IT Administrator", detail: "Include the systems that are not in the standard onboarding set: vendor portals, a domain registrar, a payment provider, a social account, anything with a shared login. These are the ones that get missed." },
      { n: 6, text: "Line Manager identifies a named owner for each item on that list.", role: "Line Manager", detail: "Every item needs a person, not a team. An item assigned to a team is an item assigned to nobody." },
      { n: 7, text: "IT Administrator revokes access to every item on the list and records the date and time of each revocation.", role: "IT Administrator", detail: "The record is the point. Being able to show that access was removed, and when, is what turns this from a claim into evidence.", due: "By end of the last working day" },
      { n: 8, text: "IT Administrator rotates every shared credential the departing person had access to.", role: "IT Administrator", detail: "Removing their account does not help if they know a password that still works. This step is skipped more often than any other in this procedure." },
      { n: 9, text: "Finance confirms final pay, expense settlement, and the cancellation of any company card or subscription in the person's name.", role: "Finance", detail: "Subscriptions billed to an individual's card are a recurring source of surprise service interruptions after someone leaves." },
      { n: 10, text: "Line Manager confirms return of all physical assets against the asset register.", role: "Line Manager", detail: "Laptop, phone, access card, keys, hardware security keys, and anything held at home." },
      { n: 11, text: "Line Manager has another team member perform each handed-over procedure from the written version while the departing person is still available.", role: "Line Manager", detail: "Perform, not read. This is the only real test of a handover document and it reliably finds a missing permission or an assumed step. Doing it before the last day makes the fix a conversation instead of an incident.", due: "Before the last working day" },
      { n: 12, text: "HR Lead confirms every step above is complete and closes the offboarding record.", role: "HR Lead", detail: "If any item is outstanding, it needs a named owner and a date rather than being closed optimistically.", branches: [ { label: "All items complete", targetStep: null }, { label: "Items outstanding", targetStep: 6 } ] },
    ],
    adaptations: [
      "Replace the role names with your own job functions. Keep them as functions rather than individuals so the procedure survives a reorganisation.",
      "Add your actual system list to step 5 as a standing checklist, rather than rebuilding it from memory each time.",
      "If you are regulated, add the notification and record-retention obligations that apply to you. This template does not cover them.",
      "If you use single sign-on, step 7 gets much shorter, but the non-SSO systems in step 5 still need enumerating individually.",
    ],
    reviewCadence:
      "Quarterly, and immediately after any change to your systems or identity provider. A stale system list is the main failure mode.",
  },

  {
    slug: "new-client-onboarding",
    title: "New client onboarding for an agency or consultancy",
    metaTitle: "Client onboarding SOP template",
    metaDescription:
      "A free, complete client onboarding procedure from signed contract to first deliverable, with branches for missing information and a real kickoff.",
    description:
      "How an agency or consultancy takes a newly signed client from contract to first deliverable without the account team improvising it.",
    why: "Client onboarding is where most agencies leak margin. The work starts before the paperwork is done, the scope was never confirmed in writing, and the first invoice is delayed because nobody collected billing details. Each of those is a documented step away from being solved.",
    trigger:
      "When a client returns a signed contract or statement of work.",
    roles: ["Account Manager", "Delivery Lead", "Finance"],
    steps: [
      { n: 1, text: "Account Manager confirms the signed contract is countersigned and filed, and records the agreed scope, fee, and start date in the client record.", role: "Account Manager", detail: "Do not begin any work before this step is complete. Starting early is the most common cause of unpaid scope on a first engagement.", due: "Within one working day of receipt" },
      { n: 2, text: "Finance creates the client billing record and issues the first invoice per the contract terms.", role: "Finance", detail: "Collect purchase order requirements and the correct invoicing email now. Discovering a PO requirement at payment time delays cash by a full billing cycle." },
      { n: 3, text: "Account Manager sends the onboarding request covering everything needed to begin: access, brand assets, named contacts, and the approval chain.", role: "Account Manager", detail: "One consolidated request with a deadline, not a series of separate asks. State explicitly what cannot start until each item arrives." },
      { n: 4, text: "Account Manager checks whether all requested items have been received by the stated deadline.", role: "Account Manager", branches: [ { label: "All received", targetStep: 6 }, { label: "Items missing", targetStep: 5 } ] },
      { n: 5, text: "Account Manager notifies the client in writing which items are outstanding and what the delivery impact is, then returns to the check.", role: "Account Manager", detail: "Written, and naming the specific consequence. This is what protects the timeline later, and it needs to exist before the deadline slips rather than after.", branches: [ { label: "Items now received", targetStep: 6 }, { label: "Still outstanding after one week", targetStep: 12 } ] },
      { n: 6, text: "Delivery Lead reviews the scope and produces a delivery plan with milestone dates.", role: "Delivery Lead", detail: "Flag any part of the signed scope that is not deliverable as written, now rather than at the first milestone." },
      { n: 7, text: "Account Manager schedules the kickoff with every required decision-maker on the invitation.", role: "Account Manager", detail: "A kickoff without the person who approves work is a meeting you will hold twice.", due: "Within five working days of the signed contract" },
      { n: 8, text: "Delivery Lead runs the kickoff, walking through scope, milestones, the approval process, and who to contact for what.", role: "Delivery Lead" },
      { n: 9, text: "Account Manager circulates written notes confirming what was agreed, including anything that changed during the kickoff.", role: "Account Manager", detail: "Scope changes agreed verbally in a kickoff and never written down are the single biggest source of later disputes.", due: "Within one working day of the kickoff" },
      { n: 10, text: "Delivery Lead confirms the team has the access and assets needed and begins the first milestone.", role: "Delivery Lead" },
      { n: 11, text: "Account Manager holds a check-in at the two-week mark to confirm the client is satisfied with communication and pace.", role: "Account Manager", detail: "Early enough to fix a mismatch in expectations while it is still cheap.", due: "Two weeks after work begins", branches: [ { label: "On track", targetStep: null }, { label: "Concerns raised", targetStep: 6 } ] },
      { n: 12, text: "Account Manager escalates internally to agree whether to proceed on a reduced scope, pause, or formally revise the timeline.", role: "Account Manager", detail: "Reached when onboarding items are still outstanding a week past the deadline. The decision needs an owner rather than being allowed to drift.", branches: [ { label: "Proceed on reduced scope", targetStep: 6 }, { label: "Pause until items received", targetStep: 5 } ] },
    ],
    adaptations: [
      "Replace the onboarding request in step 3 with your actual list of required access, assets, and contacts.",
      "Adjust the invoicing point in step 2 to match your standard terms, whether that is on signature, on kickoff, or in arrears.",
      "If you white-label deliverables for clients, add the branding setup as an explicit step rather than assuming it.",
      "Set the escalation window in step 5 to whatever your delivery model can actually absorb.",
    ],
    reviewCadence:
      "Twice yearly, and after any engagement where onboarding went badly. A post-mortem on a bad onboarding is the best source of edits to this document.",
  },

  {
    slug: "invoice-approval-and-payment",
    title: "Supplier invoice approval and payment",
    metaTitle: "Invoice approval SOP template",
    metaDescription:
      "A free, complete supplier invoice procedure with approval thresholds, a three-way match check, and branches for disputes and missing purchase orders.",
    description:
      "How Accounts Payable checks, approves, and pays a supplier invoice, with the matching and thresholds a finance team can evidence.",
    why: "Invoice approval is the procedure auditors probe first, because it is where money leaves the business and where segregation of duties either exists or does not. It is also where a single person quietly becoming the only approver creates real risk.",
    trigger:
      "When a supplier invoice arrives in the accounts payable inbox.",
    roles: ["Accounts Payable", "Budget Owner", "Finance Director"],
    steps: [
      { n: 1, text: "Accounts Payable records the invoice in the finance system with supplier, date, amount, and invoice number.", role: "Accounts Payable", detail: "Log it before assessing it. An unlogged invoice under review is an invoice that can be paid twice or not at all.", due: "Within two working days of receipt" },
      { n: 2, text: "Accounts Payable checks the invoice against the purchase order and the goods or services receipt.", role: "Accounts Payable", detail: "The three-way match. Confirm the amount, quantity, and that what was ordered was actually received.", branches: [ { label: "All three match", targetStep: 4 }, { label: "Discrepancy or no purchase order", targetStep: 3 } ] },
      { n: 3, text: "Accounts Payable raises the discrepancy with the Budget Owner and the supplier, and holds the invoice.", role: "Accounts Payable", detail: "Held, not paid pending resolution and not paid partially. A partial payment on a disputed invoice makes reconciliation harder later.", branches: [ { label: "Resolved, invoice valid", targetStep: 4 }, { label: "Invoice incorrect, credit note requested", targetStep: 9 } ] },
      { n: 4, text: "Accounts Payable checks the invoice amount against the approval threshold.", role: "Accounts Payable", detail: "Set your own thresholds. The principle that matters is that a higher amount requires a second, more senior approver.", branches: [ { label: "Below the first threshold", targetStep: 5 }, { label: "At or above the first threshold", targetStep: 6 } ] },
      { n: 5, text: "Budget Owner reviews and approves the invoice in the finance system.", role: "Budget Owner", detail: "Approval is recorded in the system, not given verbally or in a chat message. An approval with no durable record does not satisfy an audit.", due: "Within three working days" },
      { n: 6, text: "Budget Owner reviews and approves, then routes the invoice to the Finance Director for second approval.", role: "Budget Owner", detail: "Both approvals recorded separately. The same person cannot provide both, and the system should prevent it rather than relying on people to remember." },
      { n: 7, text: "Finance Director provides second approval for invoices at or above the threshold.", role: "Finance Director", due: "Within three working days" },
      { n: 8, text: "Accounts Payable schedules payment per the supplier's agreed terms and records the payment date and reference.", role: "Accounts Payable", detail: "Never pay from bank details supplied in an email. Verify any change of supplier bank details by phoning a known contact on a number you already hold. This is the most common invoice fraud route and it works.", branches: [ { label: "Payment made", targetStep: null }, { label: "Bank details changed since last payment", targetStep: 10 } ] },
      { n: 9, text: "Accounts Payable records the credit note against the original invoice and closes it as not payable.", role: "Accounts Payable", detail: "Close the original explicitly. An abandoned disputed invoice reappears in the next reconciliation.", branches: [ { label: "Closed", targetStep: null } ] },
      { n: 10, text: "Accounts Payable verifies the change of bank details by telephone with a known contact, using a number held on file rather than one from the email, and records who confirmed it and when.", role: "Accounts Payable", detail: "No exceptions to this step regardless of how urgent the request appears. Urgency is the pressure tactic.", branches: [ { label: "Verified", targetStep: 8 }, { label: "Cannot verify", targetStep: 3 } ] },
    ],
    adaptations: [
      "Set your own approval thresholds in step 4, and add a third tier if your business needs board approval above some amount.",
      "If you do not raise purchase orders, replace the three-way match in step 2 with a check against the contract or the agreed rate card.",
      "Name your actual finance system, because 'the finance system' is not a followable instruction.",
      "If you pay by direct debit or on a card for some suppliers, add that as its own branch rather than leaving it undocumented.",
    ],
    reviewCadence:
      "Annually at minimum, and immediately after any change to approval thresholds, signatories, or your finance system.",
  },

  {
    slug: "incident-response-and-post-mortem",
    title: "Incident response and post-mortem",
    metaTitle: "Incident response SOP template",
    metaDescription:
      "A free, complete incident procedure covering severity, communication, resolution, and a blameless post-mortem that produces documented changes.",
    description:
      "How an incident lead and on-call engineer triage, communicate, resolve, and learn from a service incident.",
    why: "During an incident nobody has the attention to invent a process, which is exactly why it has to exist beforehand. The part most teams skip is the last third: the post-mortem that turns the fix into a documented change. Without it the same incident recurs and the second occurrence is more expensive than the first.",
    trigger:
      "When any team member observes a customer-affecting failure, or an automated alert fires for a service degradation.",
    roles: ["Incident Lead", "Responder", "Communications Owner"],
    steps: [
      { n: 1, text: "The person who noticed the issue declares an incident in the agreed channel, stating what is broken and what they observed.", role: "Responder", detail: "Declaring early and being wrong is much cheaper than deliberating. Nobody should hesitate to declare because they are unsure it qualifies." },
      { n: 2, text: "Incident Lead takes ownership by name and states so explicitly in the channel.", role: "Incident Lead", detail: "One named owner. An incident with no explicit owner has several people assuming someone else is coordinating." },
      { n: 3, text: "Incident Lead assesses severity based on customer impact.", role: "Incident Lead", detail: "Assess by impact, not by how technically alarming the cause looks. A noisy internal failure with no customer effect is not a high-severity incident.", branches: [ { label: "Customers affected or data at risk", targetStep: 4 }, { label: "No customer impact", targetStep: 6 } ] },
      { n: 4, text: "Communications Owner notifies affected customers with what is known, what is being done, and when the next update will come.", role: "Communications Owner", detail: "Commit to a next-update time and meet it even when there is no progress. Silence during an incident is what damages trust, not the incident.", due: "Within 30 minutes of severity assessment" },
      { n: 5, text: "Communications Owner posts updates at the promised interval until resolution.", role: "Communications Owner", detail: "An update saying we are still investigating and will update again in an hour is a real update." },
      { n: 6, text: "Responder investigates and applies a mitigation to restore service, recording each action taken in the incident channel as it happens.", role: "Responder", detail: "Restore service first and find the root cause second. Record actions as you go, because reconstructing a timeline afterwards from memory is unreliable and the post-mortem depends on it." },
      { n: 7, text: "Incident Lead confirms service is restored and verifies it independently rather than assuming.", role: "Incident Lead", branches: [ { label: "Service restored", targetStep: 8 }, { label: "Not resolved", targetStep: 6 } ] },
      { n: 8, text: "Communications Owner confirms resolution to affected customers.", role: "Communications Owner" },
      { n: 9, text: "Incident Lead schedules a post-mortem within five working days, while the detail is still recoverable.", role: "Incident Lead", detail: "Any longer and the timeline gets fuzzy and the urgency evaporates.", due: "Within five working days" },
      { n: 10, text: "Incident Lead runs a blameless post-mortem producing a timeline, the contributing causes, and what made detection or recovery slower than it should have been.", role: "Incident Lead", detail: "Blameless in practice, not just in name. The moment a post-mortem assigns fault, people stop volunteering the information that makes it useful." },
      { n: 11, text: "Incident Lead records each agreed action with a named owner and a due date.", role: "Incident Lead", detail: "An action without an owner and a date is not an action. This is where most post-mortems quietly fail." },
      { n: 12, text: "Incident Lead updates or creates the procedures the incident revealed to be missing or wrong.", role: "Incident Lead", detail: "This is the step that stops recurrence. If the incident happened because a recovery procedure did not exist, the post-mortem is not finished until it does.", branches: [ { label: "Procedures updated and actions assigned", targetStep: null } ] },
    ],
    adaptations: [
      "Define your own severity levels with concrete criteria in step 3, since 'customer impact' needs to mean something specific in your business.",
      "Set the notification window in step 4 to whatever your service commitments actually require.",
      "Name your real channels and status page. A procedure that says 'the agreed channel' is not followable at 2am.",
      "If you have regulatory breach-notification duties, add them explicitly with their statutory deadlines. This template does not cover them.",
    ],
    reviewCadence:
      "After every high-severity incident, and quarterly regardless. This procedure is the one most likely to have been improved by recent experience.",
  },
  {
    slug: "employee-onboarding-first-week",
    title: "Employee onboarding and first-week setup",
    // `onboarding checklist` cluster is 8,890/mo: `onboarding checklist` 1,600/mo
    // KD 17, `onboarding checklist template` 480/mo KD 7, `employee onboarding
    // checklist` 480/mo KD 18 (DataForSEO 2026-08-20).
    metaTitle: "Employee onboarding checklist template (Word)",
    metaDescription:
      "A free employee onboarding checklist template in Word and PDF: access before day one, a structured first week, and the check-ins that surface problems early.",
    description:
      "How HR, IT, and the hiring manager get a new starter access, equipment, and a structured first week.",
    why: "Most onboarding failures are not cultural, they are logistical. The laptop is late, an account was never requested, and the new hire spends three days waiting. This procedure front-loads the access work so day one is spent on the job rather than on tickets, and it uses the new hire's first three weeks as the gap-finding instrument they only get to be once.",
    trigger:
      "When a signed offer is returned, at least five working days before the start date.",
    roles: ["HR Lead", "Line Manager", "IT Administrator", "Onboarding Buddy"],
    steps: [
      { n: 1, text: "HR Lead records the confirmed start date and role, and notifies the Line Manager and IT Administrator in a single message.", role: "HR Lead", detail: "One notification to both, not a chain. Sequential handoffs are where the pre-start work stalls.", due: "Within one working day of the signed offer" },
      { n: 2, text: "IT Administrator requests every account, licence, and permission the role needs, working from the role's standing access list.", role: "IT Administrator", detail: "Maintain a standing list per role rather than rebuilding it from memory each time. The items that get missed are never the obvious ones: it is the vendor portal, the shared inbox, the one licence with a procurement lead time.", due: "At least three working days before the start date" },
      { n: 3, text: "IT Administrator confirms whether every requested item will be ready before the start date.", role: "IT Administrator", branches: [ { label: "All ready", targetStep: 5 }, { label: "Something will be late", targetStep: 4 } ] },
      { n: 4, text: "IT Administrator tells the Line Manager which items are late and the expected date, so week one can be planned around them.", role: "IT Administrator", detail: "A known gap is manageable. Discovering it at 9am on day one is not, and it is the new hire who absorbs the cost.", branches: [ { label: "Plan adjusted", targetStep: 5 } ] },
      { n: 5, text: "Line Manager assigns an Onboarding Buddy and books a first-week schedule with named sessions and owners.", role: "Line Manager", detail: "A named buddy who is not the manager. New hires ask their buddy the questions they are embarrassed to ask their manager, and those are the questions worth capturing.", due: "Before the start date" },
      { n: 6, text: "Line Manager sends the new hire their first-week schedule and what to expect on day one before they start.", role: "Line Manager", detail: "Include the practical details people are anxious about: what time, where, who to ask for, what to bring.", due: "At least one working day before the start date" },
      { n: 7, text: "IT Administrator hands over equipment and walks the new hire through logging into every system on day one.", role: "IT Administrator", detail: "Walk through it together rather than sending credentials and hoping. This is where an access gap surfaces while it can still be fixed the same morning." },
      { n: 8, text: "Onboarding Buddy asks the new hire to keep a running list of every question they had to ask a person, and explains that logging the question is part of the job.", role: "Onboarding Buddy", detail: "State explicitly that asking is expected. Otherwise people stay quiet to avoid looking slow and the list stays empty, which loses the most valuable data of the whole process." },
      { n: 9, text: "Line Manager holds an end-of-week-one check-in covering what is unclear and what is blocked.", role: "Line Manager", due: "End of the first week", branches: [ { label: "On track", targetStep: 10 }, { label: "Blocked on access or equipment", targetStep: 4 } ] },
      { n: 10, text: "Onboarding Buddy and new hire turn the question log into documentation, with the buddy correcting anything factually wrong.", role: "Onboarding Buddy", detail: "The person who just learned a task writes better instructions for it than the expert, because they still remember which parts were confusing. The expert has forgotten, which is why expert-written onboarding docs skip exactly the steps beginners get stuck on." },
      { n: 11, text: "Line Manager holds a 30-day review against the role's expectations and agrees what the next 60 days look like.", role: "Line Manager", due: "Day 30" },
      { n: 12, text: "HR Lead confirms every step is complete and closes the onboarding record.", role: "HR Lead", detail: "Anything outstanding needs a named owner and a date rather than being closed optimistically.", branches: [ { label: "Complete", targetStep: null }, { label: "Items outstanding", targetStep: 4 } ] },
    ],
    adaptations: [
      "Build the standing access list in step 2 for each of your roles. That list is the single highest-value part of this procedure and it cannot be generic.",
      "Adjust the lead times to your slowest procurement or provisioning step, since that is what actually sets the deadline.",
      "If you run formal probation, align the 30-day review in step 11 with the probation dates so the two are not separate conversations.",
      "For remote hires, add equipment shipping with real transit time to step 2, and make step 7 a scheduled call rather than a desk visit.",
    ],
    reviewCadence:
      "Twice yearly, and after any onboarding where something was late. A new hire who waited three days for access is the most reliable source of edits to this document.",
  },

  {
    slug: "month-end-close",
    title: "Month-end financial close",
    metaTitle: "Month-end close SOP template",
    metaDescription:
      "A free, complete month-end close procedure with a working-day timeline, reconciliation checks, and decision branches for variances and unresolved items.",
    description:
      "How the finance team works a month-end close on a fixed working-day timeline, from cut-off to reported numbers.",
    why: "Month-end close is the clearest example of a process that lives entirely in one person's head and has a hard external deadline. It usually runs on a remembered sequence rather than a written one, which means it cannot be covered when that person is on leave, and an auditor asking who reviewed the reconciliation gets an uncomfortable answer.",
    trigger:
      "On the first working day after the period ends.",
    roles: ["Accounts Assistant", "Financial Controller", "Budget Owner"],
    steps: [
      { n: 1, text: "Accounts Assistant confirms all sub-ledgers are closed to new postings for the period.", role: "Accounts Assistant", detail: "Close the gate first. Postings arriving mid-close are the main cause of reconciliations that balanced yesterday and do not today.", due: "Working day 1" },
      { n: 2, text: "Accounts Assistant posts all recurring journals: accruals, prepayments, depreciation, and payroll allocations.", role: "Accounts Assistant", detail: "Keep a standing list of recurring journals with their basis of calculation. A journal nobody can explain is a finding waiting to happen.", due: "Working day 1 to 2" },
      { n: 3, text: "Accounts Assistant reconciles every bank account to the statement and documents any unreconciled items.", role: "Accounts Assistant", detail: "Unreconciled items get named, aged, and owned. An unexplained difference carried forward silently compounds.", due: "Working day 2" },
      { n: 4, text: "Accounts Assistant reconciles the control accounts: receivables, payables, payroll, VAT or sales tax, and intercompany.", role: "Accounts Assistant", due: "Working day 2 to 3" },
      { n: 5, text: "Accounts Assistant checks whether every reconciliation agrees within the materiality threshold.", role: "Accounts Assistant", detail: "Set the threshold in advance and in writing. Deciding what counts as material while looking at the difference is how thresholds drift.", branches: [ { label: "All within threshold", targetStep: 7 }, { label: "A difference exceeds the threshold", targetStep: 6 } ] },
      { n: 6, text: "Accounts Assistant investigates the difference, documents the cause and the correction, and refers anything unresolved to the Financial Controller.", role: "Accounts Assistant", detail: "Document the cause, not just the fix. The same difference recurring monthly means the underlying process is wrong, not the reconciliation.", branches: [ { label: "Resolved", targetStep: 7 }, { label: "Unresolved at working day 4", targetStep: 11 } ] },
      { n: 7, text: "Accounts Assistant produces the draft management accounts and the variance analysis against budget.", role: "Accounts Assistant", due: "Working day 4" },
      { n: 8, text: "Budget Owner reviews variances in their area and provides written explanations for anything beyond the reporting threshold.", role: "Budget Owner", detail: "Written explanations, in the pack. A verbal explanation in a meeting is not available to whoever reads this in six months.", due: "Working day 5" },
      { n: 9, text: "Financial Controller reviews the full pack, the reconciliations, and the variance explanations, and records that review.", role: "Financial Controller", detail: "The recorded review is the control. Someone other than the preparer has to look, and there has to be evidence they did.", due: "Working day 5 to 6", branches: [ { label: "Approved", targetStep: 10 }, { label: "Queries raised", targetStep: 7 } ] },
      { n: 10, text: "Financial Controller locks the period and distributes the final management accounts.", role: "Financial Controller", detail: "Locking matters. An open period invites a late adjustment that makes the distributed pack wrong.", due: "Working day 6" },
      { n: 11, text: "Financial Controller decides how to treat an item still unresolved at the deadline: accrue an estimate, disclose it, or delay the close.", role: "Financial Controller", detail: "The decision needs an owner and a written rationale. Quietly carrying an unexplained balance is the worst of the three options.", branches: [ { label: "Estimate accrued", targetStep: 7 }, { label: "Close delayed", targetStep: 6 } ] },
    ],
    adaptations: [
      "Set your own materiality threshold in step 5 and your reporting threshold in step 8, both in writing before you next run this.",
      "Replace the working-day timeline with yours. The sequence matters more than the specific days, but the days are what make it enforceable.",
      "List your actual recurring journals in step 2 and your actual control accounts in step 4. Generic versions of those steps are not followable.",
      "If you consolidate across entities or currencies, add the translation and elimination steps explicitly; they are the most commonly undocumented part of a group close.",
      "If you are audited, confirm the evidence your auditor expects for the step 9 review and make sure this procedure produces exactly that.",
    ],
    reviewCadence:
      "Annually, and immediately after any change to your chart of accounts, finance system, or reporting deadline.",
  },

  {
    slug: "restaurant-opening-and-closing",
    title: "Restaurant opening and closing procedure",
    // `restaurant` cluster is 1,320/mo, headed by `standard operating procedure
    // for restaurant` and `sop for restaurant` at 320/mo each, both KD 0
    // (DataForSEO 2026-08-20). The unambiguous phrasing is kept in full.
    metaTitle: "Restaurant standard operating procedure (Word)",
    metaDescription:
      "A free restaurant standard operating procedure in Word and PDF, covering opening and closing, temperature checks, cash handling, and a failed check.",
    description:
      "How the opening and closing shift leads run a restaurant's daily open and close, covering food safety, cash, and security.",
    why: "Opening and closing are the two points where a restaurant is most exposed and least supervised. They usually run on what the longest-serving person remembers, which breaks the moment they are off shift. Written down, they also produce the temperature and cleaning records an inspector asks for.",
    trigger:
      "At the start and end of each trading day, performed by the manager on duty.",
    roles: ["Opening Manager", "Kitchen Lead", "Closing Manager"],
    steps: [
      { n: 1, text: "Opening Manager unlocks, disarms the alarm, and checks the premises for overnight issues: leaks, pest signs, failed equipment, forced entry.", role: "Opening Manager", detail: "Walk it before anything else is switched on. Finding a fridge failure now is a supplier call; finding it at service is a day of lost stock." },
      { n: 2, text: "Kitchen Lead records the temperature of every refrigerator and freezer and logs the reading with the time.", role: "Kitchen Lead", detail: "Log the actual number, not a tick. A tick tells an inspector nothing and tells you nothing about a unit drifting over weeks.", branches: [ { label: "All within range", targetStep: 4 }, { label: "A unit is out of range", targetStep: 3 } ] },
      { n: 3, text: "Kitchen Lead isolates affected stock, records what was affected, and escalates to the Opening Manager for a disposal or transfer decision.", role: "Kitchen Lead", detail: "Do not serve from a unit that failed until someone has decided in writing. Record the decision and who made it.", branches: [ { label: "Resolved, unit back in range", targetStep: 4 }, { label: "Stock disposed", targetStep: 4 } ] },
      { n: 4, text: "Kitchen Lead checks deliveries against the order and the required temperature on arrival, rejecting anything outside spec.", role: "Kitchen Lead", detail: "Check on arrival, in front of the driver. Accepting first and checking later means the problem is now yours." },
      { n: 5, text: "Opening Manager counts the float, records the opening figure, and confirms it against the expected amount.", role: "Opening Manager", branches: [ { label: "Float correct", targetStep: 6 }, { label: "Discrepancy", targetStep: 12 } ] },
      { n: 6, text: "Opening Manager confirms the front of house is service-ready: cleaning complete, tables set, allergen information current, hand-wash stations stocked.", role: "Opening Manager" },
      { n: 7, text: "Kitchen Lead confirms prep is complete against the day's forecast and records anything short.", role: "Kitchen Lead" },
      { n: 8, text: "Closing Manager records closing temperatures for every refrigerated unit.", role: "Closing Manager", detail: "The closing reading is what tells you whether a unit struggled during service. Skipping it loses the more useful of the two readings.", branches: [ { label: "All within range", targetStep: 9 }, { label: "Out of range", targetStep: 3 } ] },
      { n: 9, text: "Kitchen Lead completes the close-down clean against the cleaning schedule and signs the record.", role: "Kitchen Lead", detail: "Signed against a named schedule, not from memory. The schedule is the part an inspector reads." },
      { n: 10, text: "Closing Manager reconciles takings against the till report, records any variance, and secures the cash.", role: "Closing Manager", branches: [ { label: "Reconciles", targetStep: 11 }, { label: "Variance beyond tolerance", targetStep: 12 } ] },
      { n: 11, text: "Closing Manager switches off and secures equipment per the shutdown list, sets the alarm, and locks up.", role: "Closing Manager", detail: "A written shutdown list, because the item that gets forgotten is the one that causes an overnight incident.", branches: [ { label: "Closed", targetStep: null } ] },
      { n: 12, text: "Closing Manager records the cash discrepancy with the amount, the shift, and who was on till, and escalates per the cash-handling policy.", role: "Closing Manager", detail: "Record every discrepancy including small ones. A pattern is only visible if the small ones were written down.", branches: [ { label: "Escalated and recorded", targetStep: 11 } ] },
    ],
    adaptations: [
      "Replace the temperature ranges with the ones your food safety regime requires. This template deliberately states none, because they vary by jurisdiction and by product.",
      "Attach your actual cleaning schedule and equipment shutdown list. Those two lists are what make steps 9 and 11 followable.",
      "Set your own cash variance tolerance in step 10 in writing, before you need it.",
      "If you hold a licence with specific conditions, add the checks those conditions require as explicit steps.",
      "This is a starting point, not food safety or licensing advice. Have it reviewed against the rules that actually apply to you.",
    ],
    reviewCadence:
      "Quarterly, and immediately after any inspection, equipment change, or menu change that alters prep or storage.",
  },

  {
    slug: "iso-9001-document-control",
    title: "Document control procedure for ISO 9001",
    metaTitle: "ISO 9001 document control SOP",
    metaDescription:
      "A free document control procedure covering approval, versioning, distribution, and retention, with branches for obsolete and externally originated documents.",
    description:
      "How a quality team controls documents through approval, versioning, distribution, and retention under ISO 9001.",
    why: "Document control is the procedure auditors test first, because it is the one that proves every other procedure can be trusted. The common failures are mundane: two versions in circulation, no evidence of who approved a change, and an obsolete document still being followed on the floor.",
    trigger:
      "When any controlled document is created, revised, or withdrawn.",
    roles: ["Document Owner", "Quality Manager", "Process User"],
    steps: [
      { n: 1, text: "Document Owner drafts or revises the document and records what changed and why in the revision history.", role: "Document Owner", detail: "The reason for the change matters as much as the change. A revision history of \"updated\" answers nothing at audit." },
      { n: 2, text: "Document Owner confirms the document carries its unique identifier, revision number, and issue date.", role: "Document Owner", detail: "Identifier plus revision on every page, not just the cover. Pages get printed and separated." },
      { n: 3, text: "Quality Manager reviews the document for adequacy and confirms it does not contradict another controlled document.", role: "Quality Manager", detail: "The contradiction check is the step most often skipped and the one that causes the worst findings, because two valid procedures disagreeing means neither can be followed.", branches: [ { label: "Adequate", targetStep: 4 }, { label: "Changes required", targetStep: 1 } ] },
      { n: 4, text: "Quality Manager records approval with the approver's name and the approval date before the document is issued.", role: "Quality Manager", detail: "Approval before issue, recorded durably. The author cannot approve their own document." },
      { n: 5, text: "Document Owner checks whether a previous revision is in circulation.", role: "Document Owner", branches: [ { label: "Previous revision exists", targetStep: 6 }, { label: "New document", targetStep: 7 } ] },
      { n: 6, text: "Document Owner withdraws every copy of the superseded revision from use and marks any retained copy as obsolete.", role: "Document Owner", detail: "Retained obsolete copies must be visibly marked and separated. An unmarked old revision on a noticeboard is the single most common document control finding.", branches: [ { label: "Withdrawn", targetStep: 7 } ] },
      { n: 7, text: "Document Owner issues the approved revision to everyone who needs it and records the distribution.", role: "Document Owner", detail: "Record who received it. \"It is on the shared drive\" is not distribution and does not evidence access." },
      { n: 8, text: "Process User confirms they have read the current revision where the change affects how they work.", role: "Process User", detail: "Read confirmation only where the change is material. Requiring it for every typo trains people to click through without reading." },
      { n: 9, text: "Quality Manager records the document in the master list with its current revision, owner, and next review date.", role: "Quality Manager", detail: "The master list is the artefact an auditor asks for first. If it does not match reality, nothing else you show them carries weight." },
      { n: 10, text: "Quality Manager reviews each controlled document on or before its review date and records the outcome even when nothing changes.", role: "Quality Manager", detail: "\"Reviewed, no change required\" with a date and a name is a valid and necessary record. A blank review field reads as a document nobody has looked at in three years.", branches: [ { label: "No change required", targetStep: null }, { label: "Revision needed", targetStep: 1 } ] },
      { n: 11, text: "Document Owner identifies externally originated documents that the quality system depends on and brings them under control.", role: "Document Owner", detail: "Standards, supplier specifications, statutory guidance, and equipment manuals. These are routinely missed because nobody wrote them, and an out-of-date external standard invalidates the procedures built on it.", branches: [ { label: "Under control", targetStep: 9 } ] },
    ],
    adaptations: [
      "Map these steps onto your own numbering if you reference ISO 9001 clauses directly, and confirm the mapping with whoever runs your audits.",
      "Define your retention periods explicitly. This template states none because they depend on your sector and contracts.",
      "Name your actual document management system. \"The shared drive\" and \"the QMS\" are not followable instructions.",
      "Decide and write down which changes are material enough to require the read confirmation in step 8.",
      "This is a starting point, not certification advice. It is written to be adapted and reviewed by someone accountable for your quality system.",
    ],
    reviewCadence:
      "Annually, and before any external audit or recertification. Also review immediately after any finding related to documentation.",
  },

  {
    slug: "it-account-provisioning",
    title: "IT account provisioning and access requests",
    metaTitle: "IT standard operating procedure template",
    metaDescription:
      "A free access provisioning procedure with approval, least privilege, and periodic review, plus branches for privileged access and requests that are denied.",
    description:
      "How IT grants, reviews, and removes system access for staff, keeping every request approved and privileges minimal.",
    why: "Access provisioning is where least privilege either happens or quietly does not. When requests arrive by chat and get actioned on trust, nobody can later answer who approved an access grant or why a departed contractor still has a login. This procedure makes the approval and the justification part of the request rather than an afterthought.",
    trigger:
      "When a manager requests access for a team member, or when a role change alters what someone needs.",
    roles: ["Requesting Manager", "IT Administrator", "System Owner"],
    steps: [
      { n: 1, text: "Requesting Manager submits the request naming the person, the system, the access level, and the business reason.", role: "Requesting Manager", detail: "The business reason is not bureaucracy. It is what lets anyone later judge whether the access is still needed, and requests without one cannot be reviewed." },
      { n: 2, text: "IT Administrator confirms the request came from that person's actual manager.", role: "IT Administrator", detail: "Requests arriving from the person who wants the access, or from a colleague acting helpfully, are the most common route to unauthorised access. Verify through a known channel, never by replying to the request itself.", branches: [ { label: "Verified", targetStep: 3 }, { label: "Cannot verify", targetStep: 10 } ] },
      { n: 3, text: "IT Administrator checks whether the requested level is privileged or grants access to customer data.", role: "IT Administrator", branches: [ { label: "Standard access", targetStep: 5 }, { label: "Privileged or customer data", targetStep: 4 } ] },
      { n: 4, text: "System Owner reviews and approves the request, and records that approval.", role: "System Owner", detail: "A second approver for privileged access, recorded. This is the control an auditor tests, and it only exists if the record does.", branches: [ { label: "Approved", targetStep: 5 }, { label: "Denied", targetStep: 10 } ] },
      { n: 5, text: "IT Administrator grants the minimum access that satisfies the stated reason, using a role or group rather than individual permissions.", role: "IT Administrator", detail: "Groups over individual grants. Individually granted permissions are invisible in aggregate and nearly impossible to review later." },
      { n: 6, text: "IT Administrator records the grant: who, what system, what level, who approved, and the date.", role: "IT Administrator", detail: "This record is what makes the periodic review in step 8 and offboarding possible at all. Without it both become guesswork." },
      { n: 7, text: "IT Administrator confirms the access works and notifies the Requesting Manager, without sending credentials over an unencrypted channel.", role: "IT Administrator", detail: "Never send a password by email or chat. Use a first-login reset or your password manager's sharing mechanism." },
      { n: 8, text: "System Owner reviews all access to their system on a defined cadence and confirms each grant is still needed.", role: "System Owner", detail: "The reviewer has to be the person who understands what the access does, not IT. IT can produce the list but cannot judge necessity.", due: "Quarterly", branches: [ { label: "All still required", targetStep: null }, { label: "Access no longer needed", targetStep: 9 } ] },
      { n: 9, text: "IT Administrator revokes the unneeded access and records the revocation and its date.", role: "IT Administrator", detail: "Revocations are recorded exactly like grants. \"When was this removed\" is asked as often as \"who approved this\".", branches: [ { label: "Revoked", targetStep: 8 } ] },
      { n: 10, text: "IT Administrator records the request as denied with the reason and informs the Requesting Manager.", role: "IT Administrator", detail: "Record denials too. A denied request that is resubmitted through a different route is a signal worth being able to see.", branches: [ { label: "Recorded", targetStep: null } ] },
    ],
    adaptations: [
      "Define what counts as privileged in step 3 for your systems, explicitly and in writing. Left vague, everything becomes standard access.",
      "Name your actual request channel. A procedure that says \"submits the request\" without naming where will be bypassed by chat messages.",
      "Set the review cadence in step 8 per system rather than uniformly. Customer data monthly and an internal wiki annually is more realistic than quarterly for everything.",
      "If you use single sign-on and an identity provider, most of steps 5 to 7 become group membership changes, and the procedure gets shorter and more reliable.",
      "Connect this to your offboarding procedure so the grant record in step 6 is the checklist used on someone's last day.",
    ],
    reviewCadence:
      "Annually, and immediately after adding a system that holds customer data or after any access-related incident.",
  },

  // Retitled 2026-08-22. Both of this page's real queries name the preventive
  // half and the old title dropped it: "corrective and preventive action
  // template" (15 impressions, position 76.3) and "corrective and preventive
  // action format" (8, 68.1), against 26 impressions total at 67.8 (Search
  // Console, 90 days to 2026-08-20). "corrective" is not in the keyword corpus
  // at all, so Search Console is the only evidence here and there is no volume
  // figure to quote. Dropping "SOP template" from the metaTitle also settles
  // the generic-title warning from page-audit: this page cannot win "sop
  // templates" (14,800/mo) and should not be competing with /templates for it.
  {
    slug: "corrective-action-capa",
    title: "Corrective and preventive action (CAPA)",
    metaTitle: "Corrective and preventive action template",
    metaDescription:
      "A free corrective and preventive action procedure (CAPA) covering containment, root cause, effectiveness checks, and branches for issues closed too early.",
    description:
      "How a quality team contains a nonconformance, establishes its root cause, and proves the fix actually worked.",
    why: "Most corrective action processes stop at the fix and call it closed. That is why the same issue reappears next quarter with a new reference number. The two steps that make the difference are asking why it happened rather than what happened, and coming back later to check the fix actually worked.",
    trigger:
      "When a nonconformance is identified: a customer complaint, an internal check failure, an audit finding, or a repeated incident.",
    roles: ["Reporter", "Quality Manager", "Action Owner"],
    steps: [
      { n: 1, text: "Reporter records what was observed, when, where, and the immediate effect, in factual terms.", role: "Reporter", detail: "Observation, not diagnosis. \"Three units shipped without the final inspection stamp\" is usable; \"QC was careless\" closes off the investigation before it starts." },
      { n: 2, text: "Quality Manager assesses whether anything unsafe or non-conforming has reached or could reach a customer.", role: "Quality Manager", branches: [ { label: "Contained internally", targetStep: 4 }, { label: "Reached or could reach a customer", targetStep: 3 } ] },
      { n: 3, text: "Quality Manager takes containment action: quarantine affected stock, halt the affected process, and notify whoever must be told.", role: "Quality Manager", detail: "Containment comes before investigation. Stop the bleeding first, then find out why, and record what was contained and when.", branches: [ { label: "Contained", targetStep: 4 } ] },
      { n: 4, text: "Quality Manager assigns a single named Action Owner and a target date.", role: "Quality Manager", detail: "One named owner. An action assigned to a team or a department is assigned to nobody." },
      { n: 5, text: "Action Owner establishes the root cause, asking why until the answer is a process or system rather than a person.", role: "Action Owner", detail: "If the answer is \"someone forgot\", keep going: why was forgetting possible, and why did nothing catch it? A cause you cannot design against is not a root cause." },
      { n: 6, text: "Action Owner checks whether the same or a similar issue has been raised before.", role: "Action Owner", detail: "Search the register before designing anything. A recurrence means the earlier corrective action failed, and repeating it will fail again.", branches: [ { label: "First occurrence", targetStep: 7 }, { label: "Recurrence", targetStep: 11 } ] },
      { n: 7, text: "Action Owner defines the corrective action that addresses the root cause, not just the instance.", role: "Action Owner", detail: "Retraining one person is almost never a corrective action. If the process allowed the error, the process is what has to change." },
      { n: 8, text: "Action Owner implements the action and updates every procedure, form, or check the change affects.", role: "Action Owner", detail: "This is where corrective action connects to document control. A change that never reaches the written procedure has not really happened.", due: "By the agreed target date" },
      { n: 9, text: "Quality Manager verifies after a defined interval that the issue has not recurred and the change is being followed as intended.", role: "Quality Manager", detail: "The effectiveness check is the step that separates a corrective action system from a logbook. Set the interval to something long enough for recurrence to be possible.", due: "At least 30 days after implementation", branches: [ { label: "Effective", targetStep: 10 }, { label: "Not effective", targetStep: 5 } ] },
      { n: 10, text: "Quality Manager closes the record with the root cause, the action taken, and the evidence of effectiveness.", role: "Quality Manager", detail: "All three, or the record cannot answer anything useful later.", branches: [ { label: "Closed", targetStep: null } ] },
      { n: 11, text: "Quality Manager escalates the recurrence, reviews why the previous action was ineffective, and treats that as the problem to solve.", role: "Quality Manager", detail: "A recurrence is a failure of the corrective action process, not just of the process that failed. Escalating it is what stops the loop.", branches: [ { label: "Escalated, reinvestigating", targetStep: 5 } ] },
    ],
    adaptations: [
      "Define your severity levels in step 2 with concrete criteria, since \"could reach a customer\" needs to mean something specific in your business.",
      "Set the effectiveness interval in step 9 per issue type. Thirty days suits a frequent process; a quarterly process needs at least two cycles.",
      "Name your actual register or tracking system, and make sure step 6 can actually be searched. An unsearchable register makes recurrence invisible.",
      "If you are certified to a standard, check the terminology it expects (nonconformity, corrective action, preventive action) and align the field names.",
      "This is a starting point, not certification or safety advice. Have it reviewed by whoever is accountable for your quality system.",
    ],
    reviewCadence:
      "Annually, and after any recurrence that reached a customer. A recurrence is direct evidence this procedure needs work.",
  },

  {
    slug: "assembly-work-instruction",
    title: "Assembly work instruction",
    // Highest-volume detail page in the library: the `work instruction` cluster
    // is 11,040/mo, with `work instructions template` and `work instructions
    // template word` both 590/mo at KD 0 (DataForSEO 2026-08-20). The format
    // word is in the title because a third of the head terms name it.
    metaTitle: "Work instructions template (Word and PDF)",
    metaDescription:
      "A free work instructions template in Word and PDF for a repeatable assembly task, with tolerances, in-process checks, and a branch for out-of-spec output.",
    description:
      "How an operator performs one repeatable assembly task to specification, with the in-process checks that catch a bad build early.",
    why: "A work instruction is not an SOP. An SOP describes a process across roles; a work instruction tells one operator how to perform one task correctly at the bench. Conflating them produces documents too general to follow at the station and too detailed to read as process. This is the station-level version, which is also what ISO 9001 auditors expect to see referenced from the procedure.",
    trigger:
      "Before starting a production run of this part or assembly.",
    roles: ["Operator", "Line Supervisor", "Quality Inspector"],
    steps: [
      { n: 1, text: "Operator confirms the work order, part number, and revision match the drawing at the station.", role: "Operator", detail: "Revision match is the check that prevents building last month's version. A superseded drawing at the station is the most common cause of a whole batch being wrong." },
      { n: 2, text: "Operator confirms every component and consumable listed on the bill of materials is present and within its shelf life.", role: "Operator", detail: "Shelf life applies to adhesives, sealants, and anything with a cure time. Expired consumables fail later, in service, where the cost is far higher." },
      { n: 3, text: "Operator confirms tools and gauges are the specified ones and are within calibration date.", role: "Operator", detail: "An out-of-calibration gauge invalidates every measurement taken with it, which can mean re-inspecting everything built since its last valid check.", branches: [ { label: "All in calibration", targetStep: 4 }, { label: "Out of calibration", targetStep: 10 } ] },
      { n: 4, text: "Operator performs the assembly steps in the sequence shown on the drawing, without substituting the order.", role: "Operator", detail: "Sequence is part of the specification. Steps that look interchangeable often are not, because access or cure order depends on them." },
      { n: 5, text: "Operator applies the specified torque, pressure, or setting and records the actual value where the drawing calls for a record.", role: "Operator", detail: "Record the actual value, not a tick. A number lets someone diagnose a drift; a tick tells nobody anything." },
      { n: 6, text: "Operator performs the in-process check at the point the drawing specifies, before the feature becomes inaccessible.", role: "Operator", detail: "In-process rather than final, deliberately. Checking a feature you can no longer reach means the only options are scrap or rework." },
      { n: 7, text: "Operator confirms the measured result is within the stated tolerance.", role: "Operator", branches: [ { label: "Within tolerance", targetStep: 8 }, { label: "Out of tolerance", targetStep: 9 } ] },
      { n: 8, text: "Quality Inspector performs the final inspection against the inspection criteria and records the result against the work order.", role: "Quality Inspector", branches: [ { label: "Accepted", targetStep: null }, { label: "Rejected", targetStep: 9 } ] },
      { n: 9, text: "Operator stops, labels and quarantines the affected item, and raises it with the Line Supervisor rather than adjusting to make it fit.", role: "Operator", detail: "Stop rather than correct. An out-of-tolerance part adjusted at the bench is an undocumented deviation, and it hides the reason the process drifted.", branches: [ { label: "Raised and quarantined", targetStep: 11 } ] },
      { n: 10, text: "Line Supervisor removes the uncalibrated tool from service, arranges calibration, and identifies anything already built with it.", role: "Line Supervisor", detail: "Identifying prior output is the part that gets skipped and the part that matters. Everything measured since the last valid calibration is of unknown conformity.", branches: [ { label: "Replacement tool in service", targetStep: 4 } ] },
      { n: 11, text: "Line Supervisor decides the disposition: rework to specification, use as is under a documented concession, or scrap.", role: "Line Supervisor", detail: "All three need a written record and a named decision-maker. Use-as-is without a recorded concession is the finding auditors look hardest for.", branches: [ { label: "Rework", targetStep: 4 }, { label: "Concession or scrap recorded", targetStep: null } ] },
    ],
    adaptations: [
      "Attach the actual drawing, bill of materials, and inspection criteria. Without them this is a framework, not a work instruction, and it cannot be followed at a station.",
      "State your real tolerances and torque values. This template deliberately states none, because inventing them would be worse than leaving them blank.",
      "Add photographs of the correct assembly at each step. For station-level work, an image outperforms a paragraph, and this is the main reason paper work instructions fail.",
      "If you are certified, reference this instruction from the parent procedure so the document hierarchy an auditor expects actually exists.",
      "This is a starting point, not engineering or safety guidance. Have it reviewed by whoever owns the process.",
    ],
    reviewCadence:
      "On any drawing revision, tooling change, or material change, and after any nonconformance traced to this task. Not on a calendar: on change.",
  },

  {
    slug: "goods-receiving-inspection",
    title: "Goods receiving and inwards inspection",
    metaTitle: "Goods receiving SOP template",
    metaDescription:
      "A free receiving procedure covering delivery checks, quantity and damage verification, quarantine, and branches for short shipments and rejected goods.",
    description:
      "How the warehouse checks, records, and either accepts or quarantines an incoming delivery.",
    why: "Receiving is where inventory accuracy is either established or lost, and it is usually the least supervised task in the building. Everything downstream inherits its errors: a wrong count becomes a stock discrepancy, an unrecorded damage becomes an unwinnable supplier claim, and an unchecked delivery becomes a production stoppage discovered at the line.",
    trigger:
      "When a delivery arrives at the goods-in area.",
    roles: ["Receiving Clerk", "Warehouse Supervisor", "Buyer"],
    steps: [
      { n: 1, text: "Receiving Clerk matches the delivery paperwork to an open purchase order before unloading.", role: "Receiving Clerk", detail: "Before unloading, not after. An unexpected delivery accepted onto the floor is difficult to return and impossible to reconcile cleanly.", branches: [ { label: "Matches an open order", targetStep: 2 }, { label: "No matching order", targetStep: 10 } ] },
      { n: 2, text: "Receiving Clerk inspects the outer packaging for damage while the driver is present and photographs anything visibly wrong.", role: "Receiving Clerk", detail: "While the driver is present. A damage claim raised after the vehicle has left is usually refused, and the photograph is the entire evidence base.", branches: [ { label: "No visible damage", targetStep: 3 }, { label: "Damage found", targetStep: 9 } ] },
      { n: 3, text: "Receiving Clerk counts the received quantity against the delivery note and records the actual count.", role: "Receiving Clerk", detail: "Count, do not assume the note is correct. Recording the note's figure as the received figure defeats the purpose of the step." },
      { n: 4, text: "Receiving Clerk confirms the received quantity matches the ordered quantity.", role: "Receiving Clerk", branches: [ { label: "Quantity matches", targetStep: 5 }, { label: "Short or over shipped", targetStep: 8 } ] },
      { n: 5, text: "Receiving Clerk checks the goods against the specification: part number, grade, batch or lot number, and expiry where applicable.", role: "Receiving Clerk", detail: "Capture batch and lot numbers at receipt. If you need to trace an affected batch later, this is the only point at which capturing it is cheap." },
      { n: 6, text: "Receiving Clerk moves goods requiring inspection to quarantine and marks them as not yet released.", role: "Receiving Clerk", detail: "Quarantine is a physical location, not a status in a system nobody checks. Uninspected stock put straight onto the pick face will be picked." },
      { n: 7, text: "Receiving Clerk books the goods into the system against the purchase order and files the paperwork with the recorded counts.", role: "Receiving Clerk", detail: "Book in the same day. Physical stock that exists and system stock that does not is the root of most stock discrepancies.", branches: [ { label: "Booked in", targetStep: null } ] },
      { n: 8, text: "Receiving Clerk records the discrepancy on the delivery note, has the driver acknowledge it where possible, and notifies the Buyer.", role: "Receiving Clerk", detail: "Signing a delivery note clean and reporting a shortage later puts the burden of proof entirely on you.", branches: [ { label: "Recorded and buyer notified", targetStep: 5 } ] },
      { n: 9, text: "Receiving Clerk notes the damage on the delivery note before signing, retains the packaging, and notifies the Buyer with photographs.", role: "Receiving Clerk", detail: "Keep the packaging until the claim is resolved. Carriers routinely ask for it and disposing of it usually ends the claim.", branches: [ { label: "Claim raised, goods usable", targetStep: 3 }, { label: "Goods rejected", targetStep: 11 } ] },
      { n: 10, text: "Warehouse Supervisor decides whether to accept the unexpected delivery, holding it separately until a Buyer confirms an order exists.", role: "Warehouse Supervisor", detail: "Hold separately rather than refusing outright. Refusing a genuine delivery causes its own problems; mixing it into stock causes worse ones.", branches: [ { label: "Order confirmed", targetStep: 2 }, { label: "Not ours, refused", targetStep: null } ] },
      { n: 11, text: "Buyer arranges return or replacement with the supplier and records the outcome against the purchase order.", role: "Buyer", detail: "Record it against the order, so supplier performance is visible over time rather than remembered anecdotally.", branches: [ { label: "Resolved", targetStep: null } ] },
    ],
    adaptations: [
      "Name your actual quarantine location and how released stock is physically distinguished from held stock.",
      "List which items require inwards inspection rather than inspecting everything, or the step will be skipped under pressure.",
      "Set your tolerance for accepting a short shipment without a Buyer decision, in writing.",
      "If you handle temperature-controlled or hazardous goods, add the arrival checks those require. This template covers neither.",
      "If you are traceability-regulated, confirm the batch and lot capture in step 5 records everything your regime requires.",
    ],
    reviewCadence:
      "Annually, and after any stock discrepancy or supplier claim that this procedure should have prevented.",
  },

  {
    slug: "stock-take-inventory-count",
    title: "Stock take and inventory count",
    metaTitle: "Stock take SOP template",
    metaDescription:
      "A free stock take procedure covering count preparation, blind counting, recount thresholds, and branches for variances that need investigation.",
    description:
      "How a stock take is prepared, counted blind, recounted where it disagrees, and reconciled to the system.",
    why: "Most stock takes produce a number nobody trusts, because the counters could see the expected figure and the variances were adjusted away without anyone asking why. A count is only worth doing if it can surprise you, which means blind counting and investigating variance rather than absorbing it.",
    trigger:
      "On the scheduled count date, or when a cycle count is triggered for a location.",
    roles: ["Counter", "Stock Controller", "Finance Lead"],
    steps: [
      { n: 1, text: "Stock Controller freezes stock movements for the areas being counted, or records the exact cut-off point if movement cannot stop.", role: "Stock Controller", detail: "A count taken while stock moves is not a count. If a full freeze is impossible, the cut-off has to be recorded precisely enough to reconcile against.", due: "Before counting starts" },
      { n: 2, text: "Stock Controller confirms all receipts and dispatches up to the cut-off are booked into the system.", role: "Stock Controller", detail: "Unbooked paperwork sitting in a tray is the most common explanation for a variance that turns out not to be real." },
      { n: 3, text: "Stock Controller issues count sheets that show location and item but not the expected quantity.", role: "Stock Controller", detail: "Blind counting is the whole point. A counter who can see the expected figure will, under time pressure, confirm it rather than count." },
      { n: 4, text: "Counter counts each location completely and records the actual figure, including zero for empty locations.", role: "Counter", detail: "Record zeros explicitly. A blank is ambiguous between \"none here\" and \"not counted\", and that ambiguity invalidates the sheet." },
      { n: 5, text: "Counter records anything found that is damaged, unlabelled, or in the wrong location, rather than silently correcting it.", role: "Counter", detail: "Those observations are usually more valuable than the count itself, because they point at the process that produced the error." },
      { n: 6, text: "Stock Controller compares counted quantities against system quantities and lists every variance.", role: "Stock Controller" },
      { n: 7, text: "Stock Controller checks each variance against the recount threshold.", role: "Stock Controller", detail: "Set the threshold before the count, by value or by percentage. Deciding what deserves a recount while looking at the variance is how thresholds quietly move.", branches: [ { label: "Below threshold", targetStep: 9 }, { label: "At or above threshold", targetStep: 8 } ] },
      { n: 8, text: "Counter recounts the flagged locations, independently of the first count wherever possible.", role: "Counter", detail: "Independent means a different counter where staffing allows. The same person recounting tends to reproduce the same error.", branches: [ { label: "Recount agrees with system", targetStep: 9 }, { label: "Variance confirmed", targetStep: 10 } ] },
      { n: 9, text: "Stock Controller records the adjustment with its reason code and the evidence supporting it.", role: "Stock Controller", detail: "A reason code, not just a number. Adjustments with no reason make the next count's variances impossible to interpret." },
      { n: 10, text: "Stock Controller investigates confirmed variances for a cause: receiving error, picking error, damage, or loss.", role: "Stock Controller", detail: "This is the step that turns a stock take into an improvement. Absorbing variance without a cause guarantees the same variance next quarter.", branches: [ { label: "Cause identified", targetStep: 11 }, { label: "No cause found", targetStep: 11 } ] },
      { n: 11, text: "Finance Lead reviews and approves the total adjustment before it is posted, and records that approval.", role: "Finance Lead", detail: "Someone other than the person who counted and the person who adjusted has to approve. Stock adjustments move the P&L.", branches: [ { label: "Approved and posted", targetStep: null }, { label: "Queried", targetStep: 8 } ] },
    ],
    adaptations: [
      "Set your recount threshold in step 7 explicitly, by value or percentage, before the next count.",
      "Define your reason codes for step 9. A free-text field will be filled with \"adjustment\".",
      "Decide between a full periodic count and rolling cycle counts. Cycle counting suits high-SKU operations far better and this procedure works for both.",
      "If stock is held at third-party locations or on consignment, add how those are counted and reconciled, since they are routinely forgotten.",
      "If you are audited, confirm the evidence your auditor expects for the step 11 approval.",
    ],
    reviewCadence:
      "Annually, and after any count where the variance was large enough to be a surprise.",
  },

  {
    slug: "purchase-order-approval",
    title: "Purchase order and spend approval",
    metaTitle: "Purchase order approval SOP template",
    metaDescription:
      "A free procurement approval procedure with spend thresholds, supplier checks, and branches for retrospective orders and single-source purchases.",
    description:
      "How a purchase request is approved and raised as an order, so spend is committed by someone with the authority to commit it.",
    why: "Uncontrolled spend rarely starts with fraud. It starts with someone ordering something urgently, promising to raise the paperwork later, and that becoming normal. Once retrospective orders are routine, budget holders lose visibility and the invoice-approval control downstream has nothing to match against.",
    trigger:
      "When a team member needs to commit company money to an external supplier.",
    roles: ["Requester", "Budget Holder", "Finance Lead"],
    steps: [
      { n: 1, text: "Requester raises a purchase requisition stating what, why, the estimated cost, and the budget line it comes from.", role: "Requester", detail: "The budget line matters. A request with no budget line cannot be approved by anyone accountable for it, so it ends up approved by whoever is nearest." },
      { n: 2, text: "Requester confirms whether the goods or services have already been ordered or received.", role: "Requester", detail: "Ask this explicitly rather than assuming. Retrospective orders are common and pretending otherwise means they never get counted.", branches: [ { label: "Not yet ordered", targetStep: 3 }, { label: "Already ordered or received", targetStep: 10 } ] },
      { n: 3, text: "Requester checks whether an approved supplier already exists for this category.", role: "Requester", branches: [ { label: "Approved supplier exists", targetStep: 5 }, { label: "New supplier needed", targetStep: 4 } ] },
      { n: 4, text: "Finance Lead completes new-supplier checks before any commitment: legal entity, bank details verified independently, and tax or registration status.", role: "Finance Lead", detail: "Verify bank details by phoning a number you already hold, never one supplied in the email or the invoice. This is the single most exploited step in procurement.", branches: [ { label: "Supplier approved", targetStep: 5 }, { label: "Rejected", targetStep: 11 } ] },
      { n: 5, text: "Requester checks the value against the competitive quote threshold.", role: "Requester", branches: [ { label: "Below threshold", targetStep: 7 }, { label: "At or above threshold", targetStep: 6 } ] },
      { n: 6, text: "Requester obtains the required number of quotes, or documents why a single source is justified.", role: "Requester", detail: "A written single-source justification is a legitimate outcome. An undocumented one is the finding.", branches: [ { label: "Quotes obtained", targetStep: 7 }, { label: "Single source justified in writing", targetStep: 7 } ] },
      { n: 7, text: "Budget Holder reviews the requisition against remaining budget and approves or rejects it in the system.", role: "Budget Holder", detail: "In the system, not by replying to a message. An approval that exists only in a chat thread cannot be evidenced.", branches: [ { label: "Approved", targetStep: 8 }, { label: "Rejected", targetStep: 11 } ] },
      { n: 8, text: "Finance Lead applies the second approval where the value exceeds the escalation threshold, and records it.", role: "Finance Lead", detail: "Two approvers above a stated value, and the same person cannot provide both. Set the value in writing.", branches: [ { label: "Approved or not required", targetStep: 9 } ] },
      { n: 9, text: "Finance Lead issues the purchase order to the supplier and records the PO number against the requisition.", role: "Finance Lead", detail: "The PO number is what makes the three-way match possible when the invoice arrives. Without it, invoice approval has nothing to check against.", branches: [ { label: "PO issued", targetStep: null } ] },
      { n: 10, text: "Finance Lead records the retrospective order, notifies the Budget Holder, and raises a PO to cover the committed spend.", role: "Finance Lead", detail: "Record it as retrospective rather than backdating it. A backdated PO destroys the only signal that the control is being bypassed, and the pattern is what needs fixing.", branches: [ { label: "Recorded and covered", targetStep: 7 } ] },
      { n: 11, text: "Requester is informed of the rejection with the reason, and the requisition is closed.", role: "Requester", detail: "Record the reason. A rejected request resubmitted through a different approver is a pattern worth being able to see.", branches: [ { label: "Closed", targetStep: null } ] },
    ],
    adaptations: [
      "Set your competitive quote threshold in step 5 and your second-approval threshold in step 8, both in writing.",
      "Define how many quotes count as competitive for your business, since \"the required number\" is not followable.",
      "Name your actual requisition system. If there is not one, decide the single channel and name it, or requests will arrive by chat.",
      "Add category-specific rules if some spend needs extra approval, for example anything touching customer data or committing you beyond twelve months.",
      "Connect step 9 to your invoice approval procedure so the PO number is the key both use.",
    ],
    reviewCadence:
      "Annually, and immediately after any change to thresholds or signatories, or after any unapproved spend that reached an invoice.",
  },

  {
    slug: "expense-claim-approval",
    title: "Expense claim submission and approval",
    metaTitle: "Expense claim approval SOP template",
    metaDescription:
      "A free expense claim procedure covering evidence requirements, approval limits, and branches for missing receipts and policy breaches.",
    description:
      "How staff submit expense claims and how managers and finance approve, query, or reject them.",
    why: "Expense processes fail quietly. Claims arrive without receipts, managers approve them because refusing is awkward, and the policy becomes whatever gets approved in practice. Writing down what happens when evidence is missing is what makes the policy real, because that is the case everyone actually encounters.",
    trigger:
      "When an employee incurs a reimbursable business cost.",
    roles: ["Claimant", "Approving Manager", "Payroll or Finance"],
    steps: [
      { n: 1, text: "Claimant submits the claim within the stated window, itemised, with the business purpose for each line.", role: "Claimant", detail: "The business purpose per line, not one purpose for the whole claim. \"Client meeting\" against a single dinner is checkable; against six mixed items it is not.", due: "Within the claim window, for example 30 days" },
      { n: 2, text: "Claimant attaches a valid receipt for every line above the receipt-free limit.", role: "Claimant", branches: [ { label: "All receipts attached", targetStep: 4 }, { label: "Receipt missing", targetStep: 3 } ] },
      { n: 3, text: "Claimant provides a written explanation of the missing receipt and the evidence they do have.", role: "Claimant", detail: "There has to be a defined path for a genuinely lost receipt, or people will either abandon legitimate claims or attach something inaccurate. Define it, cap it, and make the exception visible.", branches: [ { label: "Explanation accepted", targetStep: 4 }, { label: "Not accepted", targetStep: 9 } ] },
      { n: 4, text: "Approving Manager checks each line against the expense policy, including any per-category limit.", role: "Approving Manager", branches: [ { label: "Within policy", targetStep: 6 }, { label: "Outside policy", targetStep: 5 } ] },
      { n: 5, text: "Approving Manager either rejects the out-of-policy line or approves it as a documented exception with a stated reason.", role: "Approving Manager", detail: "An exception with a name and a reason attached is manageable. A quiet approval turns the policy into a suggestion.", branches: [ { label: "Exception documented", targetStep: 6 }, { label: "Line rejected", targetStep: 9 } ] },
      { n: 6, text: "Approving Manager confirms they are not approving their own claim, and routes it upward if they are.", role: "Approving Manager", detail: "Self-approval is the control that fails most often, usually because the system permits it. Nobody approves their own expenses, including the most senior person.", branches: [ { label: "Independent approver", targetStep: 7 }, { label: "Own claim", targetStep: 10 } ] },
      { n: 7, text: "Approving Manager approves the claim in the system, creating a dated record.", role: "Approving Manager", due: "Within five working days of submission" },
      { n: 8, text: "Payroll or Finance verifies the approval is present and complete, then pays the claim in the next payment run.", role: "Payroll or Finance", detail: "Verify before paying. Paying an unapproved claim and chasing the approval afterwards means the control is decorative.", branches: [ { label: "Paid", targetStep: null } ] },
      { n: 9, text: "Approving Manager records the rejection with the reason and informs the Claimant.", role: "Approving Manager", detail: "A stated reason, so the same claim is not simply resubmitted unchanged.", branches: [ { label: "Closed", targetStep: null } ] },
      { n: 10, text: "Payroll or Finance routes the claim to the approver above the Claimant and records who approved it.", role: "Payroll or Finance", branches: [ { label: "Routed and approved", targetStep: 8 } ] },
    ],
    adaptations: [
      "Set your receipt-free limit, per-category limits, and claim window explicitly. This template deliberately states none.",
      "Define who approves the most senior person's expenses, by name or role, before it comes up.",
      "Add your tax treatment rules where reimbursement is taxable, and confirm them with whoever files your returns. This template covers no tax position.",
      "If you use a card programme rather than reimbursement, most of this becomes a reconciliation procedure instead, and step 8 changes entirely.",
      "Cap how often the missing-receipt path in step 3 can be used per person per year, or it becomes the normal route.",
    ],
    reviewCadence:
      "Annually, and whenever limits or the expense policy change.",
  },

  {
    slug: "support-ticket-escalation",
    title: "Customer support ticket escalation",
    metaTitle: "Support ticket escalation SOP template",
    metaDescription:
      "A free support escalation procedure with severity definitions, response targets, and branches for stalled tickets and issues needing engineering.",
    description:
      "How a support team sets severity, escalates a stalled ticket, and brings engineering in on a customer issue.",
    why: "Most escalation processes exist as a shared understanding rather than a document, which means escalation depends on who is on shift and how confident they feel. The result is that the loudest customer gets escalated and the most affected one does not. Written severity definitions fix that, because they let anyone escalate correctly on their first week.",
    trigger:
      "When a support ticket cannot be resolved by the agent who received it, or when it meets a severity threshold on arrival.",
    roles: ["Support Agent", "Support Lead", "Engineering On-Call"],
    steps: [
      { n: 1, text: "Support Agent assigns a severity based on customer impact, using the written definitions rather than the customer's own wording.", role: "Support Agent", detail: "Impact, not tone. An angry message about a cosmetic issue is not severity one, and a calm message about a data problem is." },
      { n: 2, text: "Support Agent attempts resolution using the documented known issues and procedures, and records what was tried.", role: "Support Agent", detail: "Record the attempts. Whoever picks this up next should not repeat them, and a repeated question across tickets means a missing procedure." },
      { n: 3, text: "Support Agent checks the severity against the escalation criteria.", role: "Support Agent", branches: [ { label: "Resolvable at first line", targetStep: 4 }, { label: "Meets escalation criteria", targetStep: 5 } ] },
      { n: 4, text: "Support Agent resolves the ticket, tells the customer what was wrong, and records the resolution against the issue category.", role: "Support Agent", detail: "Categorise the resolution. Category counts are what tell you which documentation gap or product defect is costing the most support time.", branches: [ { label: "Resolved", targetStep: null }, { label: "Reopened by customer", targetStep: 5 } ] },
      { n: 5, text: "Support Agent escalates to the Support Lead with the severity, what was tried, and the reproduction steps.", role: "Support Agent", detail: "Reproduction steps are the difference between an escalation and a forwarded complaint. Without them the next person starts from nothing." },
      { n: 6, text: "Support Lead acknowledges to the customer within the response target for that severity, even without an answer yet.", role: "Support Lead", detail: "Acknowledge on time regardless. Silence during an unresolved issue damages trust faster than the issue itself.", due: "Per the severity response target" },
      { n: 7, text: "Support Lead determines whether the issue needs engineering or can be resolved at second line.", role: "Support Lead", branches: [ { label: "Second line can resolve", targetStep: 4 }, { label: "Needs engineering", targetStep: 8 } ] },
      { n: 8, text: "Support Lead raises it with Engineering On-Call, including severity, affected customer count, and business impact.", role: "Support Lead", detail: "Affected customer count is what lets engineering prioritise honestly between two escalations. One customer and forty look identical without it." },
      { n: 9, text: "Support Lead provides the customer with an update at the interval promised for that severity, until resolution.", role: "Support Lead", detail: "\"Still investigating, next update in four hours\" is a real update and it is what people actually want.", branches: [ { label: "Resolved", targetStep: 10 }, { label: "No progress past the next interval", targetStep: 11 } ] },
      { n: 10, text: "Support Lead confirms resolution with the customer, then records the root cause and whether documentation needs updating.", role: "Support Lead", detail: "If the answer existed but the agent could not find it, that is a documentation problem, not a training problem.", branches: [ { label: "Closed", targetStep: null } ] },
      { n: 11, text: "Support Lead re-escalates, raising severity or engaging the next level, and tells the customer it has been escalated.", role: "Support Lead", detail: "A stalled escalation must have a defined next move, or tickets sit at second line indefinitely with everyone assuming someone else is on it.", branches: [ { label: "Re-escalated", targetStep: 9 } ] },
    ],
    adaptations: [
      "Write your severity definitions with concrete criteria, since \"customer impact\" needs to mean something specific. This is the most important adaptation on this page.",
      "Set response and update targets per severity, and make sure they are achievable with your actual staffing.",
      "Name your real channels and tools. \"Escalates to the Support Lead\" is not followable at 2am without naming where.",
      "If you have contractual SLAs, align the targets here with them and check which take precedence.",
      "Add out-of-hours cover explicitly, including who is reachable and how, or the procedure silently only works during office hours.",
    ],
    reviewCadence:
      "Twice yearly, and after any escalation that went badly or any ticket that stalled unnoticed.",
  },

  {
    slug: "internal-audit-procedure",
    title: "Internal audit procedure",
    metaTitle: "Internal audit SOP template",
    metaDescription:
      "A free internal audit procedure covering scheduling, auditor independence, evidence, findings, and branches for major nonconformities.",
    description:
      "How internal audits are scheduled, conducted independently, evidenced, and closed out with findings.",
    why: "Internal audit is the control that checks the other controls, so when it becomes a paperwork exercise nothing else can be trusted either. The two failures that matter are auditors reviewing their own work and findings raised without evidence, and both are easy to design out.",
    trigger:
      "On the scheduled audit date from the annual audit programme, or when triggered by a recurring problem.",
    roles: ["Lead Auditor", "Auditee", "Quality Manager"],
    steps: [
      { n: 1, text: "Quality Manager prepares an annual audit programme covering every area, weighted by risk and by past findings.", role: "Quality Manager", detail: "Risk-weighted, not evenly spread. Auditing the well-run area as often as the troubled one wastes the programme's capacity.", due: "Annually, before the year starts" },
      { n: 2, text: "Quality Manager assigns a Lead Auditor who is independent of the area being audited.", role: "Quality Manager", detail: "Independence is the point. Someone auditing their own area will not find what they have stopped noticing, however honest they are.", branches: [ { label: "Independent auditor available", targetStep: 3 }, { label: "No independent auditor", targetStep: 11 } ] },
      { n: 3, text: "Lead Auditor confirms the scope, the criteria being audited against, and the date with the Auditee in advance.", role: "Lead Auditor", detail: "Named criteria, not \"a general audit\". An audit with no stated criteria produces opinions rather than findings." },
      { n: 4, text: "Lead Auditor reviews the documented procedure for the area before observing anything.", role: "Lead Auditor", detail: "Read first, so you are comparing practice against the document rather than against your own assumptions about how it should work." },
      { n: 5, text: "Lead Auditor observes the process being performed and interviews the people who perform it.", role: "Lead Auditor", detail: "Observe the work, do not only read records. Records show what was written down; observation shows what happens." },
      { n: 6, text: "Lead Auditor collects objective evidence for anything they intend to raise: a record, a photograph, a specific instance with a date.", role: "Lead Auditor", detail: "Evidence, not impression. A finding without evidence will be argued away, and rightly so." },
      { n: 7, text: "Lead Auditor classifies each finding as a major nonconformity, a minor nonconformity, or an opportunity for improvement.", role: "Lead Auditor", branches: [ { label: "Minor or improvement", targetStep: 8 }, { label: "Major nonconformity", targetStep: 10 } ] },
      { n: 8, text: "Lead Auditor presents findings to the Auditee at a closing meeting, confirming each is factually correct before it is recorded.", role: "Lead Auditor", detail: "Confirm the facts, not the conclusion. A finding the auditee disputes on facts is usually the auditor having misunderstood the process." },
      { n: 9, text: "Auditee agrees a corrective action and a date for each nonconformity, and owns it.", role: "Auditee", detail: "The auditee owns the action, not the auditor. An action owned by the person who found it never gets done.", branches: [ { label: "Actions agreed", targetStep: 12 } ] },
      { n: 10, text: "Lead Auditor notifies the Quality Manager immediately of any major nonconformity rather than waiting for the report.", role: "Lead Auditor", detail: "Major means something is materially wrong now. Holding it until a report is circulated next week wastes the time that matters.", branches: [ { label: "Escalated", targetStep: 8 } ] },
      { n: 11, text: "Quality Manager arranges an external or cross-site auditor for that area, or documents why independence cannot be achieved and what compensates for it.", role: "Quality Manager", detail: "In a small organisation full independence is sometimes impossible. Say so in writing and state the compensating control; do not quietly ignore it.", branches: [ { label: "Resolved", targetStep: 3 } ] },
      { n: 12, text: "Quality Manager verifies each corrective action was completed and was effective, and closes the finding only then.", role: "Quality Manager", detail: "Closed on evidence of effectiveness, not on the action being marked done. A finding closed on a promise reappears at the next audit.", due: "After the agreed action date", branches: [ { label: "Effective, closed", targetStep: null }, { label: "Not effective", targetStep: 9 } ] },
    ],
    adaptations: [
      "Define your major and minor nonconformity criteria concretely. Left to judgment, everything becomes minor.",
      "Set who can audit which areas, given your size, and record the compensating control where independence is genuinely impossible.",
      "Name the standard or criteria you audit against, and reference the specific clauses if you are certified.",
      "Set the verification interval in step 12 long enough that recurrence would actually have had a chance to happen.",
      "This is a starting point, not certification advice. Have it reviewed by whoever is accountable for your management system.",
    ],
    reviewCadence:
      "Annually, and before any external audit. Also review if internal audits have stopped producing findings, which usually means the process has become a formality rather than that everything is fine.",
  },

  {
    slug: "supplier-onboarding-approval",
    title: "Supplier onboarding and approval",
    metaTitle: "Supplier onboarding SOP template",
    metaDescription:
      "A free supplier approval procedure covering due diligence, independent bank verification, and branches for critical suppliers and failed checks.",
    description:
      "How a new supplier is checked, bank-verified, and approved before the first payment ever leaves.",
    why: "Supplier onboarding is where two very different risks meet: paying a fraudster because bank details arrived in an email, and depending on a supplier nobody assessed. Both are prevented by the same discipline, which is verifying independently rather than trusting the document in front of you.",
    trigger:
      "When a new supplier is proposed, or when an existing supplier's bank or legal details change.",
    roles: ["Requester", "Finance Lead", "Category Owner"],
    steps: [
      { n: 1, text: "Requester submits the proposed supplier with what they will provide and why an existing approved supplier will not do.", role: "Requester", detail: "The second half matters. Supplier lists grow through convenience, and every additional supplier is additional risk and admin." },
      { n: 2, text: "Finance Lead verifies the supplier is a real legal entity using an independent public register, not documents the supplier provided.", role: "Finance Lead", detail: "Independent source. A letterhead, a website, and a company number on an invoice can all be fabricated in an afternoon." },
      { n: 3, text: "Finance Lead verifies bank details by telephoning a number obtained independently, never one from the invoice, email, or supplier's own paperwork.", role: "Finance Lead", detail: "This single step prevents the most common and most expensive fraud in procurement. Urgency is the pressure tactic, so no exceptions for urgency.", branches: [ { label: "Verified", targetStep: 4 }, { label: "Cannot verify", targetStep: 11 } ] },
      { n: 4, text: "Finance Lead records who verified the bank details, how, and on what date.", role: "Finance Lead", detail: "The record is the control. \"We checked\" with no name or date is indistinguishable from not checking." },
      { n: 5, text: "Category Owner assesses whether this supplier would be critical: a single source, holding customer data, or on the critical path for delivery.", role: "Category Owner", branches: [ { label: "Not critical", targetStep: 7 }, { label: "Critical", targetStep: 6 } ] },
      { n: 6, text: "Category Owner completes enhanced due diligence for a critical supplier: financial stability, insurance, business continuity, and any required certifications.", role: "Category Owner", detail: "For a single-source critical supplier, financial stability is the check that matters most. A supplier failing takes your delivery with it.", branches: [ { label: "Passed", targetStep: 7 }, { label: "Failed", targetStep: 11 } ] },
      { n: 7, text: "Finance Lead confirms whether the supplier will process customer or personal data on your behalf.", role: "Finance Lead", branches: [ { label: "No personal data", targetStep: 9 }, { label: "Will process personal data", targetStep: 8 } ] },
      { n: 8, text: "Finance Lead ensures a data processing agreement is in place before any data is shared, and records where it is held.", role: "Finance Lead", detail: "Before data is shared, not after go-live. Retrofitting a processing agreement to a supplier already holding your customers' data is a disclosure waiting to happen.", branches: [ { label: "Agreement in place", targetStep: 9 }, { label: "Supplier will not sign", targetStep: 11 } ] },
      { n: 9, text: "Category Owner records the agreed commercial terms, payment terms, and any service expectations.", role: "Category Owner", detail: "Written terms, so the invoice-approval control downstream has something to check against." },
      { n: 10, text: "Finance Lead adds the supplier to the approved list with its category, owner, and next review date.", role: "Finance Lead", detail: "An owner and a review date, or the approved list becomes a list of everyone you have ever paid.", branches: [ { label: "Approved and recorded", targetStep: null } ] },
      { n: 11, text: "Finance Lead records the rejection with the reason and informs the Requester, and does not release payment.", role: "Finance Lead", detail: "Record it. A rejected supplier reappearing under a slightly different name is exactly the pattern this catches.", branches: [ { label: "Closed", targetStep: null } ] },
    ],
    adaptations: [
      "Define what makes a supplier critical for you in step 5, concretely, or nothing will be classified as critical.",
      "Name the independent register you check in step 2 for your jurisdiction.",
      "Set the review cadence per supplier tier in step 10 rather than one interval for everyone.",
      "Confirm your data processing agreement requirements with whoever owns your privacy compliance. This template names no specific regime.",
      "Connect this to your invoice approval and purchase order procedures, since all three depend on the same approved-supplier record.",
    ],
    reviewCadence:
      "Annually, and immediately after any payment fraud attempt, whether or not it succeeded.",
  },

  {
    slug: "backup-and-restore-verification",
    title: "Backup and restore verification",
    metaTitle: "Backup verification SOP template",
    metaDescription:
      "A free backup procedure built around restore testing, coverage checks, and branches for failed backups and failed restores. Untested backups are not backups.",
    description:
      "How backups are monitored and, more importantly, restore-tested on a schedule, so recovery is proven rather than assumed.",
    why: "Almost every organisation backs up and almost none verify that a restore works. The failure mode is always the same: the backup job reports success for months, and the first real restore attempt reveals it was backing up the wrong thing, or that nobody knows the decryption key. A backup you have never restored from is a hypothesis, not a backup.",
    trigger:
      "Daily for the automated job, and monthly for the restore test.",
    roles: ["IT Administrator", "System Owner", "IT Lead"],
    steps: [
      { n: 1, text: "IT Administrator confirms the backup job completed and checks the log rather than only the status indicator.", role: "IT Administrator", detail: "A job can report success while silently skipping files it could not read. The log shows what was actually captured.", due: "Daily", branches: [ { label: "Completed cleanly", targetStep: 2 }, { label: "Failed or partial", targetStep: 8 } ] },
      { n: 2, text: "IT Administrator confirms the backup size is within the expected range for the data set.", role: "IT Administrator", detail: "A backup suddenly much smaller than usual is the classic sign of a source path that moved. The job still says success." },
      { n: 3, text: "IT Administrator confirms coverage against the list of systems and data that must be backed up.", role: "IT Administrator", detail: "Coverage against a written list, reviewed when systems are added. New systems not added to the backup scope are the most common gap, and nobody notices until the restore.", branches: [ { label: "All in scope covered", targetStep: 4 }, { label: "Gap found", targetStep: 9 } ] },
      { n: 4, text: "IT Administrator confirms at least one copy is held off-site or in a separate account, and is not writable from the primary environment.", role: "IT Administrator", detail: "Separation is what makes a backup survive ransomware or a compromised admin account. A backup reachable with the same credentials as production is not a backup." },
      { n: 5, text: "IT Administrator performs a restore test to an isolated location, restoring real data rather than checking the job would run.", role: "IT Administrator", detail: "Actually restore, to somewhere isolated. This is the only step that proves anything, and it is the one that gets deferred indefinitely.", due: "Monthly", branches: [ { label: "Restore succeeded", targetStep: 6 }, { label: "Restore failed", targetStep: 10 } ] },
      { n: 6, text: "System Owner confirms the restored data is complete and usable, opening records and checking the most recent entries.", role: "System Owner", detail: "The system owner checks usability, not IT. A technically successful restore of subtly corrupted data still fails the business.", branches: [ { label: "Usable", targetStep: 7 }, { label: "Incomplete or corrupt", targetStep: 10 } ] },
      { n: 7, text: "IT Administrator records the test: date, what was restored, how long it took, and who verified it.", role: "IT Administrator", detail: "Record the elapsed time. That figure is your real recovery time, and it is usually much longer than anyone assumes.", branches: [ { label: "Recorded", targetStep: null } ] },
      { n: 8, text: "IT Administrator investigates the failure, reruns the job, and escalates to the IT Lead if it fails again.", role: "IT Administrator", detail: "Two consecutive failures is an incident, not a task. Silent repeated failure is how organisations end up with no usable backup at all.", branches: [ { label: "Rerun succeeded", targetStep: 2 }, { label: "Failed again", targetStep: 11 } ] },
      { n: 9, text: "IT Administrator adds the missing system to the backup scope and records why it was missing.", role: "IT Administrator", detail: "Record the cause. It is nearly always a provisioning process that does not include adding new systems to backup, which is the real fix.", branches: [ { label: "Scope corrected", targetStep: 4 } ] },
      { n: 10, text: "IT Lead treats the failed restore as an incident, identifies the cause, and sets a date for a re-test.", role: "IT Lead", detail: "A failed restore is the most serious finding this procedure can produce, because it means the protection you believed in does not exist.", branches: [ { label: "Fixed, re-test scheduled", targetStep: 5 } ] },
      { n: 11, text: "IT Lead escalates repeated backup failure, arranges an interim protection method, and informs whoever owns the risk.", role: "IT Lead", detail: "Somebody outside IT needs to know the organisation is currently unprotected. That is a business decision, not a technical one.", branches: [ { label: "Interim protection in place", targetStep: 8 } ] },
    ],
    adaptations: [
      "List the systems and data in scope explicitly, and add reviewing that list to your system provisioning procedure.",
      "Set your recovery point and recovery time objectives, then check whether the elapsed time recorded in step 7 actually meets them.",
      "Set the restore test frequency by criticality rather than uniformly monthly.",
      "Confirm where decryption keys and credentials are held and that they are not stored only inside the system being backed up. This is a genuinely common single point of failure.",
      "Add your retention periods, including any legal minimum, and confirm them with whoever owns your compliance.",
    ],
    reviewCadence:
      "Quarterly, and immediately after adding any system, changing backup tooling, or any failed restore.",
  },

  {
    slug: "recruitment-and-hiring",
    title: "Recruitment and hiring process",
    metaTitle: "Recruitment process SOP template",
    metaDescription:
      "A free hiring procedure covering role approval, structured interviews, consistent scoring, and branches for no suitable candidate and offer decline.",
    description:
      "How a role is approved, advertised, interviewed consistently, and closed with an offer or a restart.",
    why: "Unstructured hiring is slow, inconsistent, and hard to defend. The same role gets assessed differently by each interviewer, notes are not comparable, and the decision comes down to whoever spoke most confidently in the debrief. Structure fixes all three, and it makes the process faster rather than slower.",
    trigger:
      "When a role is approved to open, either as a replacement or a new headcount.",
    roles: ["Hiring Manager", "Recruiter", "Interviewer"],
    steps: [
      { n: 1, text: "Hiring Manager obtains headcount approval and records the budget, level, and whether it is a replacement or an addition.", role: "Hiring Manager", detail: "Approval first. Interviewing candidates for a role that is not funded wastes their time and damages your reputation for hiring." },
      { n: 2, text: "Hiring Manager writes the scorecard: what the person must be able to do, and how each will be assessed.", role: "Hiring Manager", detail: "The scorecard before the job advert. Writing what you will assess forces clarity about what the role actually needs, rather than listing every desirable trait." },
      { n: 3, text: "Recruiter publishes the role and confirms every interviewer knows which part of the scorecard they own.", role: "Recruiter", detail: "Divide the scorecard between interviewers. Four people all assessing general impression produces one opinion repeated four times." },
      { n: 4, text: "Recruiter screens applications against the must-have criteria only, and records the reason for each rejection.", role: "Recruiter", detail: "Must-haves only at screening. Screening on nice-to-haves is where good candidates are lost and where inconsistency creeps in." },
      { n: 5, text: "Interviewer conducts their assigned section using the same questions for every candidate, and scores against the scorecard.", role: "Interviewer", detail: "Same questions, so answers are comparable. An interview that goes wherever the conversation leads produces a feeling, not evidence." },
      { n: 6, text: "Interviewer records their scores and evidence before hearing anyone else's view.", role: "Interviewer", detail: "Before the debrief, without exception. Once scores are shared they converge on the first or loudest opinion, and the independent signal is gone." },
      { n: 7, text: "Hiring Manager holds a debrief where each interviewer presents scores and evidence against their section.", role: "Hiring Manager", branches: [ { label: "Candidate meets the bar", targetStep: 8 }, { label: "No suitable candidate", targetStep: 11 } ] },
      { n: 8, text: "Hiring Manager completes reference or background checks to the extent your policy and local law require, before the offer is confirmed.", role: "Hiring Manager", branches: [ { label: "Checks satisfactory", targetStep: 9 }, { label: "Concerns raised", targetStep: 7 } ] },
      { n: 9, text: "Recruiter makes the offer, confirms it in writing, and records the response.", role: "Recruiter", branches: [ { label: "Accepted", targetStep: 10 }, { label: "Declined", targetStep: 12 } ] },
      { n: 10, text: "Hiring Manager triggers the onboarding procedure as soon as the start date is confirmed.", role: "Hiring Manager", detail: "Trigger onboarding at acceptance, not at start. Pre-start access provisioning is what makes day one useful rather than administrative.", branches: [ { label: "Onboarding started", targetStep: null } ] },
      { n: 11, text: "Hiring Manager decides whether to continue sourcing, revise the scorecard, or close the role, and records the decision.", role: "Hiring Manager", detail: "If two rounds produce nobody who meets the bar, the scorecard is usually the problem, not the market.", branches: [ { label: "Continue sourcing", targetStep: 3 }, { label: "Scorecard revised", targetStep: 2 }, { label: "Role closed", targetStep: null } ] },
      { n: 12, text: "Recruiter records the decline reason and feeds it back, since compensation, timeline, and process pattern are all actionable.", role: "Recruiter", detail: "Declines are data. Three candidates declining on compensation is a pay-band problem, not bad luck.", branches: [ { label: "Recorded, next candidate", targetStep: 8 }, { label: "No other candidate", targetStep: 11 } ] },
    ],
    adaptations: [
      "Write the scorecard per role. A generic scorecard defeats the entire purpose of having one.",
      "Confirm what background and reference checking is lawful and required where you hire. This template deliberately specifies none, and the rules vary significantly by country.",
      "Add your equal opportunity and record-keeping obligations, which differ by jurisdiction and are not covered here.",
      "Set how long candidate records are retained and confirm it against your privacy policy.",
      "Connect step 10 directly to your onboarding procedure so the handover is a trigger rather than an email.",
    ],
    reviewCadence:
      "Twice yearly, and after any hire that did not work out, where the interview process is usually the place to look first.",
  },

// Search Console (Queries.csv, 2026-08-13): "rework instructions template",
// 1 impression, position 28. The only one of a batch of 50 candidate
// templates that had actual query evidence behind it; the other 49 were cut
// on 2026-08-13 for having none. See git history if you need them back.
{
  slug: "scrap-and-rework-disposition",
  title: "Scrap and rework disposition",
  metaTitle: "Scrap and rework disposition template",
  metaDescription:
    "A free scrap and rework disposition procedure covering nonconformance review, named sign-off, and execution, with a branch for material that can't be traced.",
    description:
      "How a nonconforming item is reviewed and sent to rework, scrap, or use-as-is, with named sign-off on the decision.",
  why: "Nonconforming material that gets quietly reworked or used as is without a recorded decision is an undocumented deviation, and it's the single finding auditors look hardest for. The real risk isn't the defect itself, it's a disposition made verbally, by whoever happened to be standing nearby, with no record of who decided or why.",
  trigger:
    "A quality inspector, operator, or customer identifies material that does not conform to specification.",
  roles: ["Quality Inspector", "Materials Handler", "Quality Manager", "Line Supervisor"],
  steps: [
    { n: 1, text: "Quality Inspector identifies the nonconforming material, stops its use, and applies a nonconformance tag stating the item, quantity, and defect found.", role: "Quality Inspector", detail: "Tagging at the point of discovery is what stops a bad part re-entering the flow through a second, untagged handler." },
    { n: 2, text: "Materials Handler moves the tagged material to a physically separate quarantine area or bin.", role: "Materials Handler", detail: "Quarantine has to be physical, not just a note in a system, because whoever handles the material next often hasn't seen the system." },
    { n: 3, text: "Quality Inspector checks whether the item can be traced to a specific lot, batch, work order, or supplier shipment.", role: "Quality Inspector", branches: [ { label: "Traceable", targetStep: 4 }, { label: "Not traceable", targetStep: 9 } ] },
    { n: 4, text: "Quality Inspector records the nonconformance against the traceable lot or work order and identifies what else from that same lot is in stock or already shipped.", role: "Quality Inspector", detail: "This is the step that determines whether the problem is one part or an entire batch already in a customer's hands." },
    { n: 5, text: "Quality Manager reviews the nonconformance and decides disposition: rework to specification, use-as-is under a documented concession, or scrap.", role: "Quality Manager", branches: [ { label: "Rework", targetStep: 6 }, { label: "Use-as-is concession", targetStep: 7 }, { label: "Scrap", targetStep: 8 } ] },
    { n: 6, text: "Line Supervisor arranges the rework to specification and submits the reworked item back to Quality Inspector for verification.", role: "Line Supervisor", branches: [ { label: "Submitted for verification", targetStep: 10 } ] },
    { n: 7, text: "Quality Manager records the use-as-is concession with named sign-off and the specific reason it's acceptable, and notifies the customer if the concession affects a shipped requirement.", role: "Quality Manager", detail: "A recorded sign-off is what separates a concession from someone deciding not to worry about it. That record is what an auditor asks for." },
    { n: 8, text: "Materials Handler scraps the item following the scrap process, marking or destroying it to prevent reuse, and Quality Manager records the disposition and quantity.", role: "Materials Handler", detail: "Physical destruction or marking matters because a scrapped part left in a general waste bin can be pulled back out and used." },
    { n: 9, text: "Quality Manager investigates further to establish the item's origin using production or receiving records, and records why traceability failed.", role: "Quality Manager", branches: [ { label: "Origin established", targetStep: 4 }, { label: "Origin cannot be established", targetStep: 8 } ] },
    { n: 10, text: "Quality Inspector re-inspects the reworked item against specification and confirms it now conforms.", role: "Quality Inspector", branches: [ { label: "Conforms", targetStep: null }, { label: "Still nonconforming", targetStep: 5 } ] },
  ],
  adaptations: [
    "Name your actual scrap process and destruction or marking method.",
    "Define your concession approval authority: who can sign off use-as-is, and above what value or risk level it needs to go higher.",
    "Name your traceability system (lot tracking, work order system) referenced in steps 3 and 4.",
    "State how far the step 4 lot investigation has to reach: same shift, same day, or the full lot regardless of when it shipped.",
    "Decide whether a concession should automatically trigger a corrective action review, and name that process if so.",
  ],
  reviewCadence:
    "Review the disposition authority levels annually, and immediately after any concession that later results in a customer complaint or return.",
},

];

export function getTemplate(slug: string): SopTemplate | undefined {
  return TEMPLATES.find((t) => t.slug === slug);
}
