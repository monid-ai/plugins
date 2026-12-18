# Monid for Claude

Live web research in Claude, Claude Desktop, Cowork and Claude Code. Search
the live web, news and research papers, and read any public page as clean
text, with the source of every fact. Results are fetched at the time you
ask, so prices, docs and news are current.

## Try it

- "Compare the pricing plans of Firecrawl, Apify and Bright Data in a table,
  with a link to each pricing page."
- "What changed in the latest Next.js release? Read the release notes and
  summarize the breaking changes."
- "Find this week's news about EU AI Act enforcement and give me a short
  brief with sources."
- "Find recent research papers on retrieval-augmented generation evaluation
  and list the five most cited, with links to the PDFs."
- "Read these three competitor landing pages and tell me how each one
  positions itself."

## What it does

The plugin connects Claude to the Monid connector at
`https://mcp.monid.ai/claude/v1` and adds four skills:

| skill | what it is for |
|---|---|
| `monid` | how Claude finds an endpoint, checks its price, asks you, and runs it |
| `web-research` | answer a question from current web sources, with citations |
| `competitor-research` | compare companies' pricing, plans and positioning from their own pages |
| `news-and-papers` | recent news briefs and academic paper searches |

The connector offers a reviewed set of read-only data endpoints: web search
(web, news and research papers) and reading web pages. Nothing is posted,
bought or changed on any website.

## Price

Search and page reading each have a free daily quota per workspace. Past the
quota, a run is charged to your Monid workspace balance. Claude tells you
the price first and runs only after you agree, with each run capped at the
price agreed for it. A page fetch is priced per page read, so a page that
fails to load is not charged.

## Data it sends

The plugin runs no code on your computer and contains no scripts. When
Claude uses it, Claude sends these to Monid at
`https://mcp.monid.ai/claude/v1`:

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
