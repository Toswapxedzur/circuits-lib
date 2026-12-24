#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
out=display/build/bogies
src=docs/renders/motion/bogies
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  docs/renders/crank-laser/PartsStudy.java "$src/Bogies.java" "$src/Bend.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
"${PYTHON:-python3}" -B "$src/family.py"
if [ "$#" -gt 0 ]; then "${PYTHON:-python3}" -B "$src/bend.py"; fi
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx2g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Bogies "$@"
"${PYTHON:-python3}" -B "$src/plates.py"
"${PYTHON:-python3}" -B "$src/verify.py"
if [ "$#" -gt 0 ]; then
  "$JAVA_HOME/bin/java" -Xmx2g -XstartOnFirstThread -Djava.awt.headless=true \
    -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Bend "$1"
  "$1" -v error -y -i "$out/bend.mp4" -filter_complex \
    'scale=680:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192[p];[b][p]paletteuse=dither=none:diff_mode=rectangle' \
    -loop 0 "$src/bend.gif"
fi
