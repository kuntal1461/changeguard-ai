import { describe, expect, it } from 'vitest';
import { copy } from './copy';

describe('copy.panel.versionLine', () => {
  it('says "first seen" only for an unmerged v1', () => {
    expect(copy.panel.versionLine(1, '16 Dec, 16:10', 1)).toBe(
      'Story v1, first seen 16 Dec, 16:10',
    );
  });
  it('says "last changed" once saves were merged or the story moved on', () => {
    expect(copy.panel.versionLine(1, '16 Dec, 16:11', 2)).toBe(
      'Story v1, last changed 16 Dec, 16:11 · 2 quick saves merged',
    );
    expect(copy.panel.versionLine(2, '16 Dec, 16:13', 1)).toBe(
      'Story v2, last changed 16 Dec, 16:13',
    );
  });
});

describe('fresh-site copy (T-1604)', () => {
  it('never points at statuses a fresh site does not have', () => {
    expect(copy.headline.notApprovedBody).toMatch(/Sign off this version/);
    expect(copy.headline.notApprovedBody).not.toMatch(/QA Approved/);
  });
  it('the empty stale table says how to get a first stale sign-off', () => {
    expect(copy.project.noStaleHint).toMatch(/Sign off this version/);
    expect(copy.project.noStaleHint).toMatch(/Demo tab/);
    expect(copy.project.noStaleHint).not.toMatch(/hash|baseline|evidence/i);
  });
});
