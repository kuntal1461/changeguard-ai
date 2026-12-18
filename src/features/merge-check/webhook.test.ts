import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const checkMergeQa = vi.fn();
vi.mock('../../operations/check-merge-qa', () => ({
  checkMergeQa: (...args: unknown[]) => checkMergeQa(...args),
}));
vi.mock('../../adapters/jira/client', () => ({ jiraAs: () => ({}) }));
vi.mock('../../adapters/jira/issues', () => ({ createJiraIssues: () => ({}) }));
vi.mock('../../adapters/storage/config', () => ({ createConfigStore: () => ({}) }));
vi.mock('../../adapters/storage/kv', () => ({ forgeKvs: {} }));
vi.mock('../../adapters/storage/records', () => ({ createRecordStore: () => ({}) }));

const { mergeQaWebhook } = await import('./webhook');
type Method = Parameters<typeof mergeQaWebhook>[0]['method'];

const TOKEN = 'merge-token-0123456789abcdef';
const body = JSON.stringify({ issueKeys: ['PAY-1', 'OPS-2'], headSha: 'abcdef1234567890' });
const call = (headers: Record<string, string[]>, method: Method = 'POST', payload = body) =>
  mergeQaWebhook({ method, body: payload, path: '/', headers, queryParameters: {} });
const bearer = (token: string) => ({ authorization: [`Bearer ${token}`] });

beforeEach(() => {
  vi.stubEnv('MERGE_CHECK_TOKEN', TOKEN);
  vi.stubEnv('MERGE_CHECK_PROJECTS', 'pay');
  checkMergeQa.mockResolvedValue({ 'PAY-1': 'retest', 'OPS-2': 'unknown' });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  checkMergeQa.mockReset();
});

describe('mergeQaWebhook authentication', () => {
  it('rejects a wrong, missing, non-Bearer or query-string token before any read', async () => {
    for (const headers of [
      {},
      bearer('wrong'),
      bearer(''),
      bearer(`${TOKEN}x`),
      { authorization: [TOKEN] },
      { authorization: [`Basic ${TOKEN}`] },
    ]) {
      const response = await call(headers);
      expect(response.statusCode).toBe(401);
      expect(response.body).toBe('{"error":"unauthorized"}');
    }
    const viaQuery = await mergeQaWebhook({
      method: 'POST',
      body,
      path: '/',
      headers: {},
      queryParameters: { token: [TOKEN] },
    });
    expect(viaQuery.statusCode).toBe(401);
    expect(checkMergeQa).not.toHaveBeenCalled();
  });
  it('rejects everyone while the token is not configured', async () => {
    vi.stubEnv('MERGE_CHECK_TOKEN', '');
    expect((await call(bearer(''))).statusCode).toBe(401);
    expect((await call(bearer('undefined'))).statusCode).toBe(401);
  });
  it('accepts the header name in any case', async () => {
    expect((await call({ Authorization: [`Bearer ${TOKEN}`] })).statusCode).toBe(200);
  });
});

describe('mergeQaWebhook replies', () => {
  it('answers only POST, only when projects are configured, only for valid input', async () => {
    expect((await call(bearer(TOKEN), 'GET')).statusCode).toBe(405);
    expect((await call(bearer(TOKEN), 'POST', '{"issueKeys":[]}')).statusCode).toBe(400);
    vi.stubEnv('MERGE_CHECK_PROJECTS', '');
    expect((await call(bearer(TOKEN))).statusCode).toBe(503);
    expect(checkMergeQa).not.toHaveBeenCalled();
  });
  it('returns the verdict per key and nothing else, uncached, never echoing the token', async () => {
    const log = vi.spyOn(console, 'log');
    const error = vi.spyOn(console, 'error');
    const response = await call(bearer(TOKEN));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body!)).toEqual({
      verdicts: { 'PAY-1': 'retest', 'OPS-2': 'unknown' },
    });
    expect(response.headers?.['Cache-Control']).toEqual(['no-store']);
    expect(response.body).not.toContain(TOKEN);
    for (const spy of [log, error])
      for (const c of spy.mock.calls) expect(JSON.stringify(c)).not.toContain(TOKEN);
    const [, input, allowed] = checkMergeQa.mock.calls[0]!;
    expect(input).toEqual({ issueKeys: ['PAY-1', 'OPS-2'], headSha: 'abcdef1234567890' });
    expect([...(allowed as Set<string>)]).toEqual(['PAY']);
  });
  it('turns an unexpected failure into an explicit unavailable reply', async () => {
    checkMergeQa.mockRejectedValueOnce(new Error('storage down'));
    const response = await call(bearer(TOKEN));
    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.body!)).toEqual({ error: 'unavailable' });
  });
});
