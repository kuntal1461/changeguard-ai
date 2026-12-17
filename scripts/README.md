# scripts

## `seed-demo.ts`: demo data (T-1603)

Builds the demo data from [docs/requirements.md §6](../docs/requirements.md#6-demo-data) and replays the two worked examples, so ChangeGuard sees the same events a real team would make:

- **Worked example A**: PAY-102 v1 → In Progress → v2 ("₹1,00,000") → PR #41 → QA Approved → v3 in three quick saves ("₹50,000. Premium customers are exempt.") → expected **94, Critical**.
- **Worked example B**: PAY-118 → PR #57 (head = the "d4e5f6" commit) → QA Approved → commit "Refactor limit rounding" (the "7a8b9c" commit, both `src/payment/` files) → PR #57 merged → expected **76, High**.
- **Contrast**: PAY-140 is approved, then gets only a typo fix and a test-only commit, so it stays green.

The demo data is a pure plan in `seed/plan.ts` (unit-tested in `seed/plan.test.ts`); `seed/jira.ts`, `seed/confluence.ts` and `seed/bitbucket.ts` are thin REST executors.

### Environment variables

Credentials are read from the environment when the script runs. They are never written to a file or printed. Don't put them in `.env` in this repo.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `ATLASSIAN_SITE` | Jira, Confluence | e.g. `your-site.atlassian.net` |
| `ATLASSIAN_EMAIL` | Jira, Confluence | the account the API token belongs to (a Jira admin: it creates the "Tests" link type if missing) |
| `ATLASSIAN_API_TOKEN` | Jira, Confluence | id.atlassian.com → Security → API tokens |
| `CONFLUENCE_SPACE_KEY` | optional | default `PAY` |
| `BITBUCKET_ACCESS_TOKEN` | Bitbucket | a repository access token for `payment-service` with **Repositories: Write** and **Pull requests: Write** (sent as Bearer) |
| `BITBUCKET_API_TOKEN` (+ `BITBUCKET_EMAIL`) | Bitbucket, instead of the above | an Atlassian API token with Bitbucket scopes `read:repository:bitbucket`, `write:repository:bitbucket`, `read:pullrequest:bitbucket`, `write:pullrequest:bitbucket`; the email defaults to `ATLASSIAN_EMAIL` |
| `BITBUCKET_USERNAME` + `BITBUCKET_APP_PASSWORD` | Bitbucket, legacy | only if app passwords still work for your account |
| `BITBUCKET_WORKSPACE`, `BITBUCKET_REPO`, `BITBUCKET_MAIN_BRANCH` | optional | defaults `changeguard-demo`, `payment-service`, `main` |
| `BITBUCKET_COMMIT_AUTHOR` | optional | `Name <email>` for the demo commits |

### Run it

Node 22.18+ or 24 runs the TypeScript directly.

```sh
npm run seed:demo                      # dry run (default): prints the 56 steps; no network, no credentials
npm run seed:demo -- --check           # read-only: project, issue types, statuses, fields, permissions, space, repo
npm run seed:demo -- --apply           # writes; re-running skips what already exists
```

Useful options:

- `--phase=setup,baseline` stops before the drift, so you can make the PAY-102 edit and the PAY-118 push live in the video. Run `--phase=drift` later.
- `--only=jira,confluence,bitbucket` runs only some systems (waits that belong to other systems are dropped).

### What it creates

- **Jira PAY**: fix version 2.4 (unreleased), the "Tests" link type (if missing), and PAY-100 (epic), 102, 103 (sub-task), 104, 110–112 (tests), 118, 119–120 (tests), 130 (still says ₹1,00,000) and 140. Every issue has the label `changeguard-demo`. Links: 110–112 *tests* 102, 119–120 *tests* 118, 102 *blocks* 104. Remote links: PAY-102 → "Payment limits spec", PAY-100 → "Limit service design".
- **Confluence PAY**: the space (if missing), "Payment limits spec" (contains ₹1,00,000) and "Limit service design".
- **Bitbucket `payment-service`**: a skeleton on `main`; `PAY-102-transaction-limit` (2 commits, PR #41 open); `PAY-118-rounding` (3 commits, PR #57 merged); `PAY-140-typo` (1 test-only commit).

### How it gets the numbers right

- **Issue keys PAY-100…140**: Jira never reuses a key number. Before each issue, the script creates placeholder issues (label `changeguard-demo-placeholder`, bulk-created 50 at a time) and deletes them until the next key is the one it wants. A run that stops halfway deletes leftover placeholders the next time.
- **PR numbers #41 and #57**: Bitbucket numbers PRs per repo and never deletes them. The script opens and declines placeholder PRs from branch `changeguard-placeholder` until the next number is #41 (then #57).
- If the site or repo is already past a number, the script still creates the item, prints the key or number it got, and goes on.

### Re-running

- Issues are found by label + summary, pages by title, commits by branch + message, PRs by title.
- One-time steps (status changes, edits, the comment) are recorded in the issue property `changeguard-seed`, so they never run twice.
- On an error the script stops. Fix the cause and run the same command again.

### Before `--apply`: what the script can't do

1. **ChangeGuard installed on the site, and the Bitbucket webhook delivering** (returns 202, not 401) before the baseline phase. Otherwise QA approval has no code baseline and PAY-118 can't show code drift.
2. **PAY workflow**: statuses In Progress, In QA and QA Approved, reachable from any status. Issue types Epic, Story, Task and a sub-task type. If "Test" is missing, tests are created as Task (the *tests* link still counts them). `--check` reports all of this.
3. **High-risk path `src/payment/**`** for PAY. Settings (T-1103) aren't built yet; until they are, PAY-118 scores 66 (no R14) instead of 76.
4. The **"Acceptance Criteria" field** is optional. Without it, PAY-102 is created without acceptance criteria, which doesn't change the score.
5. **The diagram on "Limit service design"** is a code block. To show a real draw.io diagram, insert one by hand.
6. **Real commit SHAs differ** from the worked examples' `a1b2c3` / `d4e5f6` / `7a8b9c`, so the rule reasons show the real short SHAs. The script prints them as it goes.
7. Placeholder issues fire ChangeGuard's issue trigger before they are deleted, which adds brief, harmless log noise.
