import { describe, expect, it } from 'vitest';
import {
  buildCsv,
  buildSignOffPack,
  decideLink,
  draftNotes,
  giveOverride,
  loadAudit,
  loadConnection,
  projectKeyFrom,
} from './resolver';

describe('project page resolver', () => {
  it('takes the project from the Forge context only', () => {
    expect(projectKeyFrom({ extension: { project: { key: 'PAY' } } })).toBe('PAY');
    expect(projectKeyFrom({})).toBeUndefined();
  });

  it('refuses bad input before touching Jira', async () => {
    const ctx = { accountId: 'a', extension: { project: { key: 'PAY' } } };
    expect(await loadAudit(ctx, { issueId: 'PAY-1; drop' })).toEqual({ ok: false });
    expect(await loadAudit({}, { issueId: '10102' })).toEqual({ ok: false });
    expect(await buildCsv(ctx, { version: '' })).toEqual({ ok: false });
    expect(
      await giveOverride({ extension: { project: { key: 'PAY' } } }, { issueId: '1', reason: 'x' }),
    ).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(await buildSignOffPack(ctx, { version: '' })).toEqual({ ok: false });
    expect(await draftNotes({}, { version: '2.4' })).toEqual({ ok: false });
    expect(await loadConnection({})).toEqual({ ok: false });
    expect(
      await decideLink({ extension: { project: { key: 'PAY' } } }, { sha: 'abc1234' }, 'confirm'),
    ).toEqual({ ok: false, reason: 'invalid' });
  });
});
