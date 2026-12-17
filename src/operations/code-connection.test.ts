import { describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import { createCodeConnectionStore } from '../adapters/storage/code-connection';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { createRecordStore } from '../adapters/storage/records';
import { DEFAULT_PROJECT_CONFIG } from '../shared/config/defaults';
import { PAY_102_LIVE } from '../../test/fixtures/agent';
import { pay102Assessed } from '../../test/fixtures/records';
import { componentsOf, likelyAreasFor, noteActivity } from './code-connection';
import { refreshIssue } from './refresh-issue';

const noCode = () => {
  const r = pay102Assessed();
  r.code = { ...r.code, events: [], prs: [] };
  r.versions[r.versions.length - 1]!.fields!.components = ['Payments'];
  return r;
};

describe('componentsOf', () => {
  it('reads the stored story first, then the raw Jira field', () => {
    expect(componentsOf(noCode())).toEqual(['Payments']);
    expect(componentsOf(undefined, [{ name: 'B' }, { name: 'A' }])).toEqual(['A', 'B']);
  });
});

describe('likely code area (T-1303)', () => {
  it('is given only to an issue with no linked code', async () => {
    const store = createCodeConnectionStore(new MemoryStore());
    await store.saveAreas('PAY', { Payments: { 'payment-service/src/payment/': 4 } });
    expect(await likelyAreasFor(store, noCode())).toEqual(['payment-service/src/payment/']);
    expect(await likelyAreasFor(store, pay102Assessed())).toEqual([]);
    expect(await likelyAreasFor(undefined, noCode())).toEqual([]);
  });

  it('shows up in the impact set after re-assessment', async () => {
    const kv = new MemoryStore();
    const store = createCodeConnectionStore(kv);
    await store.saveAreas('PAY', { Payments: { 'payment-service/src/payment/': 4 } });
    const jira = new FakeJira();
    const deps = {
      jira,
      records: createRecordStore(kv),
      config: createConfigStore(kv),
      now: () => '2026-12-17T10:00:00Z',
      newId: () => 'x',
      codeConnection: store,
    };
    const out = await refreshIssue(deps, noCode(), PAY_102_LIVE, DEFAULT_PROJECT_CONFIG);
    expect(out.assessment!.impact).toContainEqual({
      kind: 'file',
      path: 'payment-service/src/payment/',
      action: 'Check',
    });
  });
});

describe('noteActivity', () => {
  it('drops an unlinked commit once a later delivery links it', async () => {
    const store = createCodeConnectionStore(new MemoryStore());
    const base = { repo: 'w/r', host: 'github' as const, at: '2026-12-17T10:00:00Z', learned: [] };
    const sha = 'a'.repeat(40);
    await noteActivity(store, {
      ...base,
      commits: [{ sha, at: base.at, linked: false }],
      unlinked: [{ repo: 'w/r', host: 'github', sha, at: base.at, message: 'x', branch: 'main' }],
    });
    expect(await store.unlinked()).toHaveLength(1);
    await noteActivity(store, {
      ...base,
      commits: [{ sha, at: base.at, linked: true }],
      unlinked: [],
    });
    expect(await store.unlinked()).toEqual([]);
    expect((await store.repos())[0]!.recent[0]!.linked).toBe(true);
  });

  it('logs and carries on when storage fails', async () => {
    const logs: string[] = [];
    const broken = createCodeConnectionStore({
      get: async () => {
        throw new Error('down');
      },
      set: async () => undefined,
      delete: async () => undefined,
    });
    await noteActivity(
      broken,
      { repo: 'w/r', host: 'github', at: 'x', commits: [], unlinked: [], learned: [] },
      (m) => logs.push(m),
    );
    expect(logs[0]).toMatch(/not updated/);
  });
});
