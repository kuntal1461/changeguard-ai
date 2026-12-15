/**
 * Sample timelines for the T-0108 spike: the PRD's two worked examples.
 * Removed once the panel reads real records (M3).
 */
import type { TimelineInput } from './timeline-model';

/** Worked example A: the requirement changed after QA approved v2. */
export const SAMPLE_REQUIREMENT_DRIFT: TimelineInput = {
  versions: [
    { v: 1, at: '2026-12-11T10:00:00Z' },
    { v: 2, at: '2026-12-13T09:00:00Z' },
    { v: 3, at: '2026-12-15T10:40:00Z' },
  ],
  codeEvents: [
    { sha: 'a1b2c3d', at: '2026-12-13T15:20:00Z', label: 'push · PR #41', material: true },
  ],
  signOffs: [
    { role: 'Dev', at: '2026-12-12T09:10:00Z', version: 1, codeRef: null, stale: false },
    {
      role: 'QA',
      at: '2026-12-14T16:05:00Z',
      version: 2,
      codeRef: 'a1b2c3d',
      stale: true,
      staleLane: 'requirement',
    },
  ],
};

/** Worked example B: new code landed after QA approved d4e5f6. */
export const SAMPLE_CODE_DRIFT: TimelineInput = {
  versions: [{ v: 1, at: '2026-12-10T09:00:00Z' }],
  codeEvents: [
    { sha: 'd4e5f6a', at: '2026-12-13T12:00:00Z', label: 'push · PR #57', material: true },
    { sha: '9c0d1e2', at: '2026-12-14T17:00:00Z', label: 'tests only', material: false },
    {
      sha: '7a8b9cd',
      at: '2026-12-15T09:20:00Z',
      label: 'push: Refactor limit rounding',
      material: true,
    },
    { sha: '7a8b9cd', at: '2026-12-15T09:45:00Z', label: 'merged PR #57', material: true },
  ],
  signOffs: [
    {
      role: 'QA',
      at: '2026-12-14T11:00:00Z',
      version: 1,
      codeRef: 'd4e5f6a',
      stale: true,
      staleLane: 'code',
    },
  ],
};
