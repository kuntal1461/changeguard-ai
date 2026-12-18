import { describe, expect, it, vi } from 'vitest';
import {
  issueKeyResult,
  linkedIssueKeys,
  qaResult,
  validQaUrl,
  type PullRequestFacts,
} from '../companion/bitbucket/src/checks';
import { JiraError } from '../src/adapters/jira/client';
import { checkMergeQa } from '../src/operations/check-merge-qa';
import { mergeQaWebhook, parseMergeQaRequest } from '../src/features/merge-check/webhook';
import { DEFAULT_PROJECT_CONFIG } from '../src/shared/config/defaults';
import { emptyRecord } from '../src/core/record';
import type { IssueRecord, Evidence } from '../src/core/types';
import { pay102Record } from './fixtures/records';

const approvedSha = 'abcdef1234567890';
const newSha = '1234567890abcdef';
const facts: PullRequestFacts = {
  title: 'Rounding',
  branch: 'feature/pay-102',
  messages: ['Other PAY-103, UTF-8'],
  messagesComplete: true,
  headSha: approvedSha,
};

describe('Bitbucket issue and QA checks', () => {
  it('finds configured project keys across branch, title and commits', () => {
    expect(linkedIssueKeys(facts, ['PAY'])).toEqual(['PAY-102', 'PAY-103']);
    expect(issueKeyResult(facts, ['PAY']).success).toBe(true);
    expect(issueKeyResult(facts, ['OTHER']).success).toBe(false);
  });
  it('distinguishes an incomplete scan from a missing key', () => {
    expect(issueKeyResult({ ...facts, messagesComplete: false }, ['OTHER']).message).toContain(
      'Could not verify',
    );
  });
  it('exposes warnings for retest or unknown verdicts', () => {
    expect(qaResult(['PAY-102'], { 'PAY-102': 'retest' }).success).toBe(false);
    expect(qaResult(['PAY-102'], {}).message).toContain('Could not verify');
    expect(qaResult(['PAY-102'], { 'PAY-102': 'no-retest' }).success).toBe(true);
  });
  it('rejects arbitrary or credential-bearing endpoints', () => {
    expect(validQaUrl('https://abc.hello.atlassian-dev.net/x1/example')).toBeTruthy();
    expect(validQaUrl('https://abc.webtrigger.atlassian.app/public/example')).toBeTruthy();
    expect(
      validQaUrl('https://abc.webtrigger.atlassian.app.evil.org/public/example'),
    ).toBeUndefined();
    expect(
      validQaUrl('https://abc.webtrigger.atlassian.app/public/example?token=secret'),
    ).toBeUndefined();
  });
});

const qa: Evidence = {
  id: 'qa',
  kind: 'qa',
  by: 'qa-user',
  at: '2026-12-12T00:00:00Z',
  version: 1,
  codeBaseline: { shas: [approvedSha], prs: [] },
  source: 'button',
  state: 'valid',
};
const makeRecord = (evidence: Evidence[] = [qa]): IssueRecord => ({
  ...emptyRecord({ issueId: '10102', issueKey: 'PAY-102', projectKey: 'PAY' }),
  versions: [pay102Record().versions[0]!],
  evidence,
});
function dependencies(record: IssueRecord | undefined = makeRecord()) {
  return {
    jira: {
      getIssue: vi.fn(async () => ({
        id: '10102',
        key: 'PAY-102',
        projectKey: 'PAY',
        restricted: false,
        status: 'QA Approved',
        issueType: 'Story',
        tracked: {},
        fixVersions: [],
        links: [],
        subtasks: [],
      })),
    },
    records: { load: vi.fn(async () => record) },
    config: { getProject: vi.fn(async () => DEFAULT_PROJECT_CONFIG) },
  };
}
const accepted = new Set(['PAY']);
const request = { issueKeys: ['PAY-102'], headSha: newSha };

