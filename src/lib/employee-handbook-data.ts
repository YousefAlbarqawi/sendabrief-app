/**
 * The free employee handbook sample rendered at /templates/employee-handbook.
 *
 * Why this is its own data file and its own route rather than an entry in
 * `TEMPLATES`: a handbook is not a procedure. The `/templates/[slug]` page is
 * built around a trigger, a numbered sequence of actions, a role on every step,
 * and it emits HowTo structured data from those steps. All four are true of an
 * offboarding SOP and none of them are true of a handbook, which is a reference
 * document read out of order. Emitting HowTo markup over handbook sections
 * would be structured-data spam, so the handbook gets a document layout of its
 * own and Article schema instead.
 *
 * Demand that justifies the page (DataForSEO, 2026-08-20): the
 * "employee handbook" cluster measures 21,700/mo across 43 queries at a median
 * KD of 5, and 20,400 of that sits in six near-duplicate head terms:
 * `employee handbooks` 6,600 (KD 14), `employee handbook sample` 5,400 (KD 7),
 * `sample of an employee handbook` 5,400, plus three `example of ...` variants
 * at 1,000 each. Per PLAYBOOK 8.4 that shape is one page, not a set.
 *
 * The bar, inherited from `templates-data.ts`: it has to stand on its own as
 * the best free version of this document you could find. That means the whole
 * handbook is on the page, in full, with no signup and no download gate. A
 * "sample" that turns out to be an outline behind an email form is exactly what
 * the searcher is trying to get away from.
 *
 * The one hard constraint on the copy: a handbook touches employment law, and
 * employment law is jurisdictional. Nothing in here may claim to be compliant,
 * current, or specific to any country or state. It is a starting structure to
 * adapt with your own counsel, and the page says so in three separate places.
 */

/** A blank to fill or a decision to make before this section can be published. */
export interface HandbookDecision {
  readonly label: string;
  readonly note: string;
}

/** A named clause inside a section, rendered as a sub-heading and a paragraph. */
export interface HandbookClause {
  readonly heading: string;
  readonly text: string;
}

export interface HandbookSection {
  readonly n: number;
  /** Anchor id, used by the contents list and by deep links into the document. */
  readonly id: string;
  readonly title: string;
  /** One line on what the section is for, shown above the handbook text itself. */
  readonly purpose: string;
  /** The actual handbook copy. Paragraphs, written to be pasted and edited. */
  readonly body: ReadonlyArray<string>;
  readonly clauses?: ReadonlyArray<HandbookClause>;
  /** What the drafting team has to settle before this section is true. */
  readonly decisions: ReadonlyArray<HandbookDecision>;
}

export const HANDBOOK_META = {
  slug: "employee-handbook",
  title: "Employee handbook sample",
  h1: "Free employee handbook sample you can copy and adapt",
  metaTitle: "Employee handbook sample (free, 15 sections)",
  metaDescription:
    "A complete employee handbook sample, all 15 sections written out in full: conduct, pay, leave, security, discipline. Free, no signup, adapt it with counsel.",
  /** The document's own description line, the way a real handbook opens. */
  description:
    "A full-length sample employee handbook for a small or mid-sized company, written as a first draft to edit rather than a policy to adopt.",
} as const;

/**
 * Why anyone needs this, stated without overclaiming. Small companies do not
 * skip the handbook because they think it is unimportant. They skip it because
 * the blank page is 15 sections deep and every one of them feels like it needs
 * a lawyer before the first sentence.
 */
export const HANDBOOK_WHY: ReadonlyArray<string> = [
  "Most handbooks fail in one of two ways. Either they never get written, because the blank page is fifteen sections deep and every one of them feels like it needs a lawyer before the first sentence. Or they get bought as a fill-in-the-blank file, adopted unread, and then contradicted by how the company actually operates, which is worse than having none at all: a written policy nobody follows is evidence against you, not for you.",
  "This sample exists to remove the first problem without creating the second. Every section is written out in full, in plain language, so you can see what a finished version looks like. Every section also lists the decisions you have to make before the words are true of your company, because that is the part a template cannot do for you.",
  "Treat it as a first draft to edit. The structure is the reusable part. The specifics, especially anything touching pay, leave, discipline, or dismissal, are governed by the employment law where each of your people actually works, and that is a question for a qualified adviser in each of those places.",
];

