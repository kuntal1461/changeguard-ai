import { describe, expect, it } from 'vitest';
import { applyCaps, emptyRecord } from './record';
import type { CodeEvent, Evidence, IssueRecord, Version } from './types';

const CAPS = { versions: 20, codeEvents: 50, auditEntries: 50, echoes: 10, filesPerPr: 100 };
const files = (n: number) => Array.from({ length: n }, (_, i) => `src/payment/file-${i}.ts`);

const version = (v: number): Version => ({
  v,
  hash: `h${v}`,
  capturedAt: `2026-12-${String(1 + (v % 28)).padStart(2, '0')}T10:00:00Z`,
  by: 'ed-1',
  coalescedSaves: 1,
  fields: { description: `text ${v}` },
  acItems: [{ id: 'AC-1', text: `ac ${v}` }],
  diffFromPrevious: [],
});
const evidence = (v: number): Evidence => ({
  id: `e${v}`,
  kind: 'qa',
  by: 'qa-1',
  at: '2026-12-10T10:00:00Z',
  version: v,
  codeBaseline: { shas: [], prs: [] },
  source: 'status:QA Approved',
  state: 'valid',
});
const event = (i: number): CodeEvent => ({
  at: `2026-12-10T10:${String(i % 60).padStart(2, '0')}:00Z`,
  type: 'push',
  sha: `sha${i}`,
  class: 'material',
  highRisk: false,
  files: files(150),
});

function bigRecord(): IssueRecord {
  return {
    ...emptyRecord({ issueId: '10102', issueKey: 'PAY-102', projectKey: 'PAY' }),
    versions: Array.from({ length: 25 }, (_, i) => version(i + 1)),
    evidence: [evidence(2)],
    code: {
      source: 'bitbucket',
      prs: [{ id: 41, title: 'Limit', state: 'MERGED', headSha: 'abc', files: files(130) }],
      events: Array.from({ length: 70 }, (_, i) => event(i)),
    },
    audit: Array.from({ length: 80 }, (_, i) => ({
      at: '2026-12-10T10:00:00Z',
      type: 'version' as const,
      detail: `a${i}`,
    })),
    assessment: {
      version: 25,
      score: 94,
      band: 'Critical',
      drift: ['requirement'],
      rules: [],
      impact: [],
      echoes: Array.from({ length: 15 }, (_, i) => ({
        kind: 'issue' as const,
        key: `PAY-${i}`,
        value: '100000',
      })),
      computedAt: '2026-12-16T10:00:00Z',
    },
  };
}

describe('emptyRecord', () => {
  it('starts with no versions, evidence, code or audit', () => {
    expect(emptyRecord({ issueId: '1', issueKey: 'PAY-1', projectKey: 'PAY' })).toEqual({
      issueId: '1',
      issueKey: 'PAY-1',
      projectKey: 'PAY',
      versions: [],
      code: { source: 'bitbucket', prs: [], events: [] },
      evidence: [],
      audit: [],
    });
  });
});

describe('applyCaps', () => {
  const capped = applyCaps(bigRecord(), CAPS);

  it('keeps at most 20 versions: the evidenced ones plus the most recent', () => {
    expect(capped.versions).toHaveLength(20);
    expect(capped.versions.map((v) => v.v)).toEqual([
      2,
      ...Array.from({ length: 19 }, (_, i) => i + 7),
    ]);
  });

  it('keeps full text only on the latest and evidenced versions', () => {
    const withText = capped.versions.filter((v) => v.fields !== undefined).map((v) => v.v);
    expect(withText).toEqual([2, 25]);
    expect(capped.versions.find((v) => v.v === 10)!.acItems).toBeUndefined();
    expect(capped.versions.find((v) => v.v === 10)!.hash).toBe('h10');
  });

  it('keeps the last 50 code events and 50 audit entries, and 10 echoes', () => {
    expect(capped.code.events).toHaveLength(50);
    expect(capped.code.events[0]!.sha).toBe('sha20');
    expect(capped.audit).toHaveLength(50);
    expect(capped.audit[49]!.detail).toBe('a79');
    expect(capped.assessment!.echoes).toHaveLength(10);
  });

  it('caps file lists at 100 paths per PR and per code event', () => {
    expect(capped.code.prs[0]!.files).toHaveLength(100);
    expect(capped.code.events.every((e) => e.files!.length === 100)).toBe(true);
  });

  it('leaves unknown file lists unknown (they count as material)', () => {
    const r = bigRecord();
    r.code.events = [{ ...event(1), files: undefined }];
    expect(applyCaps(r, CAPS).code.events[0]!.files).toBeUndefined();
  });

  it('does not change a record already under the caps, and never mutates input', () => {
    const small = {
      ...emptyRecord({ issueId: '1', issueKey: 'PAY-1', projectKey: 'PAY' }),
      versions: [version(1)],
    };
    expect(applyCaps(small, CAPS)).toEqual(small);
    const big = bigRecord();
    applyCaps(big, CAPS);
    expect(big.versions).toHaveLength(25);
  });
});
