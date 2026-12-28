#!/bin/bash
# usage: S=<scratch> run-batch.sh <browser> <script...>   runs the scripts for every variant in parallel
S=${S:?set S to the scratch directory}
B=$1; shift
for v in ${VARIANTS:-before:5320 b0:5321 d0:5322}; do
  n=${v%%:*}; port=${v##*:}
  (
    mkdir -p $S/runs/$n-$B/shots; cd $S/runs/$n-$B
    for s in "$@"; do
      BROWSER=$B BASE=http://localhost:$port/ timeout ${T:-280} node $S/tt/t/$s.mjs > $S/out/$n-$B-$s.txt 2>&1
    done
  ) &
done
wait
echo batch done