export const HANDBOOK_SECTIONS: ReadonlyArray<HandbookSection> = [
  {
    n: 1,
    id: "welcome",
    title: "Welcome and how to use this handbook",
    purpose:
      "Sets expectations for the document itself, so nobody mistakes it for a contract.",
    body: [
      "Welcome to [Company]. This handbook describes how we work together: what you can expect from us, what we expect from you, and where to go when something is unclear or goes wrong.",
      "Read it once when you join, and come back to it when you need it. Nobody is expected to memorise it. The sections are numbered and the contents list is at the front so you can find the one you need.",
      "This handbook is not an employment contract and does not create one. Your contract, offer letter, and any separate written agreement set your terms of employment. Where this handbook and your contract disagree, your contract applies.",
      "We update this handbook as the company changes. The version you are reading is [version number], published [date], and it replaces all previous versions. When we make a material change we will tell you in writing before it takes effect.",
      "If anything here is unclear, ask [role, for example: your manager, or the People team at handbook@company.com]. A question about a policy is never a problem.",
    ],
    decisions: [
      { label: "Contract disclaimer wording", note: "Whether a handbook can create contractual obligations varies by jurisdiction, and in some places a disclaimer alone is not enough. Have this exact paragraph reviewed by counsel where each of your people works." },
      { label: "Version and change process", note: "Decide who owns the handbook, how changes are approved, and how much notice people get. Then say it here and actually do it." },
      { label: "Where questions go", note: "Name a real inbox or a real role. A handbook that routes questions to nobody teaches people not to ask." },
    ],
  },
  {
    n: 2,
    id: "who-we-are",
    title: "Who we are",
    purpose:
      "The short version of what the company does and how it decides things, so the rules that follow have a reason attached.",
    body: [
      "[Company] [one sentence on what the company does and for whom].",
      "How we work is easier to describe than to legislate, so the rest of this handbook assumes a few things about how we behave:",
    ],
    clauses: [
      { heading: "We write things down", text: "Decisions, processes, and commitments live somewhere other people can find them. A thing that exists only in one person's head is a risk to that person as much as to the company." },
      { heading: "We say the difficult thing early", text: "A slipped deadline, a mistake, or a disagreement raised on the day is a problem. Raised three weeks later it is a crisis. Nobody here is penalised for surfacing bad news promptly." },
      { heading: "We assume good faith and check anyway", text: "We give each other the benefit of the doubt in how we read a message, and we still verify anything that touches money, access, or a customer's data." },
    ],
    decisions: [
      { label: "Your actual values", note: "Replace the three above with the behaviours you genuinely reward and correct for. Values you do not enforce are worse than no values section: people read them as evidence the handbook is decorative." },
      { label: "Length", note: "Three short behaviours beat a page of adjectives. If a value cannot be violated, it is not a value." },
    ],
  },
  {
    n: 3,
    id: "employment-basics",
    title: "Employment basics",
    purpose:
      "The mechanical facts of being employed here: status, probation, records, and who to tell when something changes.",
    body: [
      "Your employment status, start date, working pattern, and notice period are set out in your contract. This section covers what is common to everyone.",
    ],
    clauses: [
      { heading: "Right to work", text: "Everyone must be able to evidence their right to work in the country they work from. We check this before your first day and, where the law requires it, at intervals after that. Tell [People team] straight away if your immigration status or work authorisation changes." },
      { heading: "Probation", text: "New joiners work an initial period of [length], during which either side can end the employment on [notice] notice. Your manager will hold a review at the midpoint and at the end, and neither should be the first time you hear how it is going." },
      { heading: "Your records", text: "We keep the personal data we need to employ and pay you, for as long as we are required to and no longer. You can ask to see what we hold about you, and ask us to correct it, by contacting [role or inbox]. Our full privacy notice for staff is at [link]." },
      { heading: "Keeping your details current", text: "Tell us within [number] working days if your address, bank details, emergency contact, or legal name changes. Bank detail changes are confirmed by a second channel before we act on them, because payroll redirection fraud is common and it targets exactly this moment." },
      { heading: "References", text: "We respond to reference requests through [role or inbox] only. Individual managers do not issue references on the company's behalf. Tell us in advance if you have given our name to someone." },
    ],
    decisions: [
      { label: "Probation length and notice", note: "Both are constrained by local law and by your contracts. Do not write a number here that your contract does not support." },
      { label: "Reference policy", note: "Decide whether you give factual-only references or fuller ones, and apply it consistently. Inconsistent references are a discrimination claim waiting to happen." },
      { label: "Data retention periods", note: "Driven by the law where you operate. Get the actual periods from your privacy notice rather than inventing them here." },
    ],
  },
  {
    n: 4,
    id: "hours-and-place-of-work",
    title: "Hours, attendance, and where you work",
    purpose:
      "When people are expected to be available and reachable, which is the single most common source of quiet resentment on a distributed team.",
    body: [
      "Our standard working week is [hours] hours. Core hours, when we expect you to be contactable, are [times] in [timezone]. Outside those hours, arrange your day as suits you and your team.",
      "We work [in the office / remotely / on a hybrid pattern of X days]. Where a role requires a specific location or shift, it is stated in your contract and in the job description.",
    ],
    clauses: [
      { heading: "Availability, not presence", text: "We measure work by what gets delivered and by whether colleagues can reach you when they said they would need to. Being online is not the same as being at work, and we do not track keystrokes, mouse movement, or time at a desk." },
      { heading: "Meetings and quiet time", text: "Default to writing. If a meeting is genuinely needed it has an agenda before it is booked, and anyone who is not needed can decline without explanation." },
      { heading: "Absence", text: "If you cannot work when expected, tell your manager by [method, for example: a message in your team channel] as early as you reasonably can and by [time] at the latest. Sick leave is covered in section 6." },
      { heading: "Working from another country", text: "Working from a country other than your usual one, even briefly, can create tax, immigration, and payroll obligations for both of us. Ask [role] before you book, not after. Approval is often possible but it is never automatic." },
      { heading: "Overtime and rest", text: "[State your position: whether overtime is paid, time off in lieu, or not expected. State the minimum rest periods you apply.]" },
    ],
    decisions: [
      { label: "Overtime and working time limits", note: "Heavily regulated and very jurisdiction-specific, including whether some staff can opt out of weekly limits. This is a counsel question, not a template question." },
      { label: "Hybrid rules", note: "If you require office days, say which days and who can grant an exception. An unenforced attendance rule erodes every other rule in the handbook." },
      { label: "Cross-border work", note: "Decide the maximum number of days and the countries you will not approve, before someone asks. Deciding case by case produces inconsistent answers you will be asked to justify." },
    ],
  },
  {
    n: 5,
    id: "pay-and-expenses",
    title: "Pay, expenses, and equipment",
    purpose:
      "How money moves, and what to do when it moves wrongly.",
    body: [
      "You are paid [monthly / fortnightly] on [day], to the account on file. If [day] falls on a weekend or public holiday, payment lands on the preceding working day. Your payslip is available at [system].",
    ],
    clauses: [
      { heading: "If your pay is wrong", text: "Tell [payroll contact] as soon as you notice. Underpayments are corrected [timing, for example: within five working days, by an off-cycle payment]. Overpayments are recovered by agreement with you, and we will discuss a schedule rather than deducting a large sum at once." },
      { heading: "Pay reviews", text: "We review pay [frequency] for everyone at the same time, rather than in response to individual requests, so that the comparison across the team is a deliberate one. [State whether you also review on promotion or role change.]" },
      { heading: "Expenses", text: "We reimburse reasonable costs necessarily incurred doing your job. Submit them in [system] within [number] days with a receipt. Anything above [amount], and any travel booking, needs your manager's approval before you commit the spend." },
      { heading: "Company equipment", text: "Equipment we provide stays company property. Look after it, do not lend it to anyone outside the company, and return it when you leave or when we ask. Report loss or theft to [role] the same day, and to the police where relevant." },
      { heading: "Deductions", text: "We make only the deductions required by law or agreed with you in writing." },
    ],
    decisions: [
      { label: "Overpayment recovery", note: "What you are allowed to deduct, and with what consent, is set by local law. Do not copy the paragraph above without checking it." },
      { label: "Expense limits", note: "Give real numbers. A policy that says 'reasonable' and nothing else pushes every judgement call onto the most junior person in the chain." },
      { label: "Pay transparency", note: "Some jurisdictions now require ranges in job adverts or on request. Check before you write anything that implies pay is confidential." },
    ],
  },
  {
    n: 6,
    id: "time-off",
    title: "Time off",
    purpose:
      "Every category of leave in one place, because people look this up when they are already stressed.",
    body: [
      "Time off falls into the categories below. Book everything in [system] so that cover is visible to your team.",
    ],
    clauses: [
      { heading: "Annual leave", text: "You get [number] days per year plus public holidays in [country], accruing from your start date. Request leave at least [notice] in advance for anything longer than [number] days. Your manager approves based on cover, and declines are explained. [State your carry-over rule and any use-it-or-lose-it deadline.]" },
      { heading: "Public holidays", text: "We observe the public holidays of the country you work in. If you work in a country with a different set from headquarters, yours apply." },
      { heading: "Sick leave", text: "If you are unwell, do not work. Tell your manager as described in section 4. We pay [state your sick pay position] and we require [medical evidence, from which day] for absences longer than [number] days, in line with local requirements." },
      { heading: "Parental and family leave", text: "We follow the statutory entitlements in each country we employ people, and [state any enhancement you offer above the statutory minimum, or say plainly that you offer the statutory minimum]. Start the conversation with [role] early: there are often notification deadlines that affect what you receive." },
      { heading: "Bereavement and emergencies", text: "You do not need to use annual leave for a bereavement or an urgent dependant emergency. Tell your manager, take the time, and we will sort the paperwork afterwards. [State a default number of days so nobody has to negotiate on the worst day of their year.]" },
      { heading: "Unpaid leave and sabbaticals", text: "[State whether these exist, who approves them, and what the eligibility is. If they do not exist, say so rather than leaving people to guess.]" },
      { heading: "Jury service and public duties", text: "[State your position on time off and pay for jury service, voting, military reserve duty, and any other public duty, some of which are legally protected where you operate.]" },
    ],
    decisions: [
      { label: "Statutory minimums per country", note: "Annual leave, sick pay, and parental leave minimums differ enormously between countries and often between states. If you employ people in more than one place, this section needs a per-country appendix rather than one set of numbers." },
      { label: "Unlimited leave", note: "If you are considering it, decide first how you will stop people taking less than before, which is the documented failure mode. A stated minimum is the usual fix." },
      { label: "Bereavement default", note: "Pick a number. Making a grieving person negotiate is the cruellest thing an unwritten policy does." },
    ],
  },
  {
    n: 7,
    id: "conduct",
    title: "Code of conduct",
    purpose:
      "The behaviour standard, written as specifics rather than as adjectives.",
    body: [
      "We expect everyone to behave professionally toward colleagues, customers, suppliers, and anyone else they deal with in the course of work. That standard applies wherever work happens: in an office, on a video call, in a team channel, at a client site, and at work social events.",
      "The following are not exhaustive, but they are the things we will act on:",
    ],
    clauses: [
      { heading: "Treat people decently", text: "No bullying, no humiliation, no shouting, no personal abuse, and no pattern of undermining a colleague. Robust disagreement about the work is welcome and is not the same thing." },
      { heading: "Be honest in records", text: "Do not falsify a timesheet, an expense claim, a customer record, a test result, or a report. This is the category most likely to end an employment immediately." },
      { heading: "Substances", text: "Do not work while impaired by alcohol or drugs. [State your position on alcohol at company events, and on prescription medication that affects safety-critical work.]" },
      { heading: "Off-duty conduct", text: "What you do on your own time is your business, with two exceptions: conduct that would seriously damage the company's reputation, and conduct toward a colleague that makes work unsafe or intolerable for them." },
      { heading: "Speaking publicly about work", text: "You do not need permission to say you work here or to talk about your own experience of working here, including publicly and critically. Do not disclose confidential information, and do not speak on the company's behalf unless [role] has asked you to." },
      { heading: "Gifts and hospitality", text: "Refuse anything that could reasonably look like it is buying a decision. Declare anything over [amount] to [role]. When unsure, declare it." },
    ],
    decisions: [
      { label: "The public-criticism clause", note: "In several jurisdictions, restricting employees from discussing pay or working conditions is unlawful. Do not narrow the clause above without advice." },
      { label: "Substance policy", note: "Safety-critical roles, testing, and impairment are legally fraught and vary widely. Do not write a testing regime into a handbook without counsel." },
      { label: "Gift threshold", note: "Set a number. 'Use your judgement' produces a different answer per person and no records." },
    ],
  },
  {
    n: 8,
    id: "equal-opportunity",
    title: "Equal opportunity, harassment, and dignity at work",
    purpose:
      "The section with the highest legal stakes, and the one where the reporting route matters more than the prose.",
    body: [
      "We make employment decisions on the basis of the job. We do not discriminate on any ground protected by the law where you work, and we expect the same of everyone who works here.",
      "Harassment means unwanted conduct that violates someone's dignity or creates an intimidating, hostile, degrading, humiliating, or offensive environment for them. It can be verbal, written, physical, or online. It can be a single incident. It does not require intent, and the fact that nobody else was bothered by it does not settle the question.",
      "Sexual harassment, and victimisation of anyone who raises a complaint or supports one, are treated with the same seriousness as harassment itself.",
    ],
    clauses: [
      { heading: "If it happens to you", text: "You can raise it informally with [role], or formally under section 13. You are not required to confront the person first. We will not require you to stay in contact with them while a complaint is being handled." },
      { heading: "If you witness it", text: "Report it. A bystander report is taken as seriously as a first-hand one, and it protects colleagues who do not feel able to speak up themselves." },
      { heading: "How we handle a report", text: "[Named role] acknowledges within [number] working days, agrees with you what happens next, and keeps the details to the people who need them. We do not promise secrecy we cannot deliver, and we will tell you honestly what we can and cannot keep confidential." },
      { heading: "Adjustments", text: "If you need a change to your role, equipment, or working pattern because of a disability or a health condition, ask [role]. We will discuss what is possible, and we consider requests properly rather than treating them as a favour." },
    ],
    decisions: [
      { label: "Protected characteristics", note: "The list differs by country and by state. Do not enumerate them here from memory. Either reference the applicable law or get the list from counsel per jurisdiction." },
      { label: "A second reporting route", note: "Name someone outside the normal management line. A single reporting route fails at exactly the moment it is needed most, which is when the complaint is about the person it routes to." },
      { label: "Positive duties", note: "Some jurisdictions now impose an active duty to prevent harassment, not just to respond to it. That changes what this section has to commit you to." },
    ],
  },
  {
    n: 9,
    id: "health-and-safety",
    title: "Health, safety, and wellbeing",
    purpose:
      "Applies to a remote team too, which is the part most small handbooks miss.",
    body: [
      "We are responsible for providing a safe place to work. You are responsible for working safely and for telling us when something is not safe.",
    ],
    clauses: [
      { heading: "Reporting hazards and incidents", text: "Report any accident, injury, near miss, or unsafe condition to [role] the same day, however minor it seems. Near misses are the cheapest possible warning and we would rather hear about a hundred of them." },
      { heading: "Working from home", text: "Your home workstation is a workplace. [State what you provide, what you will reimburse, and any assessment you ask people to complete.]" },
      { heading: "Fire and emergencies", text: "[Assembly point, first aiders, fire wardens, and how emergencies are communicated to remote staff.]" },
      { heading: "Wellbeing and mental health", text: "[State what is actually available: an assistance programme, paid counselling, a health plan, or nothing yet. Naming a benefit that does not exist is worse than admitting the gap.]" },
      { heading: "Stopping unsafe work", text: "If you reasonably believe a task is unsafe, stop and raise it. Nobody is disciplined for stopping work on those grounds." },
    ],
    decisions: [
      { label: "Statutory safety obligations", note: "Risk assessments, first aid provision, reporting of certain injuries to a regulator, and display screen assessments are legal requirements in many places, with specific thresholds. Check yours." },
      { label: "Home working equipment", note: "In some jurisdictions the employer's safety duty follows the worker home and so does a reimbursement obligation. Confirm before you write the paragraph." },
    ],
  },
  {
    n: 10,
    id: "technology-and-security",
    title: "Technology, security, and acceptable use",
    purpose:
      "The section auditors and enterprise customers will ask to see.",
    body: [
      "Company systems, accounts, and devices are provided for work. Reasonable personal use is fine. Use that interferes with your job, breaks the law, or puts company or customer data at risk is not.",
    ],
    clauses: [
      { heading: "Accounts and passwords", text: "Use the company password manager. Do not reuse a work password anywhere else, do not share credentials, and turn on multi-factor authentication wherever it is offered. If a system does not support individual logins, tell [role] rather than sharing one." },
      { heading: "Devices", text: "Keep your operating system and browser updated, keep disk encryption on, and lock your screen when you step away. Report a lost or stolen device to [role] immediately, at any hour." },
      { heading: "New tools", text: "Check with [role] before putting company or customer data into a tool we have not approved, including free ones and including AI assistants. The question is not whether the tool is good, it is what happens to the data you paste into it." },
      { heading: "Phishing and social engineering", text: "Report suspicious messages to [role or inbox]. Nobody here will ever ask you by message to buy gift cards, move money urgently, or change bank details. Verify any payment or bank-detail request through a second, known channel before acting." },
      { heading: "Monitoring", text: "[State plainly what you monitor, why, and what you do not. Silence here reads as 'everything', and in some jurisdictions monitoring without notice is unlawful.]" },
      { heading: "When you leave", text: "Access is removed on your last working day and company data is returned or deleted. Do not take copies of customer lists, code, documents, or contacts with you." },
    ],
    decisions: [
      { label: "Monitoring notice", note: "Employee monitoring is regulated in many jurisdictions and often requires specific notice or consultation. Get this paragraph reviewed." },
      { label: "AI tool policy", note: "Decide it explicitly rather than by silence. People are already pasting work into assistants and a handbook that does not mention it is a handbook that permitted it." },
      { label: "Personal device use", note: "If you allow it, say what you can and cannot do to a personal device, including remote wipe." },
    ],
  },
  {
    n: 11,
    id: "confidentiality",
    title: "Confidentiality, intellectual property, and conflicts",
    purpose:
      "Restates in plain language what the contract already says, so people actually know it.",
    body: [
      "Your contract contains the binding terms on confidentiality and intellectual property. This section explains what they mean day to day.",
    ],
    clauses: [
      { heading: "Confidential information", text: "Customer data, pricing, unreleased plans, security details, and anything a colleague tells you in confidence stay inside the company. This continues after you leave. If you are unsure whether something is confidential, treat it as though it is and ask." },
      { heading: "What you create", text: "Work you create in the course of your job generally belongs to the company, as set out in your contract. Personal projects on your own time and equipment, unrelated to our business, are yours. If a project sits near the line, raise it with [role] in writing before you start and we will agree it." },
      { heading: "Conflicts of interest", text: "Tell [role] if you, or someone close to you, has an interest in a competitor, a supplier, or a customer, or if you take outside work. Declaring a conflict is not an admission of wrongdoing, and almost every conflict is manageable once it is known. Concealing one is the problem." },
      { heading: "Working with our data", text: "Use the minimum customer data needed to do the task, in approved systems only. Do not move customer data into a personal account, a personal device, or an unapproved tool." },
      { heading: "What confidentiality never covers", text: "Nothing in this handbook or your contract prevents you from reporting wrongdoing to a regulator or law enforcement, from cooperating with an investigation, or from discussing your own pay and working conditions with colleagues." },
    ],
    decisions: [
      { label: "IP ownership", note: "Default ownership of employee-created work differs by jurisdiction, and some places give employees statutory rights that a contract cannot remove. Match this to your contracts and to local law." },
      { label: "Outside work", note: "Blanket bans on second jobs are unenforceable in a growing number of places. Prefer a declaration requirement to a prohibition." },
      { label: "The carve-out", note: "Keep the final clause. Confidentiality wording that appears to gag a whistleblower can invalidate the surrounding agreement and attract a penalty of its own." },
    ],
  },
  {
    n: 12,
    id: "performance",
    title: "Performance, feedback, and development",
    purpose:
      "What good looks like and how anyone finds out where they stand.",
    body: [
      "The purpose of performance management here is that nobody is surprised. If your work is not meeting the standard, you should hear it from your manager in a one-to-one, promptly and specifically, long before it appears in a review or a formal process.",
    ],
    clauses: [
      { heading: "One-to-ones", text: "You and your manager meet [frequency]. It is your meeting: you set the agenda, and it is not a status report. Your manager cannot cancel it more than [number] times in a row." },
      { heading: "Reviews", text: "We run a written review [frequency]. It contains no rating or judgement that has not already been said out loud in a one-to-one." },
      { heading: "Progression", text: "[Describe how promotion and level changes actually work here, including who decides and when. If it is currently informal, say that honestly. An invented framework is discovered within a quarter.]" },
      { heading: "Development", text: "[State any budget, allowance, or paid learning time and how to use it. If there is none, say so.]" },
      { heading: "When performance is a problem", text: "Your manager will tell you what the gap is, what good looks like, what support you will get, and by when. That conversation is a normal management conversation. If it does not resolve, the formal process in section 14 applies, and you will be told clearly when that line has been crossed." },
    ],
    decisions: [
      { label: "Review mechanics", note: "Only write down a cadence you will actually run. A skipped review cycle costs more credibility than never having promised one." },
      { label: "The line into formal process", note: "Be explicit about when informal coaching becomes a formal performance process, and make sure managers know it too. Ambiguity here is where unfair dismissal claims are born." },
    ],
  },
  {
    n: 13,
    id: "raising-concerns",
    title: "Raising a concern: grievances and whistleblowing",
    purpose:
      "The route out when the normal route is blocked. Its value is entirely in whether people believe it works.",
    body: [
      "If something at work is wrong, we would rather hear it early and internally. Nobody is disciplined, disadvantaged, or managed out for raising a concern honestly, including a concern that turns out to be mistaken.",
    ],
    clauses: [
      { heading: "Informally first, where it is safe to", text: "Most issues resolve fastest in a direct conversation with your manager or with [role]. Skip this step whenever the concern is about your manager, or where a conversation would put you at risk." },
      { heading: "Formal grievance", text: "Put it in writing to [role]. We acknowledge within [number] working days, hold a meeting where you may be accompanied by [state who: a colleague, a representative], investigate, and give you a written outcome with reasons. You may appeal in writing within [number] days to [a different, more senior role]." },
      { heading: "Serious wrongdoing", text: "If your concern is about a legal breach, a danger to health or safety, financial impropriety, or a cover-up of any of those, raise it with [named senior role, and a named alternative]. These reports are handled outside the normal management line." },
      { heading: "Protection", text: "Retaliation against anyone who raises a concern in good faith, or who assists an investigation, is itself a disciplinary matter under section 14." },
      { heading: "External routes", text: "You can also go to [regulator or authority] directly, and you do not have to exhaust our internal process first. We would prefer to know, but it is your right." },
    ],
    decisions: [
      { label: "The right to be accompanied", note: "In several jurisdictions this is a statutory right with a defined scope. Get the wording right rather than approximating it." },
      { label: "Whistleblowing channels", note: "Some jurisdictions mandate a specific internal reporting channel, with defined timeframes and confidentiality protections, above a headcount threshold. Check whether you are over it." },
      { label: "Two named people", note: "Always name an alternative. A single named recipient makes the policy unusable in the one scenario it exists for." },
    ],
  },
  {
    n: 14,
    id: "discipline-and-leaving",
    title: "Discipline, dismissal, and leaving",
    purpose:
      "The most jurisdiction-specific section in the handbook, and the one most damaging to get wrong.",
    body: [
      "Where conduct or performance falls short, we deal with it through a fair process: we tell you the concern in writing, we give you the evidence, we hold a meeting where you can respond and be accompanied by [state who], and we give you a written decision with reasons and a right of appeal.",
      "Ordinary matters are handled in stages, typically [informal discussion, then a written warning, then a final written warning, then dismissal], with each stage lasting [duration]. We can start at a later stage where the matter is serious enough.",
      "Some conduct may justify dismissal without prior warnings. Examples include theft, fraud, falsifying records, violence, serious harassment, deliberate breach of security or data protection, and gross negligence causing serious harm or risk. Even then, there is a process and a meeting first.",
    ],
    clauses: [
      { heading: "Suspension", text: "We may suspend you on full pay while a serious matter is investigated. Suspension is not a penalty and not a finding, and we keep it as short as we can." },
      { heading: "Resigning", text: "Give the notice set out in your contract, in writing, to your manager. We will confirm your last day, your final pay, and any accrued leave in writing." },
      { heading: "Your last days", text: "You will be asked to hand over the work only you do, return company equipment, and have your access removed on your final day. We offer everyone an exit conversation with [role]. It is optional and what you say in it is not shared with your manager without your agreement." },
      { heading: "After you leave", text: "Your confidentiality obligations continue. So do ours to you: we will handle your remaining data and any reference request as described in sections 3 and 11." },
      { heading: "Redundancy", text: "[If you have a process, describe it, including consultation and selection. If you do not, say that any redundancy would follow the law and a fair process, and do not improvise the detail here.]" },
    ],
    decisions: [
      { label: "Everything in this section", note: "Dismissal process, notice, warning validity periods, suspension, redundancy consultation, and what counts as gross misconduct are all governed by local employment law and by case law that moves. This is the section to have reviewed first and reviewed again." },
      { label: "At-will versus process", note: "If you employ people in a jurisdiction with at-will employment and also in one without, do not write a single process for both. Writing a staged process where none is required can create an obligation you did not intend." },
      { label: "Accompaniment rights", note: "Who may accompany someone to a disciplinary meeting is defined by statute in some places and by nothing at all in others." },
    ],
  },
  {
    n: 15,
    id: "acknowledgement",
    title: "Acknowledgement of receipt",
    purpose:
      "The page people sign. Keep it short and keep it honest about what it does not mean.",
    body: [
      "I confirm that I have received the [Company] employee handbook, version [number] dated [date], and that I have had the opportunity to read it and to ask questions about it.",
      "I understand that this handbook describes current policies and practices, that it is not an employment contract and does not create one, and that it may be updated. Where the handbook and my employment contract differ, my contract applies.",
      "I understand that I am expected to follow the standards in it, and to ask [role or inbox] if anything is unclear.",
      "Name: ______________________    Signature: ______________________    Date: ____________",
    ],
    decisions: [
      { label: "Whether to require a signature at all", note: "In some jurisdictions a signed acknowledgement helps evidence that a policy was communicated. In others it edges the handbook toward being contractual, which is the opposite of what you want. Ask before you make it mandatory." },
      { label: "Storage", note: "Decide where signed copies live and how long you keep them, consistent with the retention periods in section 3." },
      { label: "Re-acknowledgement", note: "If you re-issue on material change, say so here and build the reminder into whatever system you use, or it will not happen." },
    ],
  },
];

