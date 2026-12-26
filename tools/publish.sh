#!/bin/zsh
# Raises the version shown in the game, commits everything and publishes it.
#   tools/publish.sh "what changed"          1.31 -> 1.32
#   tools/publish.sh "what changed" major    1.31 -> 2.00 (only when Benjamin agrees)
set -e
cd "${0:A:h}/.."
[ -n "$1" ] || { echo 'Say what changed: tools/publish.sh "message"'; exit 1; }
for f in js/*.js sw.js; do node --check $f; done
N=$(( $(sed -n 's/^export const RELEASE = \([0-9]*\).*/\1/p' js/data.js) + 1 ))
V=$(sed -n "s/^export const VERSION = '\([0-9.]*\)'.*/\1/p" js/data.js)
if [ "$2" = major ]; then V="$(( ${V%.*} + 1 )).00"; else V="${V%.*}.$(printf %02d $(( 10#${V#*.} + 1 )))"; fi
sed -i '' "s/^export const RELEASE = [0-9]*/export const RELEASE = $N/;s/^export const VERSION = '[0-9.]*'/export const VERSION = '$V'/" js/data.js
python3 tools/stamp.py $N
git add -A
git commit -q -m "v$V: $1"
git -c http.postBuffer=50000000 push -q # the default is too small when there are new pictures
echo "Pushed version $V (release $N). Live in a minute or two."
