/**
 * T-1603: builds ChangeGuard's demo data (docs/requirements.md §6) on a Jira/Confluence site
 * and the Bitbucket repo, replaying worked examples A (PAY-102, 94 Critical) and B (PAY-118,
 * 76 High). See scripts/README.md.
 *
 * Usage (Node 22.18+ / 24 runs .ts directly):
 *   npm run seed:demo                  # dry run (default): print the plan, no network
 *   npm run seed:demo -- --check       # read-only checks against the site and repo
 *   npm run seed:demo -- --apply       # write (skips what already exists)
 *   options: --phase=setup,baseline,drift  --only=jira,confluence,bitbucket
 *
 * Environment variables (read at runtime only; never stored, logged or committed):
 *   ATLASSIAN_SITE          your-site.atlassian.net
 *   ATLASSIAN_EMAIL         the Atlassian account the API token belongs to
 *   ATLASSIAN_API_TOKEN     API token from id.atlassian.com → Security → API tokens
 *   CONFLUENCE_SPACE_KEY    optional, default PAY
 *   BITBUCKET_WORKSPACE     optional, default changeguard-demo
 *   BITBUCKET_REPO          optional, default payment-service
 *   BITBUCKET_MAIN_BRANCH   optional, default main
 *   BITBUCKET_ACCESS_TOKEN  repository/workspace access token (Bearer), or instead:
 *   BITBUCKET_API_TOKEN     Atlassian API token with Bitbucket scopes, used with
 *   BITBUCKET_EMAIL         (defaults to ATLASSIAN_EMAIL)
 *   BITBUCKET_USERNAME + BITBUCKET_APP_PASSWORD   legacy app password, if still enabled
 *   BITBUCKET_COMMIT_AUTHOR optional, "Name <email>" for the demo commits
 */
import { BitbucketSeeder } from './seed/bitbucket.ts';
import { ConfluenceSeeder } from './seed/confluence.ts';
import { parseArgs, readConfig, type SeedConfig } from './seed/config.ts';
import { createHttp } from './seed/http.ts';
import { JiraSeeder, type Outcome } from './seed/jira.ts';
import { buildPlan, describeStep, systemOf, type Step, type System } from './seed/plan.ts';

const log = (line: string) => console.log(line);
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

const HELP = `Usage: node scripts/seed-demo.ts [--dry-run | --check | --apply] [--phase=setup,baseline,drift] [--only=jira,confluence,bitbucket]
  --dry-run  (default) print the steps; no network, no credentials needed
  --check    read-only checks: project, issue types, statuses, fields, permissions, space, repo
  --apply    run the steps; anything that already exists is skipped
See scripts/README.md for the environment variables.`;

interface Seeders {
  jira?: JiraSeeder;
  confluence?: ConfluenceSeeder;
  bitbucket?: BitbucketSeeder;
}

function seedersFor(config: SeedConfig): Seeders {
  const s: Seeders = {};
  if (config.atlassian) {
    const { baseUrl, email, apiToken, confluenceSpace } = config.atlassian;
    const http = createHttp(
      baseUrl,
      `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`,
    );
    s.jira = new JiraSeeder(http, log);
    s.confluence = new ConfluenceSeeder(http, baseUrl, confluenceSpace);
  }
  if (config.bitbucket) {
    s.bitbucket = new BitbucketSeeder(
      createHttp('https://api.bitbucket.org', config.bitbucket.authorization),
      config.bitbucket,
      log,
    );
  }
  return s;
}

async function preflight(seeders: Seeders): Promise<boolean> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const systems = [
    ['Jira', seeders.jira],
    ['Confluence', seeders.confluence],
    ['Bitbucket', seeders.bitbucket],
  ] as const;
  for (const [name, s] of systems) {
    if (!s) continue;
    try {
      const r = await s.preflight();
      errors.push(...r.errors);
      warnings.push(...r.warnings);
      log(`${name}: ${r.errors.length ? `${r.errors.length} problem(s)` : 'ok'}`);
    } catch (err) {
      // One system failing (e.g. 401) must not hide the others' results.
      const text = err instanceof Error ? err.message : String(err);
      const short = text
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200);
      errors.push(`${name}: ${short}`);
      log(`${name}: failed`);
    }
  }
  for (const w of warnings) log(`warning: ${w}`);
  for (const e of errors) log(`error: ${e}`);
  if (!errors.length) log('Checks passed.');
  return errors.length === 0;
}

