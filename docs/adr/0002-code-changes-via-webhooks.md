# ADR-0002: Detect code changes with repository webhooks sent to a Forge web trigger

- **Status:** Accepted (amended Dec 16 after an external review of the platform docs)
- **Date:** 2026-12-16
- **Deciders:** ChangeGuard team

## Context

Code drift (FR-9, FR-12, FR-33) is half of ChangeGuard's core idea: a sign-off goes stale when new commits land after it. The PRD planned two ways to see code activity, and the M0 platform research ([requirements.md §7](../requirements.md#7-platform-check-results-filled-in-by-m0)) found that neither works:

- **P1:** a Jira Forge app cannot also take Bitbucket events. Forge rejects manifests that mix site scopes and Bitbucket workspace scopes.
- **P2:** a Forge app cannot read the commits and PRs that GitHub/Bitbucket integrations show in Jira's development panel. That API is private; the public devinfo API only serves an app's own data.

## Decision

The Jira app exposes a Forge **`webtrigger`** (an HTTPS URL that belongs to our app). The team adds that URL as a **repository webhook** in Bitbucket Cloud and/or GitHub. On each push or pull-request event, the code host calls our URL, and we record the code event.

```mermaid
flowchart LR
  BB[Bitbucket repo webhook] -->|push, PR created/updated/merged| WT
  GH[GitHub repo webhook] -->|push, pull_request| WT
  WT[features/tracking/code-webhook.ts<br/>Forge webtrigger] -->|verify signature, find issue keys| OP[operations/record-code-event.ts]
  OP --> CORE[core: classify minor/material, high-risk, staleness]
  OP --> ST[(adapters/storage)]
```

Details:

