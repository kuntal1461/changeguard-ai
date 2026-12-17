import { describe, expect, it } from 'vitest';
import { getVersionExport, versionJql } from '../../operations/get-version-export';
import { FakeJiraSearch } from '../../adapters/jira/search';
import { MemoryStore } from '../../adapters/storage/memory';
import { createRecordStore } from '../../adapters/storage/records';
import { pay102NotApproved, pay102TwoStale, pay118Assessed } from '../../../test/fixtures/records';
import { csvFileName } from '../../shared/copy';
import { auditCsv, csvCell, toCsv } from './export-csv';

/** A small RFC 4180 reader, to prove the output opens as the same table. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += ch;
  }
  return rows;
}

const issue = (id: string, key: string, summary = key) => ({
  id,
  key,
  summary,
  status: 'QA Approved',
  fixVersions: ['2.4'],
});

describe('csvCell', () => {
  it('quotes commas, quotes, line breaks and edge spaces', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(' padded')).toBe('" padded"');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(94)).toBe('94');
  });

  it('defuses spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('ends every line with CRLF', () => {
    expect(
      toCsv([
        ['a', 'b'],
        ['c', undefined],
      ]),
    ).toBe('a,b\r\nc,\r\n');
  });
});

describe('auditCsv for release 2.4', () => {
  it('has one row per sign-off and round-trips through a CSV reader', async () => {
    const kv = new MemoryStore();
    const records = createRecordStore(kv);
    await records.save(pay102TwoStale());
    await records.save(pay118Assessed());
    const search = new FakeJiraSearch([
      issue('10102', 'PAY-102', 'Implement payment transaction limit, "premium"'),
      issue('10118', 'PAY-118'),
      issue('10140', 'PAY-140'),
    ]);
    const data = await getVersionExport({ search, records }, 'PAY', '2.4');
    expect(search.queries).toEqual(['project = "PAY" AND fixVersion = "2.4" ORDER BY key ASC']);

    const { text, rows } = auditCsv(data.hits);
    const table = parseCsv(text);
    expect(rows).toBe(5); // PAY-102: dev, QA, product; PAY-118: QA; PAY-140: not checked
    expect(table.length).toBe(6);
    expect(table[0]![0]).toBe('Issue');
    expect(table.every((r) => r.length === table[0]!.length)).toBe(true);
    const qa102 = table.find((r) => r[0] === 'PAY-102' && r[4] === 'QA')!;
    expect(qa102).toEqual([
      'PAY-102',
      'Implement payment transaction limit, "premium"',
      'QA Approved',
      '2.4',
      'QA',
      'qa-account',
      '2026-12-14T16:05:00Z',
      'status QA Approved',
      '2',
      '3',
      'PR #41 at a1b2c3',
      'stale',
      'story',
      '',
      'Compliance asked for a lower cap',
      '94',
      'Critical',
    ]);
    expect(table.find((r) => r[0] === 'PAY-140')![11]).toBe('not checked yet');
    expect(text).not.toMatch(/hash|baseline|evidence/i);
  });

  it('gives an approved-never issue one row', async () => {
    const kv = new MemoryStore();
    const records = createRecordStore(kv);
    await records.save(pay102NotApproved());
    const data = await getVersionExport(
      { search: new FakeJiraSearch([issue('10102', 'PAY-102')]), records },
      'PAY',
      '2.4',
    );
    const table = parseCsv(auditCsv(data.hits).text);
    expect(table.length).toBe(2);
    expect(table[1]![11]).toBe('not approved');
  });

  it('escapes the version name in JQL and the file name', () => {
    expect(versionJql('PAY', 'Rel "2.4"')).toBe(
      'project = "PAY" AND fixVersion = "Rel \\"2.4\\"" ORDER BY key ASC',
    );
    expect(csvFileName('Release 2.4 / beta')).toBe('changeguard-audit-Release-2.4-beta.csv');
  });
});
