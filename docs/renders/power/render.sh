#!/bin/sh
set -eu
PREVIEW_SERIES=power exec sh docs/renders/magnetics/render.sh "$@"
