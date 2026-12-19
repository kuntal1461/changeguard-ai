# ChangeGuard Bitbucket merge checks: setup and merge test (T-1304)

Exact terminal steps to register the companion app, connect it to the ChangeGuard Jira app, install it on the Bitbucket workspace `changeguard-demo` and test it on the repository `payment-service`. Everything runs in the **development** environment. Nothing here touches production.

How it fits together: [README.md](README.md) and `docs/architecture.md`, "Merge check (FR-45, T-1304)".

## What you need

- Forge CLI logged in (`forge whoami` shows your account).
- The ChangeGuard Jira app deployed to development and installed on the Jira site that holds the PAY project. The steps use `one-atlas-o8r4w.atlassian.net`; change `CG_SITE` if PAY lives on another site.
- Admin rights on the Bitbucket workspace `changeguard-demo`.
- One terminal window, **zsh** (the macOS default). Do every step in the same window: the token is kept only in a shell variable and never shown.

Secrets in these steps:

- `MERGE_CHECK_TOKEN` is generated straight into a shell variable and set on both apps. It is never printed. If you close the window before step 2.4, start again at step 1.1: a new token is fine as long as both apps get the same one.
- `MERGE_CHECK_URL` (the Jira web trigger URL) is captured the same way and set encrypted.
- `forge variables set` receives the value as a command argument, so it is visible to `ps` on this Mac for the second the command runs. Do not run these steps on a shared machine.
- Never paste the token or the URL into a chat, a ticket or a commit.

## 1. Jira app (repository root)

```zsh
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI "
CG_SITE="one-atlas-o8r4w.atlassian.net"
```

1.1 Generate the shared token (64 hex characters, not displayed):

```zsh
CG_MERGE_TOKEN="$(openssl rand -hex 32)"
[[ ${#CG_MERGE_TOKEN} -eq 64 ]] && echo "token ready" || echo "token missing"
```

1.2 Set the two variables on the Jira app:

```zsh
forge variables set -e development MERGE_CHECK_PROJECTS PAY
forge variables set -e development --encrypt MERGE_CHECK_TOKEN "$CG_MERGE_TOKEN"
forge variables list -e development
```

`forge variables list` must show `MERGE_CHECK_TOKEN` as encrypted (no value shown) and `MERGE_CHECK_PROJECTS` as `PAY`. Do not reuse `WEBHOOK_SECRET` or `WEBHOOK_URL_TOKEN`.

1.3 Deploy so the variables take effect (variables apply on the next deploy). Run the main checks first:

```zsh
npm run check && forge deploy -e development
```

If the deploy says the installation needs an upgrade (a scope or module change), ask before running `forge install --upgrade -e development -p Jira -s "$CG_SITE"`: it changes the live site.

1.4 Create the `merge-qa-check` web trigger URL for that installation and keep it in a variable (not displayed):

```zsh
CG_MERGE_URL="$(forge webtrigger create -f merge-qa-check -e development -p Jira -s "$CG_SITE" 2>/dev/null \
  | grep -Eo 'https://[A-Za-z0-9.-]+\.(hello\.atlassian-dev\.net|webtrigger\.atlassian\.app)/[A-Za-z0-9/_-]+' | tail -1)"
[[ -n "$CG_MERGE_URL" ]] && echo "URL captured" || echo "No URL captured"
```

If it says "No URL captured", run `forge webtrigger create -f merge-qa-check -e development -p Jira -s "$CG_SITE"` on its own, copy the URL it prints, and paste it into a hidden prompt (nothing appears while you paste; press Return):

```zsh
read -rs "CG_MERGE_URL?Paste the merge-qa-check URL: "; echo
[[ "$CG_MERGE_URL" == https://* ]] && echo "URL captured" || echo "No URL captured"
```

1.5 Check the endpoint refuses callers without the token (expect `401` for the wrong token; with no `Authorization` header at all the Forge gateway may answer `404` before the app runs, which is also a refusal):

```zsh
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Content-Type: application/json' \
  -d '{"issueKeys":["PAY-1"],"headSha":"abcdef1"}' "$CG_MERGE_URL"
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Authorization: Bearer wrong' \
  -H 'Content-Type: application/json' -d '{"issueKeys":["PAY-1"],"headSha":"abcdef1"}' "$CG_MERGE_URL"
```

1.6 Check the endpoint answers with only a verdict (expect `200` and a body like `{"verdicts":{"PAY-1":"retest"}}`, with no issue text). The header is built from the variable, so the token is not printed:

```zsh
curl -s -w '\n%{http_code}\n' -X POST -H "Authorization: Bearer $CG_MERGE_TOKEN" \
  -H 'Content-Type: application/json' -d '{"issueKeys":["PAY-1"],"headSha":"abcdef1"}' "$CG_MERGE_URL"
```

A `401` here means the variable did not take effect: redo 1.2 and 1.3. A `503` means `MERGE_CHECK_PROJECTS` is empty or the lookup failed (`forge logs -e development --since 15m` shows `merge-qa-check: PAY-1 unavailable (<status>)`).

## 2. Companion app (companion/bitbucket)

