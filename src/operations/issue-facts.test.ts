import { describe, expect, it } from 'vitest';
import { PAY_102_LIVE } from '../../test/fixtures/agent';
import { pay102Record } from '../../test/fixtures/records';
import { issueFacts } from './issue-facts';

const link = (key: string, title: string, issueType = 'Task', relation = 'relates to') => ({
  key,
  title,
  issueType,
  relation,
});

describe('issueFacts linked tests', () => {
  it('counts Test issue types, test link types and "Test:" titles; not other links', () => {
    const issue = {
      ...PAY_102_LIVE,
      links: [
        link('PAY-1', 'Checkout flow', 'Test'),
        link('PAY-2', 'Limit check', 'Task', 'is tested by'),
        link('PAY-3', 'Test: AC-1 payment above the limit'),
        link('PAY-4', '[Test] rounding'),
        link('PAY-5', 'Update the latest test plan wording'),
      ],
    };
    const keys = issueFacts(issue, pay102Record()).linkedTests.map((t) => t.key);
    expect(keys).toEqual(['PAY-1', 'PAY-2', 'PAY-3', 'PAY-4']);
  });
});
