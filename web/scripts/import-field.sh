#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
rev=30c6b781c76e5a7f4f649b64e367ffef4f984488
git merge-base --is-ancestor 828fb98 "$rev"
git diff --exit-code "$rev" -- display/src/main/resources/models/parts display/src/main/resources/textures/parts
root=$PWD
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
./gradlew --max-workers=3 :display:installDist
mkdir -p web/build
work=$(mktemp -d "$root/web/build/field.XXXXXX")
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
python3 docs/renders/motion/field/models.py
python3 "$root/web/scripts/field.py"
