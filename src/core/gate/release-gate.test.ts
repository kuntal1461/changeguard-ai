import { describe, expect, it } from 'vitest';
import { pay102Assessed, pay118Assessed, pay118Current } from '../../../test/fixtures/records';
import { blockFacts, gateBlockers, overrideCovers } from './release-gate';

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
});
