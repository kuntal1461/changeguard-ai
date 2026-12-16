/**
 * Webhook payloads shaped after the GitHub and Bitbucket Cloud webhook docs (trimmed to the fields
 * we read). Replace or extend with recorded deliveries from the demo repos once connected (T-0407).
 */
export const GITHUB_PUSH = {
  ref: 'refs/heads/PAY-118-rounding',
  before: 'd4e5f6a7b8c9d0e1f2a3b4c5d6e7f8091a2b3c4d',
  after: '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70',
  created: false,
  deleted: false,
  repository: { full_name: 'changeguard-demo/payment-service' },
  commits: [
    {
      id: '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70',
      distinct: true,
      message: 'Refactor limit rounding — ₹ values ✓',
      timestamp: '2026-12-15T09:20:00+05:30',
      author: { name: 'Dev', username: 'dev-user' },
      added: [],
      modified: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
      removed: [],
    },
  ],
};

export const GITHUB_PR_MERGED = {
  action: 'closed',
  repository: { full_name: 'changeguard-demo/payment-service' },
  pull_request: {
    number: 57,
    title: 'PAY-118 Round limit checks',
    merged: true,
    head: { ref: 'PAY-118-rounding', sha: '7a8b9cd0e1f2a3b4c5d6e7f8091a2b3c4d5e6f70' },
    html_url: 'https://github.com/changeguard-demo/payment-service/pull/57',
    merged_at: '2026-12-15T04:15:00Z',
    updated_at: '2026-12-15T04:15:00Z',
  },
};

const bbCommit = (n: number) => ({
  hash: `${n}`.padStart(40, 'a'),
  date: `2026-12-15T09:2${n}:00+00:00`,
  message: `PAY-118 step ${n}\n`,
  author: { raw: 'Dev <dev@example.com>', user: { account_id: 'dev-account' } },
});

export const BITBUCKET_PUSH_TRUNCATED_NEW_BRANCH = {
  repository: { full_name: 'changeguard-demo/payment-service' },
  push: {
    changes: [
      {
        new: { type: 'branch', name: 'PAY-118-rounding' },
        old: null,
        created: true,
        truncated: true,
        commits: [1, 2, 3, 4, 5].map(bbCommit),
      },
      { new: { type: 'tag', name: 'v2.4' }, created: true, commits: [] },
      { new: null, closed: true },
    ],
  },
};

export const BITBUCKET_PR_FULFILLED = {
  repository: { full_name: 'changeguard-demo/payment-service' },
  pullrequest: {
    id: 57,
    title: 'PAY-118 Round limit checks',
    state: 'MERGED',
    source: { branch: { name: 'PAY-118-rounding' }, commit: { hash: '7a8b9cd0e1f2' } },
    links: {
      html: { href: 'https://bitbucket.org/changeguard-demo/payment-service/pull-requests/57' },
    },
    updated_on: '2026-12-15T09:45:00.000000+00:00',
  },
};
