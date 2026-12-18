/**
 * Owners and teams (T-1501, FR-32): which teams own the issue and the linked items and echoes
 * in the assessment, so the panel can say "tell the Checkout team". Teams come from the
 * project (Jira space) each item lives in. Pure.
 */
import type { Assessment } from '../types';

export interface TeamRef {
  id: string;
  name: string;
  url?: string;
}

export interface TeamToTell extends TeamRef {
  /** Issue keys this team owns among the issue, its impact items and echoes. */
  items: string[];
}

const projectOf = (key: string) => key.split('-')[0]!.toUpperCase();

function keysOf(issueKey: string, a: Assessment | undefined): string[] {
  const keys = [
    issueKey,
    ...(a?.impact ?? []).flatMap((i) => (i.key ? [i.key] : [])),
    ...(a?.echoes ?? []).flatMap((e) => (e.kind === 'issue' && e.key ? [e.key] : [])),
  ].map((k) => k.toUpperCase());
  return [...new Set(keys)];
}

/** Project keys to ask the graph about: the issue's own first, then linked items', capped. */
export function projectsToAsk(
  projectKey: string,
  a: Assessment | undefined,
  max: number,
): string[] {
  const projects = [
    projectKey.toUpperCase(),
    ...keysOf(projectKey + '-1', a)
      .slice(1)
      .map(projectOf),
  ];
  return [...new Set(projects)].slice(0, max);
}

export function teamsToTell(
  issueKey: string,
  a: Assessment | undefined,
  teamsByProject: ReadonlyMap<string, readonly TeamRef[]>,
): TeamToTell[] {
  const out = new Map<string, TeamToTell>();
  for (const key of keysOf(issueKey, a)) {
    for (const t of teamsByProject.get(projectOf(key)) ?? []) {
      const entry = out.get(t.id) ?? { ...t, items: [] };
      if (!entry.items.includes(key)) entry.items.push(key);
      out.set(t.id, entry);
    }
  }
  return [...out.values()];
}
