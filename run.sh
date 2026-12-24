#!/usr/bin/env bash
# One round of the bot: make and post everything that is due. Used by GitHub every hour (or by hand: bash run.sh).
cd "$(dirname "$0")"; bad=0
for id in $(node post.mjs todo); do
  if [[ $id =~ ^[cv][0-9]+$ ]]; then # the lesson of the day: pictures (c) or video (v)
    rm -rf out/now
    if node make_topic.mjs "$id" out/now || { sleep 20; rm -rf out/now; node make_topic.mjs "$id" out/now; }; then node post.mjs post "$id" out/now || bad=1
    else node post.mjs fail "$id"; bad=1; fi
  elif [[ $id =~ ^[nr][0-9]+$ ]]; then
    for try in 1 2 3; do # an item that cannot be made is passed over
      rm -rf out/now; if node auto.mjs "$id" out/now; then node post.mjs post "$id" out/now || bad=1; break; fi
      node post.mjs fail "$id"; id="${id:0:1}$(( ${id:1} + 1 ))"
    done
  else node post.mjs post "$id" || bad=1; fi
done
exit $bad
