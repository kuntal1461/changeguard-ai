/**
 * The demo data for T-1603 as a pure, typed plan (docs/requirements.md §6 "Demo data").
 *
 * buildPlan() turns the data below into an ordered list of steps. The executor in
 * scripts/seed-demo.ts runs them against a real site; this file never touches the network,
 * so the plan is unit-tested (plan.test.ts) and printed as-is by `--dry-run`.
 *
 * The steps replay the two worked examples in the order ChangeGuard has to see them:
 *   setup    → fix version 2.4, the "Tests" link type, Confluence pages, PAY-100…140, links,
 *              the base code on main.
 *   baseline → the state at QA time: PAY-102 v1 → In Progress → v2 → PR #41 → QA Approved;
 *              PAY-118 → PR #57 (head = the "d4e5f6" commit) → QA Approved; PAY-140 approved.
 *   drift    → what makes the approvals stale: PAY-102 v3 in three quick saves; PAY-118 commit
 *              "Refactor limit rounding" (the "7a8b9c" commit) and the merge of PR #57;
 *              PAY-140's harmless typo fix and test-only commit (stays green).
 */
import { PAY_102 } from '../../test/fixtures/pay-102.ts';
import { PAY_118 } from '../../test/fixtures/pay-118.ts';
import { TYPO_FIX } from '../../test/fixtures/small-changes.ts';

export const PROJECT_KEY = 'PAY';
export const DEMO_LABEL = 'changeguard-demo';
export const PLACEHOLDER_LABEL = 'changeguard-demo-placeholder';
export const PLACEHOLDER_BRANCH = 'changeguard-placeholder';
export const FIX_VERSION = PAY_102.fixVersion.name; // "2.4"
/** Jira issue property where the executor records which one-time steps already ran. */
export const SEED_PROPERTY = 'changeguard-seed';

export const PHASES = ['setup', 'baseline', 'drift'] as const;
export type Phase = (typeof PHASES)[number];
export type System = 'jira' | 'confluence' | 'bitbucket';

export type IssueType = 'Epic' | 'Story' | 'Sub-task' | 'Test' | 'Task';

export interface DemoIssue {
  /** The key the issue should get, e.g. "PAY-102" (the number is reached by advancing the counter). */
  key: string;
  type: IssueType;
  summary: string;
  /** Description at creation (v1). */
  description: string;
  /** Items of the "Acceptance Criteria" field, if the site has that field. */
  acceptanceCriteria?: string[];
  /** Epic for stories, story for sub-tasks. */
  parent?: string;
  fixVersion?: boolean;
}

/** "`from` <relation> `to`", read from `from`'s side, exactly as ChangeGuard reads it. */
export interface DemoLink {
  type: 'Tests' | 'Blocks';
  from: string;
  relation: 'tests' | 'blocks';
  to: string;
}

export interface DemoPage {
  title: string;
  /** Confluence storage format. */
  body: string;
  /** Jira issue the page is attached to as a remote link. */
  linkTo: string;
  relationship: string;
}

export interface DemoCommit {
  branch: string;
  /** Branch the new branch starts from (only used when `branch` does not exist yet). */
  from: string;
  message: string;
  files: Record<string, string>;
  /** The short id the worked examples use for this commit (real SHAs differ). */
  standsFor?: string;
}

export interface DemoPr {
  /** The PR number to land on; earlier numbers are used up with declined placeholder PRs. */
  number: number;
  title: string;
  branch: string;
}

interface StepBase {
  /** Stable, unique id; one-time Jira steps record it in the issue property `changeguard-seed`. */
  id: string;
  phase: Phase;
}

export type Step = StepBase &
  (
    | { kind: 'jira.version'; name: string }
    | { kind: 'jira.linkType'; name: string; inward: string; outward: string }
    | { kind: 'jira.issue'; issue: DemoIssue }
    | { kind: 'jira.link'; link: DemoLink }
    | { kind: 'jira.transition'; issue: string; to: string }
    | { kind: 'jira.edit'; issue: string; description: string; note: string }
    | { kind: 'jira.comment'; issue: string; text: string }
    | { kind: 'jira.remoteLink'; issue: string; pageTitle: string; relationship: string }
    | { kind: 'confluence.space'; key: string; name: string }
    | { kind: 'confluence.page'; page: DemoPage }
    | { kind: 'bitbucket.commit'; commit: DemoCommit }
    | { kind: 'bitbucket.pr'; pr: DemoPr }
    | { kind: 'bitbucket.merge'; number: number; title: string }
    | { kind: 'wait'; seconds: number; reason: string }
  );

