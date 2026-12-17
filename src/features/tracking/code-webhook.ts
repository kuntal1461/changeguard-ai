/**
 * Forge web trigger for Bitbucket and GitHub repository webhooks (T-0405, ADR-0002).
 * Static response (keeps the app eligible for "Runs on Atlassian"): the handler only picks an
 * output. The shared secret comes from the encrypted Forge variable WEBHOOK_SECRET. A delivery
 * is trusted when its HMAC signature verifies, or when the URL carries `?token=<secret>`
 * (Bitbucket Cloud: its signature never verified behind the web trigger, see ADR-0002).
 */
import type { WebTriggerRequest } from '@forge/api';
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
  const how = authenticate(
    body,
    headers,
    request.queryParameters ?? {},
    process.env.WEBHOOK_SECRET,
  );
  if (!how) {
    console.warn('ChangeGuard webhook: rejected a call with a missing or wrong signature or token');
    return { outputKey: 'rejected' };
  }
  try {
    await recordCodeDelivery(
      { ...productionDeps('app'), deliveries: createDeliveryLog(forgeKvs) },
      parseDelivery(headers, body),
    );
    return { outputKey: 'accepted' };
  } catch (err) {
    console.error('ChangeGuard webhook: could not record the delivery', err);
    return { outputKey: 'failed' };
  }
}
