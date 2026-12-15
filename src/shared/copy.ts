/**
 * ALL user-facing text lives here (FR-48: plain language).
 * Never use the words "hash", "baseline" or "evidence" in UI text.
 * Say "the version QA approved", "the code QA tested", "changed after sign-off".
 */
export const copy = {
  appName: 'ChangeGuard',
  panel: {
    hello:
      'ChangeGuard is installed. It will tell you when an approval no longer matches the story or the code.',
    trackingFor: (issueKey: string) => `Watching ${issueKey} for changes after sign-off.`,
    loading: 'Checking this issue…',
  },
  timeline: {
    storyLane: 'Story',
    signOffLane: 'Sign-offs',
    codeLane: 'Code',
    allCurrent: 'All sign-offs match the current story and code.',
    staleMarker: 'stale',
    minorChange: 'minor',
    changedAfterSignOff: 'changed after sign-off',
    previewHeading: 'Timeline preview (test data)',
    previewStoryChanged: 'Example: the story changed after QA approved it',
    previewCodeChanged: 'Example: the code changed after QA tested it',
  },
} as const;
