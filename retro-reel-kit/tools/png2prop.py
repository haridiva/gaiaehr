#!/usr/bin/env python3
"""Import a small pixel-art PNG (e.g. made with the pixel-art skill, NES preset) as a kit prop.

    python3 tools/png2prop.py <image.png> <nama_prop> [--max 48] [--colors 5] [--into spec|library]

The image is downscaled (nearest) so its longest side is at most --max pixels, transparent /
near-background pixels become '.', colours are reduced to --colors (NES+ budget incl. outline:
small 3, 16x16 4, large 5) and written as a char grid + palette:
  --into spec     (default) prints a "props_custom" JSON entry to paste into film/spec.json
  --into library  appends the prop to film/lib/props.js (shared library; then export assets)
The kit's sprite() snaps every colour to the NES+ palette and adds the outline automatically,
so do not draw an outline in the source image.
"""
import json, sys, re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CHARS = "ABCDEFGHIJMNOPSTUVXZ"   # palette keys that don't collide with the shared PAL letters used by props

def main():
    a = sys.argv[1:]
    if len(a) < 2: print(__doc__); sys.exit(1)
    src, name = Path(a[0]), a[1]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    mx, ncol, into = int(opt("--max", 48)), int(opt("--colors", 5)), opt("--into", "spec")
    if not re.fullmatch(r"[a-z][a-z0-9_]*", name): sys.exit("nama_prop: huruf kecil, angka, garis bawah")
    im = Image.open(src).convert("RGBA")
    s = min(1.0, mx / max(im.size))
    if s < 1: im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.NEAREST)
    bbox = im.getchannel("A").point(lambda v: 255 if v > 127 else 0).getbbox()
    if bbox: im = im.crop(bbox)
    alpha = im.getchannel("A")
    base = im.convert("RGB")
    # transparent pixels must not take a palette slot: paint them with an opaque colour first
    fill = next((base.getpixel((x, y)) for y in range(im.height) for x in range(im.width) if alpha.getpixel((x, y)) >= 128), (0, 0, 0))
    bg = Image.new("RGB", im.size, fill); bg.paste(base, mask=alpha.point(lambda v: 255 if v >= 128 else 0))
    rgb = bg.quantize(colors=max(1, ncol - 1), method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    pal = rgb.getpalette()[: 3 * (ncol - 1)]
    rows, used = [], set()
    for y in range(im.height):
        r = ""
        for x in range(im.width):
            if alpha.getpixel((x, y)) < 128: r += "."; continue
            i = rgb.getpixel((x, y)); used.add(i); r += CHARS[i]
        rows.append(r)
    colors = {CHARS[i]: "#%02x%02x%02x" % tuple(pal[3 * i: 3 * i + 3]) for i in sorted(used)}
    entry = {"rows": rows, "pal": colors}
    if into == "library":
        p = ROOT / "film" / "lib" / "props.js"
        js = p.read_text()
        if re.search(r"^\s{2}" + name + r": \{ rows", js, re.M): sys.exit(f"prop '{name}' sudah ada di library")
        line = f"  {name}: {{ rows: {json.dumps(rows)}, pal: {json.dumps(colors)} }},\n"
        js = js.replace("};\n\nexport function propSprite", line + "};\n\nexport function propSprite", 1)
        p.write_text(js)
        print(f"prop '{name}' ({im.width}x{im.height}, {len(colors)} warna + garis tepi) -> film/lib/props.js")
    else:
        print(json.dumps({name: entry}, ensure_ascii=False))

if __name__ == "__main__":
    main()
