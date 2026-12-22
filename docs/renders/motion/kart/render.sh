#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/kart
src=docs/renders/motion/kart
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  docs/renders/crank-laser/PartsStudy.java docs/renders/motion/transmission/Transmission.java docs/renders/motion/steering/Steering.java "$src/Kart.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B "$src/kart.py"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx2g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Kart "$@"
