# Cloud routines: setup spec

Everything needed to set up the two scraper routines (Claude Code cloud scheduled tasks) on **any** Claude
account. It was written for a move to the amaise team account; on 2026-12-02 the owner decided against it (#103):
the routines stay on Kusi's personal account (see «Current setup» at the end). The routines
themselves live at https://claude.ai/code/routines of the account that runs them, not in this repo. This file
is their source of truth: if a routine and this file disagree, fix the routine.

**Rule: exactly one account runs the routines.** Two accounts mean two scrapes a day that race each other on
`main`. Switch over with section 7, never by just adding a second set.

## 1. What runs

| Routine                       | Cron (UTC)  | Zurich, winter / summer      | Runs              | Writes                                                                                     |
| ----------------------------- | ----------- | ---------------------------- | ----------------- | ------------------------------------------------------------------------------------------ |
| `Jahgenda – Shows (täglich)`  | `7 5 * * *` | 06:07 / 07:07 daily          | `/scrape-shows`   | `data/shows.json`, `artists.json`, `runs.json`, `status.json`, Suggestions in `scraper/bands.md` |
| `Jahgenda – Bands (monatlich)`| `0 6 1 * *` | 07:00 / 08:00 on the 1st     | `/harvest-bands`  | `data/artists.json`, `runs.json`, `status.json`, Suggestions in `scraper/bands.md`         |

Both clone `https://github.com/markusbaumg/jahgenda`, commit as `markusbaumg
<93340315+markusbaumg@users.noreply.github.com>` and **push straight to `main`**. Every push to `main` goes
through CI and deploys jahgenda.ch. A run takes 15–30 minutes. The Mac fallback (`make cron-install`, 08:40
Zurich) only scrapes when no scrape-shows run landed in the last 12 h, so it covers a missed cloud run without
doubling a good one, in winter and in summer.

## 2. Before you start (on the account that will run them)

### 2.1 GitHub: write access to `markusbaumg/jahgenda`

This is what broke on 2026-11-30: runs on the amaise account did all the work and then failed with
`markusbaumg/jahgenda is not in the scheduled task's authorized repositories (git proxy 403)`.

1. **Which GitHub user is the account connected to?** On the amaise Claude account open
   https://claude.ai/connect-github (or Claude Code on the web → settings → GitHub). It must be a GitHub user
   with write access to `markusbaumg/jahgenda`: simplest is `markusbaumg` itself. If it is a different user
   (an amaise work identity), either reconnect it as `markusbaumg` or add that user as a collaborator with
   *Write* on https://github.com/markusbaumg/jahgenda/settings/access.
2. **The Claude GitHub App must include the repo.** https://github.com/settings/installations (as
   `markusbaumg`) → *Claude* → *Configure* → *Repository access*: `jahgenda` must be selected (or *All
   repositories*). Verified working from the personal account on 2026-11-30, so this part is normally done.
3. **Team policy.** On a Team/Enterprise account an admin can limit which GitHub accounts, organisations or
   repositories Claude Code on the web may use. If `markusbaumg/jahgenda` does not show up in the repository
   picker when you create the routine, check the amaise org's Claude admin settings for such a limit and allow
   the repo.
4. **Prove it** with the push check in section 6.1 before you rely on it.

### 2.2 A dedicated environment

Create a new cloud environment, e.g. `jahgenda` (claude.ai/code → environments). Do not reuse an environment
that holds amaise variables or secrets: the runs read untrusted web pages, so nothing in their environment
should be worth stealing.

- **Network access: Full.** The skill fetches venue sites with `curl`; with the default restricted network
  every fetch fails with `ENOTFOUND`.
- **Environment variables: none.** **Setup script: none.** (python3, git and curl are in the base image; the
  prompt exports `JAHGENDA_RUNNER=cloud` itself.)

### 2.3 No connectors (important on the team account)

The runs read pages from the open web, and any page can carry instructions aimed at the model. A routine with
Slack, Google Drive, Gmail, Scrut, Mixpanel or the amaise MCP servers attached would hand those to whoever
writes such a page. So:

- In the web UI: remove **every** connector from both routines.
- Through `/schedule` / the API: send `"clear_mcp_connections": true` (section 5).
- Connectors an org admin pushed to all sessions can still appear. After the first run, open its log and
  check that no `mcp__…` tools were available. If some were, ask the admin to exclude them for this
  environment, or keep the routines on the personal account.

### 2.4 Push notifications (optional)

Both prompts end with a `PushNotification` («Jahgenda: +4 ~3 -12, 85 Shows, …» or «Jahgenda FAILED: …»). It
goes to the Claude app of the account that runs the routine, so log into the amaise account in the Claude app
on the phone if you want it there.

## 3. Routine `Jahgenda – Shows (täglich)`

