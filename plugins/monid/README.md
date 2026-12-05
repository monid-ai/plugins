# Monid

Hundreds of data endpoints through one Monid account: web scraping, people
and company enrichment, social media, search, and more. One package for
Claude Code, Cursor, Codex and the other Agent Plugins clients, and OpenClaw.

## What it does

The plugin connects your agent to the Monid MCP server at
`https://mcp.monid.ai/v1` and adds one skill, `monid`, that guides the flow:

1. find an endpoint for the task,
2. read its input and what it costs,
3. tell you the expected cost and wait for you to approve it,
4. run it and report the result.

Discovery and inspection are free. Each run is charged to your Monid
workspace. When the agent has a shell but no MCP connection, the skill can use
the Monid CLI (`@monid-ai/cli`) instead; you install it and add its API key
yourself.

## Data it sends

The plugin runs no code on your computer. When your agent uses it, the agent
sends these to Monid at `https://mcp.monid.ai/v1`:

- your catalog searches, and the endpoint and input chosen for a run, such as
  a search query, a profile handle, or a page address;
- the workspace to charge, when you belong to more than one;
- feedback or a dispute, only when you or the agent send one.

Monid passes a run's input to the data provider behind the endpoint and
returns its answer. Each run, with its input, result and charge, is kept in
your workspace's run history. Sign-in uses OAuth on Monid's own page: Monid
learns your account and the workspace you choose, and you never type a
password or an API key into the agent. See the privacy policy below.

## Setup

- **Claude Code:** `/plugin marketplace add monid-ai/plugins`, then
  `/plugin install monid@monid`. Sign in when Claude asks you to connect.
- **Cursor:** install `monid` from the Cursor Marketplace, then sign in when
  Cursor asks.
- **Any Agent Plugins client:** `npx plugins add monid-ai/plugins`.
- **OpenClaw** (tested on 2026.12.2): `openclaw plugins install clawhub:@monid/monid`,
  then sign in from Control UI (**Settings → Plugins → Monid → Sign in**) or
  with `openclaw mcp login monid`. OpenClaw 2026.12.2 wants Node 24.22.1+ or
  26.12.1+.

You choose the Monid workspace during sign-in. No API key is needed for MCP.

## Support

- Website: https://monid.ai
- Docs: https://monid.ai/docs
- Support: support@monid.ai
- Privacy: https://monid.ai/legal/privacy
- Terms: https://monid.ai/legal/terms
