/**
 * ALL user-facing text lives here (FR-48: plain language).
 * Never use the words "hash", "baseline" or "evidence" in UI text.
 * Say "the version QA approved", "the code QA tested", "changed after sign-off".
 */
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
    allCurrent: 'All sign-offs match the current story and code.',
    noSignOffs:
      'No sign-offs yet. ChangeGuard records them when the issue moves to an approval status.',
    staleHeading: (roles: string) => `${roles} sign-off no longer matches`,
    riskLine: (score: number, band: string) => `Risk ${score} (${band})`,
    ruleLine: (reason: string, points: number) => `${reason} (+${points})`,
    signOffLine: (role: string, v: number, state: string) =>
      `${role}: approved v${v}${state === 'stale' ? ' · changed since' : state === 'possibly-stale' ? ' · check' : ''}`,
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
