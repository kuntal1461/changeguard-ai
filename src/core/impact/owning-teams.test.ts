import { describe, expect, it } from 'vitest';
import { projectsToAsk, teamsToTell } from './owning-teams';
import type { Assessment } from '../types';

const assessment = {
  impact: [
    { kind: 'test', key: 'PAY-201', action: 'Retest' },
    { kind: 'file', path: 'src/a.ts', action: 'Review' },
    { kind: 'dependent', key: 'CHK-7', action: 'Check' },
  ],
  echoes: [
    { kind: 'issue', key: 'CHK-9', value: '100000' },
    { kind: 'page', pageId: '1', value: '100000' },
  ],
} as unknown as Assessment;

describe('owning teams (T-1501)', () => {
  it('asks for the issue project first, then the projects of linked items, capped', () => {
    expect(projectsToAsk('PAY', assessment, 5)).toEqual(['PAY', 'CHK']);
    expect(projectsToAsk('PAY', assessment, 1)).toEqual(['PAY']);
    expect(projectsToAsk('PAY', undefined, 5)).toEqual(['PAY']);
  });

  it('groups items by the team that owns their project, one entry per team', () => {
    const teams = new Map([
      ['PAY', [{ id: 't1', name: 'Payments' }]],
      [
        'CHK',
        [
          { id: 't2', name: 'Checkout', url: 'https://x/t2' },
          { id: 't1', name: 'Payments' },
        ],
      ],
    ]);
    expect(teamsToTell('PAY-102', assessment, teams)).toEqual([
      { id: 't1', name: 'Payments', items: ['PAY-102', 'PAY-201', 'CHK-7', 'CHK-9'] },
      { id: 't2', name: 'Checkout', url: 'https://x/t2', items: ['CHK-7', 'CHK-9'] },
    ]);
  });

  it('is empty when the graph named no team', () => {
    expect(teamsToTell('PAY-102', assessment, new Map())).toEqual([]);
  });
});
