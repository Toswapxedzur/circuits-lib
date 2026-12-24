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
  docs/renders/crank-laser/PartsStudy.java "$src/Loop.java" "$src/Twin.java"
"$JAVA_HOME/bin/java" -cp "$out:$lib" Stock
"${PYTHON:-python3}" -B "$src/twin.py"
"$JAVA_HOME/bin/javac" -cp "$lib" -d "$out" "$out/InstancedShader.java"
"$JAVA_HOME/bin/java" -Xmx3g -XstartOnFirstThread -Djava.awt.headless=true \
  -cp "$out:$out/assets:$lib" com.minecart.display.render.engine.Twin "$@"
if [ "$#" -ne 0 ]; then
  for key in bogies two; do
    mv "$src/$key.mp4" "$out/$key.mp4"
  done
  "$1" -v error -y -i "$out/bogies.mp4" -an -vf 'crop=1600:740:0:96' \
     -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart "$src/bogies.mp4"
  loop_gif(){
    "$1" -v error -y -i "$out/$2.mp4" -filter_complex \
      "fps=15,${3}:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
      -loop 0 "$src/$2.gif"
  }
  loop_gif "$1" two 'scale=832:-2'
  loop_gif "$1" bogies 'crop=1600:740:0:96,scale=720:-2'
  "${PYTHON:-python3}" -B "$src/playback.py" "$1" twin
fi
