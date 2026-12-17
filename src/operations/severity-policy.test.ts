import { describe, expect, it } from 'vitest';
import { staleStoryWorld, storyIssue, V2 } from '../../test/fixtures/stale-story';
import { notifyApprovers } from './notify-approvers';
import { openIssue } from './open-issue';
import { recordRequirementChange } from './record-requirement-change';
import { severityActions } from './severity-policy';
import { signOffVersion } from './sign-off-version';

/** The trigger path: QA signs off v1, then the PO's edit arrives through the trigger (as the app). */
async function staleThroughTrigger(w: ReturnType<typeof staleStoryWorld>) {
  await signOffVersion(w.deps, { issueId: '1', accountId: 'qa-account', role: 'qa' });
  w.clock.now = '2026-12-16T12:00:00Z';
  w.jira.put(storyIssue(V2));
  await recordRequirementChange(w.appDeps, { issueId: '1', actor: 'po-account' });
}

describe('severity policy (T-0903)', () => {
  it('Low → panel only; Medium → + JQL flag; High/Critical → + comment', () => {
    expect(severityActions('Low')).toEqual({ panel: true, jqlFlag: false, comment: false });
    expect(severityActions('Medium')).toEqual({ panel: true, jqlFlag: true, comment: false });
    expect(severityActions('High').comment).toBe(true);
    expect(severityActions('Critical').comment).toBe(true);
  });

  it('is off by default: a High issue gets no automatic comment', async () => {
    const w = staleStoryWorld();
    await staleThroughTrigger(w);
    expect((await w.deps.records.load('PAY', '1'))?.assessment?.band).toBe('High');
    expect(w.appComments.comments).toHaveLength(0);
  });

  it('when switched on, a High issue gets one comment mentioning QA; repeating the edit adds none', async () => {
    const w = staleStoryWorld();
    const project = await w.deps.config.getProject('PAY');
    await w.deps.config.setProject('PAY', {
      ...project,
      autoCommentHighRisk: true,
    } as typeof project);
    await staleThroughTrigger(w);
    expect(w.appComments.comments).toHaveLength(1);
    const c = w.appComments.comments[0]!;
    expect(c.paragraphs[0]).toEqual([
      { text: 'ChangeGuard: a sign-off on this issue is out of date and the risk is High.' },
    ]);
    expect(c.paragraphs[1]![0]).toEqual({ mention: 'qa-account' });
    const record = await w.deps.records.load('PAY', '1');
    expect(record?.audit.at(-1)).toMatchObject({
      type: 'remediation',
      detail: 'High risk: asked QA to re-check v2 (automatic comment)',
    });

    // The same edit again (a re-delivered event), and a panel open: no second comment.
    await recordRequirementChange(w.appDeps, { issueId: '1', actor: 'po-account' });
    await openIssue(w.appDeps, '1');
    expect(w.appComments.comments).toHaveLength(1);
    // A person asking for re-approval on the same drift adds none either.
    expect((await notifyApprovers(w.deps, { issueId: '1', accountId: 'po' })).outcome).toBe(
      'already-notified',
    );
    expect(w.comments.comments).toHaveLength(0);
  });

  it('never comments from the panel (user) path, even when switched on', async () => {
    const w = staleStoryWorld();
    const project = await w.deps.config.getProject('PAY');
    await w.deps.config.setProject('PAY', {
      ...project,
      autoCommentHighRisk: true,
    } as typeof project);
    await w.makeStale();
    expect(w.appComments.comments).toHaveLength(0);
    expect(w.comments.comments).toHaveLength(0);
  });
});