export type StepKind = Step['kind'];

export function systemOf(step: Step): System | undefined {
  const prefix = step.kind.split('.')[0];
  return prefix === 'jira' || prefix === 'confluence' || prefix === 'bitbucket'
    ? prefix
    : undefined;
}

// ---- Jira issues ------------------------------------------------------------------------

const PAY_102_V1 = 'Add a maximum amount for a single payment transaction.';
const PAY_118_V1 =
  'Round amounts to two decimals before the transaction limit is checked, so ₹49,999.995 is checked as ₹50,000.00.';

/** PAY-102's quick saves for v3: the last one is the fixture's v3 text. */
export const PAY_102_V3_SAVES = [
  'Maximum transaction amount is ₹50,000.',
  'Maximum transaction amount is ₹50,000. Premium customers',
  PAY_102.descriptionV3,
] as const;

export const ISSUES: readonly DemoIssue[] = [
  {
    key: 'PAY-100',
    type: 'Epic',
    summary: 'Payment limits',
    description: 'Limits on single payment transactions, and how customers see them.',
  },
  {
    key: PAY_102.issueKey,
    type: 'Story',
    summary: 'Implement payment transaction limit',
    description: PAY_102_V1,
    acceptanceCriteria: [
      'A payment above the maximum transaction amount is rejected before it is sent.',
      'The customer sees the limit in the error message at checkout.',
    ],
    parent: 'PAY-100',
    fixVersion: true,
  },
  {
    key: PAY_102.subtasks[0],
    type: 'Sub-task',
    summary: 'Backend validation',
    description: 'Validate the transaction amount in LimitValidator before the payment is sent.',
    parent: PAY_102.issueKey,
  },
  {
    key: PAY_102.dependents[0],
    type: 'Story',
    summary: 'Checkout UI limit message',
    description: 'Show the customer why a payment over the limit was refused.',
    parent: 'PAY-100',
  },
  {
    key: PAY_102.linkedTests[0],
    type: 'Test',
    summary: 'AC-1: payment above the limit is rejected',
    description: 'Pay one rupee more than the limit. Expected: the payment is rejected.',
  },
  {
    key: PAY_102.linkedTests[1],
    type: 'Test',
    summary: 'AC-1: payment at the limit goes through',
    description: 'Pay exactly the limit. Expected: the payment goes through.',
  },
  {
    key: PAY_102.linkedTests[2],
    type: 'Test',
    summary: 'AC-2: limit shown in the checkout error',
    description: 'Pay more than the limit. Expected: the error message names the limit.',
  },
  {
    key: PAY_118.issueKey,
    type: 'Story',
    summary: 'Round limit checks to two decimals',
    description: PAY_118_V1,
    parent: 'PAY-100',
    fixVersion: true,
  },
  {
    key: PAY_118.linkedTests[0],
    type: 'Test',
    summary: 'Rounding: amounts with three decimals',
    description: 'Pay ₹10.005. Expected: the amount is checked as ₹10.01.',
  },
  {
    key: PAY_118.linkedTests[1],
    type: 'Test',
    summary: 'Rounding: amount just under the limit',
    description: 'Pay ₹49,999.994. Expected: the payment goes through.',
  },
  {
    key: 'PAY-130',
    type: 'Story',
    summary: 'Show the transaction limit in the confirmation email',
    // The echo: still names the old limit after PAY-102 changes (rule R11).
    description: 'The confirmation email states the maximum transaction amount of ₹1,00,000.',
    parent: 'PAY-100',
  },
  {
    key: 'PAY-140',
    type: 'Story',
    summary: 'Show the daily limit on the transfer screen',
    description: TYPO_FIX.before,
    parent: 'PAY-100',
    fixVersion: true,
  },
];

export const LINKS: readonly DemoLink[] = [
  ...PAY_102.linkedTests.map((t): DemoLink => ({
    type: 'Tests',
    from: t,
    relation: 'tests',
    to: PAY_102.issueKey,
  })),
  ...PAY_118.linkedTests.map((t): DemoLink => ({
    type: 'Tests',
    from: t,
    relation: 'tests',
    to: PAY_118.issueKey,
  })),
  // ChangeGuard counts PAY-104 as a dependent of PAY-102 when PAY-102 "blocks" it
  // (src/operations/issue-facts.ts), i.e. PAY-104 cannot ship before the limit exists.
  { type: 'Blocks', from: PAY_102.issueKey, relation: 'blocks', to: PAY_102.dependents[0] },
];

