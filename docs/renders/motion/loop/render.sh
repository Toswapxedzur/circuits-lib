#!/bin/sh
set -eu
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/opt/circuitslib-jdk-21/Contents/Home}"
src=docs/renders/motion/loop
out=display/build/loop
lib='display/build/install/display/lib/*'
mkdir -p "$out/assets" display/build/collection
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" docs/renders/Artwork.java \
  docs/renders/collection/Stock.java docs/renders/collection/CollectionPreview.java \
  docs/renders/sensors/Sensors.java docs/renders/instruments/Instruments.java \
  docs/renders/crank-laser/PartsStudy.java "$src/Loop.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
"${PYTHON:-python3}" -B "$src/route.py"
"${PYTHON:-python3}" -B "$src/scene.py"
"${PYTHON:-python3}" -B "$src/check.py"
"${PYTHON:-python3}" -B "$src/load_cases.py"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx3g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Loop "$@"
if [ "$#" -ne 0 ]; then
  "$1" -v error -y -i "$src/lap.mp4" -filter_complex \
    'fps=20,scale=960:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=224[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle' \
    -loop 0 "$src/lap.gif"
  "${PYTHON:-python3}" -B "$src/playback.py" "$1"
fi