function need<T>(value: T | undefined, system: string): T {
  if (!value) throw new Error(`${system} is not configured`);
  return value;
}

async function runStep(step: Step, s: Seeders): Promise<Outcome> {
  switch (step.kind) {
    case 'jira.version':
      return need(s.jira, 'Jira').ensureVersion(step.name);
    case 'jira.linkType':
      return need(s.jira, 'Jira').ensureLinkType(step.name, step.inward, step.outward);
    case 'jira.issue':
      return need(s.jira, 'Jira').ensureIssue(step.issue);
    case 'jira.link':
      return need(s.jira, 'Jira').ensureLink(step.link);
    case 'jira.transition': {
      const jira = need(s.jira, 'Jira');
      return jira.once(step.issue, step.id, (key) => jira.transition(key, step.to));
    }
    case 'jira.edit': {
      const jira = need(s.jira, 'Jira');
      return jira.once(step.issue, step.id, (key) => jira.editDescription(key, step.description));
    }
    case 'jira.comment': {
      const jira = need(s.jira, 'Jira');
      return jira.once(step.issue, step.id, (key) => jira.comment(key, step.text));
    }
    case 'jira.remoteLink': {
      const page = await need(s.confluence, 'Confluence').findPage(step.pageTitle);
      if (!page)
        throw new Error(
          `Confluence page "${step.pageTitle}" not found; run the setup phase with Confluence first`,
        );
      return need(s.jira, 'Jira').remoteLink(step.issue, page, step.relationship);
    }
    case 'confluence.space':
      return need(s.confluence, 'Confluence').ensureSpace(step.name);
    case 'confluence.page':
      return need(s.confluence, 'Confluence').ensurePage(step.page);
    case 'bitbucket.commit':
      return need(s.bitbucket, 'Bitbucket').ensureCommit(step.commit);
    case 'bitbucket.pr':
      return need(s.bitbucket, 'Bitbucket').ensurePr(step.pr);
    case 'bitbucket.merge':
      return need(s.bitbucket, 'Bitbucket').merge(step.number, step.title);
    case 'wait':
      await sleep(step.seconds);
      return 'done';
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    log(HELP);
    return 0;
  }
  const plan = buildPlan({ phases: args.phases, ...(args.only ? { only: args.only } : {}) });

  if (args.mode === 'dry-run') {
    log(
      `Dry run: ${plan.length} steps (phases: ${args.phases.join(', ')}). Nothing is sent. Use --apply to write.`,
    );
    plan.forEach((step, i) =>
      log(`${String(i + 1).padStart(3)}. [${step.phase}] ${describeStep(step)}`),
    );
    return 0;
  }

  // Remote links need Confluence lookups, so Jira brings Confluence along.
  const systems = new Set<System>(plan.map(systemOf).filter((x): x is System => x !== undefined));
  if (systems.has('jira')) systems.add('confluence');
  const seeders = seedersFor(readConfig(process.env, [...systems]));
  const ok = await preflight(seeders);
  if (args.mode === 'check') return ok ? 0 : 1;
  if (!ok) {
    log('Fix the errors above, then run --apply again. Nothing was written.');
    return 1;
  }

  await seeders.jira?.cleanUpPlaceholders();
  let changedSinceWait = false;
  for (const [i, step] of plan.entries()) {
    const label = `${String(i + 1).padStart(3)}. [${step.phase}] ${describeStep(step)}`;
    if (step.kind === 'wait' && !changedSinceWait) {
      log(`${label} … skipped (nothing changed)`);
      continue;
    }
    log(label);
    try {
      const outcome = await runStep(step, seeders);
      if (step.kind === 'wait') changedSinceWait = false;
      else if (outcome === 'done') changedSinceWait = true;
      log(`     ${outcome === 'done' ? 'done' : 'already there, skipped'}`);
    } catch (e) {
      log(`     failed: ${e instanceof Error ? e.message : String(e)}`);
      log('Stopped. Fix the cause and run the same command again: finished steps are skipped.');
      return 1;
    }
  }
  log('Seed finished. Open PAY-102 and PAY-118 to check the worked examples.');
  return 0;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
