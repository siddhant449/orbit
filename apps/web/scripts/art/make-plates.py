#!/usr/bin/env python3
"""
Builds the ink plates in public/art from public-domain drawings and prints in the Art Institute of Chicago's
open collection (see public/art/CREDITS.md). Each scan becomes a one-colour alpha mask: the paper turns clear and
the artist's marks become "ink" that CSS paints in the theme's colour.

    python3 scripts/art/make-plates.py [cache-dir]

Needs Pillow. Downloads each source once into the cache directory (default: .art-cache, git-ignored).
"""
import os, subprocess, sys, time
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "public", "art"))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.normpath(os.path.join(HERE, "..", "..", ".art-cache"))


def source(image_id):
    """The museum's 3000 px scan, as a greyscale image."""
    path = os.path.join(CACHE, image_id + ".jpg")
    if not os.path.exists(path) or os.path.getsize(path) < 100_000:
        os.makedirs(CACHE, exist_ok=True)
        url = f"https://www.artic.edu/iiif/2/{image_id}/full/3000,/0/default.jpg"
        subprocess.run(["curl", "-s", "-m", "240", "-H", "AIC-User-Agent: plate-builder", "-o", path, url], check=True)
        time.sleep(3)
    return Image.open(path).convert("L")


def paper(L, mode):
    """The bare paper's brightness: followed locally for line work, one value for tonal work."""
    if mode == "tone":
        hist, acc = L.histogram(), 0
        for v in range(255, -1, -1):
            acc += hist[v]
            if acc > sum(hist) * 0.03:
                return Image.new("L", L.size, v)
    w, h = L.size
    small = L.resize((max(8, w // 12), max(8, h // 12)), Image.BILINEAR)
    return small.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(6)).resize(L.size, Image.BICUBIC)


def ink(L, mode="line", lo=14, hi=120, gamma=0.8):
    """How much darker than the paper each point is, stretched between `lo` (clear) and `hi` (full ink)."""
    d = ImageChops.subtract(paper(L, mode), L)
    return d.point([int(255 * (max(0.0, min(1.0, (v - lo) / float(hi - lo))) ** gamma)) for v in range(256)])


def erase(a, shapes, blur=12):
    """Paint out collectors' stamps, captions and stains. shapes: ("e" ellipse | "r" rectangle, x0, y0, x1, y1)."""
    keep = Image.new("L", a.size, 255)
    dr = ImageDraw.Draw(keep)
    for kind, x0, y0, x1, y1 in shapes:
        (dr.ellipse if kind == "e" else dr.rectangle)([x0, y0, x1, y1], fill=0)
    return ImageChops.multiply(a, keep.filter(ImageFilter.GaussianBlur(blur)))


def fade(a, left=0.0, top=0.0, right=0.0, bottom=0.0):
    """Let the drawing die away into the paper near an edge (fractions of its size), so no sheet edge ever shows."""
    w, h = a.size

    def ramp(i, n):
        return 1.0 if n <= 0 else max(0.0, min(1.0, i / float(n))) ** 1.5

    col = Image.new("L", (w, 1))
    col.putdata([int(255 * ramp(x, left * w) * ramp(w - 1 - x, right * w)) for x in range(w)])
    row = Image.new("L", (1, h))
    row.putdata([int(255 * ramp(y, top * h) * ramp(h - 1 - y, bottom * h)) for y in range(h)])
    return ImageChops.multiply(ImageChops.multiply(a, col.resize((w, h))), row.resize((w, h)))


def save(a, name, widths):
    """Ten alpha levels, lossless: a quarter of the bytes, and no visible difference in pencil or etched line."""
    levels = [int(round(v / 255 * 9) * 255 / 9) for v in range(256)]
    for suffix, w in zip(("", "-2x"), widths):
        s = a.resize((w, round(a.size[1] * w / a.size[0])), Image.LANCZOS).point(levels)
        im = Image.new("RGBA", s.size, (0, 0, 0, 0))
        im.putalpha(s)
        path = os.path.join(OUT, f"{name}{suffix}.webp")
        im.save(path, lossless=True, method=6, quality=100)
        print(f"{name}{suffix}.webp  {s.size[0]}x{s.size[1]}  {os.path.getsize(path) // 1024} KB")


# Edward William Cooke, Dieppe, West Pier, 1854 (graphite). The lighthouse on its jetty.
a = ink(source("e5b33247-de07-bd43-5953-0b64f9160012"))
a = erase(a, [("r", 0, 2000, 1080, 2194), ("e", 2630, 1850, 2910, 2110)], 14).crop((84, 74, 2900, 2030))
a = erase(a, [("e", 150, 0, 380, 160), ("e", 575, 40, 715, 155), ("e", 0, 630, 90, 760), ("e", 2610, 600, 2720, 710), ("e", 2130, 20, 2195, 85), ("e", 1360, 25, 1420, 80)])
save(fade(a.crop((36, 30, 2790, 1950)), left=0.08, top=0.03, bottom=0.07), "pier", (1300, 2400))

# Edward William Cooke, Dieppe, c. 1850 (graphite). The harbour town at low tide.
a = ink(source("b39c8afa-b488-95d2-b958-b99adbbe5005"))
a = erase(a, [("e", 2660, 1855, 2915, 2110), ("r", 80, 2025, 470, 2138)], 14).crop((74, 80, 2936, 2080))
a = erase(a, [("e", 420, 0, 660, 170), ("e", 1320, 0, 1460, 90), ("e", 400, 1850, 680, 2000), ("e", 1500, 1880, 1720, 2000)])
a = erase(a.crop((30, 30, 2820, 1960)), [("e", 1470, 0, 1870, 170), ("e", 2280, 550, 2375, 645), ("e", 2470, 210, 2570, 305), ("e", 260, 30, 360, 110)])
save(fade(a, left=0.03, top=0.03, right=0.03), "harbour", (1400, 2400))

# James McNeill Whistler, The Turret Ship, 1887 (etching). A fleet along the horizon.
save(ink(source("6fd6de33-dda3-dd0e-da4d-167124919f66"), lo=22, hi=110).crop((230, 230, 2800, 1150)), "fleet", (1400, 2400))  # runs off both sides of the page

# Francis Seymour Haden, Whistler's House, Old Chelsea, 1863 (etching). Houses and barges on the waterfront.
save(fade(ink(source("aa9b05b7-bc1d-c6ac-437f-dab5f22685e3"), lo=16, hi=130).crop((250, 180, 2870, 1440)), left=0.02, right=0.06), "waterfront", (1200, 2000))

# David Young Cameron, Robin Hood's Bay, 1907 (drypoint). A fishing village on its sea wall.
save(fade(ink(source("6b04b9b9-7733-54ab-bb8b-74ecde3d6a88"), "tone", lo=30, hi=170, gamma=0.9).crop((215, 275, 2795, 1700)), left=0.08, top=0.05, right=0.08, bottom=0.14), "village", (1200, 2000))

# Maxime Lalanne, View of Bordeaux, 1866 (etching). The port and the spire.
a = erase(ink(source("256d8979-5801-7fee-954e-b9f64e808934"), lo=18, hi=140, gamma=0.85), [("r", 2330, 1985, 2700, 2060)], 10)
save(fade(a.crop((245, 345, 2660, 2040)), left=0.1, bottom=0.08), "port", (1200, 2000))

# Elizabeth Murray, Genoa from the Croce di Malta, 1841 (watercolour). The Lanterna above the harbour.
a = ink(source("ebb31959-a861-669b-1deb-f4c04dc7b1fb"), "tone", lo=52, hi=170, gamma=0.75).crop((60, 60, 2940, 2050))
# The sky wash and its clouds come out; the Lanterna keeps the sky to itself.
a = erase(a, [("r", -60, -60, 2940, 330)], 40)
a = erase(a, [("e", 1030, 370, 1180, 540)], 14)
a = erase(a, [("e", 205, 400, 275, 470)], 6)
save(fade(a, left=0.03, right=0.03), "genoa", (1300, 2400))

# Henri Charles Guérard, The Basin at Dieppe, 1883/89 (aquatint). The harbour at night, and its lights alone.
L = source("1222c9b7-7114-2853-0b29-b942a2248d79").crop((40, 40, 2960, 1850))
save(fade(ink(L, "tone", lo=30, hi=190, gamma=1.0), left=0.06, top=0.2, right=0.08, bottom=0.04), "basin", (1300, 2000))
lights = L.point([int(255 * max(0.0, min(1.0, (v - 150) / 70.0)) ** 1.2) for v in range(256)])
save(fade(lights, left=0.06, top=0.3, right=0.07, bottom=0.07), "basin-lights", (1300, 2000))

# James McNeill Whistler, Grande Rue, Dieppe (trial sketch), c. 1891 (transfer lithograph). A street in crayon.
a = ink(source("b59099d0-f27a-7f9c-fc87-5292e7ba945e"), lo=7, hi=60, gamma=0.75).crop((1180, 520, 3000, 1560))
save(fade(erase(a, [("e", 15, 215, 55, 255)], 6), left=0.06, top=0.06, right=0.06, bottom=0.06), "street", (900, 1600))
