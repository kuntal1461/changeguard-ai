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

/** "changeguard-audit-2.4.csv": version names may hold any character, so keep a safe subset. */
export const csvFileName = (version: string): string =>
  `changeguard-audit-${version.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'version'}.csv`;

/** "changeguard-signoffs-2.4.csv". */
export const packFileName = (version: string): string =>
  csvFileName(version).replace(/^changeguard-audit-/, 'changeguard-signoffs-');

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
    checkDesignCause: (role: string, version: number) =>
      `${role} approved v${version}; a linked design changed since. Check whether it still applies.`,
    notApprovedTitle: 'Not yet approved',
    notApprovedBody:
      'No sign-offs yet. Click "Sign off this version" below to record one. Moving the issue to an approval status chosen in the ChangeGuard project settings also counts.',
    hiddenItems: (n: number) =>
      `${plural(n, 'linked item')} not shown because you do not have access.`,
  },
  /** Owning teams from Teamwork Graph (T-1501). Shown only when the graph named a team. */
  teams: {
    title: 'Teams to tell',
    /** "Notify the Checkout team: PAY-102, CHK-7" */
    line: (team: string, items: readonly string[]) => `Notify the ${team} team: ${someOf(items)}`,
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
    hiddenTestRisk: 'Linked tests need a check. Some test details are restricted.',
    hiddenEchoRisk: 'Removed values appear elsewhere. Some matching items are restricted.',
    hiddenDesignRisk: 'A linked design changed. Some design details are restricted.',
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
      area: 'Likely code areas',
      design: 'Designs',
    } as Record<string, string>,
    /** Under "Likely code areas" in the Impact tab (T-1303). */
    likelyAreasNote:
      'No code is linked to this issue yet. These areas usually change with its components: worth a check.',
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
    /** Severity policy comment (T-0903), written by ChangeGuard when an issue is High or Critical. */
    autoIntro: (band: string) =>
      `ChangeGuard: a sign-off on this issue is out of date and the risk is ${band}.`,
  },
  /** Panel actions after a sign-off went stale (T-1001 to T-1003, FR-23). */
  actions: {
    heading: 'Next steps',
    cancel: 'Cancel',
    failed: 'That did not work. Try again.',
  },
  /** "Create retest tasks" (T-1001). Each task links to the story and the test. */
  remediation: {
    button: (n: number) => `Create retest tasks (${n})`,
    confirmTitle: 'Create retest tasks?',
    confirmBody: (tests: readonly string[]) =>
      `ChangeGuard will create ${plural(tests.length, 'Task')} as you, one for each affected test (${someOf(tests)}), with "relates to" links to this story and the test.`,
    confirm: 'Create tasks',
    created: (tasks: readonly string[]) => `Created ${someOf(tasks)}.`,
    partly: (tasks: readonly string[], failed: readonly string[], unlinked: readonly string[]) =>
      [
        `Retest tasks: ${someOf(tasks)}.`,
        ...(failed.length ? [`Could not create a task for ${someOf(failed)}.`] : []),
        ...(unlinked.length ? [`Could not finish linking ${someOf(unlinked)}.`] : []),
        'Try again to finish the remaining tasks and links.',
      ].join(' '),
    already: (tasks: readonly string[]) =>
      `Retest tasks already exist for this version and code: ${someOf(tasks)}.`,
    none: 'No linked tests need a retest right now.',
    failed:
      'The retest tasks were not created. Check that this project has the Task issue type and try again.',
    taskSummary: (test: string, story: string, v: number) => `Retest ${test} for ${story} v${v}`,
    taskWhy: (story: string, v: number, causes: readonly string[], roles: readonly string[]) => {
      const what = causes.map((c) =>
        c === 'code'
          ? 'new code landed'
          : c === 'design'
            ? 'the design changed'
            : 'the story changed',
      );
      const who = roles.length
        ? ` The ${joinList(roles)} sign-off${roles.length === 1 ? ' is' : 's are'} out of date.`
        : '';
      return `${story} is now v${v}. Since sign-off, ${what.length ? joinList(what) : 'something changed'}.${who}`;
    },
    taskTest: (test: string, title: string | undefined, covers: readonly string[]) =>
      `Retest ${test}${title ? ` (${title})` : ''}${covers.length ? `, which covers ${joinList(covers)}` : ''}.`,
    taskNext: 'When the retest passes, re-approve the story in the ChangeGuard panel.',
    audit: (tasks: readonly string[], tests: readonly string[], v: number) =>
      `Created retest tasks ${tasks.join(', ')} for v${v} (${tests.join(', ')})`,
  },
  /** "Request re-approval" (T-1002): the same comment as "Notify QA". */
  reapproval: {
    button: 'Request re-approval',
  },
  /** "Mark as not material" and the undos (T-1003). */
  decisions: {
    dismissButton: 'Mark as not material',
    dismissTitle: 'Mark this change as not material?',
    dismissBody: (roles: readonly string[]) =>
      `The ${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'} will count as current again. Your reason is saved in History.`,
    reasonLabel: 'Why does this change not matter?',
    reasonPlaceholder: 'For example: Only the wording changed; the limit is the same',
    dismissConfirm: 'Mark as not material',
    dismissed: (roles: readonly string[]) =>
      `Marked as not material. The ${joinList(roles)} sign-off${roles.length === 1 ? ' is' : 's are'} current again.`,
    nothingToDismiss: 'No sign-off is out of date now.',
    dismissFailed: 'The decision was not saved. A reason is required; try again.',
    undoDismiss: 'Undo "not material"',
    undoDismissDone: 'Undone. The sign-off is out of date again.',
    undoReapprove: 'Undo re-approval',
    undoReapproveDone: 'Re-approval undone. The earlier sign-off is out of date again.',
    nothingToUndo: 'There is nothing of yours to undo here.',
    undoFailed: 'The undo was not saved. Try again.',
    dismissAudit: (roles: readonly string[], v: number, reason: string) =>
      `${joinList(roles)} change on v${v} marked as not material: ${reason}`,
    undoDismissAudit: (roles: readonly string[]) =>
      `Undid "not material" for ${joinList(roles)}; the sign-off is out of date again`,
    undoReapproveAudit: (role: string, v: number) =>
      `Undid the ${role} re-approval of v${v}; the earlier sign-off is out of date again`,
  },
  /** "Not relevant here" on a fired rule (T-0603, FR-29). */
  ruleFeedback: {
    button: 'Not relevant here',
    confirmTitle: 'Make this rule count less?',
    confirmBody: (rule: string) =>
      `${rule} will count a quarter less for every issue in this project, and the change is logged. You can undo it.`,
    confirm: 'Count it less',
    lowered: (rule: string, to: number) =>
      `${rule} now counts less in this project (weight ${to}). The score is updated.`,
    forbidden:
      'Only people who can edit this issue, or project admins, can change how rules count.',
    notFired: 'That rule no longer applies to this issue.',
    nothing: 'That rule is already switched off for this project.',
    failed: 'The change was not saved. Try again.',
    undo: (rule: string) => `Undo "${rule} not relevant"`,
    undone: (rule: string, to: number) => `${rule} counts again (weight ${to}).`,
    audit: (rule: string, from: number, to: number) =>
      `${rule} marked not relevant here; its weight in this project went from ${from} to ${to}`,
    undoAudit: (rule: string, from: number, to: number) =>
      `Undid "${rule} not relevant"; its weight in this project went from ${from} to ${to}`,
  },
  /** Ready-made filters (T-0904, FR-49). */
  filters: {
    heading: 'Boards and filters',
    help: 'Paste a query into a board quick filter, or save it as a filter.',
    staleLabel: 'Stale approvals',
    codeLabel: 'Code changed after QA',
    staleName: (projectKey: string) => `ChangeGuard: Stale approvals (${projectKey})`,
    codeName: (projectKey: string) => `ChangeGuard: Code changed after QA (${projectKey})`,
    staleDescription: 'Issues in this project whose sign-off is out of date, highest risk first.',
    codeDescription:
      'Issues in this project where QA approval is stale after a material code change, highest risk first.',
    save: 'Save as filter',
    confirmTitle: 'Save this filter?',
    confirmBody: (name: string) =>
      `ChangeGuard will save "${name}" as a Jira filter owned by you, or update its previous built-in query.`,
    confirm: 'Save filter',
    created: (name: string) => `Saved "${name}". Find it under Filters in Jira.`,
    updated: (name: string) => `Updated "${name}". Your saved filter now checks QA approval.`,
    exists: (name: string) => `You already have "${name}".`,
    failed: 'The filter was not saved. Try again.',
  },
  /** Status words shown next to every status colour and icon (T-0807, FR-48). */
  status: {
    current: 'Current',
    check: 'Check',
    stale: 'Stale',
    notApproved: 'Not approved',
  },
  /** First-run tour (T-0807, FR-48). Remembered per user once finished or skipped. */
  tour: {
    title: 'New to ChangeGuard?',
    stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
    steps: [
      {
        title: 'Story, sign-offs and code side by side',
        body: 'The timeline shows each story version, each sign-off and each commit in time order. Anything that changed after a sign-off says "stale" and is drawn red.',
      },
      {
        title: 'Is the sign-off still good?',
        body: 'The message under the timeline answers that in one line: who signed off, what changed since, and the risk. It always has a word and an icon, not just a colour.',
      },
      {
        title: 'Tabs for your role',
        body: 'The tabs open on what your role needs: QA on Impact, product owners on What changed, developers on Code. Change it with "View as".',
      },
      {
        title: 'Nothing is written without you',
        body: 'Every button that changes Jira asks you first. Use Tab and Shift+Tab to move, Enter or Space to press, the arrow keys to switch tabs, and Escape to close a dialog.',
      },
    ] as ReadonlyArray<{ title: string; body: string }>,
    back: 'Back',
    next: 'Next',
    done: 'Done',
    skip: 'Skip tour',
    again: 'Show the tour again',
    failed: 'Your tour choice was not saved. Try again.',
  },
  /** "Draft test updates" (T-1004, FR-24): opens the ChangeGuard Rovo agent with a request. */
  draftTests: {
    button: 'Draft test updates',
    hint: 'Opens ChangeGuard in Rovo chat with a prepared request. Rovo writes drafts only; nothing is created.',
    prompt: (issueKey: string) =>
      `Draft updated test cases for ${issueKey}: write one Given/When/Then test for each acceptance criterion that changed since the last sign-off, and name the linked test each one updates. Do not create anything.`,
    unavailable:
      'Rovo chat could not open here. Open Rovo chat, pick the ChangeGuard agent and paste this request:',
  },
  /** Role-aware default view (T-0806, FR-47). */
  role: {
    name: {
      qa: 'QA',
      product: 'Product owner',
      dev: 'Developer',
      release: 'Release manager',
    } as Record<'qa' | 'product' | 'dev' | 'release', string>,
    because: {
      'sign-off': 'your sign-offs',
      edit: 'your edits to this story',
      code: 'your commits',
    } as Record<'sign-off' | 'edit' | 'code', string>,
    label: 'View as',
    auto: (inferred?: string) => (inferred ? `Automatic (${inferred})` : 'Automatic'),
    noteInferred: (role: string, tab: string, because: string) =>
      `Opened on ${tab} for ${role}, based on ${because}. Every tab is still available.`,
    notePicked: (role: string, tab: string) =>
      `Opened on ${tab} because you chose the ${role} view.`,
    noteNone: 'Opened on What changed. Pick a view to open on the tab you use most.',
    saved: (role: string) => `The panel now opens in the ${role} view for you.`,
    savedAuto: 'The panel now picks your view from your own sign-offs, edits and commits.',
    failed: 'Your view was not saved. Try again.',
    projectPage: 'Release readiness for the whole project',
    projectPageHint: 'See every stale sign-off by fix version on the ChangeGuard project page.',
  },
  /** Hierarchy propagation (T-0506, FR-16): an epic change marks its children amber. */
  hierarchy: {
    audit: (roles: readonly string[], epicKey: string, v: number) =>
      `${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'} may be out of date: epic ${epicKey} changed (v${v})`,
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
    checkDesignCause: (role: string, version: number) =>
      `${role} approved v${version}; a linked design changed since. Check it still applies.`,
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
    notifications: {
      heading: 'Notifications',
      autoComment: 'Automatically notify stale approvers for High or Critical risk',
      help: 'Saving this option allows ChangeGuard to add a Jira comment mentioning stale approvers when a tracked change creates High or Critical risk. Each requirement version and code state is notified once.',
    },
    errors: {
      'status-map':
        'Each status can count for one role only, and names must be under 100 characters.',
      'ac-field': 'Choose a custom field, or leave it on automatic.',
      'rule-weight': 'Each weight must be a number from 0 to 2.',
      'minor-paths': 'Use up to 50 patterns of at most 200 characters each.',
      'high-risk-paths': 'Use up to 50 patterns of at most 200 characters each.',
      'target-status':
        'Enter a status that exists in this project’s workflow (under 100 characters).',
      'auto-comment': 'Choose on or off.',
    } as Record<string, string>,
  },
  /** Project page (T-1101, T-1102, T-1105, T-1106; FR-20, FR-26, FR-27). */
  project: {
    title: 'ChangeGuard',
    loading: 'Checking this project…',
    unavailable: 'ChangeGuard could not load this project right now. Try again.',
    truncated: (n: number) =>
      `Showing the first ${n} issues with stale sign-offs. Narrow the filters in Jira search to see the rest.`,
    readinessHeading: 'Release readiness',
    noVersions: 'This project has no unreleased fix versions.',
    /** "Release 2.4: 3 stale approvals (2 requirement, 1 code), 2 Critical" */
    cardHeadline: (
      name: string,
      stale: number,
      byDrift: ReadonlyArray<[string, number]>,
      severe: ReadonlyArray<[string, number]>,
    ) => {
      if (!stale) return `Release ${name}: no stale approvals`;
      const drift = byDrift.filter(([, n]) => n > 0).map(([d, n]) => `${n} ${d}`);
      const bands = severe.filter(([, n]) => n > 0).map(([b, n]) => `${n} ${b}`);
      return `Release ${name}: ${plural(stale, 'stale approval')}${drift.length ? ` (${drift.join(', ')})` : ''}${bands.length ? `, ${bands.join(', ')}` : ''}`;
    },
    cardIssues: (n: number) => `${plural(n, 'issue')} affected`,
    cardReady: 'Every sign-off in this release matches the current story and code.',
    cardRoles: (parts: ReadonlyArray<[string, number]>) =>
      `By role: ${parts.map(([r, n]) => `${r} ${n}`).join(', ')}`,
    cardBands: (parts: ReadonlyArray<[string, number]>) =>
      `By risk: ${parts.map(([b, n]) => `${b} ${n}`).join(', ')}`,
    releaseDate: (date: string) => `Release date ${date}`,
    tableHeading: 'Issues with stale sign-offs',
    noStale: 'No issue in this project has a stale sign-off.',
    /** Fresh site (T-1604): how to get a first stale sign-off, so the empty table is not a dead end. */
    noStaleHint:
      'To see one: open any issue, click "Sign off this version" in the ChangeGuard panel, then edit the description. Or add sample issues from the Demo tab.',
    noMatch: 'No issue matches these filters.',
    filters: {
      version: 'Fix version',
      band: 'Risk',
      role: 'Role',
      drift: 'What changed',
      any: 'Any',
      noVersion: 'No fix version',
    },
    columns: {
      issue: 'Issue',
      roles: 'Stale sign-offs',
      drift: 'What changed',
      risk: 'Risk',
      lastChange: 'Last change',
      reason: 'Reason given',
      assignee: 'Assignee',
      actions: '',
    },
    risk: (score: number, band: string) => `${score} (${band})`,
    unassigned: 'Unassigned',
    noReason: '—',
    drift: { requirement: 'story', code: 'code', design: 'design' } as Record<string, string>,
    /** Card wording uses "requirement", as in the design ("2 requirement, 1 code"). */
    cardDrift: { requirement: 'requirement', code: 'code', design: 'design' } as Record<
      string,
      string
    >,
    historyButton: 'History',
    gateOn: (status: string) =>
      `Release gate on: moving an issue to "${status}" is blocked while a High or Critical sign-off is stale.`,
    gateOff: 'Release gate off. A project admin can switch it on in the ChangeGuard settings.',
    blocksRelease: 'Blocks release',
    overridden: 'Override given',
  },
  /** Audit history per issue (T-1105, FR-26). */
  audit: {
    title: (key: string) => `${key} history`,
    loading: 'Loading history…',
    unavailable: 'ChangeGuard could not load this history right now.',
    empty: 'Nothing recorded yet.',
    close: 'Close',
    kind: {
      version: 'Story change',
      'sign-off': 'Sign-off',
      stale: 'Out of date',
      dismissal: 'Not material',
      remediation: 'Follow-up',
      code: 'Code',
      override: 'Gate override',
      other: 'Note',
    } as Record<string, string>,
    versionSeen: (v: number) => `Story v${v} first seen`,
    versionChanged: (v: number, saves: number) =>
      `Story changed to v${v}${saves > 1 ? ` (${saves} quick saves merged)` : ''}`,
    reason: (reason: string) => `Reason given: ${reason}`,
    signOff: (role: string, v: number, code: string | null, how: string, state: string) =>
      `${role} signed off v${v}${code ? ` on ${code}` : ''} (${how}); ${state}`,
    signOffState: {
      valid: 'still current',
      stale: 'now stale',
      'possibly-stale': 'may be out of date',
      superseded: 'replaced by a newer sign-off',
    } as Record<string, string>,
    dismissed: (role: string, v: number, reason: string) =>
      `${role} sign-off kept: changes up to v${v} marked not material. Reason: ${reason}`,
    by: (who: string) => `by ${who}`,
  },
  /** CSV audit export per fix version (T-1106, FR-27). */
  csv: {
    heading: 'Audit export',
    help: 'One row per sign-off for every issue in the fix version you choose. Issues without a sign-off get one row.',
    version: 'Fix version',
    build: 'Build CSV',
    ready: (n: number, name: string) =>
      `${plural(n, 'row')} for ${name}. Copy the text below into a file named ${csvFileName(name)} and open it in a spreadsheet.`,
    truncated: (n: number) => `Only the first ${n} issues are included.`,
    failed: 'The export could not be built. Try again.',
    pickVersion: 'Choose a fix version first.',
    columns: [
      'Issue',
      'Summary',
      'Status',
      'Fix versions',
      'Role',
      'Signed off by (account id)',
      'Signed off at',
      'How',
      'Story version approved',
      'Current story version',
      'Code approved',
      'Sign-off state',
      'What changed',
      'Not material reason',
      'Latest change reason',
      'Risk score',
      'Risk band',
    ],
    notApproved: 'not approved',
    notTracked: 'not checked yet',
    state: {
      valid: 'current',
      stale: 'stale',
      'possibly-stale': 'may be out of date',
      superseded: 'replaced',
    } as Record<string, string>,
  },
  /** Project page tabs (T-1301 to T-1303, T-1204, T-1205). */
  projectTabs: {
    releases: 'Releases',
    code: 'Code connection',
    exports: 'Exports',
    demo: 'Demo',
  },
  /** Demo tab (T-1602): "Use demo data" and "Simulate a push", project admins only. */
  demo: {
    heading: 'Try ChangeGuard with demo data',
    loading: 'Checking the demo data…',
    unavailable: 'ChangeGuard could not reach the demo data right now. Try again.',
    adminsOnly: 'Only project admins can add demo data or simulate a push.',
    intro:
      'Adds a small payments example to this project: a story whose limit drops from ₹1,00,000 to ₹50,000 after QA approved it, its linked tests, a story that still mentions the old limit, and a rounding story QA approved on the code it tested.',
    labelNote:
      'Every demo issue has the label changeguard-demo, so you can find and delete them later.',
    useButton: 'Use demo data',
    confirmTitle: 'Add demo issues to this project?',
    confirmBody: (project: string) =>
      `ChangeGuard will create 8 issues in ${project} as you, edit the limit story twice and record sign-offs from you. Running it again creates nothing new.`,
    confirm: 'Add demo data',
    cancel: 'Cancel',
    working: 'Adding demo data…',
    progress: (done: number, total: number) => `${done} of ${total} steps done`,
    partial: 'Still adding demo data. Carrying on where it stopped…',
    busy: 'Demo data is already being added. Wait a minute, then reload this page.',
    forbidden: 'Only project admins can add demo data.',
    failed:
      'ChangeGuard could not finish the demo data. Click the button again: it carries on where it stopped.',
    done: 'Demo data is ready.',
    panelHint:
      'On each issue, open ChangeGuard once from the Apps button next to the issue title. Jira then shows the panel on that issue. The ChangeGuard box in the issue sidebar shows the short status straight away.',
    open: (key: string) => `Open ${key}`,
    limitLine: (key: string) =>
      `${key}: the limit changed after QA approved it. Open it to see the stale sign-off and what to retest.`,
    emailLine: (key: string) => `${key}: still mentions the old ₹1,00,000 limit.`,
    roundingLine: (key: string) =>
      `${key}: QA approved the rounding code. Simulate a push to change that code after sign-off.`,
    testsNotRecognised:
      'This site has no "Test" issue type or test link type, so the demo tests are linked with "relates to". ChangeGuard still counts them as tests because their titles start with "Test:".',
    pushHeading: 'Simulate a push',
    pushIntro:
      'Sends a sample commit for the rounding story, as if it came from a repository webhook. It shows as repository demo/payment-service and is marked [simulated].',
    pushButton: 'Simulate a push',
    pushNeedsDemo: 'Add the demo data first.',
    pushing: 'Sending the sample commit…',
    pushed: (key: string, message: string) =>
      `Recorded "${message}" on ${key}. Open it to see the code that changed after sign-off.`,
    pushDuplicate: 'That sample commit was already recorded.',
    pushForbidden: 'Only project admins can simulate a push.',
    pushFailed: 'ChangeGuard could not record the sample commit. Try again.',
    pushCount: (n: number) => `Simulated pushes so far: ${n}`,
  },
  /** Code connection card (T-1301, FR-42) and link suggestions (T-1302, FR-43). */
  connection: {
    heading: 'Code connection',
    loading: 'Checking the code connection…',
    unavailable: 'ChangeGuard could not check the code connection right now. Try again.',
    connected: 'Connected: repositories sent changes to ChangeGuard in the last 7 days.',
    stale: 'No repository has sent changes to ChangeGuard in the last 7 days.',
    never:
      'Not connected yet. Add the ChangeGuard webhook to a Bitbucket or GitHub repository (steps below). Changes are tracked from the moment the webhook is added.',
    share: (linked: number, total: number, pct: number) =>
      `${pct}% of recent commits name an issue (${linked} of ${total}). Target: 90%.`,
    shareMet: 'Commits that name an issue meet the 90% target.',
    shareLow:
      'Ask developers to put the issue key in the branch name or commit message, or confirm the suggestions below.',
    repoColumns: {
      repo: 'Repository',
      host: 'Host',
      last: 'Last change received',
      commits: 'Recent commits',
      linked: 'Name an issue',
    },
    hosts: { bitbucket: 'Bitbucket', github: 'GitHub' } as Record<string, string>,
    active: 'active',
    quiet: 'quiet',
    pct: (share: number | undefined) => (share === undefined ? '—' : `${Math.round(share * 100)}%`),
    setupHeading: 'Set up a repository',
    setupAdminOnly:
      'A project admin sees the webhook address here. Ask one to add it to your repositories.',
    setupUrlLabel: 'Webhook address (add the URL token at the end)',
    setupUrl: (url: string) => `${url}?token=<URL token>`,
    setupUrlMissing:
      'The webhook address could not be read right now. Reload the page to try again.',
    tokenWhere:
      'The URL token is not shown here. It is the WEBHOOK_URL_TOKEN value that whoever deployed ChangeGuard set with "forge variables set --encrypt WEBHOOK_URL_TOKEN". Ask them for it, and keep the full address out of screenshots.',
    bitbucketSteps: [
      'Bitbucket: open the repository, then Repository settings > Webhooks > Add webhook.',
      'Title: ChangeGuard. URL: the webhook address above, with ?token= and the URL token at the end.',
      'Triggers: Repository push, and Pull request created, updated, merged and declined. Save.',
      'Push a commit whose branch or message names an issue, such as PAY-118. It shows on the issue within a minute.',
    ],
    githubSteps: [
      'GitHub: open the repository, then Settings > Webhooks > Add webhook.',
      'Payload URL: the webhook address above. Content type: application/json.',
      'Secret: the WEBHOOK_SECRET value that whoever deployed ChangeGuard set. Ask them for it.',
      'Events: pushes and pull requests. Save.',
    ],
    suggestionsHeading: 'Commits and pull requests without an issue key',
    suggestionsHelp:
      'ChangeGuard suggests the likely issue. Confirm to link it (ChangeGuard adds a link on the issue and tracks the code there), or reject to stop the suggestion.',
    noSuggestions:
      'Nothing to suggest: every recent commit names an issue, or none matches an issue here.',
    unlinkedOther: (n: number) =>
      `${n} recent ${n === 1 ? 'change has' : 'changes have'} no issue key and no likely issue in this project.`,
    change: (kind: 'commit' | 'pr', short: string, title: string, prId?: number) =>
      kind === 'pr' ? `PR #${prId ?? ''} ${title}` : `${short} ${title}`,
    onBranch: (branch: string, repo: string) => `on ${branch} in ${repo}`,
    openOnHost: 'Open',
    confidence: {
      high: 'High confidence',
      medium: 'Medium confidence',
      low: 'Low confidence',
    } as Record<string, string>,
    signals: {
      branch: 'branch name',
      description: 'PR description names it',
      'in-progress': 'author was working on it',
      files: 'same files as its earlier changes',
      message: 'message matches the summary',
    } as Record<string, string>,
    why: (signals: readonly string[]) => `Why: ${joinList(signals)}`,
    confirm: 'Confirm link',
    reject: 'Not this issue',
    confirmTitle: (key: string) => `Link to ${key}?`,
    confirmBody: (change: string, key: string) =>
      `ChangeGuard will add a link to ${change} on ${key} as you, and track it as code for ${key}. If ${key} was signed off, its sign-off may go stale.`,
    cancel: 'Cancel',
    confirmed: (key: string) => `Linked to ${key}.`,
    rejected: (key: string) => `ChangeGuard will not suggest ${key} for this change again.`,
    errors: {
      invalid: 'That change or issue could not be read. Reload the page and try again.',
      'not-found': 'That change or issue is no longer available. Reload the page.',
      forbidden: 'You need permission to edit this issue to link code to it.',
      unavailable: 'The link could not be saved right now. Try again.',
    } as Record<string, string>,
  },
  /** Release sign-off pack per fix version (T-1204, FR-39). Never "evidence" in the UI. */
  releasePack: {
    heading: 'Release sign-off pack',
    help: 'One row per issue in the fix version: the story version that was approved, the code QA tested, every sign-off and anything that changed since. Built from what ChangeGuard recorded; nothing is written to Jira.',
    build: 'Build sign-off pack',
    ready: (n: number, name: string) =>
      `${plural(n, 'issue')} in ${name}. Copy the text below into a file named ${packFileName(name)} and open it in a spreadsheet.`,
    failed: 'The sign-off pack could not be built. Try again.',
    columns: [
      'Issue',
      'Summary',
      'Status',
      'Ready for release',
      'Approved story version',
      'Current story version',
      'Approved by (role)',
      'Approved by (account id)',
      'Approved at',
      'Code QA tested',
      'All sign-offs',
      'Tests to rerun',
      'Design page version',
      'Changed since sign-off',
      'Risk score',
      'Risk band',
    ],
    yes: 'yes',
    no: 'no',
    none: 'none',
    notApproved: 'not approved',
    notTracked: 'not checked yet',
    designPage: (pageId: string, v: number) => `page ${pageId} v${v}`,
    signOff: (role: string, v: number, state: string) => `${role} v${v} ${state}`,
  },
  /** Release notes draft (T-1205, FR-40). */
  releaseNotes: {
    heading: 'Release notes draft',
    help: 'Built from the story versions and the reasons people gave for each change. Edit the draft, then copy the final text into your release page or announcement.',
    build: 'Draft release notes',
    failed: 'The draft could not be built. Try again.',
    editLabel: 'Draft (edit before publishing)',
    publish: 'Get final text',
    published:
      'Final text. Copy it into your release page or announcement; ChangeGuard posts nothing.',
    title: (name: string) => `Release ${name}`,
    empty: 'No issues in this fix version.',
    issueLine: (key: string, summary: string, v?: number) =>
      `${key} ${summary}${v ? ` (story v${v})` : ''}`,
    reasonLine: (v: number, reason: string) => `- v${v}: ${reason}`,
    noReason: '- No change reasons recorded.',
    checkHeading: 'Check before publishing',
    checkLine: (key: string, roles: string) => `- ${key}: ${roles} sign-off is out of date`,
    truncated: (n: number) => `Only the first ${n} issues are included.`,
  },
  /** Release gate (T-1104, FR-25): workflow validator message and project page override. */
  gate: {
    /** "ChangeGuard: QA sign-off covers v2 at a1b2c3, but the requirement is now v3 and 2 commits have landed since. Re-approve or dismiss first." */
    blocked: (
      role: string,
      from: number,
      sha: string | undefined,
      now: number,
      commits: number,
      others: number,
      canOverride: boolean,
    ) => {
      const parts = [
        ...(now > from ? [`the requirement is now v${now}`] : []),
        ...(commits > 0
          ? [`${plural(commits, 'commit')} ${commits === 1 ? 'has' : 'have'} landed since`]
          : []),
      ];
      const what = parts.length ? parts.join(' and ') : 'something changed since';
      const more = others
        ? ` ${plural(others, 'other sign-off')} ${others === 1 ? 'is' : 'are'} also stale.`
        : '';
      const override = canOverride
        ? ' A project admin can allow it, with a reason, on the ChangeGuard project page.'
        : '';
      return `ChangeGuard: ${role} sign-off covers v${from}${sha ? ` at ${sha}` : ''}, but ${what}. Re-approve or dismiss first.${more}${override}`;
    },
    overrideButton: 'Allow release anyway',
    overrideTitle: 'Allow this issue past the release gate?',
    overrideBody: (status: string) =>
      `The issue can move to "${status}" while these sign-offs stay stale. The override lasts until the story or a sign-off changes, and it is recorded with your name and reason.`,
    overrideReason: 'Reason (required)',
    overrideConfirm: 'Allow release',
    cancel: 'Cancel',
    overrideAudit: (roles: readonly string[], v: number, reason: string) =>
      `Release gate override on v${v} for stale ${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'}. Reason: ${reason}`,
    overrideDone: 'Override recorded. The issue can now move past the release gate.',
    overrideErrors: {
      forbidden: 'Only project admins can allow an issue past the release gate.',
      'gate-off': 'Overrides are switched off in the ChangeGuard settings.',
      'not-blocked': 'This issue is not blocked by the release gate.',
      'invalid-reason': 'Enter a reason of up to 500 characters.',
      unavailable: 'The override was not saved. Try again.',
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
  /** Design docs card (T-1201 to T-1203, FR-36 to FR-38). */
  design: {
    title: 'Design docs',
    none: 'No design doc is linked to this issue.',
    loading: 'Checking linked design docs…',
    unavailable: 'Design docs could not be checked right now.',
    pageVersion: (v: number) => `page v${v}`,
    fileVersion: (n: number, sha?: string) =>
      `${plural(n, 'change')}${sha ? `, last in ${sha.slice(0, 7)}` : ''}`,
    changedAfter: (role: string, from: number | undefined, to: number) =>
      from === undefined
        ? `Added after the ${role} sign-off`
        : `Changed after the ${role} sign-off (v${from} → v${to})`,
    compare: 'Compare versions',
    open: 'Open page',
    find: 'Suggest design pages',
    searching: 'Searching Confluence…',
    noSuggestions: 'No matching Confluence pages found.',
    nothingToSearch: 'This issue has no summary words, epic or components to search with.',
    suggestionsFailed: 'Confluence could not be searched right now. Try again.',
    why: (why: { designTitle: boolean; words: readonly string[]; components: readonly string[] }) =>
      [
        why.designTitle ? 'design page' : '',
        why.words.length ? `title mentions ${joinList(why.words)}` : '',
        why.components.length ? `component ${joinList(why.components)}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'mentions this issue or its epic',
    link: 'Link',
    confirmTitle: 'Link this design page?',
    confirmBody: (title: string) =>
      `ChangeGuard will add "${title}" to this issue's links as you. Its page version is then tracked, and later edits flag the sign-offs that relied on it.`,
    confirm: 'Link page',
    cancel: 'Cancel',
    linked: (title: string) => `Linked "${title}". ChangeGuard now tracks its versions.`,
    alreadyLinked: (title: string) => `"${title}" is already linked to this issue.`,
    linkFailed: 'The page was not linked. Check that you can see it, then try again.',
    /** Relationship shown on the Jira remote link. */
    relationship: 'design doc',
    linkAudit: (title: string) => `Design doc linked: ${title}`,
  },
  /**
   * The finding published to Teamwork Graph (T-1502), shown in Rovo search and chat only to
   * people who can open the issue. Roles, band and kind of change: no story text or page names.
   */
  graphFinding: {
    title: (issueKey: string, roles: readonly string[], state: 'stale' | 'check') =>
      `${issueKey}: ${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'} ${state === 'stale' ? 'out of date' : 'may be out of date'}`,
    cause: {
      requirement: 'the requirement changed',
      code: 'the code changed',
      design: 'the design changed',
    } as Record<'requirement' | 'code' | 'design', string>,
    text: (
      issueKey: string,
      roles: readonly string[],
      state: 'stale' | 'check',
      causes: readonly string[],
      score: number,
      band: string,
    ) =>
      `ChangeGuard: the ${joinList(roles)} sign-off${roles.length === 1 ? '' : 's'} on ${issueKey} ${state === 'check' ? 'may no longer match' : roles.length === 1 ? 'no longer matches' : 'no longer match'} the work, because ${causes.length ? joinList(causes) : 'something it depends on changed'} after sign-off. Risk ${score} (${band}). Open ${issueKey} to see what changed and what to retest.`,
  },
  timeline: {
    storyLane: 'Story',
    signOffLane: 'Sign-offs',
    codeLane: 'Code',
    allCurrent: 'All sign-offs match the current story and code.',
    staleMarker: 'stale',
    checkMarker: 'check',
    currentMarker: 'current',
    changedMarker: 'changed',
    minorChange: 'minor',
    changedAfterSignOff: 'changed after sign-off',
  },
} as const;
