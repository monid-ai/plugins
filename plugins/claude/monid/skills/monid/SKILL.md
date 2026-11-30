---
name: monid
description: Live web data through the Monid connector — web search and the text of web pages. Use when a task needs current web results or the text of a page; find the endpoint with monid_discover, check its input and price with monid_inspect, tell the user the price, and run it with monid_run only after they agree.
---

# Monid

Monid is connected as an MCP connector. Use its tools; there is nothing to
install and no API key to ask for. This connector offers a reviewed set of
read-only data endpoints: today, web search and the text of web pages.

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
4. Tell the user what will run and its total.
5. **Wait for the user to agree. If they decline, do not run anything.**
6. Call `monid_run` with `maxCost` set to the total the user agreed to and a
   new `idempotencyKey`. If the call times out or the answer never arrives,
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
