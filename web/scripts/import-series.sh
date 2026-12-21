#!/bin/sh
# Manual design intake. Normal builds use the checked-in, selected models only.
set -eu
cd "$(dirname "$0")/../.."
rev=e6f01253eb0ea24caab9435dbe6b66241028073c
git merge-base --is-ancestor 9093eed6 "$rev"
git diff --exit-code "$rev" -- display/src/main/resources/models/parts display/src/main/resources/textures/parts
./gradlew --max-workers=3 :display:installDist
root=$PWD
mkdir -p web/build
work=$(mktemp -d "$root/web/build/intake.XXXXXX")
trap 'rm -rf "$work"' EXIT
git archive "$rev" 'docs/renders/*.py' 'docs/renders/*.txt' docs/renders/collection/Stock.java > "$work/art.tar"
cd "$work"
tar xf art.tar
mkdir -p display/build/collection
ln -s "$root/display/src" display/src
lib="$root/display/build/install/display/lib/*"
"$JAVA_HOME/bin/javac" -cp "$lib" -d . docs/renders/collection/Stock.java
"$JAVA_HOME/bin/java" -Djava.awt.headless=true -cp ".:$lib" Stock
export PYTHONDONTWRITEBYTECODE=1
python3 docs/renders/selection/selected.py
python3 docs/renders/instruments/study.py digit
python3 docs/renders/instruments/dials/generate.py
python3 docs/renders/crank-laser/generate.py
python3 docs/renders/6688/picks/draw.py
python3 docs/renders/6688/picks/lineup.py
python3 "$root/web/scripts/series.py" "$rev"
