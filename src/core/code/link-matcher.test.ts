import { describe, expect, it } from 'vitest';
import { findIssueKeys, issueKeysFor } from './link-matcher';

const P = ['PAY', 'OPS'];

describe('findIssueKeys', () => {
  it.each<[string, string, boolean, string[]]>([
    ['plain key in a message', 'PAY-118 refactor rounding', false, ['PAY-118']],
    ['key in brackets', '[PAY-118] fix', false, ['PAY-118']],
    ['key after a colon', 'fix: PAY-7 and more', false, ['PAY-7']],
    [
      'several keys, kept in order and de-duplicated',
      'PAY-2 PAY-1 then PAY-2 again',
      false,
      ['PAY-2', 'PAY-1'],
    ],
    ['keys from two projects', 'OPS-3 depends on PAY-4', false, ['OPS-3', 'PAY-4']],
    ['PAY-1 is not found inside PAY-10', 'PAY-10 only', false, ['PAY-10']],
    ['no match inside a longer project key', 'XPAY-1 and PAYX-2', false, []],
    [
      'unknown projects are ignored (UTF-8, SHA-256)',
      'Use UTF-8 and SHA-256 per ISO-8601',
      false,
      [],
    ],
    ['lower-case keys do not count in commit messages', 'pay-118 fix', false, []],
    ['lower-case keys count in branch names', 'feature/pay-118-rounding', true, ['PAY-118']],
    ['branch with prefix and suffix', 'bugfix/PAY-118-limit_check', true, ['PAY-118']],
    ['key followed by underscore or dot', 'PAY-5_x PAY-6.', false, ['PAY-5', 'PAY-6']],
    ['key with leading zero number is ignored', 'PAY-0 and PAY-012', false, []],
    ['key at the end of a URL path', 'see https://site/browse/PAY-9', false, ['PAY-9']],
    ['empty text', '', false, []],
    ['project key with digits and underscore', 'AB_2-14 done', false, []],
  ])('%s', (_name, text, anyCase, expected) => {
    expect(findIssueKeys(text, P, { anyCase })).toEqual(expected);
  });

  it('supports project keys with digits and underscores when known', () => {
    expect(findIssueKeys('AB_2-14 done', ['AB_2'])).toEqual(['AB_2-14']);
  });
});

describe('issueKeysFor', () => {
  it('collects keys from branch, commit message and PR title, without duplicates', () => {
    expect(
      issueKeysFor(
        {
          branch: 'pay-118-rounding',
          message: 'PAY-118 tidy, also OPS-2',
          prTitle: 'PAY-119 follow-up',
        },
        P,
      ),
    ).toEqual(['PAY-118', 'OPS-2', 'PAY-119']);
  });

  it('returns nothing when no field holds a key', () => {
    expect(issueKeysFor({ message: 'refactor' }, P)).toEqual([]);
  });
});
