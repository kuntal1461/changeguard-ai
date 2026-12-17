/**
 * Component-to-code map (FR-44, T-1303): from the files of commits and PRs linked to issues,
 * learn which folders each Jira component maps to, so an issue with no linked code still gets
 * a "likely code area" in its impact set. Pure.
 */

/** Component → area ("payment-service/src/payment/") → files seen there. */
export type CodeAreaMap = Record<string, Record<string, number>>;

export const MAX_COMPONENTS = 30;
export const MAX_AREAS_PER_COMPONENT = 20;
const MAX_DEPTH = 4;

/** Repository name (last part of "workspace/repo") + the file's folder, at most four levels deep. */
export function areaOf(repo: string | undefined, path: string): string | undefined {
  const parts = path.split('/').filter(Boolean);
  if (parts.length < 2) return undefined;
  const dirs = parts.slice(0, -1).slice(0, MAX_DEPTH);
  const name = repo ? repo.split('/').filter(Boolean).pop() : undefined;
  return `${name ? `${name}/` : ''}${dirs.join('/')}/`;
}

const top = (areas: Record<string, number>, n: number) =>
  Object.fromEntries(
    Object.entries(areas)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, n),
  );

/** Add one change's files to the map for each of the issue's components. */
export function learnAreas(
  map: CodeAreaMap,
  components: readonly string[],
  repo: string | undefined,
  files: readonly string[],
): CodeAreaMap {
  const areas = files.flatMap((f) => areaOf(repo, f) ?? []);
  if (!components.length || !areas.length) return map;
  const next: CodeAreaMap = { ...map };
  for (const component of components) {
    const counts = { ...(next[component] ?? {}) };
    for (const a of areas) counts[a] = (counts[a] ?? 0) + 1;
    next[component] = top(counts, MAX_AREAS_PER_COMPONENT);
  }
  const names = Object.keys(next);
  if (names.length <= MAX_COMPONENTS) return next;
  const total = (c: string) => Object.values(next[c] ?? {}).reduce((n, x) => n + x, 0);
  const keep = new Set(
    names.sort((a, b) => total(b) - total(a) || a.localeCompare(b)).slice(0, MAX_COMPONENTS),
  );
  return Object.fromEntries(Object.entries(next).filter(([c]) => keep.has(c)));
}

/** Areas seen at least `minCount` times for these components, most used first. */
export function likelyAreas(
  map: CodeAreaMap,
  components: readonly string[],
  max = 2,
  minCount = 2,
): string[] {
  const sum = new Map<string, number>();
  for (const c of components)
    for (const [area, n] of Object.entries(map[c] ?? {})) sum.set(area, (sum.get(area) ?? 0) + n);
  return [...sum]
    .filter(([, n]) => n >= minCount)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, max)
    .map(([area]) => area);
}
