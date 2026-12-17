import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/api', () => ({ webTrigger: { getUrl: vi.fn(async () => 'https://x/y') } }));

import { codeHostUrl, codeWebhookUrl } from './webhook-url';

describe('code host links', () => {
  it('builds commit and PR pages for both hosts', () => {
    expect(codeHostUrl('bitbucket', 'w/r', { sha: 'abc1234' })).toBe(
      'https://bitbucket.org/w/r/commits/abc1234',
    );
    expect(codeHostUrl('github', 'w/r', { sha: 'abc1234' })).toBe(
      'https://github.com/w/r/commit/abc1234',
    );
    expect(codeHostUrl('github', 'w/r', { prId: 5 })).toBe('https://github.com/w/r/pull/5');
    expect(codeHostUrl('bitbucket', 'w/r', { prId: 5 })).toBe(
      'https://bitbucket.org/w/r/pull-requests/5',
    );
  });
  it('refuses odd repository names and commit ids', () => {
    expect(codeHostUrl('github', 'w/r/../x', { sha: 'abc1234' })).toBeUndefined();
    expect(codeHostUrl('github', 'w/r', { sha: 'zz' })).toBeUndefined();
  });
  it('asks Forge for the web trigger URL', async () => {
    expect(await codeWebhookUrl()).toBe('https://x/y');
  });
});
