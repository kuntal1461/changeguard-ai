/** Bitbucket Cloud REST 2.0 executor for the seed plan: commits through /src, PRs, merge. */
import type { BitbucketConfig } from './config.ts';
import type { Http } from './http.ts';
import type { Log, Outcome } from './jira.ts';
import {
  MAIN_BRANCH,
  PLACEHOLDER_BRANCH,
  placeholdersNeeded,
  type DemoCommit,
  type DemoPr,
} from './plan.ts';

interface PrJson {
  id: number;
  title: string;
  state: string;
}

const ALL_STATES = 'state=OPEN&state=MERGED&state=DECLINED&state=SUPERSEDED';
const PLACEHOLDER_TITLE = 'ChangeGuard demo placeholder (declined by the seed script)';

export class BitbucketSeeder {
  private readonly repoPath: string;
  /** PR number in the plan → actual PR id. */
  private readonly prIds = new Map<number, number>();

  private readonly http: Http;
  private readonly cfg: BitbucketConfig;
  private readonly log: Log;

  constructor(http: Http, cfg: BitbucketConfig, log: Log) {
    this.http = http;
    this.cfg = cfg;
    this.log = log;
    this.repoPath = `/2.0/repositories/${encodeURIComponent(cfg.workspace)}/${encodeURIComponent(cfg.repo)}`;
  }

  private branch(name: string): string {
    return name === MAIN_BRANCH ? this.cfg.mainBranch : name;
  }

  async preflight(): Promise<{ errors: string[]; warnings: string[] }> {
    const res = await this.http('GET', this.repoPath, { allow: [403, 404] });
    if (res.status !== 200)
      return {
        errors: [
          `Bitbucket repo ${this.cfg.workspace}/${this.cfg.repo} is not reachable with these credentials (HTTP ${res.status}).`,
        ],
        warnings: [],
      };
    return { errors: [], warnings: [] };
  }

  private async head(branch: string): Promise<string | undefined> {
    const res = await this.http<{ target?: { hash: string } }>(
      'GET',
      `${this.repoPath}/refs/branches/${encodeURIComponent(branch)}`,
      { allow: [404] },
    );
    return res.status === 404 ? undefined : res.body.target?.hash;
  }

  private async messagesOn(branch: string): Promise<string[]> {
    const main = this.cfg.mainBranch;
    const exclude = branch === main ? '' : `&exclude=${encodeURIComponent(main)}`;
    const res = await this.http<{ values: Array<{ message: string }> }>(
      'GET',
      `${this.repoPath}/commits/${encodeURIComponent(branch)}?pagelen=100${exclude}`,
      { allow: [404] },
    );
    return res.status === 404 ? [] : res.body.values.map((c) => c.message.trim());
  }

  private async commitFiles(
    branch: string,
    message: string,
    files: Record<string, string>,
    parent?: string,
  ) {
    const form = new FormData();
    form.append('message', message);
    form.append('branch', branch);
    if (parent) form.append('parents', parent);
    if (this.cfg.author) form.append('author', this.cfg.author);
    for (const [path, content] of Object.entries(files)) form.append(path, content);
    await this.http('POST', `${this.repoPath}/src`, { form });
  }

  /** Skips the commit when its branch already has a commit with the same message. */
  async ensureCommit(c: DemoCommit): Promise<Outcome> {
    const branch = this.branch(c.branch);
    const head = await this.head(branch);
    if (head && (await this.messagesOn(branch)).includes(c.message)) return 'skipped';
    const parent = head ?? (await this.head(this.branch(c.from)));
    await this.commitFiles(branch, c.message, c.files, parent);
    const sha = await this.head(branch);
    this.log(
      `  ${branch} is now at ${sha?.slice(0, 12) ?? '?'}${c.standsFor ? ` (the "${c.standsFor}" commit)` : ''}`,
    );
    return 'done';
  }

  private async findPr(title: string): Promise<PrJson | undefined> {
    const q = encodeURIComponent(`title = "${title.replace(/"/g, '\\"')}"`);
    const res = await this.http<{ values: PrJson[] }>(
      'GET',
      `${this.repoPath}/pullrequests?${ALL_STATES}&q=${q}&pagelen=50`,
    );
    return res.body.values.find((p) => p.title === title);
  }

  private async highestPrId(): Promise<number> {
    const res = await this.http<{ values: PrJson[] }>(
      'GET',
      `${this.repoPath}/pullrequests?${ALL_STATES}&sort=-id&pagelen=1`,
    );
    return res.body.values[0]?.id ?? 0;
  }

  private async createPr(title: string, branch: string): Promise<number> {
    const res = await this.http<PrJson>('POST', `${this.repoPath}/pullrequests`, {
      json: {
        title,
        source: { branch: { name: branch } },
        destination: { branch: { name: this.cfg.mainBranch } },
      },
    });
    return res.body.id;
  }

  /** Uses up PR numbers with declined placeholder PRs until the next PR gets `target`. */
  private async advanceTo(target: number): Promise<void> {
    const needed = placeholdersNeeded((await this.highestPrId()) + 1, target);
    if (needed === 0) return;
    this.log(`  using up ${needed} PR number(s) with declined placeholder PRs`);
    if (!(await this.head(PLACEHOLDER_BRANCH))) {
      await this.commitFiles(
        PLACEHOLDER_BRANCH,
        'ChangeGuard demo placeholder',
        {
          '.changeguard-placeholder':
            'Used by scripts/seed-demo.ts to reach PR numbers #41 and #57.\n',
        },
        await this.head(this.cfg.mainBranch),
      );
    }
    for (let i = 0; i < needed; i++) {
      const id = await this.createPr(PLACEHOLDER_TITLE, PLACEHOLDER_BRANCH);
      await this.http('POST', `${this.repoPath}/pullrequests/${id}/decline`);
    }
  }

  async ensurePr(pr: DemoPr): Promise<Outcome> {
    const found = await this.findPr(pr.title);
    if (found) {
      this.prIds.set(pr.number, found.id);
      if (found.id !== pr.number) this.log(`  note: exists as #${found.id}, not #${pr.number}`);
      return 'skipped';
    }
    await this.advanceTo(pr.number);
    const id = await this.createPr(pr.title, pr.branch);
    this.prIds.set(pr.number, id);
    if (id !== pr.number)
      this.log(`  warning: created as #${id}, not #${pr.number} (the repo was already past it)`);
    return 'done';
  }

  async merge(planNumber: number, title: string): Promise<Outcome> {
    const id = this.prIds.get(planNumber) ?? (await this.findPr(title))?.id;
    if (id === undefined) throw new Error(`PR #${planNumber} "${title}" not found`);
    const pr = await this.http<PrJson>('GET', `${this.repoPath}/pullrequests/${id}`);
    if (pr.body.state === 'MERGED') return 'skipped';
    await this.http('POST', `${this.repoPath}/pullrequests/${id}/merge`, {
      json: {
        type: 'pullrequest',
        merge_strategy: 'merge_commit',
        message: `Merged in ${title} (pull request #${id})`,
      },
    });
    return 'done';
  }
}