// ---- Confluence -------------------------------------------------------------------------

export const CONFLUENCE_SPACE = { key: 'PAY', name: 'Payments' };

export const PAGES: readonly DemoPage[] = [
  {
    title: PAY_102.confluencePages[0], // "Payment limits spec"
    body: [
      '<h2>Transaction limit</h2>',
      '<p>The maximum transaction amount is ₹1,00,000 for every customer.</p>',
      '<h2>Where the limit applies</h2>',
      '<ul><li>Card and UPI payments at checkout</li><li>Transfers to saved payees</li></ul>',
    ].join(''),
    linkTo: PAY_102.issueKey,
    relationship: 'Specification',
  },
  {
    title: 'Limit service design',
    body: [
      '<h2>Limit service</h2>',
      '<p>LimitValidator checks the rounded amount against the configured limit before a payment is sent.</p>',
      '<ac:structured-macro ac:name="code"><ac:parameter ac:name="title">Diagram: limit check</ac:parameter>',
      '<ac:plain-text-body><![CDATA[checkout -> LimitValidator -> Rounding -> payment gateway]]></ac:plain-text-body>',
      '</ac:structured-macro>',
    ].join(''),
    // On the epic, not PAY-102: a second page on PAY-102 would change worked example A's impact set.
    linkTo: 'PAY-100',
    relationship: 'Design document',
  },
];

// ---- Bitbucket --------------------------------------------------------------------------

const limitValidator = (body: string) =>
  [
    'package com.pay.payment;',
    '',
    'import java.math.BigDecimal;',
    '',
    'public class LimitValidator {',
    body,
    '}',
    '',
  ].join('\n');

const rounding = (body: string) =>
  [
    'package com.pay.payment;',
    '',
    'import java.math.BigDecimal;',
    'import java.math.RoundingMode;',
    '',
    'public final class Rounding {',
    body,
    '}',
    '',
  ].join('\n');

export const MAIN_BRANCH = 'main';
const B102 = 'PAY-102-transaction-limit';
const B118 = 'PAY-118-rounding';
const B140 = 'PAY-140-typo';

export const BASE_COMMIT: DemoCommit = {
  branch: MAIN_BRANCH,
  from: MAIN_BRANCH,
  message: 'Payment service skeleton',
  files: {
    'README.md': '# payment-service\n\nDemo repository for ChangeGuard AI.\n',
    'src/payment/LimitValidator.java': limitValidator(
      '  public boolean allows(BigDecimal amount) {\n    return amount.signum() > 0;\n  }',
    ),
    'src/payment/Rounding.java': rounding(
      '  public static BigDecimal amount(BigDecimal value) {\n    return value;\n  }',
    ),
    'web/checkout/limit.ts': "export const limitMessage = (): string => '';\n",
    'test/payment/LimitValidatorTest.java':
      'package com.pay.payment;\n\nclass LimitValidatorTest {\n  // void rejectsAmountsOverTheLimt() {}\n}\n',
  },
};

const PR41_FILES = PAY_102.pr41.files; // LimitValidator.java, web/checkout/limit.ts
// Worked example B's ids and files (plan.test.ts checks they match test/fixtures/pay-118.ts).
const CODE_ROUNDING = 'src/payment/Rounding.java';
const CODE_VALIDATOR = 'src/payment/LimitValidator.java';
export const PAY_118_QA_HEAD = 'd4e5f6';
export const PAY_118_DRIFT = { sha: '7a8b9c', message: 'Refactor limit rounding' } as const;

export const COMMITS_102: readonly DemoCommit[] = [
  {
    branch: B102,
    from: MAIN_BRANCH,
    message: 'PAY-102 Reject payments above the transaction limit',
    files: {
      [PR41_FILES[0]]: limitValidator(
        '  static final BigDecimal MAX = new BigDecimal("100000");\n\n  public boolean allows(BigDecimal amount) {\n    return amount.signum() > 0 && amount.compareTo(MAX) <= 0;\n  }',
      ),
    },
  },
  {
    branch: B102,
    from: MAIN_BRANCH,
    message: 'PAY-102 Show the limit message at checkout',
    standsFor: PAY_102.pr41.headSha,
    files: {
      [PR41_FILES[1]]:
        'export const limitMessage = (limit: string): string =>\n  `This payment is above your limit of ${limit}.`;\n',
    },
  },
];

