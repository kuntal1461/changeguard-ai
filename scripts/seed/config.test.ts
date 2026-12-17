import { describe, expect, it } from 'vitest';
import { parseArgs, readConfig, siteUrl } from './config';

describe('parseArgs', () => {
  it('defaults to a dry run of every phase', () => {
    expect(parseArgs([])).toEqual({
      mode: 'dry-run',
      phases: ['setup', 'baseline', 'drift'],
      help: false,
    });
  });

  it('reads --apply, --phase and --only', () => {
    expect(parseArgs(['--apply', '--phase=setup,baseline', '--only=jira'])).toEqual({
      mode: 'apply',
      phases: ['setup', 'baseline'],
      only: ['jira'],
      help: false,
    });
  });

  it('rejects unknown values, unknown flags and two modes', () => {
    expect(() => parseArgs(['--phase=later'])).toThrow(/--phase/);
    expect(() => parseArgs(['--only=github'])).toThrow(/--only/);
    expect(() => parseArgs(['--force'])).toThrow(/Unknown argument/);
    expect(() => parseArgs(['--apply', '--check'])).toThrow(/only one/);
  });
});

describe('readConfig', () => {
  const atlassian = {
    ATLASSIAN_SITE: 'example.atlassian.net/',
    ATLASSIAN_EMAIL: 'someone@example.com',
    ATLASSIAN_API_TOKEN: 'tok',
  };

  it('names every missing variable without echoing values', () => {
    expect(() => readConfig({}, ['jira', 'bitbucket'])).toThrow(
      /ATLASSIAN_SITE, ATLASSIAN_EMAIL, ATLASSIAN_API_TOKEN, BITBUCKET_ACCESS_TOKEN/,
    );
  });

  it('builds the Atlassian config with defaults', () => {
    const c = readConfig(atlassian, ['jira']);
    expect(c.atlassian).toEqual({
      baseUrl: 'https://example.atlassian.net',
      email: 'someone@example.com',
      apiToken: 'tok',
      confluenceSpace: 'PAY',
    });
    expect(c.bitbucket).toBeUndefined();
  });

  it('prefers a Bitbucket access token, then an API token, then an app password', () => {
    const bb = (env: Record<string, string>) => readConfig(env, ['bitbucket']).bitbucket!;
    expect(bb({ BITBUCKET_ACCESS_TOKEN: 'x' }).authorization).toBe('Bearer x');
    expect(bb({ BITBUCKET_API_TOKEN: 'y', ATLASSIAN_EMAIL: 'a@b.c' }).authorization).toBe(
      `Basic ${Buffer.from('a@b.c:y').toString('base64')}`,
    );
    expect(bb({ BITBUCKET_USERNAME: 'u', BITBUCKET_APP_PASSWORD: 'p' }).authorization).toBe(
      `Basic ${Buffer.from('u:p').toString('base64')}`,
    );
    expect(bb({ BITBUCKET_ACCESS_TOKEN: 'x' })).toMatchObject({
      workspace: 'changeguard-demo',
      repo: 'payment-service',
      mainBranch: 'main',
    });
  });

  it('siteUrl keeps an explicit scheme', () => {
    expect(siteUrl('http://localhost:8080/')).toBe('http://localhost:8080');
  });
});
