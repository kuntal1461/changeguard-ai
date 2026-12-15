/**
 * Snapshot builder (FR-1, FR-2): hash the normalised tracked fields; a new version is
 * stored only when the hash changes. Status, assignee and comments are not tracked, so
 * they never create a version. Pure: time and editor come in as parameters.
 */
import type {
  AccountId,
  AcItem,
  FieldDiff,
  IsoTime,
  TrackedField,
  TrackedFields,
  Version,
} from '../types';
import { sha256Hex } from '../util/sha256';
import { buildAcItems } from './ac-items';

/** Fixed order so the hash never depends on object key order. */
export const FIELD_ORDER: readonly TrackedField[] = [
  'summary',
  'description',
  'acceptanceCriteria',
  'components',
  'fixVersions',
  'priority',
  'labels',
];

export interface Snapshot {
  fields: TrackedFields;
  /** Undefined when the acceptance criteria are free prose (whole-field diff). */
  acItems?: AcItem[];
  hash: string;
}

/** SHA-256 of the tracked fields in canonical form (fixed key order, missing → empty). */
export function hashFields(fields: TrackedFields): string {
  const canonical = FIELD_ORDER.map((key) => {
    const value = fields[key];
    return [key, value === undefined ? '' : value];
  });
  return sha256Hex(JSON.stringify(canonical));
}

/** Normalised fields → snapshot with AC items (ids carried over from the previous version). */
export function snapshot(
  fields: TrackedFields,
  previousAc: AcItem[] | undefined,
  acThreshold: number,
): Snapshot {
  const acText = typeof fields.acceptanceCriteria === 'string' ? fields.acceptanceCriteria : '';
  const acItems = buildAcItems(acText, previousAc, acThreshold);
  return { fields, ...(acItems ? { acItems } : {}), hash: hashFields(fields) };
}

/** The next version, or null when nothing tracked changed. The diff is computed by the caller. */
export function versionFor(
  previous: Version | undefined,
  snap: Snapshot,
  meta: { capturedAt: IsoTime; by: AccountId },
  diffFromPrevious: FieldDiff[] = [],
): Version | null {
  if (previous && previous.hash === snap.hash) return null;
  return {
    v: (previous?.v ?? 0) + 1,
    hash: snap.hash,
    capturedAt: meta.capturedAt,
    by: meta.by,
    coalescedSaves: 1,
    fields: snap.fields,
    ...(snap.acItems ? { acItems: snap.acItems } : {}),
    diffFromPrevious,
  };
}
