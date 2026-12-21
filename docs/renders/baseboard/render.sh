#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/baseboard
src=docs/renders/baseboard
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java "$src/Boards.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B docs/renders/selection/selected.py
if [ "${1-}" = "--plain" ]; then
  shift
  python3 -B "$src/plain.py" "$@"
  set -- --plain "$@"
elif [ "${1-}" = "--cloud" ] || [ "${1-}" = "--patterns" ] || [ "${1-}" = "--pattern" ]; then
  python3 -B "$src/plain.py" "$@"
else
  python3 -B "$src/draw.py"
fi
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Boards "$@"
