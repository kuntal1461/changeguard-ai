/**
 * ALL user-facing text lives here (FR-48: plain language).
 * Never use the words "hash", "baseline" or "evidence" in UI text.
 * Say "the version QA approved", "the code QA tested", "changed after sign-off".
 */
/** "a", "a and b", "a, b and c". */
export const joinList = (items: readonly string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** Up to `max` items, then "and N more". */
const someOf = (items: readonly string[], max = 3): string =>
  items.length <= max
    ? joinList(items)
    : `${items.slice(0, max).join(', ')} and ${items.length - max} more`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const copy = {
  appName: 'ChangeGuard',
  panel: {
    loading: 'Checking this issue…',
    unavailable: 'ChangeGuard could not check this issue right now. Try reopening it.',
    /** "first seen" only while the story is still its first, unmerged save; otherwise the last save time. */
    versionLine: (v: number, at: string, saves: number) =>
      v === 1 && saves <= 1
        ? `Story v1, first seen ${at}`
        : `Story v${v}, last changed ${at}${saves > 1 ? ` · ${saves} quick saves merged` : ''}`,
    riskLine: (score: number, band: string) => `Risk ${score} (${band})`,
    ruleLine: (reason: string, points: number) => `${reason} (+${points})`,
  },
  /** Headline under the timeline (T-0802, design.md "three headline states"). */
  headline: {
    currentTitle: 'Sign-offs current',
    /** "QA · v2 · PR #41 at a1b2c3" */
    signOffLine: (role: string, version: number, codeRef: string | null) =>
      `${role} · v${version}${codeRef ? ` · ${codeRef}` : ''}`,
    prAt: (pr: number, sha: string) => `PR #${pr} at ${sha}`,
    codeAt: (sha: string) => `code ${sha}`,
    staleTitle: (roles: readonly string[]) =>
      roles.length === 1
        ? `${roles[0]} sign-off is stale`
        : `${joinList(roles)} sign-offs are stale`,
    checkTitle: (roles: readonly string[]) =>
      `${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'} may be out of date`,
    requirementCause: (role: string, from: number, to: number, reason?: string) =>
      `${role} approved v${from}; the story changed since: v${from} → v${to}.${reason ? ` Reason given: ${reason}.` : ''}`,
    codeCause: (role: string, commits: readonly string[], files: readonly string[]) =>
      `${role} sign-off came before new code: ${plural(commits.length, 'commit')} after sign-off (${someOf(commits)})${files.length ? `, touching ${someOf(files)}` : ''}.`,
    designCause: (role: string) => `${role} approved an earlier design; the design changed since.`,
    checkCause: (role: string, version: number) =>
      `${role} approved v${version}; a parent item changed since. Check whether it still applies.`,
    notApprovedTitle: 'Not yet approved',
    notApprovedBody:
      'No sign-offs yet. ChangeGuard records them when the issue moves to an approval status.',
    hiddenItems: (n: number) =>
      `${plural(n, 'linked item')} not shown because you do not have access.`,
  },
  tabs: {
    whatChanged: 'What changed',
    code: 'Code',
    impact: 'Impact',
    echoes: 'Echoes',
    risk: 'Risk',
    history: 'History',
    versionRange: (from: number, to: number) => `Changes from v${from} to v${to}`,
    noChanges: 'The story has not changed since it was first seen.',
    noCode: 'No commits or pull requests linked to this issue yet.',
    noImpact: 'Nothing else needs a look right now.',
    noEchoes: 'No other issue or page still mentions a removed value.',
    noRisk: 'No risk: every sign-off matches the current story and code.',
    noHistory: 'Nothing recorded yet.',
    before: 'Before',
    after: 'After',
    minor: 'minor',
    highRisk: 'high-risk path',
    impactLine: (action: string, name: string) => `${action}: ${name}`,
    echoLine: (name: string, value: string) => `${name} still mentions ${value}`,
  },
  field: {
    summary: 'Summary',
    description: 'Description',
    acceptanceCriteria: 'Acceptance criteria',
    components: 'Components',
    fixVersions: 'Fix versions',
    priority: 'Priority',
    labels: 'Labels',
  } as Record<string, string>,
  codeEvent: {
    push: (message?: string) => (message ? `push: ${message}` : 'push'),
    'pr-opened': (pr?: number) => `opened PR #${pr ?? '?'}`,
    'pr-updated': (pr?: number) => `updated PR #${pr ?? '?'}`,
    'pr-merged': (pr?: number) => `merged PR #${pr ?? '?'}`,
  },
  timeline: {
    storyLane: 'Story',
    signOffLane: 'Sign-offs',
    codeLane: 'Code',
    allCurrent: 'All sign-offs match the current story and code.',
    staleMarker: 'stale',
    minorChange: 'minor',
    changedAfterSignOff: 'changed after sign-off',
  },
} as const;
