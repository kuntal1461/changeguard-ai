/**
 * The change engine in one call (architecture.md steps 3–9): record + issue facts + config + now
 * → updated evidence states and a fresh assessment. Every surface (panel, triggers, Rovo, MCP,
 * release gate) goes through this, so they always agree. Pure: time comes in as `now`.
 */
import { shaMatch } from './code/sha';
import { codeDriftFor, CODE_SENSITIVE, type CodeDrift, type PathSettings } from './code/code-drift';
import type { DesignDoc } from './design/design-docs';
import { designDriftFor, designDriftReason } from './design/design-drift';
import { applyDrift, coveredVersion } from './evidence/lifecycle';
import { buildImpactSet, type ImpactSources } from './impact/impact-set';
import { classifyAll, type ClassifyConfig } from './requirement/classify';
import { diffVersions, tokens } from './requirement/diff';
import type { LinkedTest, RequirementChange, RiskContext } from './risk/context';
import { scoreRisk, type ScoreConfig } from './risk/score';
import type {
  Assessment,
  DriftType,
  Echo,
  Evidence,
  IsoTime,
  IssueRecord,
  TrackedFields,
  Version,
} from './types';

export interface AssessConfig extends PathSettings {
  classify: ClassifyConfig;
  score: ScoreConfig;
  lateStageStatuses: readonly string[];
  scopeGrowthRatio: number;
  scopeGrowthMinWords: number;
}

/** Facts read from Jira at assessment time (not stored in the record). */
export interface IssueFacts {
  status: string;
  fixVersions: ReadonlyArray<{ name: string; released: boolean }>;
  linkedTests: readonly LinkedTest[];
  /** Echoes found by the echo worker for the current version. */
  echoes: readonly Echo[];
  names?: Readonly<Record<string, string>>;
  designDrift?: { reason: string };
  /** Linked design docs with their versions (FR-36); drives design drift and R16 (FR-37). */
  designDocs?: readonly DesignDoc[];
  deploymentDrift?: { shas: readonly string[]; inferred?: true };
  /** Linked tests, sub-tasks, children, dependents, pages and PR files for the impact set. */
  related?: Omit<ImpactSources, 'changedAcIds'>;
}

export interface AssessResult {
  evidence: Evidence[];
  assessment: Assessment;
  context: RiskContext;
}

const TEXT_FIELDS = ['summary', 'description', 'acceptanceCriteria'] as const;

function wordCount(fields: TrackedFields | undefined): number {
  return TEXT_FIELDS.reduce((n, f) => {
    const v = fields?.[f];
    return (
      n + (typeof v === 'string' ? tokens(v).filter((t) => /[\p{L}\p{N}]/u.test(t)).length : 0)
    );
  }, 0);
}

/** Classified changes from version `from` to the latest. Falls back to stored diffs when `from` has no full text. */
function changesSince(
  versions: readonly Version[],
  from: number,
  cfg: ClassifyConfig,
): RequirementChange[] {
  const base = versions.find((v) => v.v === from);
  const latest = versions[versions.length - 1];
  if (!latest || latest.v <= from) return [];
  if (base?.fields && latest.fields) {
    const diffs = diffVersions(
      { fields: base.fields, ...(base.acItems ? { acItems: base.acItems } : {}) },
      { fields: latest.fields, ...(latest.acItems ? { acItems: latest.acItems } : {}) },
    );
    const classified = classifyAll(diffs, cfg);
    return diffs.map((d, i) => ({ diff: classified[i]!, before: d.before, after: d.after }));
  }
  return versions
    .filter((v) => v.v > from)
    .flatMap((v) => v.diffFromPrevious.map((diff) => ({ diff, before: '', after: '' })));
}

/** The first version after `from` whose change was material (for "stale since"). */
const firstMaterialAfter = (versions: readonly Version[], from: number) =>
  versions.find((v) => v.v > from && v.diffFromPrevious.some((d) => d.class === 'material'));

/** Requirement version that was current at time `at`. */
const versionAt = (versions: readonly Version[], at: IsoTime) =>
  [...versions].reverse().find((v) => Date.parse(v.capturedAt) <= Date.parse(at))?.v ??
  versions[0]?.v ??
  0;

