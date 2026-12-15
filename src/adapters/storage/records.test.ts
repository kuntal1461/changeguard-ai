import { describe, expect, it } from 'vitest';
import { MemoryStore } from './memory';
import { createRecordStore, MAX_VALUE_BYTES, recordKey, RecordTooLargeError } from './records';
import { emptyRecord } from '../../core/record';
import type { IssueRecord } from '../../core/types';

const base = () => emptyRecord({ issueId: '10102', issueKey: 'PAY-102', projectKey: 'PAY' });
const path = (i: number) => `src/main/java/com/example/payments/limits/service/LimitRule${i}.java`;
const longText = (words: number) => Array.from({ length: words }, (_, i) => `word${i}`).join(' ');

/** Worst realistic record: every cap full, long text on many evidenced versions. */
function heavyRecord(): IssueRecord {
  const versions = Array.from({ length: 30 }, (_, i) => ({
    v: i + 1,
    hash: 'f'.repeat(64),
    capturedAt: '2026-12-15T10:00:00Z',
    by: '5b10a2844c20165700ede21g',
    reason: 'Compliance asked for a lower cap on standard accounts',
    coalescedSaves: 3,
    fields: {
      summary: longText(15),
      description: longText(800),
      acceptanceCriteria: longText(300),
      labels: ['a', 'b'],
    },
    acItems: Array.from({ length: 8 }, (_, j) => ({ id: `AC-${j + 1}`, text: longText(35) })),
    diffFromPrevious: [
      {
        field: 'description' as const,
        class: 'material' as const,
        numbers: ['100000 → 50000'],
        conditions: ['+exempt'],
      },
    ],
  }));
  const evidence = [5, 12, 18, 30].map((v, i) => ({
    id: `e${i}`,
    kind: 'qa' as const,
    by: '5b10a2844c20165700ede21g',
    at: '2026-12-15T10:00:00Z',
    version: v,
    codeBaseline: {
      shas: Array.from({ length: 20 }, () => 'a'.repeat(40)),
      prs: [{ id: 41, headSha: 'b'.repeat(40) }],
    },
    source: 'status:QA Approved',
    state: 'valid' as const,
  }));
  return {
    ...base(),
    versions,
    evidence,
    code: {
      source: 'bitbucket',
      prs: Array.from({ length: 4 }, (_, i) => ({
        id: i,
        title: longText(12),
        state: 'MERGED' as const,
        headSha: 'c'.repeat(40),
        files: Array.from({ length: 140 }, (_, j) => path(j)),
      })),
      events: Array.from({ length: 60 }, (_, i) => ({
        at: '2026-12-15T10:00:00Z',
        type: 'push' as const,
        sha: 'd'.repeat(40),
        message: longText(20),
        branch: 'feature/PAY-102-limit',
        files: Array.from({ length: 12 }, (_, j) => path(j + i)),
        class: 'material' as const,
        highRisk: true,
      })),
    },
    audit: Array.from({ length: 60 }, () => ({
      at: '2026-12-15T10:00:00Z',
      type: 'version' as const,
      detail: longText(15),
    })),
  };
}

describe('recordKey', () => {
  it('is issue:{projectKey}:{issueId}', () => {
    expect(recordKey('PAY', '10102')).toBe('issue:PAY:10102');
  });
});

describe('record store (in-memory)', () => {
  it('returns undefined for an issue never seen', async () => {
    const records = createRecordStore(new MemoryStore());
    expect(await records.load('PAY', '1')).toBeUndefined();
  });

  it('saves under issue:{projectKey}:{issueId} and loads it back', async () => {
    const kv = new MemoryStore();
    const records = createRecordStore(kv);
    await records.save(base());
    expect(kv.keys()).toEqual(['issue:PAY:10102']);
    expect(await records.load('PAY', '10102')).toEqual(base());
  });

  it('applies the caps on save', async () => {
    const records = createRecordStore(new MemoryStore());
    const saved = await records.save(heavyRecord());
    expect(saved.versions).toHaveLength(20);
    expect(saved.code.events).toHaveLength(50);
    expect(saved.audit).toHaveLength(50);
    expect(saved.code.prs.every((p) => p.files!.length === 100)).toBe(true);
    expect(await records.load('PAY', '10102')).toEqual(saved);
  });

  it('keeps a full 20-version record under the storage value limit', async () => {
    const saved = await createRecordStore(new MemoryStore()).save(heavyRecord());
    const bytes = new TextEncoder().encode(JSON.stringify(saved)).length;
    expect(bytes).toBeLessThan(MAX_VALUE_BYTES);
  });

  it('refuses a record that is still too large after capping, instead of losing it silently', async () => {
    const r = heavyRecord();
    r.code.prs = Array.from({ length: 60 }, (_, i) => ({ ...r.code.prs[0]!, id: i }));
    await expect(createRecordStore(new MemoryStore()).save(r)).rejects.toBeInstanceOf(
      RecordTooLargeError,
    );
  });

  it('removes a record', async () => {
    const kv = new MemoryStore();
    const records = createRecordStore(kv);
    await records.save(base());
    await records.remove('PAY', '10102');
    expect(kv.keys()).toEqual([]);
  });
});

describe('MemoryStore', () => {
  it('stores copies, so later changes to the object do not leak in', async () => {
    const kv = new MemoryStore();
    const value = { a: [1] };
    await kv.set('k', value);
    value.a.push(2);
    expect(await kv.get('k')).toEqual({ a: [1] });
  });
});
