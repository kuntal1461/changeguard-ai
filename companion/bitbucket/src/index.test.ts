import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();
const requestBitbucket = vi.fn();
vi.mock('@forge/api', () => ({
  fetch: (...args: unknown[]) => fetchMock(...args),
  asApp: () => ({ requestBitbucket }),
  route: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((out, s, i) => out + s + (i < values.length ? String(values[i]) : ''), ''),
  routeFromAbsolute: (url: string) => new URL(url).pathname + new URL(url).search,
}));

const { checkIssueKey, checkQa } = await import('./index');

const URL_OK = 'https://abc.hello.atlassian-dev.net/x1/trigger';
const TOKEN = 'test-token-0123456789abcdef';
const event = {
  workspace: { uuid: '{ws}' },
  repository: { uuid: '{repo}' },
  pullrequest: { id: 7 },
};
const json = (body: unknown, ok = true) => ({ ok, json: async () => body });

function bitbucket(pr: { title: string; branch: string; messages: string[]; files?: string[] }) {
  requestBitbucket.mockImplementation(async (path: string) => {
    if (path.includes('/commits'))
      return json({ values: pr.messages.map((message) => ({ message })) });
    if (path.includes('/diffstat'))
      return json({ values: (pr.files ?? []).map((p) => ({ new: { path: p } })) });
    return json({
      title: pr.title,
      source: { branch: { name: pr.branch }, commit: { hash: 'abcdef1234567890' } },
    });
  });
}

beforeEach(() => {
  vi.stubEnv('MERGE_CHECK_PROJECTS', 'PAY');
  vi.stubEnv('MERGE_CHECK_URL', URL_OK);
  vi.stubEnv('MERGE_CHECK_TOKEN', TOKEN);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  requestBitbucket.mockReset();
});

describe('checkIssueKey', () => {
  it('passes for a PR naming an issue and fails for one naming none', async () => {
    bitbucket({ title: 'PAY-1 limit', branch: 'feature/x', messages: ['wip'] });
    expect((await checkIssueKey(event)).success).toBe(true);
    bitbucket({ title: 'limit', branch: 'feature/x', messages: ['wip'] });
    expect((await checkIssueKey(event)).success).toBe(false);
  });
  it('fails with an explicit message when Bitbucket cannot be read', async () => {
    requestBitbucket.mockResolvedValue(json({}, false));
    expect((await checkIssueKey(event)).message).toContain('could not read this pull request');
  });
});

describe('checkQa', () => {
  it('sends only keys, head and paths, with the token in a Bearer header', async () => {
    bitbucket({ title: 'PAY-1 limit', branch: 'b', messages: [], files: ['src/pay.ts'] });
    fetchMock.mockResolvedValue(json({ verdicts: { 'PAY-1': 'no-retest' } }));
    expect(await checkQa(event)).toEqual({
      success: true,
      message: 'No additional retest detected for the linked QA approvals.',
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(URL_OK);
    expect(url).not.toContain(TOKEN);
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('error');
    expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(init.body)).toEqual({
      issueKeys: ['PAY-1'],
      headSha: 'abcdef1234567890',
      files: ['src/pay.ts'],
    });
  });
  it('warns when an issue needs a retest', async () => {
    bitbucket({ title: 'PAY-1 limit', branch: 'b', messages: [] });
    fetchMock.mockResolvedValue(json({ verdicts: { 'PAY-1': 'retest' } }));
    const result = await checkQa(event);
    expect(result.success).toBe(false);
    expect(result.message).toContain('PAY-1 has QA approval needing a retest');
  });
  it('warns without calling Jira when the PR names no issue', async () => {
    bitbucket({ title: 'limit', branch: 'b', messages: ['wip'] });
    const result = await checkQa(event);
    expect(result.success).toBe(false);
    expect(result.message).toContain('No linked Jira issue');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('warns when not configured, without reading anything', async () => {
    vi.stubEnv('MERGE_CHECK_TOKEN', '');
    expect((await checkQa(event)).message).toContain('not configured');
    vi.stubEnv('MERGE_CHECK_TOKEN', TOKEN);
    vi.stubEnv('MERGE_CHECK_URL', 'https://evil.example/x1/a');
    expect((await checkQa(event)).message).toContain('not configured');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(requestBitbucket).not.toHaveBeenCalled();
  });
  it('warns on a rejected, failed or malformed Jira reply and never logs the token', async () => {
    const log = vi.spyOn(console, 'log');
    const error = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    bitbucket({ title: 'PAY-1 limit', branch: 'b', messages: [] });
    for (const reply of [
      json({ error: 'unauthorized' }, false),
      json(null),
      Promise.reject(new Error(`network ${TOKEN}`)),
    ]) {
      fetchMock.mockReturnValueOnce(reply instanceof Promise ? reply : Promise.resolve(reply));
      const result = await checkQa(event);
      expect(result.success).toBe(false);
      expect(result.message).not.toContain(TOKEN);
    }
    for (const spy of [log, error, warn])
      for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain(TOKEN);
  });
});