export const COMMITS_118_BASELINE: readonly DemoCommit[] = [
  {
    branch: B118,
    from: MAIN_BRANCH,
    message: 'PAY-118 Round amounts to two decimals',
    files: {
      [CODE_ROUNDING]: rounding(
        '  public static BigDecimal amount(BigDecimal value) {\n    return value.setScale(2, RoundingMode.HALF_UP);\n  }',
      ),
    },
  },
  {
    branch: B118,
    from: MAIN_BRANCH,
    message: 'PAY-118 Use rounded amounts in the limit check',
    standsFor: PAY_118_QA_HEAD,
    files: {
      [CODE_VALIDATOR]: limitValidator(
        '  public boolean allows(BigDecimal amount) {\n    BigDecimal rounded = Rounding.amount(amount);\n    return rounded.signum() > 0;\n  }',
      ),
    },
  },
];

/** The commit worked example B calls 7a8b9c: both payment files, after QA approved d4e5f6. */
export const COMMIT_118_DRIFT: DemoCommit = {
  branch: B118,
  from: MAIN_BRANCH,
  message: PAY_118_DRIFT.message,
  standsFor: PAY_118_DRIFT.sha,
  files: {
    [CODE_ROUNDING]: rounding(
      '  private static final int SCALE = 2;\n\n  public static BigDecimal amount(BigDecimal value) {\n    return value.setScale(SCALE, RoundingMode.HALF_EVEN);\n  }',
    ),
    [CODE_VALIDATOR]: limitValidator(
      '  public boolean allows(BigDecimal amount) {\n    return Rounding.amount(amount).signum() > 0;\n  }',
    ),
  },
};

export const COMMIT_140: DemoCommit = {
  branch: B140,
  from: MAIN_BRANCH,
  message: 'PAY-140 Fix the typo in a limit test name',
  files: {
    'test/payment/LimitValidatorTest.java':
      'package com.pay.payment;\n\nclass LimitValidatorTest {\n  // void rejectsAmountsOverTheLimit() {}\n}\n',
  },
};

export const PR_41: DemoPr = { number: PAY_102.pr41.id, title: PAY_102.pr41.title, branch: B102 };
export const PR_57: DemoPr = {
  number: 57,
  title: 'PAY-118 Round limit checks to two decimals',
  branch: B118,
};

// ---- The plan ---------------------------------------------------------------------------

/** Seconds to wait so ChangeGuard's triggers and webhooks see events in order. */
export const WAIT = { trigger: 5, webhook: 20 } as const;

