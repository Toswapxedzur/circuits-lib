#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/interfaces
src=docs/renders
lib='display/build/install/display/lib/*'
engine=display/src/main/java/com/minecart/display/render/engine
sh "$src/motion/platform/render.sh" servo-still
python3 -B "$src/interfaces/export.py"
sed 's/shade(N, v_worldPos, sf)/shade(N, v_worldPos, mix(sf, 1.0, abs(N.y) < 0.5 ? 0.72 : 0.38))/' \
    "$engine/InstancedShader.java" > "$out/InstancedShader.java"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$src/Artwork.java" \
  "$src/collection/CollectionPreview.java" "$src/sensors/Sensors.java" \
  "$src/instruments/Instruments.java" "$src/crank-laser/PartsStudy.java" \
  "$out/InstancedShader.java" "$src/interfaces/Connections.java"
cp="$out:$out/assets:$lib"
run_studio() {
    "$JAVA_HOME/bin/java" -Xmx3g -XstartOnFirstThread -Djava.awt.headless=true \
      -cp "$cp" com.minecart.display.render.engine.Connections "$@"
}
run_studio
mkdir -p "$out/clear"
# As in fibre/render.sh, the cable's static quads belong to the blended pass.
sed -e 's/of(opaque, allQuads,/of(opaque, List.of(),/' \
    -e 's/of(translucent, List.of(),/of(translucent, allQuads,/' \
    "$engine/EngineRenderer.java" > "$out/clear/EngineRenderer.java"
grep -q 'of(translucent, allQuads,' "$out/clear/EngineRenderer.java"
"$JAVA_HOME/bin/javac" -cp "$cp" -d "$out/clear" "$out/clear/EngineRenderer.java"
cp="$out/clear:$cp"
run_studio clear
"$JAVA_HOME/bin/java" -Djava.awt.headless=true "$src/interfaces/Plates.java"
"$JAVA_HOME/bin/java" -Djava.awt.headless=true "$src/catalog/Physics.java"
python3 -B "$src/interfaces/pack.py"