```zsh
cd "/Users/kuntalmaity/Desktop/ChangeGuardAI /companion/bitbucket"
```

2.1 Install the companion's own dependencies and run its checks (expect `tsc` with no output and all tests passing):

```zsh
npm install
npm run check
```

2.2 Register it as a **separate** Forge app. This writes a new `app.id` into `companion/bitbucket/manifest.yml` only; the Jira app's manifest is not touched:

```zsh
forge register "ChangeGuard Bitbucket"
git diff --stat manifest.yml
```

Pick the same developer space as the Jira app ("ChangeGuard Team") if asked. Commit the `app.id` change on its own afterwards.

2.3 Lint (before registration the only error was `app must have required property 'id'`; expect no errors now):

```zsh
forge lint
```

2.4 Set the companion's variables (same projects, same token, the URL from 1.4):

```zsh
forge variables set -e development MERGE_CHECK_PROJECTS PAY
forge variables set -e development --encrypt MERGE_CHECK_TOKEN "$CG_MERGE_TOKEN"
forge variables set -e development --encrypt MERGE_CHECK_URL "$CG_MERGE_URL"
forge variables list -e development
```

2.5 Deploy to development and install on the Bitbucket workspace:

```zsh
forge deploy -e development
forge install -e development -p Bitbucket
```

When asked for the workspace, choose or enter `changeguard-demo` (if it asks for a URL: `https://bitbucket.org/changeguard-demo`). Accept the two read scopes (pull requests, repositories).

2.6 Forget the secrets in this window:

```zsh
unset CG_MERGE_TOKEN CG_MERGE_URL
```

## 3. Turn on the checks in Bitbucket (browser)

1. `https://bitbucket.org/changeguard-demo/workspace/settings` → **Workflow → Custom merge checks**: allow custom merge checks for the workspace if it is off.
2. `https://bitbucket.org/changeguard-demo/payment-service/admin` → **Workflow → Custom merge checks** (or **Merge checks**): add **ChangeGuard issue key** and **ChangeGuard QA retest**, both **Not required** for the test. "Not required" shows a failed check as a warning and leaves Merge available. Making the issue-key check Required (blocking) is optional and may need a paid Bitbucket plan; leave the QA check Not required.

## 4. Merge test (record the results in docs/features.md, T-1304)

Use throwaway branches. Do not merge unless a step says so. After each push, open the PR and wait for the two checks in the PR sidebar (Merge checks), or press Merge to run the `on-merge` trigger and cancel.

| Case | PR | Expected issue-key check | Expected QA check |
| --- | --- | --- | --- |
| A. Stale issue | Branch `feature/PAY-1-limit-copy`, change `src/payment/limit-note.txt`, title "PAY-1 limit copy". PAY-1's QA sign-off is stale (requirement edited after approval, seen live Dec 18). | Pass: "Linked Jira issue: PAY-1." | Warning: "PAY-1 has QA approval needing a retest before merge." |
| B. No issue | Branch `chore/tidy-readme`, change `README.md`, title "Tidy readme", commit message without a key. | Warning: "Add a Jira issue key to the pull request title, branch or commit message." | Warning: "No linked Jira issue found, so QA approval was not checked. …" |
| C. Clean | Create a test issue in PAY, move it to **QA Approved** and open its ChangeGuard panel once (QA sign-off current). Branch `docs/PAY-<n>-notes`, change only `docs/merge-check-test.md`, title "PAY-<n> notes". Docs-only changes are minor. | Pass | Pass: "No additional retest detected for the linked QA approvals." |
| D. Unknown (optional) | Like C, but name an issue with no QA sign-off (e.g. a new To Do issue). | Pass | Warning: "Could not verify QA approval for PAY-<n>." |

Then:

- Check the Merge button stays available in A, B and D (the checks are Not required).
- `forge logs -e development --since 15m` in the repository root: no token, no issue text; a failed lookup shows only `merge-qa-check: PAY-<n> unavailable (<status>)`.
- In `companion/bitbucket`, `forge logs -e development --since 15m` shows no token.
- Close the test PRs and delete the branches.

If the QA check says "ChangeGuard QA connection is not configured." the companion is missing `MERGE_CHECK_URL` or `MERGE_CHECK_TOKEN` (redo 2.4 and 2.5). If it says "Could not verify QA approval with ChangeGuard…" for every PR, the Jira app rejected the call: the tokens differ (redo 1.1 to 2.5 in one window) or the URL is for another site or environment.

Evidence for the T-1304 note: the three PR links, the check messages for A, B and C, and the 401/200 results from 1.5 and 1.6.


## Status

Dec 19: registered (app id in `manifest.yml`), variables set on both apps, Jira app 7.9.0 and companion 2.0.0 deployed to development, companion installed on the `changeguard-demo` workspace. The `merge-qa-check` URL is for kuntal1461.atlassian.net, so test with PAY-3 (stale QA sign-off) for case A. Endpoint check: no header 404, wrong token 401, right token 200 `{"verdicts":{"PAY-3":"retest"}}`. Section 3 and section 4 remain.
