import { describe, expect, it } from 'vitest';
import {
  issueKeyResult,
  linkedIssueKeys,
  projectKeys,
  qaPrecondition,
  qaResult,
  validQaUrl,
  verdictsFrom,
  type PullRequestFacts,
} from './checks';

const facts: PullRequestFacts = {
  title: 'PAY-1 Lower the transaction limit',
  branch: 'feature/pay-2-limits',
  messages: ['Refactor rounding (PAY-3)', 'Ünïcode message mentions PAY-3 again'],
  messagesComplete: true,
  headSha: 'abcdef1234567890',
};

describe('projectKeys', () => {
  it('normalises, de-duplicates and drops invalid project keys', () => {
    expect(projectKeys(' pay, PAY ,ops,1BAD,,a-b')).toEqual(['PAY', 'OPS']);
    expect(projectKeys(undefined)).toEqual([]);
  });
});

describe('linkedIssueKeys', () => {
  it('finds keys of configured projects in branch, title and commit messages', () => {
    expect(linkedIssueKeys(facts, ['PAY'])).toEqual(['PAY-2', 'PAY-1', 'PAY-3']);
  });
  it('ignores other projects and key-like fragments inside words', () => {
    const other = { ...facts, title: 'XPAY-9 and OPS-4', branch: 'main', messages: ['PAY-0'] };
    expect(linkedIssueKeys(other, ['PAY'])).toEqual([]);
  });
});

describe('issueKeyResult', () => {
  it('passes with a linked key and names it', () => {
    expect(issueKeyResult(facts, ['PAY'])).toEqual({
      success: true,
      message: 'Linked Jira issue: PAY-2, PAY-1, PAY-3.',
    });
  });
  it('fails without a key, and when not configured', () => {
    const none = { ...facts, title: 'Tidy', branch: 'main', messages: ['wip'] };
    expect(issueKeyResult(none, ['PAY']).success).toBe(false);
    expect(issueKeyResult(none, ['PAY']).message).toContain('Add a Jira issue key');
    expect(issueKeyResult(facts, []).message).toContain('not configured');
  });
  it('says so when not every commit message could be read', () => {
    const none = { ...facts, title: 'Tidy', branch: 'main', messages: [], messagesComplete: false };
    expect(issueKeyResult(none, ['PAY']).message).toContain('Could not verify every commit');
  });
});

describe('qaPrecondition', () => {
  it('lets a complete PR with 1 to 10 linked issues through', () => {
    expect(qaPrecondition(['PAY-1'], facts)).toBeUndefined();
  });
  it('warns explicitly when the PR names no issue', () => {
    const result = qaPrecondition([], facts);
    expect(result?.success).toBe(false);
    expect(result?.message).toContain('No linked Jira issue');
  });
  it('warns explicitly when too many issues are linked', () => {
    const keys = Array.from({ length: 11 }, (_, i) => `PAY-${i + 1}`);
    expect(qaPrecondition(keys, facts)?.message).toContain('more than 10');
  });
  it('warns explicitly when commit messages could not all be read', () => {
    expect(qaPrecondition(['PAY-1'], { ...facts, messagesComplete: false })?.message).toContain(
      'every commit message',
    );
  });
});

describe('verdictsFrom', () => {
  it('keeps only known verdict values for string keys', () => {
    expect(
      verdictsFrom({ verdicts: { 'PAY-1': 'retest', 'PAY-2': 'no-retest', 'PAY-3': 'maybe' } }),
    ).toEqual({ 'PAY-1': 'retest', 'PAY-2': 'no-retest' });
  });
  it('treats any other shape as no verdicts', () => {
    for (const body of [null, 'x', 3, [], { verdicts: null }, { verdicts: ['retest'] }]) {
      expect(verdictsFrom(body)).toEqual({});
    }
  });
});

describe('qaResult', () => {
  it('passes only when every linked issue needs no retest', () => {
    expect(qaResult(['PAY-1', 'PAY-2'], { 'PAY-1': 'no-retest', 'PAY-2': 'no-retest' })).toEqual({
      success: true,
      message: 'No additional retest detected for the linked QA approvals.',
    });
  });
  it('warns for retest and for missing or unknown verdicts, naming each issue', () => {
    const result = qaResult(['PAY-1', 'PAY-2', 'PAY-3'], { 'PAY-1': 'retest', 'PAY-2': 'unknown' });
    expect(result.success).toBe(false);
    expect(result.message).toContain('PAY-1 has QA approval needing a retest');
    expect(result.message).toContain('Could not verify QA approval for PAY-2.');
    expect(result.message).toContain('Could not verify QA approval for PAY-3.');
  });
});

describe('validQaUrl', () => {
  it('accepts Forge web trigger URLs only', () => {
    expect(validQaUrl('https://abc-123.hello.atlassian-dev.net/x1/AbC_d-1')).toBeTruthy();
    expect(validQaUrl('https://abc.webtrigger.atlassian.app/public/x')).toBeTruthy();
  });
  it('rejects other hosts, credentials, ports, queries and non-https', () => {
    for (const url of [
      undefined,
      '',
      'not a url',
      'http://abc.hello.atlassian-dev.net/x1/a',
      'https://abc.hello.atlassian-dev.net.evil.org/x1/a',
      'https://u:p@abc.hello.atlassian-dev.net/x1/a',
      'https://abc.hello.atlassian-dev.net:8443/x1/a',
      'https://abc.hello.atlassian-dev.net/x1/a?token=secret',
      'https://abc.hello.atlassian-dev.net/x1/a#frag',
      'https://abc.hello.atlassian-dev.net/admin/a',
    ]) {
      expect(validQaUrl(url)).toBeUndefined();
    }
  });
});