| Field        | Value                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------- |
| Name         | `Jahgenda – Shows (täglich)`                                                                  |
| Schedule     | cron `7 5 * * *` (UTC)                                                                        |
| Repository   | `https://github.com/markusbaumg/jahgenda`                                                     |
| Environment  | `jahgenda` (section 2.2)                                                                      |
| Model        | `claude-opus-5-5`                                                                             |
| Tools        | `Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch, Skill, PushNotification`           |
| Connectors   | none                                                                                          |
| Prompt       | below, verbatim                                                                               |

```text
You are the daily show scraper for Jahgenda (https://jahgenda.ch), a Swiss agenda of reggae, dub and ska shows. The repo markusbaumg/jahgenda is checked out.

1. Setup: run `export JAHGENDA_RUNNER=cloud` and use it for every command. Set the commit identity: `git config user.name markusbaumg && git config user.email 93340315+markusbaumg@users.noreply.github.com`. Switch to the `main` branch and `git pull --rebase origin main`.
2. Run the project skill /scrape-shows (.claude/skills/scrape-shows/SKILL.md) exactly as written, end to end: research the sources, update data/, write data/status.json and data/runs.json, validate, commit and push. `runner` in the data is `cloud`.
3. Push directly to `main` of markusbaumg/jahgenda, never to a claude/* branch and never as a pull request. If the push is rejected, `git pull --rebase origin main`, re-run the validator, and push again.
4. If anything fails, still write data/status.json with ok:false and the error as the skill describes, commit and push that, so the watchdog sees it.
5. Finish with one PushNotification: `Jahgenda: +<added> ~<updated> -<removed>, <total> Shows, <n> Quellen nicht erreichbar` or `Jahgenda FAILED: <short reason>`.

Do not change code, workflows or anything outside data/ and scraper/ except what the skill itself tells you to write.
```

## 4. Routine `Jahgenda – Bands (monatlich)`

Same as section 3 except:

| Field    | Value                                  |
| -------- | -------------------------------------- |
| Name     | `Jahgenda – Bands (monatlich)`         |
| Schedule | cron `0 6 1 * *` (UTC)                 |
| Prompt   | below, verbatim                        |

```text
You are the monthly band harvester for Jahgenda (https://jahgenda.ch), a Swiss agenda of reggae, dub and ska shows. The repo markusbaumg/jahgenda is checked out.

1. Setup: run `export JAHGENDA_RUNNER=cloud` and use it for every command. Set the commit identity: `git config user.name markusbaumg && git config user.email 93340315+markusbaumg@users.noreply.github.com`. Switch to the `main` branch and `git pull --rebase origin main`.
2. Run the project skill /harvest-bands (.claude/skills/harvest-bands/SKILL.md) exactly as written, end to end: collect acts from the festival line-ups, add them as suggestions to scraper/bands.md, update data/, validate, commit and push.
3. Push directly to `main` of markusbaumg/jahgenda, never to a claude/* branch and never as a pull request. If the push is rejected, `git pull --rebase origin main`, re-run the validator, and push again.
4. Finish with one PushNotification: `Jahgenda Bands: +<n> Vorschläge` or `Jahgenda Bands FAILED: <short reason>`.

Never move an act into Included or Excluded in scraper/bands.md; only add Suggestions. Do not change code or workflows.
```

## 5. Create them

**Old amaise routines.** The amaise account still has the routines from before (`trig_01T3UeEu…` Shows,
`trig_016XrT…` Bands, environment `kusi`). Either edit them until every field matches sections 3 and 4
(prompt, environment, no connectors, tools, model), or delete them and create new ones. Do not leave them
running next to new ones.

**Option A, web UI:** https://claude.ai/code/routines (logged in as the amaise account) → *New routine*, fill
in the fields of section 3, save; the same for section 4.

**Option B, Claude Code:** log Claude Code into the amaise account (`/login`), then run `/schedule` and say:
«Create the two Jahgenda routines exactly as specified in scraper/routines.md of markusbaumg/jahgenda, with
clear_mcp_connections true, in the environment `jahgenda`.» The skill lists the account's environments; the
bodies it should send look like this (`ENV_ID` = the id of the `jahgenda` environment, prompts as in sections 3
and 4):

```json
{
  "name": "Jahgenda – Shows (täglich)",
  "cron_expression": "7 5 * * *",
  "enabled": true,
  "clear_mcp_connections": true,
  "job_config": {
    "ccr": {
      "environment_id": "ENV_ID",
      "session_context": {
        "model": "claude-opus-5-5",
        "sources": [{ "git_repository": { "url": "https://github.com/markusbaumg/jahgenda" } }],
        "allowed_tools": ["Bash", "Read", "Write", "Edit", "Glob", "Grep", "WebFetch", "WebSearch", "Skill", "PushNotification"]
      },
      "events": [
        {
          "data": {
            "uuid": "4e299ecf-1311-43e0-956a-cd987f19785d",
            "session_id": "",
            "type": "user",
            "parent_tool_use_id": null,
            "message": { "role": "user", "content": "<prompt of section 3>" }
          }
        }
      ]
    }
  }
}
```

