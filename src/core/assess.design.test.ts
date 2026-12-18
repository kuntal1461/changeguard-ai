/** Design drift through the engine (T-1202, FR-37, R16). */
import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSESS_CONFIG } from '../shared/config/defaults';
import { assess, type IssueFacts } from './assess';
import type { DesignDoc } from './design/design-docs';
import { emptyRecord } from './record';
import type { Evidence, EvidenceKind, IssueRecord, Version } from './types';

const version = (v: number, description: string, at: string): Version => ({
  v,
  hash: `h${v}`,
  capturedAt: at,
  by: 'po',
  coalescedSaves: 1,
  fields: { summary: 'UPI limit', description },
  diffFromPrevious: [],
});

const signOff = (kind: EvidenceKind, version = 1): Evidence => ({
  id: kind,
  kind,
  by: kind,
  at: '2026-12-16T10:00:00Z',
  version,
  codeBaseline: { shas: [], prs: [] },
  source: 'button',
  state: 'valid',
});

const record = (versions: Version[], evidence: Evidence[]): IssueRecord => ({
  ...emptyRecord({ issueId: '1', issueKey: 'PAY-2', projectKey: 'PAY' }),
  versions,
  evidence,
});

const page = (versions: Array<[number, string]>): DesignDoc => ({
  ref: '42',
  kind: 'page',
  title: 'Limits design',
  base: 'https://x.atlassian.net/wiki',
  versions: versions.map(([version, at]) => ({ version, at })),
});

const facts = (designDocs: DesignDoc[]): IssueFacts => ({
  status: 'In QA',
  fixVersions: [],
  linkedTests: [],
  echoes: [],
  designDocs,
});

const NOW = '2026-12-16T15:00:00Z';
const v1 = version(1, 'Maximum transaction amount is 1,00,000.', '2026-12-16T08:00:00Z');

describe('assess with design docs', () => {
  it('turns QA amber and fires R16 when the design page is edited after QA signed off', () => {
    const edited = page([
      [3, '2026-12-16T09:00:00Z'],
      [4, '2026-12-16T12:00:00Z'],
    ]);
    const r = assess(record([v1], [signOff('qa')]), facts([edited]), DEFAULT_ASSESS_CONFIG, NOW);
    expect(r.evidence[0]).toMatchObject({
      state: 'possibly-stale',
      staleCause: 'design',
      staleSince: { at: '2026-12-16T12:00:00Z' },
    });
    expect(r.assessment.drift).toEqual(['design']);
    expect(r.assessment.rules.find((x) => x.id === 'R16')?.reason).toBe(
      '"Limits design" changed (v3 → v4) after QA sign-off',
    );
  });

  it('makes the design review stale when the design page changes after it', () => {
    const edited = page([
      [3, '2026-12-16T09:00:00Z'],
      [4, '2026-12-16T12:00:00Z'],
    ]);
    const r = assess(
      record([v1], [signOff('design-review')]),
      facts([edited]),
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(r.evidence[0]).toMatchObject({ state: 'stale', staleCause: 'design' });
    expect(r.assessment.rules.map((x) => x.id)).toContain('R16');
  });

  it('makes the design review stale and lists the doc to update when the story changes', () => {
    const v2 = version(2, 'Maximum transaction amount is 50,000.', '2026-12-16T11:00:00Z');
    const r = assess(
      record([v1, v2], [signOff('design-review')]),
      facts([page([[3, '2026-12-16T09:00:00Z']])]),
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(r.evidence[0]).toMatchObject({ state: 'stale', staleCause: 'requirement' });
    expect(r.assessment.rules.find((x) => x.id === 'R16')?.reason).toBe(
      'The story changed after design review (v1 → v2); update the design',
    );
    expect(r.assessment.impact).toContainEqual({
      kind: 'design',
      pageId: '42',
      title: 'Limits design',
      action: 'Update',
    });
  });

  it('changes nothing when the design did not change after the sign-off', () => {
    const r = assess(
      record([v1], [signOff('qa')]),
      facts([page([[3, '2026-12-16T09:00:00Z']])]),
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(r.evidence[0]!.state).toBe('valid');
    expect(r.assessment.rules).toEqual([]);
  });
});
