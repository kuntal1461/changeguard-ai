import { describe, expect, it } from 'vitest';
import {
  pay102Assessed,
  pay102NotApproved,
  pay118Assessed,
  pay118Current,
} from '../../test/fixtures/records';
import {
  issueState,
  issueUrl,
  materialCodeAfterStale,
  oldestStaleVersion,
  signOffCitations,
  textChangesSince,
} from './citations';

describe('citations', () => {
  it('builds issue links only when the site is known', () => {
    expect(issueUrl('PAY-102', 'https://x.atlassian.net/')).toBe(
      'https://x.atlassian.net/browse/PAY-102',
    );
    expect(issueUrl('PAY-102')).toBeUndefined();
  });

  it("cites QA's stale PAY-102 sign-off with the version and code it covered", () => {
    expect(signOffCitations(pay102Assessed())).toEqual([
      expect.objectContaining({
        role: 'QA',
        approvedBy: 'qa-account',
        approvedVersion: 2,
        approvedCode: { commits: ['a1b2c3'], pullRequests: [{ id: 41, headCommit: 'a1b2c3' }] },
        state: 'stale',
        cause: 'requirement',
      }),
    ]);
    expect(oldestStaleVersion(pay102Assessed())).toBe(2);
  });

  it('names the commit that made PAY-118 stale, once', () => {
    const commits = materialCodeAfterStale(pay118Assessed()).map((c) => c.sha);
    expect(commits).toEqual(['7a8b9c']);
    expect(signOffCitations(pay118Assessed())[0]).toMatchObject({ state: 'stale', cause: 'code' });
  });

  it('says stale, current or not approved for the whole issue', () => {
    expect(issueState(pay102Assessed())).toBe('stale');
    expect(issueState(pay118Current())).toBe('current');
    expect(issueState(pay102NotApproved())).toBe('not approved');
  });

  it('gives the text before and after since v2, and nothing when text is gone', () => {
    const r = pay102Assessed();
    expect(textChangesSince(r, 2)).toEqual([
      expect.objectContaining({
        field: 'description',
        change: 'changed',
        before: expect.stringContaining('1,00,000'),
      }),
    ]);
    delete r.versions[1]!.fields;
    expect(textChangesSince(r, 2)).toBeUndefined();
  });
});
