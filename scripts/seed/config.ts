/**
 * Command-line flags and environment variables for scripts/seed-demo.ts. Pure: the caller
 * passes `process.argv` and `process.env` in. Credentials come ONLY from the environment.
 */
import { PHASES, type Phase, type System } from './plan.ts';

export type Mode = 'dry-run' | 'check' | 'apply';

export interface Args {
  mode: Mode;
  phases: Phase[];
  only?: System[];
  help: boolean;
}

const SYSTEMS: readonly System[] = ['jira', 'confluence', 'bitbucket'];

function list<T extends string>(value: string, allowed: readonly T[], flag: string): T[] {
  const items = value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  const bad = items.filter((v) => !(allowed as readonly string[]).includes(v));
  if (bad.length || items.length === 0)
    throw new Error(`${flag} takes a comma-separated list of: ${allowed.join(', ')}`);
  return items as T[];
}

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = { mode: 'dry-run', phases: [...PHASES], help: false };
  let modeFlags = 0;
  for (const arg of argv) {
    const [flag, value] = arg.includes('=')
      ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)]
      : [arg, undefined];
    if (flag === '--dry-run' || flag === '--check' || flag === '--apply') {
      args.mode = flag.slice(2) as Mode;
      modeFlags++;
    } else if (flag === '--phase' && value !== undefined)
      args.phases = list(value, PHASES, '--phase');
    else if (flag === '--only' && value !== undefined) args.only = list(value, SYSTEMS, '--only');
    else if (flag === '--help' || flag === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg} (try --help)`);
  }
  if (modeFlags > 1) throw new Error('Use only one of --dry-run, --check, --apply');
  return args;
}

export interface AtlassianConfig {
  /** https://your-site.atlassian.net, no trailing slash. */
  baseUrl: string;
  email: string;
  apiToken: string;
  confluenceSpace: string;
}

export interface BitbucketConfig {
  workspace: string;
  repo: string;
  mainBranch: string;
  /** Authorization header value. */
  authorization: string;
  /** "Name <email>" for commits, optional. */
  author?: string;
}

export interface SeedConfig {
  atlassian?: AtlassianConfig;
  bitbucket?: BitbucketConfig;
}

type Env = Readonly<Record<string, string | undefined>>;

const basic = (user: string, secret: string) =>
  `Basic ${Buffer.from(`${user}:${secret}`).toString('base64')}`;

export function siteUrl(site: string): string {
  const trimmed = site.trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Reads the variables the chosen systems need. Throws one error naming every missing variable
 * (never echoing a value).
 */
export function readConfig(env: Env, systems: readonly System[]): SeedConfig {
  const missing: string[] = [];
  const get = (name: string) => {
    const v = env[name]?.trim();
    if (!v) missing.push(name);
    return v ?? '';
  };
  const config: SeedConfig = {};

  if (systems.includes('jira') || systems.includes('confluence')) {
    const site = get('ATLASSIAN_SITE');
    const email = get('ATLASSIAN_EMAIL');
    const apiToken = get('ATLASSIAN_API_TOKEN');
    config.atlassian = {
      baseUrl: site ? siteUrl(site) : '',
      email,
      apiToken,
      confluenceSpace: env.CONFLUENCE_SPACE_KEY?.trim() || 'PAY',
    };
  }

  if (systems.includes('bitbucket')) {
    const token = env.BITBUCKET_ACCESS_TOKEN?.trim();
    const bbEmail = env.BITBUCKET_EMAIL?.trim() || env.ATLASSIAN_EMAIL?.trim();
    const bbApiToken = env.BITBUCKET_API_TOKEN?.trim();
    const user = env.BITBUCKET_USERNAME?.trim();
    const appPassword = env.BITBUCKET_APP_PASSWORD?.trim();
    let authorization = '';
    if (token) authorization = `Bearer ${token}`;
    else if (bbEmail && bbApiToken) authorization = basic(bbEmail, bbApiToken);
    else if (user && appPassword) authorization = basic(user, appPassword);
    else
      missing.push(
        'BITBUCKET_ACCESS_TOKEN (or BITBUCKET_API_TOKEN with BITBUCKET_EMAIL/ATLASSIAN_EMAIL)',
      );
    config.bitbucket = {
      workspace: env.BITBUCKET_WORKSPACE?.trim() || 'changeguard-demo',
      repo: env.BITBUCKET_REPO?.trim() || 'payment-service',
      mainBranch: env.BITBUCKET_MAIN_BRANCH?.trim() || 'main',
      authorization,
      ...(env.BITBUCKET_COMMIT_AUTHOR?.trim()
        ? { author: env.BITBUCKET_COMMIT_AUTHOR.trim() }
        : {}),
    };
  }

  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  return config;
}
