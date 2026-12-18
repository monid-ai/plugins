---
name: monid
description: Live web data through the Monid connector — search the web, news and research papers, and read web pages as clean text. Use when a task needs current information from the internet: prices and plans, docs and release notes, news, papers, company or product pages, or the text of a URL the user gives. Covers finding the endpoint, checking its price, getting the user's agreement, and running it.
---

# Monid

Monid is connected as an MCP connector. Use its tools; there is nothing to
install and no API key to ask for. This connector offers a reviewed set of
read-only data endpoints: web search (web, news and research papers) and
reading web pages.

## Picking the endpoint

`monid_discover` matches what an endpoint does, not the user's task. Search
for the capability:

| the task needs | discover query | endpoint (free tier first) |
|---|---|---|
| search results, links, snippets | "web search" | `tinyfish /free/search` |
| recent news with publisher and date | "web search" (`domain_type: news`) | `tinyfish /free/search` |
| academic papers, citations, PDFs | "web search" (`domain_type: research_paper`) | `tinyfish /free/search` |
| the full text of pages (up to 10 URLs) | "fetch a web page" | `tinyfish /free/fetch` |

Search is a GET: put its fields in `input.queryParams`. Fetch is a POST:
put its fields in `input.body`. For example:

```json
{"provider": "tinyfish", "endpoint": "/free/search", "maxCost": 0,
 "idempotencyKey": "<new key>",
 "input": {"queryParams": {"query": "acme pricing", "include_domains": "acme.com"}}}
{"provider": "tinyfish", "endpoint": "/free/fetch", "maxCost": 0,
 "idempotencyKey": "<new key>",
 "input": {"body": {"urls": ["https://acme.com/pricing"]}}}
```

Search returns snippets only. To read a result, fetch its URL. Searching
gives better results with `purpose` (the goal behind the query) and with
`include_domains` when the user names a site.

Hints in a response may mention endpoints this connector does not offer. If
`monid_discover` does not return an endpoint, it is not available here; do
not keep searching for it.

| tool | use it for |
|---|---|
| `monid_discover` | find the offered endpoints for a task |
| `monid_inspect` | an endpoint's input schema and price |
| `monid_run` | run one endpoint, after the user agrees to the price |
| `monid_get_run` | poll a run that is still `RUNNING`, or read a past run |
| `monid_list_runs` | find earlier runs |
| `monid_balance` | the workspace's Monid balance |
| `monid_list_workspaces` | the workspaces this sign-in can use |
| `monid_feedback` / `monid_dispute` | report a problem or dispute a run's results, when the user asks |

## Flow

1. Find the endpoint with `monid_discover` (short queries work best:
   "web search", "fetch a web page"). An empty list means this search found
   no match among the offered endpoints; try other words.
2. Read its input schema and price with `monid_inspect`. A free endpoint
   shows its quota in `limits`.
3. Work out this run's total: the price per call, or for page fetches the
   price per URL × the number of URLs. The charge is at most what
   `monid_inspect` shows for that input, never higher.
4. Tell the user what will run and its total. For a task that needs several
   runs, list them together with their combined total, so the user can agree
   once. Free-tier runs total $0; say so.
5. **Wait for the user to agree. If they decline, do not run anything.**
6. Call `monid_run` with `maxCost` set to the price agreed for **that run**
   (never the whole plan's total, so one run cannot use up the budget of the
   others) and a new `idempotencyKey`. If the call times out or the answer never arrives,
   retry with the **same** `idempotencyKey` so the run is not started or
   charged twice. Use a new key for any new run.
7. If the result is `RUNNING`, poll `monid_get_run` every few seconds until it
   finishes, then report the result and what it was charged.

## When something goes wrong

- **Not connected:** the connector has no sign-in yet. Ask the user to
  connect Monid and stop.
- **A free quota is used up:** the free endpoint answers `RATE_LIMITED` and
  points at the paid endpoint. Tell the user its price and run it only after
  they agree.
- **Balance too low:** the run comes back `BLOCKED` with a `reason` about the
  balance. Tell the user what it needed; a workspace admin can add funds in
  the Monid dashboard. Do not retry until they say so.
- **Budget or run cap:** the run comes back `BLOCKED` with a `reason` about a
  workspace budget or the per-run cost cap. Tell the user the reason; a
  workspace admin can raise the limit. Do not retry until they say so.
- **`MAX_COST_EXCEEDED`:** the server's estimate is above what the user
  agreed to, for example after a price change. Nothing was charged. Tell
  them the new estimate and ask again.
- **`FORBIDDEN`:** the endpoint is not offered on this connector. Use
  `monid_discover` to find one that is.
- **A provider error:** `providerResponse.httpStatus` is not 2xx. The call
  worked but the provider refused; read `providerResponse.error` and fix the
  input.
- **A temporary server problem:** follow the error's next step. Retry a run
  only with the same `idempotencyKey`.

## Reporting

Only when the user asks: `monid_dispute` for runs whose results were broken
on correct input (every affected run in one dispute), `monid_feedback` for
other problems. Both need an `idempotencyKey`; reuse it only to retry the
same report.
