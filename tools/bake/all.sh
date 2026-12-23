#!/bin/sh
# Light for every map: sh all.sh <scenes> <world folder>. Two maps at a time.
sheet() { case $1 in jungle) echo jungle;; snow) echo snow;; *) echo valley;; esac; }
bake() { python3 -u "$(dirname "$0")/light.py" "$SCENES/$1.json" "$WORLD/surface/foliage-$(sheet $1).avif" "$WORLD/sky.json" $1 "$WORLD/$1"; }
SCENES=$1 WORLD=$2
bake alpine & bake town; wait
bake jungle & bake circuit; wait
bake snow
