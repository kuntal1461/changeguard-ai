import { describe, expect, it } from 'vitest';
import { FakeJira } from '../adapters/jira/fake';
import { createConfigStore } from '../adapters/storage/config';
import { MemoryStore } from '../adapters/storage/memory';
import { ensureSetup, rememberProject } from './setup';

describe('ensureSetup', () => {
  it('keeps the known project keys when it re-checks for the AC field (no AC field on the site)', async () => {
    const jira = new FakeJira();
    jira.fields = [{ id: 'summary', name: 'Summary' }];
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ projectKeys: ['PAY'], detectedAt: '2026-12-15T00:00:00Z' });
    const deps = { jira, config, now: () => '2026-12-17T00:00:00Z' };
    const next = await ensureSetup(deps);
    expect(next).toEqual({ projectKeys: ['PAY'], detectedAt: '2026-12-17T00:00:00Z' });
    expect(await config.getGlobal()).toEqual(next);
  });

  it('adds the AC field when it appears, still keeping the project keys', async () => {
    const jira = new FakeJira();
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ projectKeys: ['PAY'], detectedAt: '2026-12-15T00:00:00Z' });
    const next = await ensureSetup({ jira, config, now: () => '2026-12-17T00:00:00Z' });
    expect(next).toMatchObject({ projectKeys: ['PAY'], acFieldId: 'customfield_10050' });
  });

  it('rememberProject adds a project once and keeps the rest', async () => {
    const config = createConfigStore(new MemoryStore());
    await config.setGlobal({ detectedAt: '2026-12-17T00:00:00Z' });
    await rememberProject({ config }, {}, 'PAY');
    await rememberProject({ config }, {}, 'PAY');
    expect(await config.getGlobal()).toEqual({
      detectedAt: '2026-12-17T00:00:00Z',
      projectKeys: ['PAY'],
    });
  });
});
