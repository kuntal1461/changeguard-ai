/**
 * "Use demo data" (FR-5, FR-35, T-1602): after a project admin confirms, build the PAY demo in
 * the current project, as that user (asUser), with the issue types and link types the site
 * already has:
 *   - worked example A: the transaction limit story with acceptance criteria and 3 linked tests;
 *     v1 → development starts → v2 (₹1,00,000) → QA signs off → v3 (₹50,000, premium exempt)
 *     with its reason, so the QA sign-off is stale;
 *   - the confirmation email story that still says ₹1,00,000 (found by the echo search);
 *   - worked example B: the rounding story with 2 linked tests, the code QA tested (a simulated
 *     push through recordCodeDelivery) and a QA sign-off. "Simulate a push" then makes it stale.
 * Sign-offs are recorded the way the panel's "Sign off" button does (signOffVersion), so no custom
 * workflow statuses are needed. Each step is remembered in `demo:{projectKey}` before the next
 * one runs: a second run creates nothing, and a run stopped by the time budget carries on.
 */
import type {
  JiraDemoPort,
  DemoText,
  IssueTypeInfo,
  LinkTypeInfo,
} from '../adapters/jira/demo-issues';
import type { DemoChoices, DemoIssueRole, DemoState } from '../adapters/storage/demo-state';
import type { AccountId } from '../core/types';
import {
  DEMO_ISSUE_LABEL,
  ECHO_STORY,
  LIMIT_STORY,
  ROUNDING_STORY,
  type DemoTest,
} from '../shared/config/demo-content';
import { recordCodeDelivery } from './record-code-event';
import { recordRequirementChange } from './record-requirement-change';
import { saveChangeReason } from './save-change-reason';
import { restoreSignOff, signOffVersion } from './sign-off-version';
import { DEMO_READY_STEP, demoPush, type SimulatePushDeps } from './simulate-push';
import { acFieldFor, ensureSetup } from './setup';

export interface DemoDeps extends SimulatePushDeps {
  /** Must act as the viewing user (asUser). */
  demo: JiraDemoPort;
  /** Milliseconds, for the time budget only. */
  clockMs(): number;
}

/** Stop starting new steps after this long, so the resolver answers within its time limit. */
export const DEMO_TIME_BUDGET_MS = 10_000;
/**
 * A run is considered gone (crashed or timed out) after this long: a run killed by the resolver
 * time limit leaves its lock, and the next click works again after at most this long. While it
 * holds, the issue trigger skips the demo issues (see demo-guard.ts).
 */
export const RUN_LOCK_MS = 30_000;

export interface DemoSummary {
  done: number;
  total: number;
  /** Issue keys created so far. */
  limitKey?: string;
  emailKey?: string;
  roundingKey?: string;
  testsRecognised?: boolean;
  complete: boolean;
  pushes: number;
}

export type UseDemoResult =
  | ({ ok: true; status: 'done' | 'already' | 'partial' } & DemoSummary)
  | { ok: false; reason: 'forbidden' | 'not-confirmed' | 'busy' };

export interface DemoInput {
  projectKey: string;
  /** The signed-in user (resolver context), never from the payload. */
  accountId: AccountId;
  /** True only after the user confirmed in the dialog. */
  confirmed: unknown;
}

const TEST = /test/i;

/**
 * The issue types and link type to use. Pure. Stories: "Story", else "Task", else any standard
 * type. Tests: a type named like "Test", else the story type. Link: a link type whose both
 * directions name "test" (so ChangeGuard reads it as a test link from either side), else one
 * with "test" in its name or a direction, else "Relates".
 */
