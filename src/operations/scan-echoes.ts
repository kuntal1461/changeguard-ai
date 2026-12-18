/**
 * Echo worker body (FR-14, T-0703, architecture.md "Step 5"): for one queued version, search
 * other issues in the project (JQL `text ~`, every number form) and, when switched on,
 * Confluence pages (CQL) for each value the requirement removed; keep a hit only when its text
 * really still holds the value, with the matched line; exclude the issue itself; cap at 10;
 * store the echoes on the assessment and re-score (R11). Runs as the app, inside a time budget.
 */
import type { ConfluenceSearchPort } from '../adapters/confluence/cql';
import { echoCql } from '../adapters/confluence/cql';
import type { EchoJob } from '../adapters/queue/echo-queue';
import type { EchoScanLog } from '../adapters/storage/echo-scans';
import { echoJql, type JiraTextSearchPort } from '../adapters/jira/text-search';
import {
  echoSignature,
  matchedLine,
  mergeEchoes,
  type EchoValue,
} from '../core/impact/echo-values';
import type { Echo, IssueRecord } from '../core/types';
import type { TrackingDeps } from './deps';
import { assessWithEchoes, refreshIssue } from './refresh-issue';
import { ensureSetup, readTrackedIssue } from './setup';

export interface EchoScanDeps extends TrackingDeps {
  textSearch: JiraTextSearchPort;
  confluence: ConfluenceSearchPort;
  scans: EchoScanLog;
}

/** Hits asked for per value and product (more than the cap: some are dropped on checking). */
const HITS_PER_SEARCH = 20;
/** Stop starting new searches after this long; the 10 echoes found so far are kept. */
export const ECHO_BUDGET_MS = 20_000;

export type EchoScanOutcome =
  { status: 'skipped'; reason: string } | { status: 'done'; echoes: Echo[]; partial: boolean };

const withTitle = (title: string) => (title ? { title } : {});

export async function scanEchoes(deps: EchoScanDeps, job: EchoJob): Promise<EchoScanOutcome> {
  const record = await deps.records.load(job.projectKey, job.issueId);
  const latest = record?.versions[record.versions.length - 1];
  if (!record || !latest) return { status: 'skipped', reason: 'no record' };
  // A newer version queued its own search.
  if (latest.v !== job.version) return { status: 'skipped', reason: 'newer version' };

  const global = await ensureSetup(deps);
  const { issue, project, acFieldId } = await readTrackedIssue(deps, global, job.issueId);
  const { values } = assessWithEchoes(record, issue, project, deps.now());
  if (echoSignature(latest.v, values) !== job.signature)
    return { status: 'skipped', reason: 'values changed' };

  const started = Date.parse(deps.now());
  const overBudget = () => Date.parse(deps.now()) - started > ECHO_BUDGET_MS;
  const extraFields = acFieldId ? [acFieldId] : [];
  const found: Echo[] = [];
  let partial = false;

  const searchIssues = async (value: EchoValue) => {
    const hits = await deps.textSearch.search(
      echoJql(issue.projectKey, issue.key, value.forms),
      HITS_PER_SEARCH,
      extraFields,
    );
    // Counts only (no text): shows whether Jira's search or the line check dropped a hit.
    let kept = 0;
    for (const hit of hits) {
      if (hit.key === issue.key || hit.id === issue.id) continue;
      const line = matchedLine(hit.text, value);
      if (!line) continue;
      found.push({
        kind: 'issue',
        key: hit.key,
        ...withTitle(hit.summary),
        value: value.value,
        line,
      });
      kept++;
    }
    deps.log?.(
      `ChangeGuard ${issue.key}: echo search (${value.kind}, ${value.forms.length} forms) matched ${hits.length} issues, kept ${kept}`,
    );
  };
  const searchPages = async (value: EchoValue) => {
    if (!deps.confluence.enabled) return;
    const hits = await deps.confluence.search(echoCql(value.forms), HITS_PER_SEARCH);
    deps.log?.(
      `ChangeGuard ${issue.key}: page echo search (${value.kind}, ${value.forms.length} forms) matched ${hits.length} pages`,
    );
    for (const hit of hits) {
      const line = matchedLine(hit.text, value);
      if (line)
        found.push({
          kind: 'page',
          pageId: hit.pageId,
          ...withTitle(hit.title),
          value: value.value,
          line,
        });
    }
  };

  for (const value of values) {
    for (const search of [searchIssues, searchPages]) {
      if (overBudget()) {
        partial = true;
        break;
      }
      try {
        await search(value);
      } catch (err) {
        // One failed search (bad query, a product not installed) must not lose the others.
        partial = true;
        deps.log?.(
          `ChangeGuard ${issue.key}: echo search failed (${value.kind}${err instanceof Error && 'status' in err ? `, status ${String((err as { status?: unknown }).status)}` : ''})`,
        );
      }
    }
  }

  const echoes = mergeEchoes(found);
  const fresh: IssueRecord | undefined = await deps.records.load(job.projectKey, job.issueId);
  if (!fresh || fresh.versions[fresh.versions.length - 1]?.v !== job.version)
    return { status: 'skipped', reason: 'newer version' };
  await refreshIssue(deps, fresh, issue, project, [], { echoes });
  // A partial search stays "queued", so a later edit or push queues it again after a while.
  await deps.scans.set(job.issueId, {
    signature: job.signature,
    state: partial ? 'queued' : 'done',
    at: deps.now(),
  });
  deps.log?.(
    `ChangeGuard ${issue.key}: ${echoes.length} echo(es) for v${job.version}${partial ? ' (partial)' : ''}`,
  );
  return { status: 'done', echoes, partial };
}
