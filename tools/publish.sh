#!/bin/zsh
# Raises the version shown in the game, commits everything and publishes it.
#   tools/publish.sh "what changed"
set -e
cd "${0:A:h}/.."
[ -n "$1" ] || { echo 'Say what changed: tools/publish.sh "message"'; exit 1; }
for f in js/*.js; do node --check $f; done
N=$(( $(sed -n 's/^export const VERSION = \([0-9]*\).*/\1/p' js/data.js) + 1 ))
sed -i '' "s/^export const VERSION = [0-9]*/export const VERSION = $N/" js/data.js
python3 tools/stamp.py $N
git add -A
git commit -q -m "v$N: $1"
git -c http.postBuffer=50000000 push -q # the default is too small when there are new pictures
echo "Pushed version $N. Live in a minute or two."