| Concern | How |
| --- | --- |
| Trigger type | **`response.type: static`** with fixed outputs (accepted / rejected). The default `dynamic` type **breaks "Runs on Atlassian"**. The function still receives headers and the raw body. Check with `forge eligibility`. |
| URL | `webTrigger.getUrl('code-webhook')` from `@forge/api`, shown with copy-paste setup steps in the connection health card (FR-42). One URL per installation. |
| Authenticity | A shared secret per project, stored in Forge storage (secret store). Verify the HMAC-SHA256 hex digest of the **raw body**: Bitbucket sends `X-Hub-Signature: sha256=<hex>`, GitHub sends `X-Hub-Signature-256: sha256=<hex>`. Reject unsigned or wrong calls. The body arrives as a string: test with non-ASCII commit messages. |
| Linking | Issue keys from branch name, commit message and PR title (`core/code/link-matcher.ts`), as Jira's own integration does. |
| File lists | GitHub push payloads list `added`/`modified`/`removed` files per commit (check in a real delivery). Bitbucket push payloads do not → files unknown → counts as **material** (the PRD's existing fallback). |
| Truncation and new branches | A Bitbucket push lists **at most 5 commits** and sets `truncated`. A push that **creates a branch** can include older commits from the parent branch, which could raise false flags. Count only commits that are newer than the evidence and not already known; flag truncated pushes for the Teamwork Graph cross-check. GitHub lists up to 2048 commits. |
| Limits | Forge web triggers: 55 s runtime, 5 MB request. GitHub waits **10 s** for a reply and allows 25 MB payloads → reply quickly, and reject oversized deliveries cleanly. |
| Duplicates and retries | Ignore repeated deliveries (delivery id / commit sha already stored); Bitbucket retries failed deliveries. Respond quickly; heavy work goes to the async queue if needed. |
| Missed events | Cross-check with the Teamwork Graph curated query `jiraWorkItemDevelopmentArtifacts` when the panel opens or a Rovo action runs (as the user only, so not from the web trigger). Pending live check P12; task T-0408. |
| Judges | Judges should not need to configure a repo webhook: the demo data includes **simulated signed pushes** to the web trigger (T-1602), and the health card shows the URL, secret and steps for real repos. |
| Events used | Bitbucket: push, PR created, updated, fulfilled (merged). GitHub: `push`, `pull_request` (opened, synchronize, closed with merged=true). |

## Options considered

| Option | Verdict | Reason |
| --- | --- | --- |
| **A. Webhooks → Forge web trigger** | **Chosen** | Real time; works for Bitbucket **and** GitHub; one app; inbound only (no egress, keeps "Runs on Atlassian"); no stored code-host tokens |
| B. Companion Bitbucket Forge app | Deferred | Native events and the merge check (FR-45), but a second app to build, deploy, install and list. Revisit only for FR-45 if time allows. |
| C. Polling the code-host REST API | Rejected | Delayed; repeated calls when nothing changed; needs a stored access token; outbound egress affects "Runs on Atlassian" |

## Consequences

**Positive**
- Code drift works on both major hosts with one mechanism, and the demo can show it live in seconds.
- No secrets from the code host; only our own shared webhook secret.

**Negative, and how we handle them**

| Cost | Mitigation |
| --- | --- |
| One manual setup step per repository | The health card (FR-42) shows the URL, the secret and exact steps; the seed script sets up the demo repo |
| Bitbucket push events carry no file lists | Treated as material (PRD fallback). PR events can add files later if a cheap source is found. |
| Events from before the webhook was added are not seen | Tracking starts when the webhook is added; documented in the empty state |
| FR-45 (Bitbucket merge check) is not covered | Needs option B; marked optional in features.md |

## Tasks affected

- T-0405 becomes the webhook receiver. T-0406 (dev-info sync) is dropped. T-0407 becomes payload-based file lists.
- T-1301 (health card) gains the webhook URL and setup steps. T-1304 (merge check) needs a companion app (optional).
- The manifest gets a `webtrigger` module instead of Bitbucket `trigger` events and the dev-info `scheduledTrigger`.

## Implementation notes (Dec 16, 2026)

- Secret: the encrypted Forge variable `WEBHOOK_SECRET` (`forge variables set --encrypt`) for now; a per-project secret on the project page comes in M4. With no secret set, every call is rejected.
- Commit ids are compared by prefix (≥ 7 chars): Bitbucket PR payloads carry 12-character hashes, pushes carry 40.
- Merge commits ("Merge pull request #N", "Merged in … (pull request #N)") and squash commits ("… (#N)") of a PR already linked to the issue are skipped; the PR's own merged event (with its head commit) stands for them.
- Only project keys ChangeGuard has already tracked are linked, so "UTF-8" or "SHA-256" in a message never match.
- Forge also offers platform-checked HMAC web triggers (`forge webtrigger create --readSecretKey`); we verify ourselves because GitHub and Bitbucket use different headers.

## Amendment (Dec 17, 2026): URL token for Bitbucket Cloud

**What happened.** On the dev site, every signed Bitbucket Cloud delivery failed HMAC verification. The checks we ran:

- The body reached the app intact: its byte count matched Content-Length, and it was already compact JSON, the form Atlassian's own verification sample hashes.
- The app's check accepted a request we signed with the stored secret.
- With a throwaway key typed into Bitbucket, no common re-encoding of the received body reproduced Bitbucket's signature (Python-style spacing, sorted keys, ASCII escaping, trailing newline), and neither did common key typos.

Either Bitbucket's edit form does not store the typed secret (it shows the field empty even when a secret is set), or the body is altered behind the Forge web trigger in a way we cannot reproduce.

**Decision.** A delivery is accepted when its HMAC signature verifies (GitHub, and Bitbucket if it ever does) **or** when the webhook URL carries `?token=<WEBHOOK_URL_TOKEN>`. The comparison hashes both sides and compares in constant time, so it leaks neither content nor length. The URL token is a **separate** encrypted variable from the signing secret `WEBHOOK_SECRET`, so a token seen in Bitbucket's settings cannot be used to forge GitHub signatures. The web trigger URL is already a long, unguessable Forge address, so the token is a second secret on top of it.

**Trade-offs.** The token is visible to repository admins in Bitbucket's webhook settings and may appear in Bitbucket's request logs. A forged delivery could add fake code events. Those can mark sign-offs stale through code drift and update the `changeguard` issue property (so `changeguardStale` JQL results), but they cannot change issue fields, statuses or comments, and every flag names the commit for people to check. To rotate, set a new `WEBHOOK_URL_TOKEN`, redeploy, and update the URL. The signature path stays first, and GitHub keeps full HMAC protection because its secret is never in a URL.

## Amendment 2 (Dec 17, 2026): file lists from the Bitbucket API

**Problem.** Bitbucket push webhooks carry no file lists, so every Bitbucket commit counted as material. That included comment-only commits: PAY-2 went from 55 to 75 on one. The high-risk-path rule (R14) could never fire, so worked example B could not name `src/payment/Rounding.java` or reach 76 High.

**Decision (the user's choice).** For each commit that links to a tracked issue, the webhook fetches the changed files from `GET api.bitbucket.org/2.0/repositories/{workspace}/{repo}/diffstat/{sha}`:

- It uses a read-only repository access token stored as the encrypted Forge variable `BITBUCKET_TOKEN`, and declares `api.bitbucket.org` as an external fetch host in the manifest.
- It is capped at 3 pages, 100 files per commit and 20 commits per delivery.
- The repository name and SHA are validated before they go into the URL, and `next` links are followed only on the same API host.
- If the token is not set or the call fails, files stay unknown and the commit counts as material, as before.

**Trade-offs.**
- The app makes outbound calls, so it is **no longer eligible for "Runs on Atlassian"**.
- The manifest permission change needed `forge install --upgrade` on the dev site.
- One more secret must be rotated: a repository access token with **Repositories: Read** only.
- GitHub is unchanged: its payloads include file lists.

## Amendment 3: optional companion merge checks (FR-45)

The separate Bitbucket Forge app is implemented in `companion/bitbucket/`. It runs independent issue-key and QA retest checks so the issue-key check can be required while the QA check stays informational. The Jira app exposes a read-only `merge-qa-check` dynamic web trigger. It authenticates a separate encrypted token and restricts lookups to configured project keys; only the verdict for each requested issue is returned. Unknown QA or unavailable records produce an explicit warning. No Jira records are written by this trigger. See the companion's [setup and testing guide](../../companion/bitbucket/README.md) for development installation, disclosed data, and validation steps. The original webhook code capture continues to serve both code hosts.
