#!/usr/bin/env bash
# One round of the bot: makes what is needed soon and posts what is due. Used by GitHub all day (or by hand: bash run.sh).
cd "$(dirname "$0")"; bad=0
for id in $(node post.mjs todo); do
  d="out/ready/$id"
  if [ ! -f "$d/meta.json" ]; then
    node make.mjs "$id" "$d" || { sleep 30; node make.mjs "$id" "$d"; } || { node post.mjs fail "$id"; bad=1; continue; }
  fi
  node post.mjs due "$id" || continue # ready, but it is not time yet
  node post.mjs post "$id" "$d" || bad=1
done
exit $bad
