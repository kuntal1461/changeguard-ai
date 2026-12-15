/**
 * The issue record (architecture.md "Data model and storage") and its storage caps.
 * Pure: the caps come in as a parameter (shared/config CAPS in production).
 */
import type { IssueRecord, Version } from './types';

export interface RecordCaps {
  versions: number;
  codeEvents: number;
  auditEntries: number;
  echoes: number;
  filesPerPr: number;
}

export function emptyRecord(
  ids: Pick<IssueRecord, 'issueId' | 'issueKey' | 'projectKey'>,
): IssueRecord {
  return {
    ...ids,
    versions: [],
    code: { source: 'bitbucket', prs: [], events: [] },
    evidence: [],
    audit: [],
  };
}

const capFiles = (files: string[] | undefined, max: number) =>
  files === undefined ? undefined : files.slice(0, max);

/**
 * Keep at most `caps.versions` versions: every version with evidence (the diff baseline),
 * then the most recent. Full text stays only on the latest and evidenced versions.
 */
function capVersions(
  versions: readonly Version[],
  evidenced: ReadonlySet<number>,
  max: number,
): Version[] {
  const latest = versions[versions.length - 1]?.v;
  const keep = new Set<number>(versions.filter((v) => evidenced.has(v.v)).map((v) => v.v));
  if (latest !== undefined) keep.add(latest);
  for (let i = versions.length - 1; i >= 0 && keep.size < max; i--) keep.add(versions[i]!.v);

  return versions
    .filter((v) => keep.has(v.v))
    .map((v) => {
      if (v.v === latest || evidenced.has(v.v)) return v;
      const slim: Version = { ...v };
      delete slim.fields;
      delete slim.acItems;
      return slim;
    });
}

/** Apply the storage caps. Returns a new record; the input is not changed. */
export function applyCaps(record: IssueRecord, caps: RecordCaps): IssueRecord {
  const evidenced = new Set(record.evidence.map((e) => e.version));
  const withFiles = <T extends { files?: string[] }>(item: T): T => {
    const files = capFiles(item.files, caps.filesPerPr);
    return files === undefined ? item : { ...item, files };
  };
  return {
    ...record,
    versions: capVersions(record.versions, evidenced, caps.versions),
    code: {
      ...record.code,
      prs: record.code.prs.map(withFiles),
      events: record.code.events.slice(-caps.codeEvents).map(withFiles),
    },
    audit: record.audit.slice(-caps.auditEntries),
    ...(record.assessment
      ? {
          assessment: {
            ...record.assessment,
            echoes: record.assessment.echoes.slice(0, caps.echoes),
          },
        }
      : {}),
  };
}
