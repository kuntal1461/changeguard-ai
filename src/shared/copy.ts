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
      'No sign-offs yet. Click "Sign off this version" below, or move the issue to an approval status such as QA Approved.',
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
    /** Lists collapse after 5 items (T-0804). */
    showMore: (n: number) => `Show ${n} more`,
    showLess: 'Show less',
    compareFrom: 'From',
    compareTo: 'To',
    versionOption: (v: number, label?: string) => `v${v}${label ? ` (${label})` : ''}`,
    approvedTag: (roles: readonly string[]) => `${joinList(roles)} approved`,
    currentTag: 'current',
    pickTwoVersions: 'Pick an earlier and a later version to compare.',
    sameText: 'These two versions have the same tracked text.',
    onlyOneVersion: 'Only one version so far; changes show here after the story is edited.',
    numbersChanged: (numbers: readonly string[]) => `Numbers changed: ${joinList(numbers)}`,
    linkedPrs: 'Linked pull requests',
    activity: 'Commits and pull request events',
    prLine: (id: number, title: string, state: string) =>
      `PR #${id} ${title} (${state.toLowerCase()})`,
    by: (who: string) => `by ${who}`,
    material: 'material',
    filesUnknown: 'files not known (counts as material)',
    impactKind: {
      test: 'Tests',
      subtask: 'Sub-tasks',
      child: 'Child issues',
      dependent: 'Dependent issues',
      page: 'Confluence pages',
      file: 'Code files',
      design: 'Designs',
    } as Record<string, string>,
    reasonEntry: (v: number, reason: string) => `Reason for v${v}: ${reason}`,
  },
  /** "Sign off this version" and "Re-approve current state" (T-0503, FR-7). */
  signOff: {
    button: 'Sign off this version',
    reapprove: 'Re-approve current state',
    roleLabel: 'Sign off as',
    hint: 'Signs off the current story and its code as you.',
    recorded: (role: string, v: number) => `${role} sign-off recorded on v${v}.`,
    already: 'You already signed off this version and code in that role.',
    failed: 'The sign-off was not saved. Try again.',
  },
  /** Editor and committer nudges (T-0805, FR-18). */
  nudge: {
    editor: (roles: readonly string[], version: number) =>
      `Your edit invalidated ${joinList(roles.map((r) => `${r}'s`))} sign-off${roles.length === 1 ? '' : 's'} on v${version}. Notify ${joinList(roles)}?`,
    committer: (sha: string, roles: readonly string[]) =>
      `Your commit ${sha} landed after ${joinList(roles)} approved. Ask ${joinList(roles)} to retest?`,
    reasonLabel: 'Why did this change?',
    reasonPlaceholder: 'For example: Compliance asked for a lower cap',
    saveReason: 'Save reason',
    reasonSaved: 'Reason saved. It shows in History and in the note to approvers.',
    reasonFailed: 'The reason was not saved. Try again.',
    notify: (roles: readonly string[]) => `Notify ${joinList(roles)}`,
    retest: (roles: readonly string[]) => `Ask ${joinList(roles)} to retest`,
    confirmTitle: 'Add a comment to this issue?',
    confirmBody: (roles: readonly string[]) =>
      `ChangeGuard will add a comment as you that mentions ${joinList(roles)} and says what changed.`,
    confirm: 'Add comment',
    cancel: 'Cancel',
    notified: 'Comment added.',
    alreadyNotified: 'Approvers were already notified about this version and code.',
    nothingToNotify: 'No sign-off is out of date now, so there is no one to notify.',
    notifyFailed: 'The comment was not added. Try again.',
  },
  /** The Jira comment written by "Notify QA" (only after the user confirms). */
  notifyComment: {
    intro: 'ChangeGuard: a sign-off on this issue is out of date.',
    requirement: (role: string, from: number, to: number, reason?: string) =>
      ` ${role} approved v${from}; the story is now v${to}.${reason ? ` Reason given: ${reason}.` : ''}`,
    code: (role: string, commits: readonly string[]) =>
      ` ${role} signed off before new code landed${commits.length ? ` (${someOf(commits)})` : ''}.`,
    design: (role: string) => ` ${role} approved an earlier design; the design changed since.`,
    closing:
      'Please review the changes in the ChangeGuard panel, then re-approve or mark the change as not material.',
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
  /** Issue sidebar glance (T-0902, FR-46): a worded lozenge plus one line of cause. */
  glance: {
    loading: 'Checking…',
    unavailable: 'ChangeGuard could not check this issue right now.',
    lozenge: {
      stale: 'Stale',
      check: 'Check',
      current: 'Current',
      'not-approved': 'Not approved',
    },
    requirementCause: (role: string, from: number, to: number) =>
      `${role} approved v${from}; the story is now v${to}.`,
    codeCause: (role: string, commits: readonly string[]) =>
      commits.length
        ? `${role} approved before ${plural(commits.length, 'new commit')} (${someOf(commits, 2)}).`
        : `${role} approved before new code landed.`,
    designCause: (role: string) => `${role} approved an earlier design.`,
    checkCause: (role: string, version: number) =>
      `${role} approved v${version}; a parent item changed since. Check it still applies.`,
    current: (roles: readonly string[]) =>
      `${joinList(roles)} sign-off${roles.length === 1 ? ' matches' : 's match'} the current story and code.`,
    notApproved: 'No sign-offs yet.',
    notChecked: 'Not checked yet. Open the ChangeGuard panel to check it.',
    more: (n: number) => `+${n} more in the ChangeGuard panel.`,
    risk: (score: number, band: string) => `Risk ${score} (${band})`,
  },
  /** Project settings page (T-1103, FR-28). Project admins only. */
  settings: {
    title: 'ChangeGuard settings',
    loading: 'Loading settings…',
    unavailable: 'ChangeGuard could not load the settings right now. Try again.',
    forbidden: 'Only project admins can change ChangeGuard settings.',
    saved: 'Settings saved.',
    saveFailed: 'Settings not saved. Fix the fields marked below.',
    save: 'Save settings',
    signOffs: {
      heading: 'Sign-off statuses',
      help: 'Moving an issue to one of these statuses records a sign-off for that role. Separate status names with commas.',
      role: (role: string) => `${role} sign-off statuses`,
    },
    acField: {
      heading: 'Acceptance criteria field',
      help: 'The field that holds the acceptance criteria. Leave it on automatic to use the field found by name.',
      automatic: (name: string | null) => (name ? `Automatic (${name})` : 'Automatic (none found)'),
    },
    weights: {
      heading: 'Rule weights',
      help: 'How much each rule counts towards the risk score: 1 is normal, 0 turns the rule off, 2 doubles it.',
      rule: (id: string, summary: string) => `${id}: ${summary}`,
    },
    paths: {
      heading: 'Code paths',
      minor: 'Minor paths',
      minorHelp:
        'Changes that touch only these paths (tests, docs, CI) never make a sign-off stale. One pattern per line, e.g. **/test/**.',
      highRisk: 'High-risk paths',
      highRiskHelp:
        'Changes after sign-off that touch these paths raise the risk score. One pattern per line, e.g. src/payment/**.',
    },
    gate: {
      heading: 'Release gate',
      enabled: 'Block moving an issue on while High or Critical sign-offs are stale',
      targetStatus: 'Status the gate protects',
      allowOverride: 'Let project admins override the gate with a reason',
    },
    errors: {
      'status-map':
        'Each status can count for one role only, and names must be under 100 characters.',
      'ac-field': 'Choose a custom field, or leave it on automatic.',
      'rule-weight': 'Each weight must be a number from 0 to 2.',
      'minor-paths': 'Use up to 50 patterns of at most 200 characters each.',
      'high-risk-paths': 'Use up to 50 patterns of at most 200 characters each.',
      'target-status': 'Enter the status name the gate protects (under 100 characters).',
    } as Record<string, string>,
  },
  /** Reasons and notes in Rovo / MCP answers (T-1401). The agent quotes them. */
  agent: {
    retest: {
      coversChanged: (criteria: readonly string[], version: number) =>
        `Covers ${joinList(criteria)}, which changed by v${version}.`,
      requirementChanged: (roles: readonly string[], from: number, to: number) =>
        `Linked test; the story changed from v${from} to v${to} after ${joinList(roles)} approved.`,
      codeChanged: (commits: readonly string[]) =>
        `Linked test; new code landed after sign-off (${someOf(commits)}).`,
      linked: 'Linked test of this story.',
      notNeeded: (criteria: readonly string[]) =>
        `Covers only ${joinList(criteria)}, which did not change.`,
      subtask: 'Sub-task: check it still matches the story.',
      child: 'Child issue: check it still matches the story.',
      dependent: 'Depends on this story: check it still works with the change.',
      page: 'Linked page: update it to match the story.',
      file: (pr?: number) =>
        pr === undefined
          ? 'Linked code: review it against the current story.'
          : `Changed in PR #${pr}: review it against the current story.`,
      design: 'Linked design: check it still matches the story.',
    },
    draft: {
      instructions:
        'Write one Given/When/Then test case for each changed criterion, using the new wording. Name the criterion id and the linked test it updates. Do not create anything until the user asks.',
      nothingChanged: 'No acceptance criterion or description changed since the last sign-off.',
    },
    remediation: {
      confirmFirst:
        'Nothing was created. Show the user the tasks listed in wouldCreate and ask them to confirm, then call this action again with confirmed set to true.',
      nothingStale: 'No sign-off on this issue is stale, so no retest tasks are needed.',
      noTests: 'No linked tests to retest. Approvers can still be asked to re-approve.',
    },
    errors: {
      issueKey: 'Give a Jira issue key such as PAY-102.',
      projectKey: 'Give a Jira project key such as PAY.',
      band: 'Band must be Low, Medium, High or Critical.',
      driftType: 'Drift type must be requirement, code or design.',
      fixVersion: 'The fix version name must be under 100 characters.',
      notFound: (key: string) =>
        `ChangeGuard could not read ${key}. Check the key and that you can open it.`,
      failed: 'ChangeGuard could not finish this request. Try again.',
      noUser: 'ChangeGuard needs a signed-in user for this action.',
    },
  },
  /** Retest tasks created by "Create retest tasks" (FR-19). Written to Jira as the user. */
  remediationTask: {
    summary: (testKey: string, storyKey: string, version: number) =>
      `Retest ${testKey} for ${storyKey} v${version}`,
    body: (testKey: string, storyKey: string, reason: string) =>
      `ChangeGuard: ${storyKey} changed after sign-off. Retest ${testKey}. ${reason}`,
    closing: 'When the retest passes, re-approve the story in the ChangeGuard panel.',
    audit: (keys: readonly string[], version: number) =>
      `Created retest tasks ${joinList(keys)} for v${version}`,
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
