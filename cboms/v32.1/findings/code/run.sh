set -e
mkdir -p /src
tar -x -C /src
cd /src
IFS='
'
set -f
set -- $(cat /work/targets.txt)
exec semgrep scan --config /rules/cpp --config /rules/build --config /rules/python --config /rules/config --json --metrics off --disable-version-check --no-rewrite-rule-ids --disable-nosem --max-target-bytes 0 --output /work/semgrep.json "$@"
