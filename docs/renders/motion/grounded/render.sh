#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/grounded
src=docs/renders/motion/fleet
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  "${src}/Fleet.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B docs/renders/motion/grounded/generate_set.py "$@"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx2g -XstartOnFirstThread -Djava.awt.headless=true -Dcircuitslib.preview="$out" \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Fleet
dir=docs/renders/motion/grounded
"$JAVA_HOME/bin/javac" -cp "$out:$lib" -d "$out" "$dir/Sheets.java"
"$JAVA_HOME/bin/java" -Djava.awt.headless=true -cp "$out:$lib" com.minecart.display.render.engine.Sheets
