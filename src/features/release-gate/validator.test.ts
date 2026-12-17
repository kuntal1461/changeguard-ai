import { describe, expect, it } from 'vitest';
import { gateInput } from './validator';

describe('gateInput', () => {
  it('reads the issue and the target status from the validator arguments', () => {
    expect(
      gateInput({
        issue: { id: 10102, key: 'PAY-102' },
        transition: { from: { id: '3' }, to: { id: 10 } },
      }),
    ).toEqual({ issueId: '10102', issueKey: 'PAY-102', toStatusId: '10' });
    expect(gateInput(undefined)).toEqual({ issueId: '', issueKey: '' });
  });
});