/**
 * What to change before this is usable, mirroring the "Change these before you
 * use it" panel the SOP templates carry. Deliberately blunt: the failure mode
 * for a handbook template is adoption without editing.
 */
export const HANDBOOK_ADAPTATIONS: ReadonlyArray<string> = [
  "Fill every bracket. A published handbook still carrying [role] and [number] tells everyone who reads it that nobody senior read it, and it undermines the sections that are correct.",
  "Have sections 8, 13, and 14 reviewed by an employment adviser in each country and state where you employ people, before publication. Those three carry nearly all the legal risk in the document.",
  "Split anything jurisdiction-specific into a per-country appendix rather than averaging it. Leave entitlements, notice periods, and dismissal process rarely survive being merged into one paragraph.",
  "Delete any section that does not apply to you rather than leaving it aspirational. A wellbeing benefit or a progression framework described here but not actually available is the fastest way to lose the room.",
  "Name real people or real inboxes, not departments. A grievance route addressed to nobody is not a grievance route.",
  "Check it against what your managers actually do. Where the handbook and practice differ, one of them has to change, and it is usually cheaper to fix the practice than to defend the gap later.",
];

export const HANDBOOK_FAQS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    q: "What should an employee handbook include?",
    a: "At a minimum: a welcome and a statement that the handbook is not a contract, employment basics, working hours and location, pay and expenses, every category of time off, a code of conduct, an equal opportunity and anti-harassment policy with a named reporting route, health and safety, technology and security, confidentiality and intellectual property, performance and development, a grievance and whistleblowing route, discipline and dismissal, and an acknowledgement page. The 15 sections on this page follow that order.",
  },
  {
    q: "Is an employee handbook a legal document?",
    a: "It is not a contract in most cases, and well-drafted handbooks say so explicitly, but it is not without legal weight either. A handbook can be used as evidence of what you told staff and of the process you committed to follow, and in some jurisdictions parts of it can become contractually binding. That is why the disclaimer in section 1 and the process wording in section 14 are the two places to get professional advice first.",
  },
  {
    q: "How long should an employee handbook be?",
    a: "Long enough that the fifteen topics above are each answered, short enough that someone can find the answer they need. For most companies under a few hundred people, that is somewhere between fifteen and forty pages. Length is not the quality signal. Whether a new joiner can find the sick leave rule in under a minute is.",
  },
  {
    q: "Is this employee handbook sample legally compliant?",
    a: "No, and no template can be. Employment law differs by country and often by state, and it changes. This sample gives you a complete structure and full draft wording so that the review conversation with a qualified adviser starts from a document rather than a blank page. Treat every bracketed item and every 'before you publish' note as a question for that adviser.",
  },
  {
    q: "How often should an employee handbook be reviewed?",
    a: "Once a year as a standing job with a named owner, plus immediately after any change to the law where you employ people, any change to your benefits or systems, and any incident that showed a policy did not work. Put the review date and the version number on the front page, as section 1 does, so that anyone reading it can tell whether it is current.",
  },
];
