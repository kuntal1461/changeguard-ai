import { describe, expect, it } from 'vitest';
import type { Hit } from '../../operations/get-release-readiness';
import { copy } from '../../shared/copy';
import { pay102NotApproved, pay102TwoStale, pay118Current } from '../../../test/fixtures/records';
import { releaseNotesDraft } from './release-notes';
import { approvalOf, releasePackCsv, releasePackRows } from './release-pack';

const issue = (id: string, key: string, summary = `${key} summary`) => ({
  id,
  key,
  summary,
  status: 'QA Approved',
  fixVersions: ['2.4'],
});

const hits = (): Hit[] => [
  {
    issue: issue('10102', 'PAY-102', 'Implement payment transaction limit'),
    record: pay102TwoStale(),
  },
  { issue: issue('10118', 'PAY-118', 'Round limit checks'), record: pay118Current() },
  { issue: issue('10200', 'PAY-200') },
];

const cols: readonly string[] = copy.releasePack.columns;
const cell = (row: ReadonlyArray<unknown>, name: string) => row[cols.indexOf(name)];

describe('release sign-off pack (T-1204)', () => {
  it('has one row per issue with the approved version, the code QA tested and what changed', () => {
    const [p102, p118, p200] = releasePackRows(hits());
    expect(p102).toHaveLength(cols.length);
    expect(cell(p102!, 'Ready for release')).toBe('no');
    expect(cell(p102!, 'Approved story version')).toBe(2);
    expect(cell(p102!, 'Current story version')).toBe(3);
    expect(cell(p102!, 'Approved by (role)')).toBe('QA');
    expect(cell(p102!, 'Changed since sign-off')).toBe('story');
    expect(String(cell(p102!, 'All sign-offs'))).toMatch(/QA v2 stale; Product v2 stale/);
    expect(cell(p102!, 'Risk band')).toBe('Critical');

    expect(cell(p118!, 'Ready for release')).toBe('yes');
    expect(cell(p118!, 'Changed since sign-off')).toBe('none');
    expect(String(cell(p118!, 'Code QA tested'))).toMatch(/^PR #57 at /);

    expect(p200).toHaveLength(cols.length);
    expect(cell(p200!, 'Approved story version')).toBe('not checked yet');
  });

  it('says "not approved" when nobody signed off', () => {
    const [row] = releasePackRows([
      { issue: issue('10102', 'PAY-102'), record: pay102NotApproved() },
    ]);
    expect(cell(row!, 'Approved story version')).toBe('not approved');
    expect(approvalOf(pay102NotApproved())).toBeUndefined();
  });

  it('is CSV with a header and never uses the banned words', () => {
    const { text, rows } = releasePackCsv(hits());
    expect(rows).toBe(3);
    expect(text.split('\r\n')[0]).toBe(cols.join(','));
    expect(text).not.toMatch(/hash|baseline|evidence/i);
  });
});

describe('release notes draft (T-1205)', () => {
  it('lists each issue with its story version and change reasons, then what to check', () => {
    const text = releaseNotesDraft('2.4', hits());
    expect(text).toContain(
      'Release 2.4\n\nPAY-102 Implement payment transaction limit (story v3)\n- v3: ',
    );
    expect(text).toContain('PAY-118 Round limit checks');
    expect(text).toContain('PAY-200 PAY-200 summary\n');
    expect(text).toContain(
      'Check before publishing\n- PAY-102: QA and Product sign-off is out of date',
    );
    expect(text).not.toMatch(/hash|baseline|evidence/i);
  });

  it('says when the version is empty or cut short', () => {
    expect(releaseNotesDraft('3.0', [])).toBe('Release 3.0\n\nNo issues in this fix version.\n');
    expect(releaseNotesDraft('3.0', [], 500)).toContain('Only the first 500 issues');
  });
});
