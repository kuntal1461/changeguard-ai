import { describe, expect, it } from 'vitest';
import {
  createCodeConnectionStore,
  MAX_REPOS,
  MAX_UNLINKED,
  type StoredUnlinked,
} from './code-connection';
import { MemoryStore } from './memory';

const item = (sha: string, over: Partial<StoredUnlinked> = {}): StoredUnlinked => ({
  repo: 'w/r',
  host: 'bitbucket',
  sha,
  at: '2026-12-17T10:00:00Z',
  message: 'Fix it',
  branch: 'main',
  ...over,
});

describe('code connection store', () => {
  it('keeps the most recently active repositories', async () => {
    const s = createCodeConnectionStore(new MemoryStore());
    for (let i = 0; i < MAX_REPOS + 2; i++) {
      await s.updateRepo(`w/r${i}`, () => ({
        repo: `w/r${i}`,
        host: 'github',
        firstSeenAt: 'x',
        lastDeliveryAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
        deliveries: 1,
        recent: [],
      }));
    }
    const repos = await s.repos();
    expect(repos).toHaveLength(MAX_REPOS);
    expect(repos.some((r) => r.repo === 'w/r0')).toBe(false);
  });

  it('stores unlinked changes once, shortened and capped, and removes them by repo and commit', async () => {
    const s = createCodeConnectionStore(new MemoryStore());
    await s.addUnlinked([
      item('a'.repeat(40), {
        message: `${'x'.repeat(400)}\nbody`,
        files: Array.from({ length: 40 }, (_, i) => `f${i}`),
      }),
    ]);
    await s.addUnlinked([item('a'.repeat(40), { message: 'again' })]);
    let list = await s.unlinked();
    expect(list).toHaveLength(1);
    expect(list[0]!.message).toBe('again');

    await s.addUnlinked([
      item('b'.repeat(40), {
        message: `${'y'.repeat(400)}\nbody`,
        files: Array.from({ length: 40 }, (_, i) => `f${i}`),
      }),
    ]);
    list = await s.unlinked();
    expect(list[1]!.message).toHaveLength(300);
    expect(list[1]!.files).toHaveLength(30);

    await s.removeUnlinked('w/r', 'a'.repeat(7));
    expect((await s.unlinked()).map((u) => u.sha)).toEqual(['b'.repeat(40)]);

    await s.addUnlinked(
      Array.from({ length: MAX_UNLINKED + 5 }, (_, i) => item(i.toString(16).padStart(40, '0'))),
    );
    expect(await s.unlinked()).toHaveLength(MAX_UNLINKED);
  });

  it('removes a PR or a commit with the same id separately', async () => {
    const s = createCodeConnectionStore(new MemoryStore());
    const sha = 'c'.repeat(40);
    const commit = item(sha);
    const pr = {
      ...item(sha),
      prId: 7,
      pr: { id: 7, title: 't', state: 'OPEN' as const, action: 'opened' as const },
    };
    await s.addUnlinked([commit, pr]);
    await s.removeUnlinked('w/r', sha, 7);
    expect((await s.unlinked()).map((u) => u.pr?.id)).toEqual([undefined]);
    await s.addUnlinked([pr]);
    await s.removeUnlinked('w/r', sha);
    expect((await s.unlinked()).map((u) => u.pr?.id)).toEqual([7]);
  });

  it('keeps decisions and the code area map per project', async () => {
    const s = createCodeConnectionStore(new MemoryStore());
    expect(await s.decisions('PAY')).toEqual({ rejected: [], confirmed: [] });
    await s.saveDecisions('PAY', { rejected: ['a|PAY-1', 'a|PAY-1'], confirmed: [] });
    expect((await s.decisions('PAY')).rejected).toEqual(['a|PAY-1']);
    expect(await s.decisions('OPS')).toEqual({ rejected: [], confirmed: [] });
    await s.saveAreas('PAY', { Payments: { 'app/src/': 2 } });
    expect(await s.areas('PAY')).toEqual({ Payments: { 'app/src/': 2 } });
    expect(await s.areas('OPS')).toEqual({});
  });
});
