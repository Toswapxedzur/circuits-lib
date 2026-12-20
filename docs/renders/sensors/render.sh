#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/sensors
src=docs/renders/sensors
if [ "${1:-}" = --simple ]; then
    shift
    export SENSOR_REVISION=simple
    out="$out/simple"
else
    unset SENSOR_REVISION
fi
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java "$src/Sensors.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
python3 -B "$src/compose.py" "$@"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -XstartOnFirstThread -Djava.awt.headless=true \
    -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Sensors
