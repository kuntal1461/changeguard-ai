export interface PullRequestFacts {
  title: string;
  branch: string;
  messages: string[];
  messagesComplete: boolean;
  headSha: string;
  files?: string[];
}

export interface CheckResult {
  success: boolean;
  message: string;
}
export type Verdict = 'retest' | 'no-retest' | 'unknown';

export function projectKeys(value: string | undefined): string[] {
  return [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z][A-Z0-9_]{0,19}$/.test(s)),
    ),
  ];
}

export function linkedIssueKeys(facts: PullRequestFacts, projects: string[]): string[] {
  const known = new Set(projects);
  const found = new Set<string>();
  for (const text of [facts.branch.toUpperCase(), facts.title, ...facts.messages]) {
    for (const match of text.matchAll(
      /(?<![A-Za-z0-9_])([A-Z][A-Z0-9_]*)-([1-9]\d{0,14})(?![A-Za-z0-9_])/g,
    )) {
      if (known.has(match[1]!)) found.add(match[0]);
    }
  }
  return [...found];
}

export function issueKeyResult(facts: PullRequestFacts, projects: string[]): CheckResult {
  if (!projects.length)
    return { success: false, message: 'ChangeGuard issue key check is not configured.' };
  const keys = linkedIssueKeys(facts, projects);
  if (keys.length) return { success: true, message: `Linked Jira issue: ${keys.join(', ')}.` };
  return {
    success: false,
    message: facts.messagesComplete
      ? 'Add a Jira issue key to the pull request title, branch or commit message.'
      : 'Could not verify every commit message. Add a Jira issue key to the pull request title or branch.',
  };
}

export const MAX_QA_ISSUES = 10;

/** An explicit warning when the QA verdict cannot be asked for, or `undefined` to ask Jira. */
export function qaPrecondition(keys: string[], facts: PullRequestFacts): CheckResult | undefined {
  if (!facts.messagesComplete)
    return {
      success: false,
      message:
        'Could not read every commit message, so QA approval for all linked issues was not checked.',
    };
  if (!keys.length)
    return {
      success: false,
      message:
        'No linked Jira issue found, so QA approval was not checked. Add an issue key to the title, branch or a commit message.',
    };
  if (keys.length > MAX_QA_ISSUES)
    return {
      success: false,
      message: `This pull request links more than ${MAX_QA_ISSUES} Jira issues, so QA approval was not checked.`,
    };
  return undefined;
}

/** Only `retest` / `no-retest` per key are kept from the Jira reply; anything else is unknown. */
export function verdictsFrom(body: unknown): Record<string, Verdict> {
  const raw = (body as { verdicts?: unknown } | null)?.verdicts;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Verdict> = {};
  for (const [key, value] of Object.entries(raw))
    if (value === 'retest' || value === 'no-retest') out[key] = value;
  return out;
}

export function qaResult(keys: string[], verdicts: Record<string, Verdict>): CheckResult {
  const retest = keys.filter((key) => verdicts[key] === 'retest');
  const unknown = keys.filter((key) => verdicts[key] !== 'retest' && verdicts[key] !== 'no-retest');
  const messages = [
    ...retest.map((key) => `${key} has QA approval needing a retest before merge.`),
    ...unknown.map((key) => `Could not verify QA approval for ${key}.`),
  ];
  return messages.length
    ? { success: false, message: messages.join(' ') }
    : { success: true, message: 'No additional retest detected for the linked QA approvals.' };
}

export function validQaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const u = new URL(value);
    if (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      !u.hash &&
      /^[a-f0-9-]+\.(?:hello\.atlassian-dev\.net|webtrigger\.atlassian\.app)$/.test(u.hostname) &&
      /^\/(?:x1|public)\/[A-Za-z0-9_-]+$/.test(u.pathname)
    )
      return u.toString();
  } catch {
    /* invalid url */
  }
}
