#!/usr/bin/env bash
# Retro RPG reel: film/spec.json -> out/film/final.mp4 (1080x1920, 30 fps, -14 LUFS).
# Usage (from the kit root):  SK=<motion-reel skill base dir> ./make.sh
# Without SK (or if it is missing) the bundled copies in skill-fallback/ are used.
set -euo pipefail
cd "$(dirname "$0")"
if [ -n "${SK:-}" ] && [ -f "$SK/scripts/render.mjs" ]; then S="$SK/scripts"; LIB="$SK/assets/lib/motion.js"; echo "skill: $SK"
else S="$PWD/skill-fallback"; LIB="$PWD/skill-fallback/lib/motion.js"; echo "skill: fallback copy (skill-fallback/)"; fi
cp "$LIB" film/lib/motion.js
# CJK pixel font (GNU Unifont), not stored in the kit
if [ ! -s film/fonts/unifont.otf ]; then
  for f in /usr/share/fonts/opentype/unifont/unifont.otf; do [ -s "$f" ] && cp "$f" film/fonts/unifont.otf; done
  if [ ! -s film/fonts/unifont.otf ]; then (apt-get install -y fonts-unifont >/dev/null 2>&1 || true); [ -s /usr/share/fonts/opentype/unifont/unifont.otf ] && cp /usr/share/fonts/opentype/unifont/unifont.otf film/fonts/unifont.otf; fi
  if [ ! -s film/fonts/unifont.otf ]; then f=$(fc-list :lang=zh file | head -1 | cut -d: -f1); [ -n "$f" ] && cp "$f" film/fonts/unifont.otf && echo "WARNING: unifont missing, using $f for Chinese"; fi
fi
node -e "require('playwright')" 2>/dev/null || npm i playwright@1.63.0 --silent
python3 -c "import numpy" 2>/dev/null || pip install --break-system-packages -q numpy
python3 tools/plan.py film/spec.json --max "${MAXDUR:-88}"
python3 tools/audio.py
node "$S/render.mjs" --film film --format 9x16 --fps 30 --noblur --workers "${WORKERS:-4}" --video-only
node "$S/mix.mjs" film --music-db -6 --sfx-db 0 --vo-db 3
node "$S/render.mjs" --film film --format 9x16 --fps 30 --noblur --contact --every 4 >/dev/null || true
node "$S/render.mjs" --film film --format 9x16 --fps 30 --noblur --poster 1.0 >/dev/null || true
ffprobe -v error -show_entries stream=codec_type,width,height,r_frame_rate:format=duration -of compact out/film/final.mp4
echo "done -> out/film/final.mp4"
