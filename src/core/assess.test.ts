import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSESS_CONFIG } from '../shared/config/defaults';
import { assess } from './assess';
import { emptyRecord } from './record';
import type { CodeEvent, IssueRecord, Version } from './types';

const version = (v: number, description: string, at: string): Version => ({
  v,
  hash: `h${v}`,
  capturedAt: at,
  by: 'po',
  coalescedSaves: 1,
  fields: { summary: 'Payment limit', description },
  diffFromPrevious: [],
});

const merged = (prId: number, at: string, files?: string[]): CodeEvent => ({
  at,
  type: 'pr-merged',
  sha: `m${prId}`,
  prId,
  ...(files ? { files } : {}),
  class: 'material',
  highRisk: false,
});

function record(events: CodeEvent[], latest = 'Maximum amount is ₹50,000.'): IssueRecord {
  return {
    ...emptyRecord({ issueId: '1', issueKey: 'PAY-7', projectKey: 'PAY' }),
    versions: [
      version(1, 'Maximum amount is ₹1,00,000.', '2026-12-10T10:00:00Z'),
      version(2, latest, '2026-12-12T10:00:00Z'),
    ],
    code: {
      source: 'bitbucket',
      prs: [
        {
          id: 41,
          title: 'PAY-7 limit',
          state: 'MERGED',
          headSha: 'm41',
          files: ['src/Limit.java'],
        },
        { id: 50, title: 'PAY-7 ui', state: 'OPEN', headSha: 'x', files: ['web/limit.ts'] },
      ],
      events,
    },
  };
}

const bare = { status: 'In Progress', fixVersions: [], linkedTests: [], echoes: [] };
const facts = {
  ...bare,
  related: {
    prs: [
      { id: 41, files: ['src/Limit.java'] },
      { id: 50, files: ['web/limit.ts'] },
    ],
  },
};
const NOW = '2026-12-16T09:00:00Z';

describe('assess: implementation built on an older requirement (Step 8, R15, T-0702)', () => {
  it('fires R15 once per PR and lists its files first in the impact set, for review', () => {
    const out = assess(
      record([
        merged(41, '2026-12-11T10:00:00Z'),
        merged(41, '2026-12-11T10:05:00Z'),
        merged(60, '2026-12-11T11:00:00Z', ['src/Old.java']),
      ]),
      facts,
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.context.mergedOnOlderVersion).toEqual([
      { pr: 41, version: 1 },
      { pr: 60, version: 1 },
    ]);
    expect(out.assessment.rules.map((r) => r.id)).toContain('R15');
    expect(out.assessment.impact.filter((i) => i.kind === 'file')).toEqual([
      { kind: 'file', path: 'src/Limit.java', pr: 41, action: 'Review' },
      { kind: 'file', path: 'src/Old.java', pr: 60, action: 'Review' },
      { kind: 'file', path: 'web/limit.ts', pr: 50, action: 'Review' },
    ]);
  });

  it('lists merged files even when the panel gave no related links', () => {
    const out = assess(
      record([merged(60, '2026-12-11T11:00:00Z', ['src/Old.java'])]),
      bare,
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.assessment.impact).toEqual([
      { kind: 'file', path: 'src/Old.java', pr: 60, action: 'Review' },
    ]);
  });

  it('lists likely code areas even when no rule fires (FR-44)', () => {
    const quiet: IssueRecord = {
      ...record([]),
      versions: [version(1, 'Show the cap.', '2026-12-10T10:00:00Z')],
    };
    const out = assess(
      quiet,
      { ...bare, related: { likelyAreas: ['payment-service/src/payment/'] } },
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.assessment.rules).toEqual([]);
    expect(out.assessment.impact).toEqual([
      { kind: 'file', path: 'payment-service/src/payment/', action: 'Check' },
    ]);
  });

  it('takes merged files from the push of the same head commit', () => {
    const push: CodeEvent = {
      at: '2026-12-11T10:58:00Z',
      type: 'push',
      sha: 'm60',
      branch: 'PAY-7-limit',
      files: ['src/payment/LimitValidator.java'],
      class: 'material',
      highRisk: false,
    };
    const out = assess(
      record([push, merged(60, '2026-12-11T11:00:00Z')]),
      bare,
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(out.assessment.impact).toContainEqual({
      kind: 'file',
      path: 'src/payment/LimitValidator.java',
      pr: 60,
      action: 'Review',
    });
  });

  it('does not fire for a PR merged on the current version, or when the change was not material', () => {
    const current = assess(
      record([merged(41, '2026-12-13T10:00:00Z')]),
      facts,
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(current.context.mergedOnOlderVersion).toEqual([]);
    const cosmetic = assess(
      record([merged(41, '2026-12-11T10:00:00Z')], 'Maximum amount is ₹1,00,000'),
      facts,
      DEFAULT_ASSESS_CONFIG,
      NOW,
    );
    expect(cosmetic.context.mergedOnOlderVersion).toEqual([]);
    expect(cosmetic.assessment.impact).toEqual([]);
  });
});
