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
cp="$out:$out/assets:$lib"
if [ "${1-}" = "--clear" ]; then
  # Here every static quad is a fibre face. Route those faces through the
  # blended pass in an isolated preview classpath, leaving the engine untouched.
  mkdir -p "$out/clear"
  sed -e 's/of(opaque, allQuads,/of(opaque, List.of(),/' \
      -e 's/of(translucent, List.of(),/of(translucent, allQuads,/' \
      display/src/main/java/com/minecart/display/render/engine/EngineRenderer.java > "$out/clear/EngineRenderer.java"
  grep -q 'of(translucent, allQuads,' "$out/clear/EngineRenderer.java"
  sed 's/0x303C50/0x303030/;s/0x4A5971/0x505050/' docs/renders/sensors/Sensors.java > "$out/clear/Sensors.java"
  "$JAVA_HOME/bin/javac" -cp "$cp" -d "$out/clear" "$out/clear/"*.java
  cp="$out/clear:$cp"
fi
"$JAVA_HOME/bin/java" -Xmx3g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$cp" com.minecart.display.render.engine.Fibre "$@"
