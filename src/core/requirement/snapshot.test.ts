import { describe, expect, it } from 'vitest';
import { hashFields, snapshot, versionFor } from './snapshot';
import { normaliseFields } from './normalise';
import type { Version } from '../types';

const raw = {
  summary: 'Daily transfer limit',
  description: 'Limit is 100000',
  acceptanceCriteria: '- Blocks above limit\n- Shows the limit',
  components: [{ name: 'Limits' }],
  fixVersions: [{ name: '2.4' }],
  priority: { name: 'High' },
  labels: ['payments'],
};
const meta = { capturedAt: '2026-12-15T10:00:00Z', by: 'acc-1' };
const T = 0.6;

describe('hashFields', () => {
  it('is stable regardless of key order and list order', () => {
    const a = normaliseFields(raw);
    const b = normaliseFields({ ...raw, labels: ['payments'], components: [{ name: 'Limits' }] });
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as typeof a;
    expect(hashFields(reordered)).toBe(hashFields(a));
    expect(hashFields(b)).toBe(hashFields(a));
    expect(hashFields(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('snapshot', () => {
  it('splits AC items and hashes the fields', () => {
    const s = snapshot(normaliseFields(raw), undefined, T);
    expect(s.acItems).toEqual([
      { id: 'AC-1', text: 'Blocks above limit' },
      { id: 'AC-2', text: 'Shows the limit' },
    ]);
    expect(s.hash).toBe(hashFields(s.fields));
  });
});

describe('versionFor', () => {
  const first = versionFor(undefined, snapshot(normaliseFields(raw), undefined, T), meta)!;

  it('creates v1 when there is no previous version', () => {
    expect(first).toMatchObject({
      v: 1,
      by: 'acc-1',
      capturedAt: meta.capturedAt,
      coalescedSaves: 1,
      diffFromPrevious: [],
    });
    expect(first.fields?.description).toBe('Limit is 100000');
  });

  it('gives no new version when only status or assignee changed (not tracked)', () => {
    const issueWithStatus = { ...raw, status: 'In QA', assignee: 'acc-9' };
    const again = snapshot(normaliseFields(issueWithStatus), first.acItems, T);
    expect(versionFor(first, again, { ...meta, capturedAt: '2026-12-15T11:00:00Z' })).toBeNull();
  });

  it('gives a new version when the description changes', () => {
    const changed = snapshot(
      normaliseFields({ ...raw, description: 'Limit is 50000' }),
      first.acItems,
      T,
    );
    const v2: Version | null = versionFor(first, changed, {
      capturedAt: '2026-12-16T09:00:00Z',
      by: 'acc-2',
    });
    expect(v2).toMatchObject({ v: 2, by: 'acc-2', coalescedSaves: 1 });
    expect(v2!.hash).not.toBe(first.hash);
  });

  it('keeps AC ids from the previous version', () => {
    const reworded = snapshot(
      normaliseFields({
        ...raw,
        acceptanceCriteria: '- New item\n- Blocks above the limit\n- Shows the limit',
      }),
      first.acItems,
      T,
    );
    expect(reworded.acItems?.map((i) => i.id)).toEqual(['AC-3', 'AC-1', 'AC-2']);
  });

  it('stores the diff it is given', () => {
    const changed = snapshot(normaliseFields({ ...raw, summary: 'Limit' }), first.acItems, T);
    const diff = [{ field: 'summary' as const, class: 'editorial' as const }];
    expect(versionFor(first, changed, meta, diff)!.diffFromPrevious).toEqual(diff);
  });
});