function allSteps(): Step[] {
  const s: Step[] = [];
  const add = (step: Step) => s.push(step);
  const wait = (phase: Phase, id: string, seconds: number, reason: string) =>
    add({ id, phase, kind: 'wait', seconds, reason });
  const commit = (phase: Phase, c: DemoCommit) =>
    add({ id: `commit:${c.branch}:${c.message}`, phase, kind: 'bitbucket.commit', commit: c });

  // setup
  add({ id: 'version', phase: 'setup', kind: 'jira.version', name: FIX_VERSION });
  add({
    id: 'link-type:tests',
    phase: 'setup',
    kind: 'jira.linkType',
    name: 'Tests',
    inward: 'is tested by',
    outward: 'tests',
  });
  for (const issue of ISSUES)
    add({ id: `issue:${issue.key}`, phase: 'setup', kind: 'jira.issue', issue });
  for (const link of LINKS)
    add({
      id: `link:${link.from}:${link.relation}:${link.to}`,
      phase: 'setup',
      kind: 'jira.link',
      link,
    });
  add({ id: 'space', phase: 'setup', kind: 'confluence.space', ...CONFLUENCE_SPACE });
  for (const page of PAGES) {
    add({ id: `page:${page.title}`, phase: 'setup', kind: 'confluence.page', page });
    add({
      id: `remote-link:${page.linkTo}:${page.title}`,
      phase: 'setup',
      kind: 'jira.remoteLink',
      issue: page.linkTo,
      pageTitle: page.title,
      relationship: page.relationship,
    });
  }
  commit('setup', BASE_COMMIT);

  // baseline: PAY-102 (worked example A up to QA approval of v2 at PR #41)
  const k102 = PAY_102.issueKey;
  add({
    id: `${k102}:dev-start`,
    phase: 'baseline',
    kind: 'jira.transition',
    issue: k102,
    to: 'In Progress',
  });
  wait('baseline', `${k102}:wait-dev-start`, WAIT.trigger, 'let the status change close v1');
  add({
    id: `${k102}:v2`,
    phase: 'baseline',
    kind: 'jira.edit',
    issue: k102,
    description: PAY_102.descriptionV2,
    note: 'v2',
  });
  for (const c of COMMITS_102) commit('baseline', c);
  add({ id: 'pr:41', phase: 'baseline', kind: 'bitbucket.pr', pr: PR_41 });

  // baseline: PAY-118 (worked example B up to QA approval at PR #57, head "d4e5f6")
  const k118 = PAY_118.issueKey;
  add({
    id: `${k118}:dev-start`,
    phase: 'baseline',
    kind: 'jira.transition',
    issue: k118,
    to: 'In Progress',
  });
  for (const c of COMMITS_118_BASELINE) commit('baseline', c);
  add({ id: 'pr:57', phase: 'baseline', kind: 'bitbucket.pr', pr: PR_57 });
  wait(
    'baseline',
    'wait-webhooks',
    WAIT.webhook,
    'let the Bitbucket webhook deliver the pushes and PRs',
  );

  for (const key of [k102, k118, 'PAY-140']) {
    if (key === 'PAY-140')
      add({
        id: `${key}:dev-start`,
        phase: 'baseline',
        kind: 'jira.transition',
        issue: key,
        to: 'In Progress',
      });
    add({
      id: `${key}:in-qa`,
      phase: 'baseline',
      kind: 'jira.transition',
      issue: key,
      to: 'In QA',
    });
    add({
      id: `${key}:qa-approved`,
      phase: 'baseline',
      kind: 'jira.transition',
      issue: key,
      to: 'QA Approved',
    });
  }
  wait('baseline', 'wait-qa', WAIT.trigger, 'let the QA sign-offs be recorded');

  // drift: PAY-102 v3 in three quick saves, then the reason
  PAY_102_V3_SAVES.forEach((text, i) => {
    add({
      id: `${k102}:v3-save-${i + 1}`,
      phase: 'drift',
      kind: 'jira.edit',
      issue: k102,
      description: text,
      note: `v3, quick save ${i + 1} of ${PAY_102_V3_SAVES.length}`,
    });
    if (i < PAY_102_V3_SAVES.length - 1)
      wait(
        'drift',
        `${k102}:wait-save-${i + 1}`,
        WAIT.trigger,
        'space the quick saves (merged within 10 min)',
      );
  });
  add({
    id: `${k102}:v3-reason`,
    phase: 'drift',
    kind: 'jira.comment',
    issue: k102,
    text: `Reason for the change: ${PAY_102.v3Reason}.`,
  });

  // drift: PAY-118 "7a8b9c" after QA, then merge PR #57
  commit('drift', COMMIT_118_DRIFT);
  wait('drift', 'wait-push', WAIT.webhook, 'let the push reach ChangeGuard before the merge');
  add({
    id: 'merge:57',
    phase: 'drift',
    kind: 'bitbucket.merge',
    number: PR_57.number,
    title: PR_57.title,
  });

  // drift: PAY-140 harmless changes (must stay green)
  add({
    id: 'PAY-140:typo-fix',
    phase: 'drift',
    kind: 'jira.edit',
    issue: 'PAY-140',
    description: TYPO_FIX.after,
    note: 'typo fix only',
  });
  commit('drift', COMMIT_140);
  return s;
}

export interface PlanOptions {
  phases?: readonly Phase[];
  only?: readonly System[];
}

/** The ordered steps for the chosen phases and systems. Pure. */
export function buildPlan(opts: PlanOptions = {}): Step[] {
  const phases = new Set(opts.phases ?? PHASES);
  const only = opts.only ? new Set(opts.only) : undefined;
  const out: Step[] = [];
  let previousKept = false;
  for (const step of allSteps()) {
    const sys = systemOf(step);
    // A wait only matters after a step that runs.
    const keep: boolean =
      phases.has(step.phase) && (sys === undefined ? previousKept : !only || only.has(sys));
    if (keep) out.push(step);
    previousKept = keep;
  }
  return out;
}

