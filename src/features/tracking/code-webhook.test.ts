import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sign } from '../../adapters/code-hosts/signature';
import { GITHUB_PUSH } from '../../../test/fixtures/webhooks/samples';

const recordCodeDelivery = vi.fn();
vi.mock('../../operations/record-code-event', () => ({
  recordCodeDelivery: (...a: unknown[]) => recordCodeDelivery(...a),
}));
vi.mock('../../operations/production-deps', () => ({ productionDeps: () => ({}) }));
vi.mock('../../adapters/storage/kv', () => ({ forgeKvs: {} }));

const { codeWebhook } = await import('./code-webhook');
const body = JSON.stringify(GITHUB_PUSH);
const request = (
  headers: Record<string, string[]>,
  queryParameters: Record<string, string[]> = {},
) => ({
  method: 'POST' as const,
  body,
  path: '/',
  headers,
  queryParameters,
});

beforeEach(() => {
  process.env.WEBHOOK_SECRET = 's3cret';
  process.env.WEBHOOK_URL_TOKEN = 't0ken';
  recordCodeDelivery.mockReset();
});

describe('codeWebhook', () => {
  it('accepts a correctly signed delivery (non-ASCII commit message) and records it', async () => {
    const out = await codeWebhook(
      request({ 'x-github-event': ['push'], 'x-hub-signature-256': [sign(body, 's3cret')] }),
    );
    expect(out).toEqual({ outputKey: 'accepted' });
    expect(recordCodeDelivery).toHaveBeenCalledOnce();
  });

  it('rejects unsigned and wrongly signed calls without recording anything', async () => {
    expect(await codeWebhook(request({ 'x-github-event': ['push'] }))).toEqual({
      outputKey: 'rejected',
    });
    expect(
      await codeWebhook(
        request({ 'x-github-event': ['push'], 'x-hub-signature-256': [sign(body, 'nope')] }),
      ),
    ).toEqual({ outputKey: 'rejected' });
    expect(recordCodeDelivery).not.toHaveBeenCalled();
  });

  it('accepts an unsigned delivery whose URL carries the secret as token (Bitbucket)', async () => {
    const out = await codeWebhook(request({ 'x-github-event': ['push'] }, { token: ['t0ken'] }));
    expect(out).toEqual({ outputKey: 'accepted' });
    expect(recordCodeDelivery).toHaveBeenCalledOnce();
  });

  it('rejects a wrong or empty token, even with a bad signature present', async () => {
    // The signing secret is not a valid URL token.
    for (const token of ['t0ke', 't0ken ', '', 's3cret']) {
      expect(
        await codeWebhook(
          request(
            { 'x-github-event': ['push'], 'x-hub-signature': [sign(body, 'nope')] },
            { token: [token] },
          ),
        ),
      ).toEqual({ outputKey: 'rejected' });
    }
    expect(recordCodeDelivery).not.toHaveBeenCalled();
  });

  it('rejects everything when no secret is configured', async () => {
    delete process.env.WEBHOOK_SECRET;
    delete process.env.WEBHOOK_URL_TOKEN;
    expect(
      await codeWebhook(
        request({ 'x-github-event': ['push'], 'x-hub-signature-256': [sign(body, 's3cret')] }),
      ),
    ).toEqual({ outputKey: 'rejected' });
    expect(await codeWebhook(request({}, { token: [''] }))).toEqual({ outputKey: 'rejected' });
  });

  it('reports a failure when recording throws', async () => {
    recordCodeDelivery.mockRejectedValueOnce(new Error('boom'));
    expect(
      await codeWebhook(
        request({ 'x-github-event': ['push'], 'x-hub-signature-256': [sign(body, 's3cret')] }),
      ),
    ).toEqual({ outputKey: 'failed' });
  });
});