export function assess(
  record: IssueRecord,
  facts: IssueFacts,
  cfg: AssessConfig,
  now: IsoTime,
): AssessResult {
  const versions = record.versions;
  const current = versions[versions.length - 1];
  const currentV = current?.v ?? 0;

  // 1. Update each live piece of evidence: requirement drift and code drift, earliest cause first.
  const drifts: Array<{ evidence: Evidence; drift: CodeDrift }> = [];
  const evidence = record.evidence.map((e) => {
    if (e.state === 'superseded') return e;
    const reqChanges = changesSince(versions, coveredVersion(e), cfg.classify);
    const reqMaterial = reqChanges.some((c) => c.diff.class === 'material');
    const reqSince = reqMaterial
      ? (firstMaterialAfter(versions, coveredVersion(e)) ?? current)
      : undefined;
    const code = codeDriftFor(e, record.code.events, cfg);
    if (CODE_SENSITIVE.has(e.kind)) drifts.push({ evidence: e, drift: code });

    const candidates = [
      reqSince && {
        at: reqSince.capturedAt,
        drift: {
          cause: 'requirement' as const,
          material: true,
          since: { version: reqSince.v, at: reqSince.capturedAt },
        },
      },
      code.first && {
        at: code.first.at,
        drift: {
          cause: 'code' as const,
          material: true,
          since: { sha: code.first.sha, at: code.first.at },
        },
      },
      facts.designDocs?.length ? designDriftFor(e, facts.designDocs) : null,
    ].filter((c): c is NonNullable<typeof c> => Boolean(c));
    candidates.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    return candidates.reduce((acc, c) => applyDrift(acc, c.drift), e);
  });

  // 2. Requirement changes to explain: since the oldest version a live sign-off still relies on.
  const live = evidence.filter((e) => e.state !== 'superseded');
  const staleReq = live.filter((e) => e.state === 'stale' && e.staleCause === 'requirement');
  const basis = (staleReq.length ? staleReq : live).map(coveredVersion);
  const from = basis.length ? Math.min(...basis) : currentV;
  const requirementChanges = changesSince(versions, from, cfg.classify);
  const baseVersion = versions.find((v) => v.v === from);

  // 3. PRs merged while an older requirement version was current, now materially changed (R15).
  //    Their files join the impact set as "Review" (Step 8, T-0702). One entry per PR.
  const mergedPrs = new Set<number>();
  const builtOnOlder = record.code.events
    .filter((ev) => ev.type === 'pr-merged' && ev.prId !== undefined)
    .map((ev) => {
      // the merge event may carry no files; the push of the same head commit does
      const files =
        ev.files ??
        record.code.events.find((o) => o.files !== undefined && shaMatch(o.sha, ev.sha))?.files;
      return {
        pr: ev.prId!,
        version: versionAt(versions, ev.at),
        ...(files ? { files } : {}),
      };
    })
    .filter(
      (m) =>
        m.version < currentV &&
        changesSince(versions, m.version, cfg.classify).some((c) => c.diff.class === 'material'),
    )
    .filter((m) => !mergedPrs.has(m.pr) && Boolean(mergedPrs.add(m.pr)));
  const mergedOnOlderVersion = builtOnOlder.map(({ pr, version }) => ({ pr, version }));

  // Recompute code drift against the updated evidence (dismissals) for the context.
  const codeDrift = drifts.map(({ evidence: e }) => {
    const updated = evidence.find((x) => x.id === e.id)!;
    return { evidence: updated, drift: codeDriftFor(updated, record.code.events, cfg) };
  });

  // 4. Design drift (R16): design changes after sign-offs, or the story changed after design review.
  const designReason =
    facts.designDrift?.reason ?? designDriftReason(evidence, facts.designDocs ?? [], currentV);

  const context: RiskContext = {
    currentVersion: currentV,
    status: facts.status,
    lateStageStatuses: cfg.lateStageStatuses,
    fixVersions: facts.fixVersions,
    evidence,
    ...(facts.names ? { names: facts.names } : {}),
    requirementChanges,
    ...(baseVersion?.fields && current?.fields && from < currentV
      ? { textWords: { before: wordCount(baseVersion.fields), after: wordCount(current.fields) } }
      : {}),
    scopeGrowthRatio: cfg.scopeGrowthRatio,
    scopeGrowthMinWords: cfg.scopeGrowthMinWords,
    linkedTests: facts.linkedTests,
    echoes: facts.echoes,
    codeDrift,
    highRiskPaths: cfg.highRiskPaths,
    mergedOnOlderVersion,
    ...(designReason ? { designDrift: { reason: designReason } } : {}),
    ...(facts.deploymentDrift ? { deploymentDrift: facts.deploymentDrift } : {}),
  };

  const scored = scoreRisk(context, cfg.score);
  const changedAcIds = requirementChanges
    .filter((c) => c.diff.acId && c.diff.class !== 'cosmetic')
    .map((c) => c.diff.acId!);
  // A material story change lists the linked design docs as "Update" (FR-37).
  const designs = requirementChanges.some((c) => c.diff.class === 'material')
    ? (facts.designDocs ?? []).map((d) =>
        d.kind === 'page' ? { pageId: d.ref, title: d.title } : { path: d.title, title: d.title },
      )
    : [];
  const impact = scored.rules.length
    ? buildImpactSet({
        ...(facts.related ?? {}),
        designs,
        changedAcIds,
        mergedOnOlderVersion: builtOnOlder,
      })
    : // with nothing to flag, an issue with no linked code still gets its likely areas (FR-44)
      buildImpactSet({
        ...(facts.related?.likelyAreas ? { likelyAreas: facts.related.likelyAreas } : {}),
      });
  const drift = new Set<DriftType>();
  for (const e of evidence) if (e.state !== 'superseded' && e.staleCause) drift.add(e.staleCause);

  return {
    evidence,
    context,
    assessment: {
      version: currentV,
      score: scored.score,
      band: scored.band,
      drift: [...drift],
      rules: scored.rules,
      impact,
      echoes: [...facts.echoes],
      computedAt: now,
    },
  };
}
