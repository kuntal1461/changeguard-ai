import { fetch } from '@forge/api';
import { readPullRequest, type CheckEvent } from './bitbucket';
import {
  issueKeyResult,
  linkedIssueKeys,
  projectKeys,
  qaResult,
  validQaUrl,
  type CheckResult,
  type Verdict,
} from './checks';

export async function checkIssueKey(event: CheckEvent): Promise<CheckResult> {
  try {
    return issueKeyResult(
      await readPullRequest(event, false),
      projectKeys(process.env.MERGE_CHECK_PROJECTS),
    );
  } catch {
    return {
      success: false,
      message: 'ChangeGuard could not read this pull request to verify its issue key.',
    };
  }
}

export async function checkQa(event: CheckEvent): Promise<CheckResult> {
  try {
    const url = validQaUrl(process.env.MERGE_CHECK_URL);
    const token = process.env.MERGE_CHECK_TOKEN;
    if (!url || !token)
      return { success: false, message: 'ChangeGuard QA connection is not configured.' };
    const facts = await readPullRequest(event, true);
    const issueKeys = linkedIssueKeys(facts, projectKeys(process.env.MERGE_CHECK_PROJECTS));
    if (!issueKeys.length || issueKeys.length > 10 || !facts.messagesComplete)
      return {
        success: false,
        message: 'Could not verify all linked QA approvals for this pull request.',
      };
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueKeys, headSha: facts.headSha, files: facts.files }),
    });
    if (!response.ok) throw new Error('QA check unavailable');
    const data = (await response.json()) as { verdicts?: Record<string, Verdict> };
    return qaResult(issueKeys, data.verdicts ?? {});
  } catch {
    return {
      success: false,
      message:
        'Could not verify QA approval with ChangeGuard. Check the Jira connection or retest before merge.',
    };
  }
}
