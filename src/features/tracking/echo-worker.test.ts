import { describe, expect, it } from 'vitest';
import { toEchoJob } from './echo-worker';

describe('echo worker', () => {
  it('accepts a well-formed job and drops anything else', () => {
    const job = { issueId: '10002', projectKey: 'PAY', version: 2, signature: 'v2:1,00,000' };
    expect(toEchoJob({ ...job, extra: 1 } as never)).toEqual(job);
    expect(toEchoJob(undefined)).toBeUndefined();
    expect(toEchoJob({ ...job, version: '2' } as never)).toBeUndefined();
    expect(toEchoJob({ issueId: '1' })).toBeUndefined();
  });
});
