#!/bin/bash
# usage: run-batch.sh <browser> <script...>   runs the scripts for every variant in parallel
S=${S:?set S to the scratch directory}
B=$1; shift
for v in before:5320 b:5321 b1:5322 a:5323 a1:5324; do
  n=${v%%:*}; port=${v##*:}
  (
    mkdir -p $S/runs/$n-$B/shots; cd $S/runs/$n-$B
    for s in "$@"; do
      BROWSER=$B BASE=http://localhost:$port/ timeout 280 node $S/tt/t/$s.mjs > $S/out/$n-$B-$s.txt 2>&1
    done
  ) &
done
wait
echo batch done
