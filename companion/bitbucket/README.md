# ChangeGuard Bitbucket merge checks (FR-45)

This optional companion Forge app has two custom merge checks. The issue-key check finds a Jira key in the pull request title, source branch, or commit messages from configured projects. The QA check consults the Jira app's stored version-bound approvals and warns about unapproved material code, already stale approvals, or unavailable information. An approved head or a known minor-only PR diff leaves a current approval valid. Large, incomplete or unreadable file lists are treated as unknown code changes. A material aggregate PR diff may conservatively warn about a new head when only part of the PR changed after its earlier approval.

The checks are separate so repository admins can make the issue-key check required and keep QA warnings informational. See the [Forge merge check module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/bitbucket-merge-check/) and [Atlassian setup guide](https://support.atlassian.com/bitbucket-cloud/docs/set-up-and-use-custom-merge-checks/).

## Development setup

Step-by-step terminal commands, hidden secret handling and the merge test: [SETUP.md](SETUP.md). Summary:

Requires a shared Bitbucket workspace, a development installation of the Jira ChangeGuard app with the `merge-qa-check` web trigger, and Forge CLI access. Register and deploy the companion as a different Forge app from the Jira app. Run all CLI commands only on your intended development installation.

1. In the Jira app root, configure `MERGE_CHECK_PROJECTS` (comma-separated Jira project keys, e.g. `PAY`) and the separately generated, encrypted `MERGE_CHECK_TOKEN`. Set these variables in the development environment, deploy the Jira app and upgrade the development installation if prompted. Do not reuse the repository webhook token. Generate the `merge-qa-check` web trigger URL for that Jira installation using `forge webtrigger create`.
2. From `companion/bitbucket/`, install the dependencies using `npm install`, register using `forge register`, and configure the same `MERGE_CHECK_PROJECTS` and encrypted `MERGE_CHECK_TOKEN`. Set the encrypted `MERGE_CHECK_URL` to the URL generated in step 1. Forge encrypted variables must be set in the environment in which the companion is deployed. Deploy with `forge deploy -e development`, then `forge install` and choose your shared Bitbucket workspace.
3. In Workspace settings → Workflow → Custom merge checks, enable custom merge checks. In your test repository's Workflow → Custom merge checks enable **ChangeGuard issue key** as `Not required` initially and **ChangeGuard QA retest** as `Not required`. If your team subsequently chooses to enforce key presence, change just the issue-key check to `Required`. A QA check returning a negative result is still informational when the check is `Not required`.

Use `forge variables set --encrypt` for secret variables. The Jira endpoint is disabled until both a token and a project allowlist are configured. Select only Jira projects whose QA status may be shared with all users able to view custom merge checks in the chosen Bitbucket workspace. The response contains only `retest`, `no-retest` or `unknown` per requested key; it never contains approval evidence, names, summaries, or source code. Issues with a Jira security level, missing issues and issues without QA sign-off all answer `unknown`, so the reply cannot reveal that a restricted issue exists. Requests are limited to ten issue keys and 100 changed paths, and are never persisted. The companion forwards issue keys, the head SHA and the changed paths to the configured Jira installation. Token authentication uses an HTTP header, never a query string. The optional dynamic Forge trigger affects Runs on Atlassian eligibility. This app requires outbound access to Forge web trigger hosts and Bitbucket pull request and repository read scopes.

## Live checks

Perform on a disposable PR and use test Jira issues.

1. Open a PR with no known Jira issue key in its title, branch, or commit messages. The issue-key check fails with instructions to add a key. Verify the `Not required` check leaves merging available. Test `Required` if desired, and restore the intended setting.
2. Add a tracked Jira project issue key in the title or a new commit; the issue-key check should pass.
3. In Jira record a QA approval against the current linked PR head, then trigger the QA check. The current approved head should pass. Push a material change such as a payment source file after approval. The QA check should warn that the linked issue needs a retest. Keep this check informational and avoid merging during the test if it is unnecessary.
4. Repeat with a new PR containing only documentation or tests, using the project's configured minor paths and a current QA approval. There should be no additional retest warning.
5. Use a PR referencing an untracked issue in an allowed project and verify the QA check explicitly reports unavailable QA approval. A project outside the allowlist must never expose a verdict about its QA status.

## Tests

- Companion: `npm run check` here (TypeScript, then `src/checks.test.ts` and `src/index.test.ts`: key detection, explicit warnings for no issue / too many issues / unreadable commits / unconfigured connection / failed or malformed Jira replies, Bearer header only, token never logged).
- Jira side: the main app's `npm test` (`test/merge-check.test.ts`, `src/features/merge-check/webhook.test.ts`: constant-time Bearer check, query tokens refused, verdict-only replies, restricted / missing / unapproved issues all `unknown`).

Development registration, installation and the live merge test are still needed for FR-45 sign-off.
