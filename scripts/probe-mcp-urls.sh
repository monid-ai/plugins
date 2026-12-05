#!/usr/bin/env bash
# Liveness check for every remote MCP server URL the plugins in this repo
# declare (mcp.json, .mcp.json and inline .claude-plugin/plugin.json servers).
# Adapted from anthropics/claude-plugins-official check-mcp-urls.yml.
#
# Sends no credentials. "Alive" is anything that proves the path reaches a
# server: 401 (sign-in required) is the expected answer, and 403/405/5xx also
# pass. Only 404/410 and connection, DNS or TLS failures fail.
set -euo pipefail

cd "$(dirname "$0")/.."

configs=()
while IFS= read -r cfg; do configs+=("$cfg"); done < <(
  find plugins -type f \( -name mcp.json -o -name .mcp.json -o -path '*/.claude-plugin/plugin.json' \) -not -path '*/node_modules/*' | sort
)

# A config that doesn't parse would otherwise drop its servers from the probe
# without a trace while the other configs still pass.
invalid=0
for cfg in "${configs[@]}"; do
  if ! err="$(jq empty "$cfg" 2>&1)"; then
    echo "::error file=$cfg::not valid JSON: $err"
    invalid=$((invalid + 1))
  fi
done
if (( invalid > 0 )); then
  echo "::error::$invalid MCP config file(s) could not be parsed."
  exit 1
fi

# Each line: "<plugin dir>\t<server>\t<url>".
discover() {
  for cfg in "${configs[@]}"; do
    dir="${cfg%/*}"; dir="${dir%/.claude-plugin}"
    jq -r --arg plugin "$dir" '
      (if (type == "object" and has("mcpServers")) then .mcpServers else . end)
      | select(type == "object")
      | to_entries[]
      | select((.value | type) == "object")
      | select(.value.type == "http" or .value.type == "streamable-http" or .value.type == "sse")
      | select(.value.url | type == "string" and . != "")
      | "\($plugin)\t\(.key)\t\(.value.url)"
    ' "$cfg"
  done | sort -u
}

# Prints "PASS|FAIL  <code>  <note>"; returns 1 on failure.
probe() {
  local url="$1" code
  # The fallback must sit outside $(): `|| echo 000` inside would append a
  # second "000" and the case below would silently pass a dead host.
  code="$(curl -sS -o /dev/null -w '%{http_code}' \
            --connect-timeout 10 --max-time 15 --retry 2 --retry-delay 2 \
            -X POST \
            -H 'Content-Type: application/json' \
            -H 'Accept: application/json, text/event-stream' \
            --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"monid-plugins-ci","version":"0"}}}' \
            "$url" 2>/dev/null)" || code="000"
  case "$code" in
    000)     echo "FAIL  $code  unreachable"; return 1 ;;
    404|410) echo "FAIL  $code  gone"; return 1 ;;
    *)       echo "PASS  $code"; return 0 ;;
  esac
}

entries="$(discover)"
if [[ -z "$entries" ]]; then
  echo "::error::No remote MCP server URLs found under plugins/."
  exit 1
fi

failures=0
printf '%-24s %-10s %-34s %s\n' "PLUGIN" "SERVER" "URL" "RESULT"
while IFS=$'\t' read -r plugin server url; do
  result="$(probe "$url")" || true
  printf '%-24s %-10s %-34s %s\n' "$plugin" "$server" "$url" "$result"
  if [[ "$result" == FAIL* ]]; then
    failures=$((failures + 1))
    echo "::error::MCP server '$server' in $plugin is unreachable: $url ($result)"
  fi
done <<< "$entries"

if (( failures > 0 )); then
  echo "::error::$failures MCP server URL(s) failed the liveness check."
  exit 1
fi
echo "All MCP server URLs reachable."
