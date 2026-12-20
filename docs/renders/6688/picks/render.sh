#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/6688/picks
src=docs/renders/6688
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java "$src/Catalog.java" "$src/picks/Picks.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B "$src/picks/draw.py"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Picks