export function chooseTypes(
  types: readonly IssueTypeInfo[],
  links: readonly LinkTypeInfo[],
): DemoChoices {
  const standard = types.filter((t) => !t.subtask && (t.level === undefined || t.level === 0));
  const named = (n: string) => standard.find((t) => t.name.toLowerCase() === n)?.name;
  const storyType = named('story') ?? named('task') ?? standard[0]?.name ?? 'Task';
  const testTypeFound = standard.find((t) => TEST.test(t.name))?.name;
  const both = links.find((l) => TEST.test(l.inward) && TEST.test(l.outward));
  const some = links.find((l) => TEST.test(l.name) || TEST.test(l.inward) || TEST.test(l.outward));
  const relates = links.find((l) => l.name.toLowerCase() === 'relates');
  const link = both ?? some ?? relates ?? links[0];
  return {
    storyType,
    testType: testTypeFound ?? storyType,
    linkType: link?.name ?? 'Relates',
    testsRecognised: Boolean(testTypeFound || both),
  };
}

interface Run {
  deps: DemoDeps;
  input: DemoInput;
  state: DemoState;
}

type Step = { id: string; run: (r: Run) => Promise<void> };

const issueOf = (r: Run, role: DemoIssueRole) => {
  const issue = r.state.issues[role];
  if (!issue) throw new Error(`Demo step needs the ${role} issue first.`);
  return issue;
};

const choices = (r: Run) => {
  if (!r.state.choices) throw new Error('Demo step needs the issue types first.');
  return r.state.choices;
};

/** The limit story's description for a version; carries the AC when the AC field refused them. */
const limitText = (r: Run, text: string): DemoText => ({
  paragraphs: r.state.acInDescription ? [text, 'Acceptance criteria:'] : [text],
  ...(r.state.acInDescription ? { bullets: [...LIMIT_STORY.acceptanceCriteria] } : {}),
});

const create =
  (role: DemoIssueRole, kind: 'story' | 'test', summary: string, text: DemoText): Step['run'] =>
  async (r) => {
    // Created on an earlier run that stopped before the step was marked done: never twice.
    if (r.state.issues[role]) return;
    const c = choices(r);
    // A run killed between the create and the save below: find that issue instead.
    r.state.issues[role] =
      (await r.deps.demo.findIssue(r.input.projectKey, DEMO_ISSUE_LABEL, summary)) ??
      (await r.deps.demo.createIssue({
        projectKey: r.input.projectKey,
        issueType: kind === 'story' ? c.storyType : c.testType,
        summary,
        description: text,
        labels: [DEMO_ISSUE_LABEL],
      }));
    await r.deps.demoState.save(r.input.projectKey, r.state);
  };

const testSteps = (prefix: 'limit' | 'rounding', tests: readonly DemoTest[]): Step[] =>
  tests.flatMap((t, i): Step[] => {
    const role = `${prefix}-test-${i + 1}` as DemoIssueRole;
    return [
      {
        id: `issue:${role}`,
        run: create(role, 'test', t.summary, { paragraphs: [t.description] }),
      },
      {
        id: `link:${role}`,
        run: async (r) =>
          r.deps.demo.link(choices(r).linkType, issueOf(r, role).key, issueOf(r, prefix).key),
      },
    ];
  });

const record =
  (role: DemoIssueRole): Step['run'] =>
  async (r) => {
    await recordRequirementChange(r.deps, { issueId: issueOf(r, role).id });
  };

const signOff =
  (role: DemoIssueRole, kind: 'qa' | 'dev-start'): Step['run'] =>
  async (r) => {
    const { record } = await signOffVersion(r.deps, {
      issueId: issueOf(r, role).id,
      accountId: r.input.accountId,
      role: kind,
    });
    const given = [...record.evidence]
      .reverse()
      .find((e) => e.kind === kind && e.by === r.input.accountId && e.state !== 'superseded');
    if (given)
      r.state.signOffs = [
        ...(r.state.signOffs ?? []).filter((s) => !(s.role === role && s.kind === kind)),
        { role, kind, version: given.version, at: given.at },
      ];
  };

