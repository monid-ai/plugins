#!/usr/bin/env bash
# usage, from the project folder: get.sh <provider> <endpoint> '<json body>' <name>   -> opengrowth/raw/<name>.json
# For query-string endpoints, set Q=1. Retries once when the source is down.
# A saved answer is reused only for the same request made within the last 24 hours; FRESH=1 always calls again.
export NO_COLOR=1
dir="$PWD/opengrowth/raw"; mkdir -p "$dir"; out="$dir/$4.json"; req="$dir/$4.req"
key="$1 $2 ${Q:+query} $3"
if [ -z "$FRESH" ] && [ -s "$out" ] && [ "$(cat "$req" 2>/dev/null)" = "$key" ] \
   && [ -n "$(find "$out" -mmin -1440 2>/dev/null)" ]; then
  echo "cached $4"; exit 0
fi
flag=-i; [ -n "$Q" ] && flag=--query
run="$(mktemp "$dir/.$4.run.XXXXXX")"; tmp="$(mktemp "$dir/.$4.json.XXXXXX")"
trap 'rm -f "$run" "$tmp"' EXIT
for try in 1 2; do
  : > "$run"; code=
  if monid run -p "$1" -e "$2" "$flag" "$3" -w 60 --save "$run" > "$dir/$4.log" 2>&1 \
     && jq -e '.providerResponse.data // .output // empty' "$run" > "$tmp"; then
    rm -f "$req"; mv -f "$tmp" "$out" && printf '%s' "$key" > "$req" && { echo "ok $4"; exit 0; }
    echo "FAILED $4: could not save the answer"; exit 1
  fi
  code="$(jq -r '.providerResponse.httpStatus // empty' "$run" 2>/dev/null)"
  case "$code" in 502|503) ;; *) break ;; esac
done
msg="$(jq -r '.providerResponse.error | (.error.message? // .message? // tostring)' "$run" 2>/dev/null)"
[ -n "$code" ] && echo "FAILED $4: $code $msg" || { echo "FAILED $4"; tail -n 12 "$dir/$4.log"; }
exit 1
