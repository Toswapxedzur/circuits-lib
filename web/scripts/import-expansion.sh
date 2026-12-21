#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
rev=d06bea420d7d257702303bc865c77a694d56fd9d
git merge-base --is-ancestor e6f01253 "$rev"
git diff --exit-code "$rev" -- display/src/main/resources/models/parts display/src/main/resources/textures/parts
root=$PWD
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
./gradlew --max-workers=3 :display:installDist
mkdir -p web/build
work=$(mktemp -d "$root/web/build/expansion.XXXXXX")
trap 'rm -rf "$work"' EXIT
git archive "$rev" 'docs/renders/*.py' 'docs/renders/*.txt' 'docs/renders/*.json' docs/renders/collection/Stock.java > "$work/art.tar"
cd "$work"
tar xf art.tar
mkdir -p display/build/collection
ln -s "$root/display/src" display/src
lib="$root/display/build/install/display/lib/*"
"$JAVA_HOME/bin/javac" -cp "$lib" -d . docs/renders/collection/Stock.java
"$JAVA_HOME/bin/java" -Djava.awt.headless=true -cp ".:$lib" Stock
export PYTHONDONTWRITEBYTECODE=1
python3 docs/renders/selection/selected.py
python3 docs/renders/6688/picks/draw.py
python3 docs/renders/magnetics/generate.py
python3 docs/renders/power/studies.py picks
python3 docs/renders/crossing/studies.py
python3 docs/renders/expansion/studies.py picks
python3 docs/renders/square/studies.py
python3 docs/renders/fibre/studies.py --clear
for family in expansion square fibre; do
  python3 "$root/web/scripts/$family.py"
done
