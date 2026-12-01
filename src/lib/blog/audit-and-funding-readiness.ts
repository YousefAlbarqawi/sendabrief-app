import type { Post } from "./types";

/**
 * Buying trigger: investor or audit pressure to prove operations are
 * documented. Deliberately does not overclaim: Sendabrief is not a compliance
 * product and has no SOC 2 or SSO, so the post is about what documentation
 * evidence actually consists of, and says plainly where a dedicated compliance
 * platform is the right answer instead.
 */
export const auditAndFundingReadiness: Post = {
  slug: "documented-operations-for-due-diligence",
  kind: "pillar",
  title: "\"Show us your documented processes\": what diligence actually wants",
  excerpt:
    "An investor or auditor asking for documented operations is not asking for a folder of documents. They are testing whether the business runs on systems or on specific people. Here is what satisfies that, and what does not.",
  metaTitle: "Documented operations for diligence",
  metaDescription:
    "What investors and auditors look for when they ask about documented processes, which to prioritise, and why evidence of use matters more than the doc.",
  datePublished: "2026-08-07",
  readingMinutes: 6,
  topics: ["due diligence", "audit readiness", "process documentation", "operational maturity"],
  body: [
    { kind: "p", text: "The request arrives in a diligence list or an audit scope as one bland line: evidence of documented processes and controls. The usual response is to assemble everything that exists into a shared folder and hope the volume reads as maturity." },
    { kind: "p", text: "It does not, because volume is not what is being tested." },

    { kind: "h2", text: "What the question is actually asking" },
    { kind: "p", text: "An investor asking about documented operations is asking one thing: if a key person leaves, does the business keep working? They are pricing key-person risk. A folder of documents nobody follows does not reduce that risk and an experienced diligence team knows it." },
    { kind: "p", text: "An auditor is asking something adjacent but stricter: does the control you described to me actually operate, consistently, and can you show me that it did? They care much less about the document existing and much more about evidence that it was followed." },
    { kind: "p", text: "Both of those are about operation, not authorship. That changes what you should prepare." },

    { kind: "h2", text: "Prioritise the processes that touch money, data, or access" },
    { kind: "p", text: "You cannot document everything before a diligence deadline, and you do not need to. Concentrate on the areas anyone assessing you will actually probe." },
    { kind: "ul", items: [
      "Anything that moves money. Payment approval, expense authorisation, payroll, refunds, and specifically who can approve what without a second pair of eyes.",
      "Anything that grants or removes access. How someone gets an account on day one and, far more importantly, how it is removed on their last day. Offboarding is where most teams fail this question.",
      "Anything touching customer data. Who can access it, how a deletion or export request is handled, what happens in a breach.",
      "Revenue recognition and billing. How a signed contract becomes an invoice and how exceptions are handled.",
      "Incident response. What happens when something breaks, who is told, and how it gets recorded afterwards.",
    ]},
    { kind: "note", text: "Access removal on termination is the single most commonly requested and most commonly missing procedure. It is also cheap to document and easy to evidence, so it is the best first item on the list." },

    { kind: "h2", text: "Documentation without evidence of use is worth very little" },
    { kind: "p", text: "This is the part teams underestimate. A procedure that says \"invoices over 10,000 require director approval\" is a claim. What satisfies an auditor is being able to show that the last twenty such invoices actually had one." },
    { kind: "p", text: "So when you document a control, think about what leaves a trace:" },
    { kind: "ul", items: [
      "Who approved this, and is that recorded somewhere durable rather than in a chat message?",
      "When was this procedure last reviewed, and by whom?",
      "What version was in force at the time of the transaction being examined?",
      "Can you show that the people expected to follow it have read the current version?",
    ]},
    { kind: "p", text: "This is why version history and an approval trail matter more than formatting. A document you can prove was approved on a date, by a named reviewer, and has been reviewed since, answers a question that a nicer PDF cannot." },

    { kind: "h2", text: "Do not write it for the auditor" },
    { kind: "p", text: "There is a strong temptation to write an idealised version of the process, the one with all the controls, and present that. Do not." },
    { kind: "p", text: "The risk is not being caught in a lie, though that happens. The risk is that you now have two processes: the documented one and the real one, and every future review measures you against a standard you never actually operated. Auditors find that gap by asking the person who does the work, and it turns a documentation finding into a credibility problem." },
    { kind: "p", text: "Document what you actually do. If a control is missing, note it as a known gap with a remediation date. A specific, acknowledged gap reads far better than a discovered discrepancy." },

    { kind: "h2", text: "Be honest about what tooling does and does not give you" },
    { kind: "p", text: "Documentation tools, including ours, help you write procedures, keep them versioned, route changes through an approver, and re-verify them on a schedule. That is genuinely a large part of what a diligence request about documented processes is asking for." },
    { kind: "p", text: "What they do not give you is a compliance certification. If your requirement is a SOC 2 report, ISO 27001, HIPAA, or enforced single sign-on across your stack, that is a different category of product and a different project. Sendabrief has no SOC 2 attestation and no SSO, and if either is a hard requirement you should discount it for that use case." },
    { kind: "p", text: "The useful framing: documentation tooling helps you answer \"do you have a documented process for this and can you show it was followed\". It does not answer \"are you certified\"." },

    { kind: "h2", text: "A pragmatic order of work" },
    { kind: "ol", items: [
      "List the processes touching money, access, and customer data. Usually a dozen or fewer.",
      "For each, write down what actually happens today, including who approves and where that approval is recorded.",
      "Mark every place where the real process has no control, and give each a remediation owner and date.",
      "Get each procedure reviewed by someone who is not its author, and keep that record.",
      "Set a review cadence per procedure so a reviewer date is never more than a quarter old at the point someone asks.",
      "Only then worry about presentation.",
    ]},

    { kind: "h2", text: "Where Sendabrief helps" },
    { kind: "p", text: "The reason this exercise stalls is almost never that nobody understands the process. It is that writing it down is slow and the people who know it are the busiest. So: have the person who performs the approval walk through it on a recording, or explain it out loud for two minutes, and get a structured procedure back rather than a blank page." },
    { kind: "p", text: "The parts that matter for diligence specifically are the governance layer. Every change goes through an approver who is not the author, version history shows what was in force when, and scheduled review cycles mean a procedure's last-reviewed date is a real date rather than whenever someone last happened to look at it." },
  ],
  faqs: [
    {
      q: "What is an investor or auditor actually asking for when they request documented processes?",
      a: "An investor is pricing key-person risk: does the business keep working if someone leaves. An auditor is testing whether a described control actually operates and can be evidenced, not just whether the document exists.",
    },
    {
      q: "Which processes should be documented first for diligence?",
      a: "Anything that moves money, grants or removes access, touches customer data, turns a contract into an invoice, or governs incident response. Access removal on termination is the single most commonly requested and most commonly missing procedure.",
    },
    {
      q: "Does documentation software provide compliance certification?",
      a: "No. Documentation tooling helps you write, version, approve, and re-verify procedures, which answers whether a documented process exists and was followed. It does not answer whether you are SOC 2, ISO 27001, or HIPAA certified, which is a separate category of product.",
    },
  ],
  related: [
    { label: "Describe it out loud", href: "/solutions/describe-a-process-to-sop" },
    { label: "Document to SOP", href: "/solutions/document-to-sop" },
    { label: "Compare SOP tools", href: "/alternatives" },
  ],
};