/** Store the limit story's change reason on `version` (saving the same reason changes nothing). */
const saveLimitReason = async (r: Run, version: number) => {
  await saveChangeReason(r.deps, {
    issueId: issueOf(r, 'limit').id,
    accountId: r.input.accountId,
    version,
    reason: LIMIT_STORY.reason,
  });
  r.state.reasonVersion = version;
};

/**
 * The last step: reload each demo record and put back what a concurrent save may have lost
 * (sign-offs and the change reason). Every call here is idempotent.
 */
const verify: Step['run'] = async (r) => {
  for (const role of ['limit', 'rounding'] as const)
    await recordRequirementChange(r.deps, { issueId: issueOf(r, role).id });
  for (const s of r.state.signOffs ?? []) {
    const outcome = await restoreSignOff(r.deps, {
      issueId: issueOf(r, s.role).id,
      accountId: r.input.accountId,
      role: s.kind,
      version: s.version,
      at: s.at,
    });
    if (outcome !== 'present')
      r.deps.log?.(`ChangeGuard demo: ${s.kind} sign-off on the ${s.role} story ${outcome}`);
  }
  const stored = await r.deps.records.load(r.input.projectKey, issueOf(r, 'limit').id);
  const version =
    stored?.versions.find((v) => v.v === r.state.reasonVersion)?.v ?? stored?.versions.at(-1)?.v;
  if (version !== undefined) await saveLimitReason(r, version);
};

const editLimit =
  (text: string): Step['run'] =>
  async (r) => {
    await r.deps.demo.setDescription(issueOf(r, 'limit').key, limitText(r, text));
  };

/** Every step, in order. Ids are stable: they are stored in `demo:{projectKey}`. */
export const DEMO_STEPS: readonly Step[] = [
  {
    id: 'types',
    run: async (r) => {
      r.state.choices = chooseTypes(
        await r.deps.demo.issueTypes(r.input.projectKey),
        await r.deps.demo.linkTypes(),
      );
    },
  },
  {
    id: 'issue:limit',
    run: async (r) => {
      await create('limit', 'story', LIMIT_STORY.summary, { paragraphs: [LIMIT_STORY.v1] })(r);
      const global = await ensureSetup(r.deps);
      const field = acFieldFor(global, await r.deps.config.getProject(r.input.projectKey));
      const ac = { paragraphs: [], bullets: [...LIMIT_STORY.acceptanceCriteria] };
      try {
        if (!field) throw new Error('no acceptance criteria field');
        await r.deps.demo.setRichField(issueOf(r, 'limit').key, field, ac);
      } catch (err) {
        r.deps.log?.(
          `ChangeGuard demo: acceptance criteria go in the description (${String(err)})`,
        );
        r.state.acInDescription = true;
        await r.deps.demo.setDescription(issueOf(r, 'limit').key, limitText(r, LIMIT_STORY.v1));
      }
    },
  },
  ...testSteps('limit', LIMIT_STORY.tests),
  {
    id: 'issue:email',
    run: create('email', 'story', ECHO_STORY.summary, { paragraphs: [ECHO_STORY.description] }),
  },
  {
    id: 'issue:rounding',
    run: create('rounding', 'story', ROUNDING_STORY.summary, { paragraphs: [ROUNDING_STORY.v1] }),
  },
  ...testSteps('rounding', ROUNDING_STORY.tests),
  // Worked example A: v1, development starts, v2, QA signs off, v3 with its reason.
  { id: 'record:limit-v1', run: record('limit') },
  { id: 'signoff:limit-dev', run: signOff('limit', 'dev-start') },
  { id: 'edit:limit-v2', run: editLimit(LIMIT_STORY.v2) },
  { id: 'record:limit-v2', run: record('limit') },
  { id: 'signoff:limit-qa', run: signOff('limit', 'qa') },
  { id: 'edit:limit-v3', run: editLimit(LIMIT_STORY.v3) },
  { id: 'record:limit-v3', run: record('limit') },
  {
    id: 'reason:limit-v3',
    run: async (r) => {
      const stored = await r.deps.records.load(r.input.projectKey, issueOf(r, 'limit').id);
      const latest = stored?.versions[stored.versions.length - 1];
      if (!latest) throw new Error('The limit story has no recorded version.');
      await saveLimitReason(r, latest.v);
    },
  },
  // Worked example B: the code QA tested, then the QA sign-off. "Simulate a push" does the rest.
  { id: 'record:rounding-v1', run: record('rounding') },
  {
    id: 'push:rounding-approved',
    run: async (r) => {
      const story = issueOf(r, 'rounding');
      await recordCodeDelivery(
        r.deps,
        demoPush(r.input.projectKey, story.key, 0, ROUNDING_STORY.approvedCommits, r.deps.now()),
      );
    },
  },
  { id: DEMO_READY_STEP, run: signOff('rounding', 'qa') },
  // Repair anything a concurrent save (e.g. the issue trigger) lost.
  { id: 'verify', run: verify },
];

