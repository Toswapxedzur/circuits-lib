#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/fibre
src=docs/renders/fibre
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  docs/renders/crank-laser/PartsStudy.java docs/renders/6688/Catalog.java "$src/Fibre.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B docs/renders/selection/selected.py
python3 -B docs/renders/6688/picks/draw.py
python3 -B docs/renders/square/studies.py
python3 -B "$src/studies.py" "$@"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx3g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Fibre
