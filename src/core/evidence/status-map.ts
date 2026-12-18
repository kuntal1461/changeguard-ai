/**
 * Status → evidence kind (FR-6). Matched by status name, lower-case and trimmed, so teams
 * need no setup; a project can override the map. Pure.
 */
import type { EvidenceKind } from '../types';

/** Compare configured status names with the names used in Jira workflows. */
export const sameStatus = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

export function evidenceKindFor(
  status: string,
  map: Readonly<Record<string, EvidenceKind>>,
): EvidenceKind | undefined {
  return map[status.trim().toLowerCase()];
}

/** A changelog item as Jira sends it. Typed loosely: its `toString` key clashes with Object's method. */
export type ChangelogItem = Readonly<Record<string, unknown>>;

const str = (item: ChangelogItem, key: string) =>
  Object.prototype.hasOwnProperty.call(item, key) && typeof item[key] === 'string'
    ? (item[key] as string)
    : undefined;

/** The status change in an issue-updated changelog, if any. */
export function statusTransition(
  changelog: { items?: readonly ChangelogItem[] } | undefined,
): { from: string; to: string } | undefined {
  const item = changelog?.items?.find((i) => i['fieldId'] === 'status' || i['field'] === 'status');
  const to = item && str(item, 'toString');
  if (!to) return undefined;
  return { from: str(item, 'fromString') ?? '', to };
}