The Bands body is the same with `"name": "Jahgenda – Bands (monatlich)"`, `"cron_expression": "0 6 1 * *"`,
the prompt of section 4 and its own fresh lowercase v4 `uuid` (e.g. `974a009c-e20f-4b12-8558-ae3196689c04`).

## 6. Check before relying on it

### 6.1 Push check (2 minutes, touches no data)

Create a **one-off** routine on the same account, environment and repo (model `claude-sonnet-5-5`, tool `Bash`
only, no connectors), set to run a few minutes from now, with this prompt:

```text
This is a one-off check whether this cloud environment can push to GitHub. The repo markusbaumg/jahgenda is checked out. Do exactly this and nothing else:

1. `git config user.name markusbaumg && git config user.email 93340315+markusbaumg@users.noreply.github.com`
2. `git fetch origin main && git switch -c claude/cloud-push-check origin/main && git commit --allow-empty -m 'ops: cloud push check (test branch, safe to delete)'`
3. `git push origin claude/cloud-push-check` and record the full output.
4. `git push origin HEAD:refs/heads/cloud-push-check` (a branch name without the claude/ prefix) and record the full output.
5. Do NOT push to main. Do not change any files.

Finish with a short report: for step 3 and step 4, PUSHED or FAILED plus the exact error text.
```

**Pass:** both branches appear (`git ls-remote origin 'refs/heads/*push-check*'`). Step 4 matters most: the
real routines push to `main`, not to a `claude/` branch. Then delete them:
`git push origin --delete claude/cloud-push-check cloud-push-check`.
**Fail with `git proxy 403` / «not in the scheduled task's authorized repositories»:** section 2.1.

### 6.2 First real run

On the Shows routine press *Run now* (or wait for 06:07), then check:

- a commit `Update shows: +… ~… -… (… total)` by `markusbaumg` on `main`, and `data/status.json` with
  `"skill": "scrape-shows"`, `"runner": "cloud"`, `"ok": true` and today's `at`;
- the deploy (Actions → *Deploy to GitHub Pages*) went green and the footer stamp on https://jahgenda.ch moved;
- the run log at claude.ai/code/routines shows no `mcp__…` tools (section 2.3) and no `ENOTFOUND` (section 2.2);
- the push notification arrived (section 2.4).

## 7. Switch over

1. When 6.1 and 6.2 passed on the new account, **disable both routines on the old account** (claude.ai/code/routines
   of that account → toggle off; deleting is fine too). From a Claude Code session on that account,
   `RemoteTrigger update {enabled: false}` does the same.
2. Update the routine ids, account and environment in `CLAUDE.md` (bullet «Routines») and in «Current setup»
   below.
3. The Mac fallback needs nothing: it keys on the newest scrape-shows run, whichever account wrote it.

## 8. When something goes wrong

| Symptom                                                                 | Cause and fix                                                                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Run ends with `git proxy 403` / «not in the … authorized repositories»  | GitHub access of this account (2.1). The run's data is lost unless someone pastes its diff; the Mac fallback scrapes next morning. |
| Every source `ENOTFOUND`, run ends `ok: false`                          | Environment network access is not Full (2.2).                                                                                   |
| No run at all in the routine's run list                                 | Routine disabled, usage limit reached, or a check before the session started failed (repository access, environment). Open the routine itself, not only its runs. |
| `scraper-failed` issue on GitHub                                        | Watchdog: no scrape-shows run in 30 h, or the last one said `ok: false`. Read `data/status.json` → `error`, and the run log.      |
| Push rejected again and again                                           | Someone pushes to `main` at the same time; the prompt rebases and retries. If it still fails, run `make scrape` by hand.        |
| Two scrapes a day                                                       | Routines enabled on two accounts (section 7), or the Mac fallback ran before the cloud run finished (it starts at 08:40 for that). |

## Current setup

As of 2026-11-30: the routines run on **Kusi's personal account** (`trig_01A32b5MMKD4WP9LRWVahoJF` Shows,
`trig_01BWY98Bad6grJQcM9K3cMCm` Bands, environment «Default» `env_01DjniiwyKBnsHAzi1ECBn9P`, push check passed
on 2026-11-30). **They stay there** (owner decision 2026-12-02, #103). The old routines on the amaise account
(section 5) still exist and fail with the 403 of 2.1: pause or delete them on that account
(https://claude.ai/code/routines, logged in as amaise); they are not visible from the personal account. Should
the routines ever move after all: sections 2 to 7 on the new account.
