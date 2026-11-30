# Monid for Claude

Live web data through one Monid account: web search and the text of web
pages, from Claude, Claude Desktop and Claude Code.

## What it does

The plugin connects Claude to the Monid MCP connector at
`https://mcp.monid.ai/claude/v1` and adds a skill that guides the flow:

1. find an endpoint for the task,
2. read its input and what it costs,
3. tell you the total and wait for you to agree,
4. run it and report the result.

The connector offers a reviewed set of read-only data endpoints. Each run is
charged to your Monid workspace, at most the amount shown before it runs.

## Data it sends

The plugin runs no code on your computer. When Claude uses it, Claude sends
these to Monid at `https://mcp.monid.ai/claude/v1`:

- what you asked for: a search query, or the addresses of the web pages to
  read;
- the endpoint chosen and the most the run may cost;
- feedback or a dispute, only when you ask Claude to send one.

Monid passes the query or the page addresses to the data provider behind
the endpoint and returns its answer. Each run, with its input, result and
charge, is kept in your workspace's run history. Sign-in uses OAuth on
Monid's own page: Monid learns your account and the workspace you choose,
and you never type a password into Claude. See the privacy policy below.

## Setup

Install the plugin, then sign in to Monid when Claude asks you to connect.
You choose the Monid workspace during sign-in. No API key is needed.

## Support

- Website: https://monid.ai
- Docs: https://monid.ai/docs
- Support: support@monid.ai
- Privacy: https://monid.ai/legal/privacy
- Terms: https://monid.ai/legal/terms
