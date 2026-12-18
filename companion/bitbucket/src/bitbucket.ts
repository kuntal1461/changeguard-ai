import { asApp, route, routeFromAbsolute, type Route } from '@forge/api';
import type { PullRequestFacts } from './checks';

export interface CheckEvent {
  workspace: { uuid: string };
  repository: { uuid: string };
  pullrequest: { id: number };
  mergeProperties?: { commitMessage?: string };
}

interface PullRequest {
  title: string;
  source: { branch: { name: string }; commit: { hash: string } };
}
interface Commit {
  message: string;
}
interface DiffStat {
  old?: { path?: string };
  new?: { path?: string };
}

async function read<T>(path: Route): Promise<T> {
  const result = await asApp().requestBitbucket(path);
  if (!result.ok) throw new Error('Bitbucket pull request read failed');
  return (await result.json()) as T;
}

/** Follow only Bitbucket API pagination for the requested type of read. */
async function pages<T>(
  first: Route,
  endpoint: RegExp,
): Promise<{ values: T[]; complete: boolean }> {
  const values: T[] = [];
  let path = first;
  for (let i = 0; i < 3; i++) {
    const page = await read<{ values: T[]; next?: string }>(path);
    values.push(...page.values);
    if (values.length > 100) return { values: values.slice(0, 100), complete: false };
    if (!page.next) return { values, complete: true };
    const next = new URL(page.next);
    if (
      next.origin !== 'https://api.bitbucket.org' ||
      !endpoint.test(decodeURIComponent(next.pathname))
    )
      return { values, complete: false };
    path = routeFromAbsolute(page.next);
  }
  return { values, complete: false };
}

export async function readPullRequest(
  event: CheckEvent,
  withDiff: boolean,
): Promise<PullRequestFacts> {
  const { workspace, repository, pullrequest } = event;
  const pr = await read<PullRequest>(
    route`/2.0/repositories/${workspace.uuid}/${repository.uuid}/pullrequests/${pullrequest.id}`,
  );
  const commits = await pages<Commit>(
    route`/2.0/repositories/${workspace.uuid}/${repository.uuid}/pullrequests/${pullrequest.id}/commits?pagelen=50`,
    new RegExp(`^/2\\.0/repositories/[^/]+/[^/]+/pullrequests/${pullrequest.id}/commits$`),
  ).catch(() => ({ values: [], complete: false }));
  // An incomplete file list is deliberately unknown, so Jira classifies conservatively.
  const diff = withDiff
    ? await pages<DiffStat>(
        route`/2.0/repositories/${workspace.uuid}/${repository.uuid}/pullrequests/${pullrequest.id}/diffstat?pagelen=50`,
        /^\/2\.0\/repositories\/[^/]+\/[^/]+\/(?:pullrequests\/\d+\/diffstat|diffstat\/[^/]+)$/,
      ).catch(() => undefined)
    : undefined;
  const files =
    diff?.complete && diff.values.every((item) => item.new?.path || item.old?.path)
      ? [
          ...new Set(
            diff.values
              .flatMap((item) => [item.old?.path, item.new?.path])
              .filter((p): p is string => !!p),
          ),
        ]
      : undefined;
  return {
    title: pr.title,
    branch: pr.source.branch.name,
    headSha: pr.source.commit.hash,
    messages: [...commits.values.map((c) => c.message), event.mergeProperties?.commitMessage ?? ''],
    messagesComplete: commits.complete,
    files: files && files.length <= 100 ? files : undefined,
  };
}
