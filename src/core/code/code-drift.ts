/**
 * Step 7 of the change engine (FR-9, FR-12, architecture.md "Step 7"): code events after a
 * piece of evidence. Material events make QA, product and UAT evidence stale; minor ones
 * (tests, docs, CI only) do not. A commit already in the evidence's baseline (e.g. the merge
 * of the approved PR head) is not drift. Unknown file lists count as material. Pure.
 */
import type { CodeEvent, Evidence, EvidenceKind } from '../types';
import { inBaseline } from './baseline';
import { shaMatch } from './sha';
import { coveredSince } from '../evidence/lifecycle';
import { classifyFiles } from './paths';

/** Evidence kinds that code changes can make stale. */
export const CODE_SENSITIVE: ReadonlySet<EvidenceKind> = new Set(['qa', 'product', 'uat']);

export interface PathSettings {
  minorPaths: readonly string[];
  highRiskPaths: readonly string[];
}

export interface CodeDrift {
  stale: boolean;
  /** The first material change after the evidence. */
  first?: { sha: string; at: string };
  /** Material events, one per commit, in time order. */
  material: CodeEvent[];
  minor: CodeEvent[];
  shas: string[];
  /** Known files touched by the material events, de-duplicated. */
  files: string[];
  /** True when at least one material event had no file list. */
  unknownFiles: boolean;
  highRiskFiles: string[];
}

export function codeDriftFor(
  evidence: Evidence,
  events: readonly CodeEvent[],
  paths: PathSettings,
): CodeDrift {
  const empty: CodeDrift = {
    stale: false,
    material: [],
    minor: [],
    shas: [],
    files: [],
    unknownFiles: false,
    highRiskFiles: [],
  };
  if (!CODE_SENSITIVE.has(evidence.kind)) return empty;

  // after the sign-off, or after a later "not material" dismissal
  const covered = coveredSince(evidence);
  const signedAt = Date.parse(covered);
  // Event times are commit times: a commit pushed after the sign-off can carry an earlier
  // time. Without a dismissal, a commit newer than the approved head of its branch is new code
  // too. (A dismissal accepted the code up to its time, so then only time counts.)
  const headAt = new Map<string, number>();
  if (covered === evidence.at)
    for (const e of events) {
      if (!e.branch || !evidence.codeBaseline.shas.some((s) => shaMatch(s, e.sha))) continue;
      headAt.set(e.branch, Math.max(headAt.get(e.branch) ?? -Infinity, Date.parse(e.at)));
    }
  const newerThanHead = (e: CodeEvent) => {
    const head = e.branch !== undefined ? headAt.get(e.branch) : undefined;
    return head !== undefined && Date.parse(e.at) > head;
  };
  const after = events
    .filter(
      (e) =>
        (Date.parse(e.at) > signedAt || newerThanHead(e)) &&
        !inBaseline(evidence.codeBaseline, e.sha),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const seen: string[] = [];
  const material: CodeEvent[] = [];
  const minor: CodeEvent[] = [];
  const files = new Set<string>();
  const highRisk = new Set<string>();
  let unknownFiles = false;

  // A pull request event can arrive before the push of the same commit and carries no file
  // list; the push does. Use the files any event knows for that commit.
  const knownFiles = (e: CodeEvent) =>
    e.files ?? events.find((o) => o.files !== undefined && shaMatch(o.sha, e.sha))?.files;

  for (const raw of after) {
    if (seen.some((s) => shaMatch(s, raw.sha))) continue;
    seen.push(raw.sha);
    const known = knownFiles(raw);
    const e: CodeEvent = known ? { ...raw, files: known } : raw;
    const c = classifyFiles(e.files, paths.minorPaths, paths.highRiskPaths);
    const classified: CodeEvent = { ...e, class: c.class, highRisk: c.highRisk };
    if (c.class === 'minor') {
      minor.push(classified);
      continue;
    }
    material.push(classified);
    if (e.files === undefined) unknownFiles = true;
    e.files?.forEach((f) => files.add(f));
    c.highRiskFiles.forEach((f) => highRisk.add(f));
  }

  const first = material[0];
  return {
    stale: material.length > 0,
    ...(first ? { first: { sha: first.sha, at: first.at } } : {}),
    material,
    minor,
    shas: material.map((e) => e.sha),
    files: [...files],
    unknownFiles,
    highRiskFiles: [...highRisk],
  };
}