describe('Jira merge QA verdict endpoint', () => {
  it('rejects unauthenticated requests before reading records', async () => {
    const response = await mergeQaWebhook({
      method: 'POST',
      body: JSON.stringify(request),
      path: '/',
      headers: {},
      queryParameters: { token: ['anything'] },
    });
    expect(response.statusCode).toBe(401);
  });
  it('validates the bounded payload and rejects malformed values', () => {
    expect(parseMergeQaRequest(JSON.stringify(request))).toEqual(expect.objectContaining(request));
    for (const invalid of [
      null,
      { ...request, headSha: 'nope' },
      { ...request, issueKeys: ['PAY-1/x'] },
      { ...request, files: Array(101).fill('a') },
    ]) {
      expect(parseMergeQaRequest(JSON.stringify(invalid))).toBeUndefined();
    }
  });
  it('does not read Jira for projects outside the allowlist', async () => {
    const deps = dependencies();
    expect(await checkMergeQa(deps, request, new Set(['OTHER']))).toEqual({ 'PAY-102': 'unknown' });
    expect(deps.jira.getIssue).not.toHaveBeenCalled();
  });
  it('warns for unapproved material heads or unknown file lists', async () => {
    expect(await checkMergeQa(dependencies(), request, accepted)).toEqual({ 'PAY-102': 'retest' });
    expect(
      await checkMergeQa(dependencies(), { ...request, files: ['src/payment.ts'] }, accepted),
    ).toEqual({ 'PAY-102': 'retest' });
  });
  it('does not warn for an approved head or known minor files', async () => {
    expect(
      await checkMergeQa(dependencies(), { ...request, headSha: approvedSha }, accepted),
    ).toEqual({ 'PAY-102': 'no-retest' });
    expect(
      await checkMergeQa(dependencies(), { ...request, files: ['docs/readme.md'] }, accepted),
    ).toEqual({ 'PAY-102': 'no-retest' });
  });
  it('reports stale or missing QA, and unavailable records', async () => {
    expect(
      await checkMergeQa(dependencies(makeRecord([{ ...qa, state: 'stale' }])), request, accepted),
    ).toEqual({ 'PAY-102': 'retest' });
    expect(await checkMergeQa(dependencies(makeRecord([])), request, accepted)).toEqual({
      'PAY-102': 'unknown',
    });
    const deps = dependencies();
    deps.jira.getIssue.mockRejectedValueOnce(new Error('unavailable'));
    expect(await checkMergeQa(deps, request, accepted)).toEqual({ 'PAY-102': 'unknown' });
  });
  it('gives a restricted issue the same answer as a missing one, without reading records', async () => {
    const deps = dependencies();
    deps.jira.getIssue.mockResolvedValueOnce({
      ...(await deps.jira.getIssue()),
      restricted: true,
    } as never);
    expect(await checkMergeQa(deps, request, accepted)).toEqual({ 'PAY-102': 'unknown' });
    expect(deps.records.load).toHaveBeenCalledTimes(0);
  });
  it('answers "not found", "no QA sign-off" and "restricted" identically', async () => {
    const missing = dependencies();
    missing.jira.getIssue.mockRejectedValueOnce(
      new JiraError(404, '/issue', 'Issue does not exist'),
    );
    const noQa = dependencies(makeRecord([]));
    const untracked = dependencies();
    untracked.records.load.mockResolvedValueOnce(undefined as never);
    const answers = await Promise.all(
      [missing, noQa, untracked].map((deps) => checkMergeQa(deps, request, accepted)),
    );
    expect(new Set(answers.map((a) => JSON.stringify(a)))).toEqual(
      new Set([JSON.stringify({ 'PAY-102': 'unknown' })]),
    );
  });
  it('logs the issue key and error status only, never the error body', async () => {
    const deps = { ...dependencies(), log: vi.fn() };
    deps.jira.getIssue.mockRejectedValueOnce(
      new JiraError(403, '/rest/api/3/issue/PAY-102', 'secret body text'),
    );
    await checkMergeQa(deps, request, accepted);
    expect(deps.log).toHaveBeenCalledWith('merge-qa-check: PAY-102 unavailable (403)');
    deps.records.load.mockRejectedValueOnce(new Error('kvs secret detail'));
    await checkMergeQa(deps, request, accepted);
    expect(deps.log).toHaveBeenLastCalledWith('merge-qa-check: PAY-102 unavailable (error)');
    for (const [line] of deps.log.mock.calls) expect(line).not.toMatch(/secret/);
  });
});
