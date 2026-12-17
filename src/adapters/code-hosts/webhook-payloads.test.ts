import { describe, expect, it } from 'vitest';
import { mergeOfPr, parseDelivery } from './webhook-payloads';
import {
  BITBUCKET_PR_FULFILLED,
  BITBUCKET_PUSH_TRUNCATED_NEW_BRANCH,
  GITHUB_PR_MERGED,
  GITHUB_PUSH,
} from '../../../test/fixtures/webhooks/samples';

const gh = (event: string, body: unknown) =>
  parseDelivery({ 'X-GitHub-Event': [event], 'X-GitHub-Delivery': ['d-1'] }, JSON.stringify(body));
const bb = (event: string, body: unknown) =>
  parseDelivery({ 'x-event-key': [event], 'x-request-uuid': ['u-1'] }, JSON.stringify(body));

describe('GitHub', () => {
  it('parses a push with per-commit file lists', () => {
    expect(gh('push', GITHUB_PUSH)).toEqual({
      kind: 'push',
      host: 'github',
      deliveryId: 'd-1',
      repo: 'changeguard-demo/payment-service',
      changes: [
        {
          branch: 'PAY-118-rounding',
          createdBranch: false,
          truncated: false,
          commits: [
            {
              sha: '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70',
              at: '2026-12-15T09:20:00+05:30',
              message: 'Refactor limit rounding — ₹ values ✓',
              author: 'dev-user',
              files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
            },
          ],
        },
      ],
    });
  });

  it('caps a commit file list at 100 paths', () => {
    const many = {
      ...GITHUB_PUSH,
      commits: [
        { ...GITHUB_PUSH.commits[0]!, modified: Array.from({ length: 140 }, (_, i) => `f${i}.ts`) },
      ],
    };
    const out = gh('push', many);
    expect(out.kind === 'push' && out.changes[0]!.commits[0]!.files).toHaveLength(100);
  });

  it('parses a merged pull request with the head commit', () => {
    expect(gh('pull_request', GITHUB_PR_MERGED)).toMatchObject({
      kind: 'pr',
      action: 'merged',
      pr: {
        id: 57,
        state: 'MERGED',
        headSha: GITHUB_PR_MERGED.pull_request.head.sha,
        branch: 'PAY-118-rounding',
        at: '2026-12-15T04:15:00Z',
      },
    });
  });

  it('maps opened, synchronize and closed-without-merge', () => {
    const pr = (action: string, merged = false) =>
      gh('pull_request', {
        ...GITHUB_PR_MERGED,
        action,
        pull_request: { ...GITHUB_PR_MERGED.pull_request, merged },
      });
    expect(pr('opened')).toMatchObject({ action: 'opened', pr: { state: 'OPEN' } });
    expect(pr('synchronize')).toMatchObject({ action: 'updated' });
    expect(pr('closed')).toMatchObject({ action: 'declined', pr: { state: 'DECLINED' } });
    expect(pr('labeled')).toMatchObject({ kind: 'ignored' });
  });

  it('answers a ping and ignores tags and deleted branches', () => {
    expect(gh('ping', { zen: 'hi' })).toEqual({ kind: 'ping', host: 'github' });
    expect(gh('push', { ...GITHUB_PUSH, ref: 'refs/tags/v1' })).toMatchObject({ kind: 'ignored' });
    expect(gh('push', { ...GITHUB_PUSH, deleted: true })).toMatchObject({ kind: 'ignored' });
  });
});

describe('Bitbucket', () => {
  it('parses a truncated push that created a branch; files unknown; tags and closed branches skipped', () => {
    const out = bb('repo:push', BITBUCKET_PUSH_TRUNCATED_NEW_BRANCH);
    expect(out.kind).toBe('push');
    if (out.kind !== 'push') return;
    expect(out.changes).toHaveLength(1);
    expect(out.changes[0]).toMatchObject({
      branch: 'PAY-118-rounding',
      createdBranch: true,
      truncated: true,
    });
    expect(out.changes[0]!.commits).toHaveLength(5);
    expect(out.changes[0]!.commits[0]).toEqual({
      sha: '1'.padStart(40, 'a'),
      at: '2026-12-15T09:21:00+00:00',
      message: 'PAY-118 step 1\n',
      author: 'dev-account',
    });
    expect(out.changes[0]!.commits[0]!.files).toBeUndefined();
  });

  it('parses a merged pull request with its short head hash', () => {
    expect(bb('pullrequest:fulfilled', BITBUCKET_PR_FULFILLED)).toMatchObject({
      kind: 'pr',
      deliveryId: 'u-1',
      action: 'merged',
      pr: { id: 57, state: 'MERGED', headSha: '7a8b9cd0e1f2', branch: 'PAY-118-rounding' },
    });
  });

  it('maps created, updated and rejected', () => {
    expect(
      bb('pullrequest:created', {
        pullrequest: { ...BITBUCKET_PR_FULFILLED.pullrequest, state: 'OPEN' },
      }),
    ).toMatchObject({ action: 'opened', pr: { state: 'OPEN' } });
    expect(
      bb('pullrequest:updated', {
        pullrequest: { ...BITBUCKET_PR_FULFILLED.pullrequest, state: 'OPEN' },
      }),
    ).toMatchObject({ action: 'updated' });
    expect(
      bb('pullrequest:rejected', {
        pullrequest: { ...BITBUCKET_PR_FULFILLED.pullrequest, state: 'DECLINED' },
      }),
    ).toMatchObject({ action: 'declined', pr: { state: 'DECLINED' } });
    expect(bb('issue:created', {})).toMatchObject({ kind: 'ignored' });
  });
});

describe('bad input', () => {
  it('ignores non-JSON bodies and unknown senders', () => {
    expect(parseDelivery({ 'x-github-event': ['push'] }, 'not json')).toMatchObject({
      kind: 'ignored',
    });
    expect(parseDelivery({}, '{}')).toMatchObject({ kind: 'ignored', reason: 'unknown sender' });
  });
});

describe('mergeOfPr', () => {
  it.each([
    ['Merge pull request #57 from org/PAY-118-rounding', 57],
    ['Merged in PAY-118-rounding (pull request #57)\n\nPAY-118 Round', 57],
    ['PAY-118 Round limit checks (#57)', 57],
    ['PAY-118 Refactor limit rounding', undefined],
  ])('%s → %s', (message, pr) => {
    expect(mergeOfPr(message)).toBe(pr);
  });
});

describe('PR descriptions (link suggestions, T-1302)', () => {
  it('keeps a shortened PR description from either host', () => {
    const g = gh('pull_request', {
      ...GITHUB_PR_MERGED,
      pull_request: { ...GITHUB_PR_MERGED.pull_request, body: `Fixes pay-118 ${'x'.repeat(2000)}` },
    });
    expect(g.kind === 'pr' && g.pr.description?.length).toBe(1000);
    const b = bb('pullrequest:fulfilled', {
      ...BITBUCKET_PR_FULFILLED,
      pullrequest: { ...BITBUCKET_PR_FULFILLED.pullrequest, description: 'See PAY 118' },
    });
    expect(b.kind === 'pr' && b.pr.description).toBe('See PAY 118');
    const none = gh('pull_request', GITHUB_PR_MERGED);
    expect(none.kind === 'pr' && 'description' in none.pr).toBe(false);
  });
});