export function demoSummary(state: DemoState | undefined): DemoSummary {
  const done = state?.done.length ?? 0;
  return {
    done,
    total: DEMO_STEPS.length,
    ...(state?.issues.limit ? { limitKey: state.issues.limit.key } : {}),
    ...(state?.issues.email ? { emailKey: state.issues.email.key } : {}),
    ...(state?.issues.rounding ? { roundingKey: state.issues.rounding.key } : {}),
    ...(state?.choices ? { testsRecognised: state.choices.testsRecognised } : {}),
    complete: Boolean(state?.completedAt),
    pushes: state?.pushes ?? 0,
  };
}

/** What the project page shows before anything is clicked: admin or not, and the progress. */
export async function getDemoStatus(
  deps: Pick<DemoDeps, 'permissions' | 'demoState'>,
  projectKey: string,
): Promise<{ admin: boolean } & DemoSummary> {
  const admin = await deps.permissions.canAdministerProject(projectKey);
  return { admin, ...demoSummary(await deps.demoState.load(projectKey)) };
}

export async function useDemoData(deps: DemoDeps, input: DemoInput): Promise<UseDemoResult> {
  if (input.confirmed !== true) return { ok: false, reason: 'not-confirmed' };
  if (!(await deps.permissions.canAdministerProject(input.projectKey)))
    return { ok: false, reason: 'forbidden' };

  const saved = await deps.demoState.load(input.projectKey);
  if (saved?.completedAt) return { ok: true, status: 'already', ...demoSummary(saved) };
  const now = deps.now();
  if (saved?.runningUntil && Date.parse(saved.runningUntil) > Date.parse(now))
    return { ok: false, reason: 'busy' };

  const started = deps.clockMs();
  const state: DemoState = {
    ...(saved ?? { by: input.accountId, startedAt: now, done: [], issues: {}, pushes: 0 }),
    runningUntil: new Date(Date.parse(now) + RUN_LOCK_MS).toISOString(),
  };
  await deps.demoState.save(input.projectKey, state);
  const r: Run = { deps, input, state };

  try {
    for (const step of DEMO_STEPS) {
      if (state.done.includes(step.id)) continue;
      if (deps.clockMs() - started > DEMO_TIME_BUDGET_MS) break;
      await step.run(r);
      state.done = [...state.done, step.id];
      await deps.demoState.save(input.projectKey, state);
    }
  } finally {
    delete state.runningUntil;
    if (DEMO_STEPS.every((s) => state.done.includes(s.id))) state.completedAt = deps.now();
    await deps.demoState.save(input.projectKey, state);
  }
  deps.log?.(
    `ChangeGuard demo ${input.projectKey}: ${state.done.length}/${DEMO_STEPS.length} steps`,
  );
  return {
    ok: true,
    status: state.completedAt ? 'done' : 'partial',
    ...demoSummary(state),
  };
}
