import { describe, expect, it } from 'vitest';
import { pay102Assessed, pay118Assessed, pay118Current } from '../../../test/fixtures/records';
import { blockFacts, gateBlockers, gateMaterialShas, overrideCovers } from './release-gate';

describe('release gate rules', () => {
  it('blocks on a stale sign-off when the band is High or Critical', () => {
    const r = pay102Assessed();
    expect(r.assessment?.band).toBe('Critical');
    expect(gateBlockers(r).map((e) => e.kind)).toEqual(['qa']);
    expect(gateBlockers(pay118Assessed()).map((e) => e.kind)).toEqual(['qa']);
  });

  it('lets current issues, unknown issues and low bands through', () => {
    expect(gateBlockers(pay118Current())).toEqual([]);
    expect(gateBlockers(undefined)).toEqual([]);
    const r = pay102Assessed();
    r.assessment = { ...r.assessment!, band: 'Medium' };
    expect(gateBlockers(r)).toEqual([]);
  });

  it('describes the block for requirement and code drift', () => {
    const a = pay102Assessed();
    expect(blockFacts(gateBlockers(a)[0]!, a)).toEqual({
      kind: 'qa',
      from: 2,
      sha: 'a1b2c3',
      now: 3,
      commitsSince: 0,
    });
    const b = pay118Assessed();
    expect(blockFacts(gateBlockers(b)[0]!, b)).toMatchObject({ from: 1, now: 1, commitsSince: 1 });
  });

  it('an override covers only its version and the sign-offs it named', () => {
    const r = pay102Assessed();
    const blockers = gateBlockers(r);
    const ids = blockers.map((e) => e.id);
    expect(overrideCovers({ version: 3, signOffIds: ids }, r, blockers)).toBe(true);
    expect(overrideCovers({ version: 2, signOffIds: ids }, r, blockers)).toBe(false);
    expect(overrideCovers({ version: 3, signOffIds: [] }, r, blockers)).toBe(false);
    expect(overrideCovers(undefined, r, blockers)).toBe(false);
  });

  it('invalidates an override after a new material commit, including one arriving with an older timestamp', () => {
    const r = pay118Assessed();
    const blockers = gateBlockers(r);
    const override = {
      version: 1,
      signOffIds: blockers.map((e) => e.id),
      materialShas: gateMaterialShas(r),
    };
    expect(overrideCovers(override, r, blockers)).toBe(true);
    const event = r.code.events[0]!;
    r.code.events.push({ ...event, sha: 'minor456', class: 'minor' });
    expect(overrideCovers(override, r, blockers)).toBe(true);
    r.code.events.push({ ...event, sha: 'abcdef1', at: '2026-12-12T09:00:00Z', class: 'material' });
    expect(overrideCovers(override, r, blockers)).toBe(false);
  });

  it('allows a repeated material SHA and checks newer material events for legacy overrides', () => {
    const r = pay118Assessed();
    const blockers = gateBlockers(r);
    const override = {
      version: 1,
      signOffIds: blockers.map((e) => e.id),
      materialShas: gateMaterialShas(r),
    };
    r.code.events.push({ ...r.code.events[0]! });
    expect(overrideCovers(override, r, blockers)).toBe(true);
    const legacy = {
      version: 1,
      signOffIds: blockers.map((e) => e.id),
      at: '2026-12-16T00:00:00Z',
    };
    expect(overrideCovers(legacy, r, blockers)).toBe(true);
    r.code.events.push({ ...r.code.events[0]!, sha: 'abcdef2', at: '2026-12-17T00:00:00Z' });
    expect(overrideCovers(legacy, r, blockers)).toBe(false);
  });
});
