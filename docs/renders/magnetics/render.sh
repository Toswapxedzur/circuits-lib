#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
series=${PREVIEW_SERIES:-magnetics}
out=display/build/"$series"
src=docs/renders/magnetics
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  docs/renders/crank-laser/PartsStudy.java docs/renders/6688/Catalog.java "$src/Magnetics.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
if [ "$series" = power ]; then
  python3 -B docs/renders/power/studies.py "$@"
else
  python3 -B "$src/generate.py" "$@"
fi
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -XstartOnFirstThread -Djava.awt.headless=true -Dpreview.series="$series" \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Magnetics
