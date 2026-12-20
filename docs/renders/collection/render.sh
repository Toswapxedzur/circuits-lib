#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/collection
src=docs/renders/collection
libs='display/build/install/display/lib/*'
mkdir -p "$out/assets"
"$JAVA_HOME/bin/javac" -cp "$libs" -d "$out" docs/renders/Artwork.java "$src/Stock.java" "$src/CollectionPreview.java"
"$JAVA_HOME/bin/java" -cp "$out:$libs" Stock
python3 -B "$src/assemble.py"
"$JAVA_HOME/bin/java" -Djava.awt.headless=true "$src/Symbols.java"
"$JAVA_HOME/bin/java" -XstartOnFirstThread -Djava.awt.headless=true -cp "$out:$out/assets:$libs" com.minecart.display.render.engine.CollectionPreview
