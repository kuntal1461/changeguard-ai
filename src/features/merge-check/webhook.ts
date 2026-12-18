import { type WebTriggerRequest, type WebTriggerResponse } from '@forge/api';
import { header, verifyToken } from '../../adapters/code-hosts/signature';
import { jiraAs } from '../../adapters/jira/client';
import { createJiraIssues } from '../../adapters/jira/issues';
import { createConfigStore } from '../../adapters/storage/config';
import { forgeKvs } from '../../adapters/storage/kv';
import { createRecordStore } from '../../adapters/storage/records';
import { checkMergeQa, type MergeQaRequest } from '../../operations/check-merge-qa';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,19}-[1-9]\d{0,14}$/;
const SHA = /^[a-fA-F0-9]{7,64}$/;

export function parseMergeQaRequest(body: string): MergeQaRequest | undefined {
  if (Buffer.byteLength(body, 'utf8') > 65536) return undefined;
  try {
    const data = JSON.parse(body) as Partial<MergeQaRequest> | null;
    if (
      !data ||
      !Array.isArray(data.issueKeys) ||
      !data.issueKeys.length ||
      data.issueKeys.length > 10 ||
      !data.issueKeys.every((key) => typeof key === 'string' && ISSUE_KEY.test(key)) ||
      typeof data.headSha !== 'string' ||
      !SHA.test(data.headSha)
    )
      return undefined;
    if (
      data.files !== undefined &&
      (!Array.isArray(data.files) ||
        data.files.length > 100 ||
        !data.files.every(
          (file) => typeof file === 'string' && file.length > 0 && file.length <= 512,
        ))
    )
      return undefined;
    return { issueKeys: [...new Set(data.issueKeys)], headSha: data.headSha, files: data.files };
  } catch {
    return undefined;
  }
}

const reply = (statusCode: number, body: object): WebTriggerResponse => ({
  statusCode,
  headers: { 'Content-Type': ['application/json'], 'Cache-Control': ['no-store'] },
  body: JSON.stringify(body),
});

export async function mergeQaWebhook(request: WebTriggerRequest): Promise<WebTriggerResponse> {
  const auth = header(request.headers ?? {}, 'authorization');
  // Never accept a credential in the URL. A separate encrypted token can be revoked independently.
  if (
    !auth?.startsWith('Bearer ') ||
    !verifyToken({ token: auth.slice(7) }, process.env.MERGE_CHECK_TOKEN)
  )
    return reply(401, { error: 'unauthorized' });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const allowed = new Set(
    (process.env.MERGE_CHECK_PROJECTS ?? '')
      .split(',')
      .map((key) => key.trim().toUpperCase())
      .filter(Boolean),
  );
  if (!allowed.size) return reply(503, { error: 'not configured' });
  const input = parseMergeQaRequest(request.body ?? '');
  if (!input) return reply(400, { error: 'invalid request' });
  try {
    const verdicts = await checkMergeQa(
      {
        jira: createJiraIssues(jiraAs('app')),
        records: createRecordStore(forgeKvs),
        config: createConfigStore(forgeKvs),
        log: (message) => console.log(message),
      },
      input,
      allowed,
    );
    // Only the verdict per requested key leaves Jira: no issue text, names or approvals.
    return reply(200, { verdicts });
  } catch {
    // The companion shows "could not verify" for any non-200 reply.
    return reply(503, { error: 'unavailable' });
  }
}
