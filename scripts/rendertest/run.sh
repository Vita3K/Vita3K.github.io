#!/usr/bin/env bash
# Runs the render tests of VitaAutotests headless on a Linux build of Vita3K, with its default settings
# but surface sync and the given backend, and compares what they draw with the images a Vita gives.
# Vulkan runs on lavapipe and OpenGL on llvmpipe, Mesa's CPU drivers.
# Usage: run.sh <Vulkan|OpenGL> <Vita3K binary> <VitaAutotests checkout> <output folder>
# The checkout has its vpk built in build/. The output folder gets the captures of the tests, the
# images of the pixels that differ from the Vita's, and the output of run_tests.py as results.txt.
# Exits with 1 when a test doesn't match the Vita's images, which is expected for now.
set -euo pipefail

BACKEND="$1"
VITA3K="$(realpath "$2")"
AUTOTESTS_DIR="$(realpath "$3")"
mkdir -p "$4"
OUT_DIR="$(realpath "$4")"

TITLE_ID=VTST00000

# The XDG paths give Vita3K a fresh emulated Vita, with no firmware installed and the default settings
work_dir="$(mktemp -d)"
export XDG_CONFIG_HOME="$work_dir/config" XDG_DATA_HOME="$work_dir/data" XDG_CACHE_HOME="$work_dir/cache"
ux0="$XDG_DATA_HOME/Vita3K/Vita3K/ux0"

# No window or sound
export SDL_VIDEO_DRIVER=offscreen SDL_AUDIO_DRIVER=dummy
unset DISPLAY WAYLAND_DISPLAY

# Only the CPU drivers, so a runner with a GPU gives the same results
lavapipe_icd="$(ls /usr/share/vulkan/icd.d/lvp_icd*.json | head -n 1)"
export VK_DRIVER_FILES="$lavapipe_icd" VK_ICD_FILENAMES="$lavapipe_icd"
export LIBGL_ALWAYS_SOFTWARE=1

# Installing runs the vpk once, with "list" so it only prints the test names
"$VITA3K" -B "$BACKEND" --frontend sdl --launch-uri "psgm:play?titleid=$TITLE_ID&arg=list" \
    "$AUTOTESTS_DIR/build/tests/vita-autotests.vpk" > "$OUT_DIR/install.log" 2>&1

# The tests read what they drew from the framebuffer in the Vita's memory, which Vita3K only writes back
# with surface sync, off by default as a speed hack. The one setting that isn't the default.
config="$(find "$work_dir" -name config.yml | head -n 1)"
if [ -z "$config" ]; then
    echo "no config.yml was made by the install" >&2
    exit 2
fi
sed -i 's/^\( *disable-surface-sync:\).*/\1 false/' "$config"
grep disable-surface-sync "$config"

# run_tests.py puts the captures in the output folder, and the tests write them to ux0 of the emulated Vita
status=0
(cd "$AUTOTESTS_DIR" && /usr/bin/python3 run_tests.py -v --timeout 120 --captures "$OUT_DIR" \
    -E "$VITA3K -B $BACKEND --frontend sdl -r $TITLE_ID -Z {test}" --ux0 "$ux0" tests/render) \
    2>&1 | tee "$OUT_DIR/results.txt" || status=$?
exit "${status}"
