/** The code webhook's own URL (T-1301, ADR-0002), for the setup steps on the project page. */
import { webTrigger } from '@forge/api';

export const CODE_WEBHOOK_KEY = 'code-webhook';

export const codeWebhookUrl = (): Promise<string> => webTrigger.getUrl(CODE_WEBHOOK_KEY);

/** Commit or PR page on the code host; undefined when the repository name looks wrong. */
export function codeHostUrl(
  host: 'github' | 'bitbucket',
  repo: string,
  ref: { sha: string } | { prId: number },
): string | undefined {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return undefined;
  if ('prId' in ref)
    return host === 'github'
      ? `https://github.com/${repo}/pull/${ref.prId}`
      : `https://bitbucket.org/${repo}/pull-requests/${ref.prId}`;
  if (!/^[0-9a-f]{7,64}$/i.test(ref.sha)) return undefined;
  return host === 'github'
    ? `https://github.com/${repo}/commit/${ref.sha}`
    : `https://bitbucket.org/${repo}/commits/${ref.sha}`;
}
