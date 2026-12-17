/**
 * Forge web trigger for Bitbucket and GitHub repository webhooks (T-0405, ADR-0002).
 * Static response (keeps the app eligible for "Runs on Atlassian"): the handler only picks an
 * output. Secrets are encrypted Forge variables: WEBHOOK_SECRET signs (HMAC), WEBHOOK_URL_TOKEN
 * is a separate URL token. A delivery is trusted when its signature verifies, or when the URL
 * carries `?token=<WEBHOOK_URL_TOKEN>`
 * (Bitbucket Cloud: its signature never verified behind the web trigger, see ADR-0002).
 */
import { fetch, type WebTriggerRequest } from '@forge/api';
import { createBitbucketCommitFiles } from '../../adapters/code-hosts/commit-files';
import { authenticate } from '../../adapters/code-hosts/signature';
import { parseDelivery } from '../../adapters/code-hosts/webhook-payloads';
import { createDeliveryLog } from '../../adapters/storage/deliveries';
import { forgeKvs } from '../../adapters/storage/kv';
import { productionDeps } from '../../operations/production-deps';
import { recordCodeDelivery } from '../../operations/record-code-event';

export type WebhookOutput = { outputKey: 'accepted' | 'rejected' | 'failed' };

export async function codeWebhook(request: WebTriggerRequest): Promise<WebhookOutput> {
  const body = request.body ?? '';
  const headers = request.headers ?? {};
  const how = authenticate(body, headers, request.queryParameters ?? {}, {
    signing: process.env.WEBHOOK_SECRET,
    urlToken: process.env.WEBHOOK_URL_TOKEN,
  });
  if (!how) {
    const q = request.queryParameters?.['token'];
    const token = Array.isArray(q) ? q[0] : q;
    // Never log the token itself: only whether one came and its length.
    console.warn(
      `ChangeGuard webhook: rejected a call with a missing or wrong signature or token (token in URL: ${token ? `yes, ${token.length} chars` : 'no'})`,
    );
    return { outputKey: 'rejected' };
  }
  try {
    await recordCodeDelivery(
      {
        ...productionDeps('app'),
        deliveries: createDeliveryLog(forgeKvs),
        ...(process.env.BITBUCKET_TOKEN
          ? { commitFiles: createBitbucketCommitFiles(process.env.BITBUCKET_TOKEN, fetch) }
          : {}),
      },
      parseDelivery(headers, body),
    );
    return { outputKey: 'accepted' };
  } catch (err) {
    console.error('ChangeGuard webhook: could not record the delivery', err);
    return { outputKey: 'failed' };
  }
}
