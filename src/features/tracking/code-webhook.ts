/**
 * Forge web trigger for Bitbucket and GitHub repository webhooks (T-0405, ADR-0002).
 * Static response (keeps the app eligible for "Runs on Atlassian"): the handler only picks an
 * output. The shared secret comes from the encrypted Forge variable WEBHOOK_SECRET.
 */
import type { WebTriggerRequest } from '@forge/api';
import { verifySignature } from '../../adapters/code-hosts/signature';
import { parseDelivery } from '../../adapters/code-hosts/webhook-payloads';
import { createDeliveryLog } from '../../adapters/storage/deliveries';
import { forgeKvs } from '../../adapters/storage/kv';
import { productionDeps } from '../../operations/production-deps';
import { recordCodeDelivery } from '../../operations/record-code-event';

export type WebhookOutput = { outputKey: 'accepted' | 'rejected' | 'failed' };

export async function codeWebhook(request: WebTriggerRequest): Promise<WebhookOutput> {
  const body = request.body ?? '';
  if (!verifySignature(body, request.headers ?? {}, process.env.WEBHOOK_SECRET)) {
    console.warn('ChangeGuard webhook: rejected a call with a missing or wrong signature');
    return { outputKey: 'rejected' };
  }
  try {
    await recordCodeDelivery(
      { ...productionDeps('app'), deliveries: createDeliveryLog(forgeKvs) },
      parseDelivery(request.headers ?? {}, body),
    );
    return { outputKey: 'accepted' };
  } catch (err) {
    console.error('ChangeGuard webhook: could not record the delivery', err);
    return { outputKey: 'failed' };
  }
}
