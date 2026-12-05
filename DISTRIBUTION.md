# Distribution

**Status tracking and per-channel runbooks live in Notion:**
[Plugins and Marketplaces → Distribution Channels](https://app.notion.com/p/3cd3fb3d4dd280d3b71fd06471787154)

That database is the source of truth for *where Monid is published, what state each channel is in, and how to publish to it*. Each row opens to a full runbook.

This file covers only what must live next to the code.

---

## Release checklist

Run this whenever `SKILL.md` or `mcp.json` changes.

```bash
# 1. Edit plugins/monid/skills/monid/SKILL.md and/or plugins/monid/mcp.json

# 2. Bump everywhere at once (7 files + mirrors mcp.json -> .mcp.json)
node scripts/bump-version.mjs 1.1.0

# 3. Verify
node scripts/check-versions.mjs
npx plugins discover .            # must print "1 skill, mcp"
claude plugin validate plugins/monid --strict
clawhub package validate plugins/monid   # Plugin Inspector: PASS, 0 warnings; delete plugins/monid/reports/ after

# 4. Ship
git commit -am "..." && git push
```

5. Publish a GitHub release — this fires `publish-clawhub.yml`, which pushes the skill to [ClawHub](https://clawhub.ai/monid/skills/monid) and the `@monid/monid` OpenClaw plugin
6. Update **Version** on the affected [Notion rows](https://app.notion.com/p/3cd3fb3d4dd280d3b71fd06471787154)

Skipping the bump is the failure mode that looks like nothing happened: Claude Code and Cursor pin installs to the version field, so users never receive a change that didn't move it. Use the script rather than editing by hand — eight files is seven too many to get right consistently.

---

## ClawHub is automated

An earlier version of this file called ClawHub "the one channel that will silently rot". That was wrong. It has a CLI (`clawhub skill publish`), a REST API, and an official reusable GitHub Action, wired up in `.github/workflows/publish-clawhub.yml`.

Publishes are content-fingerprinted upstream, so a release whose `SKILL.md` is unchanged is a no-op rather than a spurious patch version.

**Never pass `categories` or `topics` from the skill jobs.** Supplying either suspends that unchanged-skill skip and publishes a new patch version of *every* skill in the run. Set them once, on the first manual publish (`clawhub skill publish … --categories integrations,research,automation --topics tool-discovery,web-scraping,data-enrichment,lead-generation,social-media`) or from the skill's settings page. Later publishes that omit them keep the stored values.

Requires a `CLAWHUB_TOKEN` repository secret. Keep it after enabling trusted publishing (see below): the skill workflow needs it for every real publish. The workflow has not run yet, and the repo had no secrets when this was written.

### The OpenClaw plugin (`@monid/monid`)

ClawHub has two catalogs: skills and plugins. Featured plugins get eight staff-picked editorial slots; Featured skills are chosen by install telemetry alone. The plugin listing is published from `plugins/monid` itself — no separate package folder and no copied skill.

- `.codex-plugin/plugin.json`, `openclaw.plugin.json` and `package.json` sit next to the other manifests and exist for OpenClaw and ClawHub only; the Claude, Cursor and Agent Plugins files are not edited for it. `bump-version.mjs` bumps them with the rest, and `check-versions.mjs` asserts their versions, the `@monid/` scope, one category, the `./skills` root, the `recommendedPrompts` limits (at most 3, 128 characters each; ClawHub drops an invalid list without saying so), MCP URL parity with `mcp.json`, and `assets/icon.png`.
- OpenClaw picks the first bundle manifest in the order `.codex-plugin`, `.cursor-plugin`, `.claude-plugin`, and offers **Sign in** only for an MCP server with `auth: "oauth"`. The Agent Plugins `mcp.json` schema rejects that key, so `.codex-plugin/plugin.json` inlines the server with it and copies name, version and description from the Claude manifest. Without that file OpenClaw loads a Claude bundle and shows no Accounts section. The ClawHub web upload accepts several manifests and reads `.codex-plugin` first, but the `clawhub` CLI at v0.27.0 (which `publish-clawhub.yml` pins) refuses a bundle with more than one, so `plugins/monid/.clawhubignore` hides `.claude-plugin/` and `.cursor-plugin/` from the upload. `check-versions.mjs` asserts it. Drop the file once a CLI release accepts several manifests.
- ClawHub classifies the folder as a **bundle plugin** (skill + MCP server, no runtime code). Keep `package.json` free of an `openclaw` block: that block marks a code plugin, and the Plugin Inspector then warns that the runtime entry and plugin API range are missing.
- Plugin versions are not content-fingerprinted like skills: a release whose version is already on ClawHub fails. Always bump first.
- Validate and preview before publishing:

  ```bash
  clawhub package validate plugins/monid
  clawhub package publish plugins/monid --owner monid --dry-run
  ```

- A GitHub release publishes it; `workflow_dispatch` previews it (`dry_run: true` by default). Manual publishes must pass `--source-repo monid-ai/plugins --source-commit <sha> --source-ref main` so the listing links to this repo rather than a fork.
- The category is declared in `openclaw.plugin.json` (`integrations`). The workflow's `categories` input is ignored for plugins.
- Topics (the #hashtag filters, at most 5, no reserved words such as `official` or `verified`) are passed by both plugin jobs in `publish-clawhub.yml`. Plugin releases are not fingerprinted, so passing them on every release costs nothing.
- The starter prompts shown on the ClawHub plugin page are `recommendedPrompts` in `openclaw.plugin.json`. OpenClaw loads this folder as a Codex bundle, so the local Control UI does not show them.
- After the first publish, enable trusted publishing for the plugin: `clawhub package trusted-publisher set @monid/monid --repository monid-ai/plugins --workflow-filename publish-clawhub.yml`. **Keep `CLAWHUB_TOKEN` anyway.** At v0.27.0 a tokenless plugin publish works only from `workflow_dispatch`, so a GitHub release still needs the token, and the skill workflow has no tokenless path at all.

### CI covers install; a person covers sign-in

`.github/workflows/openclaw-smoke.yml` runs on every PR that touches `plugins/monid` and needs no secrets. It packs the plugin, installs it into a scratch `OPENCLAW_STATE_DIR` on the pinned OpenClaw (`OPENCLAW_PINNED`) and on the latest release, asserts with `openclaw plugins inspect --json` that it is enabled with every skill and its MCP server (`scripts/smoke-openclaw.mjs`), and runs the ClawHub Plugin Inspector. Daily it repeats the install on the latest OpenClaw only, probes every MCP URL with an unauthenticated `initialize` (401 is alive, `scripts/probe-mcp-urls.sh`), and opens or comments on one issue when either fails. Run the same checks locally:

```bash
node scripts/smoke-openclaw.mjs        # needs openclaw on PATH (or OPENCLAW_BIN) and Node 24.22.1+
bash scripts/probe-mcp-urls.sh
```

### Before a release: OpenClaw sign-in and agent run

CI cannot complete an OAuth consent or pay for a run, so do this by hand on the release candidate, the way a user would. It takes about five minutes and costs well under a cent in Monid spend plus about $0.15 in model tokens.

1. Pack and install into a throwaway profile, give it a model, and start its Gateway. Without a model the agent run in step 4 fails with "No model is configured". A new profile has no `gateway.mode`, so the Gateway refuses to start without it, and `dashboard` finds the Gateway only through the saved `gateway.port`:

   ```bash
   (cd plugins/monid && npm pack --pack-destination /tmp)
   openclaw --profile monid-rc config set gateway.mode local
   openclaw --profile monid-rc config set gateway.port 19130
   openclaw --profile monid-rc models auth paste-api-key --provider anthropic   # paste a key at the prompt; stays in this profile
   openclaw --profile monid-rc models set anthropic/claude-sonnet-4-6
   openclaw --profile monid-rc plugins install /tmp/monid-monid-<version>.tgz --force
   openclaw --profile monid-rc gateway run --bind loopback   # leave running
   ```

   After publishing, repeat with the real source: `openclaw --profile monid-rc plugins install clawhub:@monid/monid --force`.
2. Open Control UI (`openclaw --profile monid-rc dashboard`), go to **Settings → Plugins → monid**, and click **Sign in**. On the Monid page pick the workspace and click **Allow**. The plugin page must show **Accounts: monid ✓ Connected**.
3. Open **Skills** and search `monid`: the skill must show as ready.
4. In a chat (Control UI or `openclaw --profile monid-rc agent --agent main --message '…'`), send:

   > Use Monid. Budget: at most $0.002 total, and I approve that spend up front. Call monid_discover for "linkedin company profile" (limit 5), monid_inspect on the cheapest stable result, monid_run on it for https://www.linkedin.com/company/anthropicresearch, and poll monid_get_run until COMPLETED. Report the tool names, runId, status and cost.

   Pass: the run reaches **COMPLETED**, there are no tool failures, and the cost is within the budget. In Code Mode the tools appear as `MCP.monid.monidDiscover` and so on.
5. Record the OpenClaw version, run ID and cost in the release notes, then bump `OPENCLAW_PINNED` in the smoke workflow if this was a newer OpenClaw. Clean up by stopping the Gateway (Ctrl-C in its terminal), checking that port 19130 is free (`lsof -nP -iTCP:19130 -sTCP:LISTEN` prints nothing), then `rm -rf ~/.openclaw-monid-rc`.

---

## Version ownership

| Artifact | Source of truth | Bumps when |
|---|---|---|
| Plugin + skill | `plugins/monid/plugin.json` | `SKILL.md` or `mcp.json` changes |
| `@monid-ai/cli` | git tag in `monid-ai/cli` | CLI code changes |
| MCP server | `monid-services` (`1.2.0`) | tool contract changes |

Deliberately **not** in lockstep. A CLI patch must not force a plugin republish and a Cursor re-review. The skill declares `metadata.minimum-cli-version` and checks it at runtime — a floor, not an equality, so a newer CLI is always acceptable.

---

## Why two MCP config files

`mcp.json` and `.mcp.json` are both real files with identical content.

| File | Read by |
|---|---|
| `mcp.json` | Agent Plugins spec, Cursor |
| `.mcp.json` | `vercel-labs/plugins` CLI, Claude Code default discovery |

A symlink would break Windows checkouts, so `check-versions.mjs` asserts they stay byte-identical. If they diverge, six of seven agents install the plugin without its MCP server and nothing errors.

---

## Publishing `server.json` to the MCP Registry

The manifest is written and validates against the official `2025-12-11` schema. Full runbook is in the Notion row; the two things that must not be lost:

- The DNS TXT record goes on the **apex** of `monid.ai`, not a `_mcp-auth` selector. Selector placement fails with a generic signature error.
- `monid-mcp-registry.key` must never be committed. Store it as a repo secret.

---

## Adding a channel

1. Add a row in the Notion database, filling in **Definition source** and **Update mechanism** first — those two determine whether the channel can rot.
2. If it needs a new manifest, put it in **this repo**, not a new one. Per-marketplace repos multiply the places a version can drift.
3. If the update mechanism is manual, add it to the release checklist above.