/** One line per step for `--dry-run` and the apply log. */
export function describeStep(step: Step): string {
  switch (step.kind) {
    case 'jira.version':
      return `Jira: fix version "${step.name}" (unreleased) in ${PROJECT_KEY}, if missing`;
    case 'jira.linkType':
      return `Jira: issue link type "${step.name}" (${step.outward} / ${step.inward}), if missing`;
    case 'jira.issue': {
      const i = step.issue;
      const extras = [
        i.parent ? `parent ${i.parent}` : '',
        i.fixVersion ? `fix version ${FIX_VERSION}` : '',
        i.acceptanceCriteria ? `${i.acceptanceCriteria.length} AC items` : '',
      ].filter(Boolean);
      return `Jira: ${i.key} ${i.type} "${i.summary}"${extras.length ? ` (${extras.join(', ')})` : ''}; label ${DEMO_LABEL}; advances the key counter with placeholders if needed`;
    }
    case 'jira.link':
      return `Jira: link ${step.link.from} ${step.link.relation} ${step.link.to}`;
    case 'jira.transition':
      return `Jira: move ${step.issue} to "${step.to}"`;
    case 'jira.edit':
      return `Jira: ${step.issue} description (${step.note}) → "${step.description}"`;
    case 'jira.comment':
      return `Jira: comment on ${step.issue}: "${step.text}"`;
    case 'jira.remoteLink':
      return `Jira: ${step.issue} links to Confluence page "${step.pageTitle}" (${step.relationship})`;
    case 'confluence.space':
      return `Confluence: space ${step.key} "${step.name}", if missing`;
    case 'confluence.page':
      return `Confluence: page "${step.page.title}" in space ${CONFLUENCE_SPACE.key}, if missing`;
    case 'bitbucket.commit': {
      const c = step.commit;
      const tag = c.standsFor ? ` [stands for ${c.standsFor}]` : '';
      return `Bitbucket: commit on ${c.branch} "${c.message}"${tag}: ${Object.keys(c.files).join(', ')}`;
    }
    case 'bitbucket.pr':
      return `Bitbucket: PR #${step.pr.number} "${step.pr.title}" from ${step.pr.branch} (earlier numbers used up with declined placeholder PRs)`;
    case 'bitbucket.merge':
      return `Bitbucket: merge PR #${step.number} "${step.title}"`;
    case 'wait':
      return `Wait ${step.seconds}s: ${step.reason}`;
  }
}

// ---- Pure helpers used by the executor ----------------------------------------------------

/** "PAY-102" → 102. */
export function issueNumber(key: string): number {
  const n = Number(key.slice(key.lastIndexOf('-') + 1));
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Not an issue key: ${key}`);
  return n;
}

/**
 * How many placeholders to create (and delete) so the next created number is `target`.
 * `next` is the number the next created item gets. Negative gaps mean the target is gone.
 */
export function placeholdersNeeded(next: number, target: number): number {
  return Math.max(0, target - next);
}

/** Split a count into batches (Jira bulk create takes at most 50 issues). */
export function batches(count: number, size: number): number[] {
  const out: number[] = [];
  for (let left = count; left > 0; left -= size) out.push(Math.min(size, left));
  return out;
}

type AdfNode = {
  type: string;
  content?: AdfNode[];
  text?: string;
  attrs?: Record<string, unknown>;
};
export interface AdfDoc {
  type: 'doc';
  version: 1;
  content: AdfNode[];
}

const paragraph = (text: string): AdfNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});

/** Plain text → Atlassian Document Format: one paragraph per blank-line-separated block. */
export function toAdf(text: string): AdfDoc {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return { type: 'doc', version: 1, content: blocks.map(paragraph) };
}

/** List items → ADF ordered list (one AC item per list item). */
export function toAdfList(items: readonly string[]): AdfDoc {
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'orderedList',
        attrs: { order: 1 },
        content: items.map((t) => ({ type: 'listItem', content: [paragraph(t)] })),
      },
    ],
  };
}

/** The relation an issue-link entry shows from the side of the issue it was read on. */
export function relationFromSide(entry: {
  type?: { inward?: string; outward?: string };
  inwardIssue?: { key: string };
  outwardIssue?: { key: string };
}): { key: string; relation: string } | undefined {
  if (entry.outwardIssue)
    return { key: entry.outwardIssue.key, relation: entry.type?.outward ?? '' };
  if (entry.inwardIssue) return { key: entry.inwardIssue.key, relation: entry.type?.inward ?? '' };
  return undefined;
}
