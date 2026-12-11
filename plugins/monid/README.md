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

### Growth skills

Four [OpenGrowth](https://github.com/monid-ai/opengrowth) skills run marketing
research on Monid's free social data:

- `reverse-reddit`: finds the Reddit threads asking for what you sell, reads
  each subreddit's rules, and drafts replies that follow them. Never posts.
- `reverse-ugc`: shows which creators post about a brand on TikTok and builds a
  creator list for your own UGC program. Never sends messages.
- `reverse-youtube`: finds the videos beating their channel's average in your
  niche, breaks down their hooks, and mines the comments for video ideas.
- `reverse-blog`: turns real Reddit questions into an article that answer
  engines like ChatGPT and Google AI Overviews can quote.

They call Monid through the plugin's sign-in when it is connected, and fall
back to the Monid CLI and `jq` when it is not. They write their results to an
`opengrowth/` folder in your project.

## Data it sends

The plugin installs no background service. All five skills work through the
MCP server when you are signed in. Without it, the growth skills run a small
script (`scripts/get.sh`) that calls the Monid CLI and saves each answer under
`opengrowth/raw/`; through the MCP server, saving answers is optional. When your agent
uses the plugin, it sends these to Monid at `https://mcp.monid.ai/v1` (or the
Monid API, through the CLI):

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
- **OpenClaw** (tested on 2026.12.2 and 2026.12.8): `openclaw plugins install clawhub:@monid/monid`
  (add `--accept-capabilities` when installing from a script), then sign in from Control UI (**Settings → Plugins → Monid → Sign in**) or
  with `openclaw mcp login monid`. OpenClaw 2026.12.2 wants Node 24.22.1+ or
  26.12.1+.

You choose the Monid workspace during sign-in. No API key is needed for MCP.
New Monid accounts start with $1 in free credit, no card required; top up
anytime at https://app.monid.ai.

## Support

- Website: https://monid.ai
- Docs: https://monid.ai/docs
- Support: support@monid.ai
- Privacy: https://monid.ai/legal/privacy
- Terms: https://monid.ai/legal/terms
