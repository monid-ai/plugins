# Monid Plugins

Official agent plugins for [Monid](https://monid.ai) — discover and run 4,500+ data and AI tools from 110+ providers (web scraping, people and company enrichment, social media, search results, media generation) through one interface.

This repo is the distribution package. It works with Claude Code, Cursor, Codex, Grok Build, Kimi Code, GitHub Copilot CLI, and VS Code.

---

## Install

### Any supported agent (recommended)

```bash
npx plugins add monid-ai/plugins
```

Auto-detects every agent installed on your machine and installs to all of them.

### Claude Code

```
/plugin marketplace add monid-ai/plugins
/plugin install monid@monid
```

### Cursor

Open **Customize** in the sidebar and search for `monid`, or install from the [Cursor Marketplace](https://cursor.com/marketplace).

### OpenClaw

```bash
openclaw plugins install clawhub:@monid/monid
```

Then sign in from Control UI (**Settings → Plugins → Monid → Sign in**) or with `openclaw mcp login monid`. Published to [ClawHub](https://clawhub.ai) as `@monid/monid` from [`plugins/monid`](plugins/monid), the same tree every other client installs.

### No install — MCP only

Add this as a custom MCP server / connector in any MCP-capable client (ChatGPT, Claude.ai, Cursor, VS Code):

```
https://mcp.monid.ai/v1
```

It uses OAuth — there is no API key to paste.

---

## What you get

The plugin ships **two transports** for the same capabilities, plus a skill that tells your agent which to use.

| | MCP server | CLI |
|---|---|---|
| Setup | None — OAuth on first use | `npm i -g @monid-ai/cli` + API key |
| Works without a shell | Yes | No |
| Results go to | Conversation context | Context **or** a file (`-o`) |
| Best for | Everything by default | Large results, scripting, CI |

The bundled [`monid` skill](plugins/monid/skills/monid/SKILL.md) detects which transport is available and routes accordingly. It prefers MCP, and falls back to the CLI when the MCP tools are absent or when a result is large enough that writing it to a file protects the context window.

### MCP tools

`monid_discover` · `monid_inspect` · `monid_run` · `monid_get_run` · `monid_stop_run` · `monid_list_runs` · `monid_balance` · `monid_topup` · `monid_promo_codes` · `monid_redeem_promo_code` · `monid_list_workspaces` · `monid_list_resources` · `monid_get_resource` · `monid_get_resource_external` · `monid_list_resource_events` · `monid_release_resource` · `monid_feedback` · `monid_dispute`

Discovery and inspection are free. Only `monid_run` spends workspace balance.

---

## Repository layout

```
.claude-plugin/marketplace.json   Claude Code marketplace catalog
.cursor-plugin/marketplace.json   Cursor multi-plugin manifest
plugins/monid/
├── plugin.json                   Agent Plugins 1.0.0 manifest (Cursor, npx plugins)
├── .claude-plugin/plugin.json    Claude Code plugin manifest
├── .codex-plugin/plugin.json     OpenClaw sign-in: inlines the MCP server with auth "oauth"
├── openclaw.plugin.json          OpenClaw manifest: category, skills, OAuth MCP server
├── package.json                  ClawHub package name (@monid/monid) and version
├── mcp.json                      Remote MCP server (streamable-http)
├── skills/monid/SKILL.md         The one transport-aware skill, shared by every client
├── assets/logo.svg
└── assets/icon.png               512×512 ClawHub icon (ClawHub ignores manifest icon URLs)
plugins/claude/monid/             Claude directory package (curated /claude/v1; source of truth is monid-services)
scripts/bump-version.mjs          Bumps every version field in one step
scripts/check-versions.mjs        Version + manifest consistency guard
```

The plugin carries both an [Agent Plugins](https://agent-plugins.org) root manifest and a Claude Code manifest, so every ecosystem discovers it from a single tree. `mcp.json` declares `type: "streamable-http"`, which Claude Code accepts as an alias for `http`.

---

## Versioning

**The plugin version is the source of truth.** It is the update signal — Claude Code and Cursor pin an install to it, so users receive a changed `SKILL.md` only when this number moves.

| Artifact | Version | Bumps when |
|---|---|---|
| Plugin | `plugins/monid/plugin.json` | `SKILL.md` or `mcp.json` changes |
| Skill | `metadata.version` in `SKILL.md` — must equal the plugin version | same commit |
| `@monid-ai/cli` | Tracked independently in [monid-ai/cli](https://github.com/monid-ai/cli) | CLI code changes |
| MCP server | Tracked independently, server-side | Tool contract changes |

The CLI and MCP server are **not** in lockstep with this repo. The skill declares a minimum CLI version (`metadata.minimum-cli-version`) and checks it at runtime; a newer CLI is always acceptable.

Run the guard before committing:

```bash
node scripts/check-versions.mjs
```

It fails the build if any manifest, marketplace entry, or skill version disagrees — and also rejects `SKILL.md` frontmatter fields outside the [Agent Skills spec](https://agentskills.io/specification), which claude.ai and the OpenAI plugin importer reject at upload.

---

## Releasing

```bash
# 1. Edit SKILL.md and/or mcp.json, then:
node scripts/bump-version.mjs 1.1.0   # updates all 8 places + mirrors .mcp.json
node scripts/check-versions.mjs
npx plugins discover .                # must print "1 skill, mcp"
git commit -am "..." && git push
```

Claude Code and `npx plugins` pick it up on the next refresh; Cursor re-indexes via Auto Refresh.

Then publish a GitHub release: `publish-clawhub.yml` pushes the skill and the `@monid/monid` plugin to [ClawHub](https://clawhub.ai/monid/skills/monid). Update the row in [the distribution database](https://app.notion.com/p/3cd3fb3d4dd280d3b71fd06471787154).

---

## Links

- Dashboard — https://app.monid.ai
- API keys — https://app.monid.ai/access/api-keys
- CLI — https://github.com/monid-ai/cli
- Example skills — https://github.com/monid-ai/skills

## License

MIT — see [LICENSE](LICENSE).
