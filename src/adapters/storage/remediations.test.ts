import { describe, expect, it } from 'vitest';
import { MemoryStore } from './memory';
import { createRemediationLog } from './remediations';
import { createRuleFeedbackLog } from './rule-feedback';

describe('remediation log (T-1001)', () => {
  it('remembers tasks per version + code state and keeps the last 20 states', async () => {
    const kv = new MemoryStore();
    const log = createRemediationLog(kv);
    await log.remember('1', 'v2|a', 'PAY-10', 'PAY-901');
    await log.remember('1', 'v2|a', 'PAY-11', 'PAY-902');
    expect(await log.created('1', 'v2|a')).toEqual({ 'PAY-10': 'PAY-901', 'PAY-11': 'PAY-902' });
    expect(await log.created('1', 'v3|a')).toEqual({});
    for (let i = 0; i < 25; i++) await log.remember('1', `v${i + 10}|a`, 'PAY-10', `PAY-${i}`);
    expect(await log.created('1', 'v2|a')).toEqual({});
    expect(kv.keys()).toEqual(['remediation:1']);
  });
});

describe('rule feedback log (T-0603)', () => {
  it('keeps the last 50 entries and marks undo', async () => {
    const kv = new MemoryStore();
    const log = createRuleFeedbackLog(kv);
    const entry = (id: string) => ({
      id,
      rule: 'R9',
      from: 1,
      to: 0.75,
      by: 'me',
      at: '2026-12-16T10:00:00Z',
      issueId: '1',
      issueKey: 'PAY-1',
    });
    for (let i = 0; i < 55; i++) await log.add('PAY', entry(`f${i}`));
    expect((await log.list('PAY')).map((e) => e.id)[0]).toBe('f5');
    await log.markUndone('PAY', 'f54', { by: 'me', at: '2026-12-16T11:00:00Z' });
    expect((await log.list('PAY')).at(-1)?.undone).toEqual({
      by: 'me',
      at: '2026-12-16T11:00:00Z',
    });
  });
});
