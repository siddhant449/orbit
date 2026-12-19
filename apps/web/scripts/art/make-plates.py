#!/usr/bin/env python3
"""
Builds the ink plates in public/art from public-domain drawings and prints in the Art Institute of Chicago's
open collection (see public/art/CREDITS.md). Each scan becomes a one-colour alpha mask: the paper turns clear and
the artist's marks become "ink" that CSS paints in the theme's colour.

Four kinds of file come out: whole plates (the pier light for the hero, the harbour at night for the footer);
"spots", small details cut from the other drawings (a boat, a row of houses, two people talking) that the pages
scatter beside their text; the ink of buttons and links, a passage of sea cut from an etching; the sign-in
page's ship, a tone map that the page prints in dots; and one made here and not taken from any drawing, a wash of
watercolour for the water under the bridge.

    python3 scripts/art/make-plates.py [cache-dir]

Needs Pillow. Downloads each source once into the cache directory (default: .art-cache, git-ignored).
"""
import math, os, random, subprocess, sys, time
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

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


FULL = {}  # each drawing's finished mask at full size, for the spots to be cut from


def keep(a, name):
    """A drawing used only as a source of spots: nothing is written for it."""
    FULL[name] = a


def vignette(a, f, n=3.0):
    """Let a cut-out die away on every side in a rounded shape, so a detail never shows a straight edge."""
    g = 192
    m = Image.new("L", (g, g))
    px = []
    for y in range(g):
        v = abs((y + 0.5) / g * 2 - 1)
        for x in range(g):
            u = abs((x + 0.5) / g * 2 - 1)
            t = max(0.0, min(1.0, (1 - (u**n + v**n) ** (1 / n)) / f))
            px.append(int(255 * t * t * (3 - 2 * t)))
    m.putdata(px)
    return ImageChops.multiply(a, m.resize(a.size, Image.BICUBIC))


def spot(name, plate, box, width, f=0.18, gamma=1.0, wipe=()):
    """A small detail of `plate`. box: fractions of the drawing (x0, y0, x1, y1); wipe: shapes to clear, as fractions
    of the cut-out; gamma below 1 darkens faint pencil so it still reads when printed small."""
    a = FULL[plate]
    w, h = a.size
    c = a.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))
    cw, ch = c.size
    if wipe:
        c = erase(c, [(k, x0 * cw, y0 * ch, x1 * cw, y1 * ch) for k, x0, y0, x1, y1 in wipe], max(4, cw // 40))
    if gamma != 1.0:
        c = c.point([int(255 * (v / 255.0) ** gamma) for v in range(256)])
    save(vignette(c, f), "spot-" + name, (width, min(width * 2, cw)))


def save(a, name, widths):
    """Ten alpha levels, lossless: a quarter of the bytes, and no visible difference in pencil or etched line."""
    FULL[name] = a
    levels = [int(round(v / 255 * 9) * 255 / 9) for v in range(256)]
    for suffix, w in zip(("", "-2x"), widths):
        s = a.resize((w, round(a.size[1] * w / a.size[0])), Image.LANCZOS).point(levels)
        im = Image.new("RGBA", s.size, (0, 0, 0, 0))
        im.putalpha(s)
        path = os.path.join(OUT, f"{name}{suffix}.webp")
        im.save(path, lossless=True, method=6, quality=100)
        print(f"{name}{suffix}.webp  {s.size[0]}x{s.size[1]}  {os.path.getsize(path) // 1024} KB")


def ramp(v, a, b):
    """0 at `a`, 1 at `b`, straight between."""
    t = (v - a) / float(b - a)
    return 0.0 if t < 0 else 1.0 if t > 1 else t


def passage(name, image_id, box, width, flip=False, paper_v=206, black=44, lo=0.44, hi=0.76, crisp=0.1, thin=0.8,
            fill=0.0, body=None, left=0.0, right=0.0, top=0.0, bottom=0.0, feather=24, trim=False):
    """A passage of an etching as it stands, for ink that words are set on: `box` of the scan, with the film of tone
    the printer left on the plate cleared away and the hatching kept. It must end somewhere, and a soft fade would
    look like a photograph of ink: so towards each side named (`left`, `right`, `top`, `bottom`: the fraction of
    the cut given to it) the threshold rises, and the lines thin, break and stop, as they do at the edge of the
    etcher's own shading. A side left at 0 ends hard; that is for the plate's own edge. `body` = (x, y, w, h) in
    pixels of the cut is where words will sit: there the small breaks between lines close up by `fill`."""
    L = source(image_id).crop(box)
    if flip:
        L = ImageOps.mirror(L)
    W, H = L.size
    src, a = L.load(), Image.new("L", (W, H), 0)
    dst = a.load()
    for y in range(H):
        by = max(ramp(H * top - y, 0, H * top) if top else 0.0, ramp(y - H * (1 - bottom), 0, H * bottom) if bottom else 0.0)
        for x in range(W):
            b = max(by, ramp(W * left - x, 0, W * left) if left else 0.0, ramp(x - W * (1 - right), 0, W * right) if right else 0.0)
            core = 0.0
            if body:
                bx, by0, bw, bh = body
                core = min(ramp(x - bx, 0, feather), ramp(bx + bw - x, 0, feather * 2), ramp(y - by0, 0, feather), ramp(by0 + bh - y, 0, 8))
            d = (paper_v - src[x, y]) / float(paper_v - black)
            # Where the lines are thinning each keeps a hard edge, so it stops as a line and not as a mist.
            t = (d + fill * core - lo - thin * b ** 1.25) / ((hi - lo) * (1 - b) + crisp * b)
            dst[x, y] = 0 if t <= 0 else 255 if t >= 1 else int(255 * t)
    if trim:
        a = a.crop(a.point([255 if v > 40 else 0 for v in range(256)]).getbbox())
    a = a.resize((width, round(a.size[1] * width / a.size[0])), Image.LANCZOS)
    im = Image.new("RGBA", a.size, (0, 0, 0, 0))
    im.putalpha(a)
    path = os.path.join(OUT, f"{name}.webp")
    im.save(path, quality=90, alpha_quality=92, method=6, exact=False)
    print(f"{name}.webp  {a.size[0]}x{a.size[1]}  {os.path.getsize(path) // 1024} KB")


def smooth_outline(pts, n=24):
    """A closed, smooth outline through `pts` (Catmull-Rom), as a list of points for a polygon."""
    out, m = [], len(pts)
    for i in range(m):
        p0, p1, p2, p3 = pts[(i - 1) % m], pts[i], pts[(i + 1) % m], pts[(i + 2) % m]
        for k in range(n):
            t = k / float(n)
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    return out


def drop_specks(a, level, least):
    """`a` with every island of ink smaller than `least` pixels wiped: stray grains of an aquatint's ground that
    stand alone in the sky. An island is pixels above `level` that touch, corners included."""
    w, h = a.size
    on = bytearray(1 if v > level else 0 for v in a.getdata())
    seen = bytearray(w * h)
    wipe = Image.new("L", (w, h), 255)
    px = wipe.load()
    for start in range(w * h):
        if not on[start] or seen[start]:
            continue
        seen[start] = 1
        island, i = [start], 0
        while i < len(island):
            x, y = island[i] % w, island[i] // w
            i += 1
            for yy in range(max(0, y - 1), min(h, y + 2)):
                for xx in range(max(0, x - 1), min(w, x + 2)):
                    j = yy * w + xx
                    if on[j] and not seen[j]:
                        seen[j] = 1
                        island.append(j)
        if len(island) < least:
            for j in island:
                px[j % w, j // w] = 0
    # Wiped with a little room round each grain, as its edge is fainter than `level`.
    return ImageChops.multiply(a, wipe.filter(ImageFilter.MinFilter(5)))


def auth_ship(name, image_id, box, width, lo=28, hi=58):
    """The ship for the sign-in page, which prints it in dots (components/auth/dither.ts): a tone map, alpha = how
    much ink. From a night aquatint, so the sky is not paper: its tone is measured (the brightest of each
    neighbourhood, smoothed) and taken away, after the aquatint's grain is ironed out, so only what stands darker
    than the sky is left: masts, yards, rigging, and the grains that still stand alone are dropped. Below the deck
    the print is one dark band of hulls, quay and water;
    the band is kept only inside a hull's outline (stern at the left, raked stem at the right), lifted to full ink
    but for what the etcher varied in it, and the ship's lamps, the brightest points of the print, are left clear."""
    L = source(image_id)
    w, h = L.size
    c = L.crop((int(w * box[0]), int(h * box[1]), int(w * box[2]), int(h * box[3])))
    cw, ch = c.size
    small = c.resize((cw // 8, ch // 8), Image.BILINEAR)
    sky = small.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(8)).resize(c.size, Image.BICUBIC)
    d = ImageChops.subtract(sky, c.filter(ImageFilter.MedianFilter(5)))
    a = d.point([int(255 * max(0.0, min(1.0, (v - lo) / float(hi - lo))) ** 0.7) for v in range(256)])
    a = drop_specks(a, 50, 60)
    deck = ch * 0.812
    hull = smooth_outline([(cw * 0.105, deck - ch * 0.012), (cw * 0.30, deck + ch * 0.004), (cw * 0.62, deck + ch * 0.004), (cw * 0.885, deck - ch * 0.03),
                           (cw * 0.845, ch * 0.9), (cw * 0.79, ch * 0.985), (cw * 0.5, ch * 1.0), (cw * 0.2, ch * 0.985), (cw * 0.125, ch * 0.92)])
    keep_ = Image.new("L", (cw, ch), 255)
    dr = ImageDraw.Draw(keep_)
    dr.rectangle([0, int(deck - ch * 0.03), cw, ch], fill=0)
    dr.polygon(hull, fill=255)
    dr.polygon([(cw * 0.80, ch * 0.5), (cw, ch * 0.42), (cw, ch), (cw * 0.9, ch), (cw * 0.885, deck - ch * 0.03)], fill=0)   # the quay
    inside = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(inside).polygon(hull, fill=255)
    lifted = a.point([min(255, int(150 + v * 0.55)) for v in range(256)])
    lamps = c.point([255 if v > 150 else 0 for v in range(256)]).filter(ImageFilter.MaxFilter(5))
    a = Image.composite(ImageChops.subtract(lifted, lamps), a, inside.filter(ImageFilter.GaussianBlur(1.5)))
    a = ImageChops.multiply(a, keep_.filter(ImageFilter.GaussianBlur(2)))
    a = a.resize((width, round(ch * width / cw)), Image.LANCZOS)
    im = Image.new("RGBA", a.size, (0, 0, 0, 0))
    im.putalpha(a)
    path = os.path.join(OUT, f"{name}.webp")
    im.save(path, quality=90, alpha_quality=92, method=6, exact=False)
    print(f"{name}.webp  {a.size[0]}x{a.size[1]}  {os.path.getsize(path) // 1024} KB")


def grid(rng, size, cells):
    """Smooth random field, 0..255: a small grid of random greys, enlarged."""
    g = Image.new("L", (max(2, cells[0]), max(2, cells[1])))
    g.putdata([rng.randrange(256) for _ in range(g.size[0] * g.size[1])])
    return g.resize(size, Image.BICUBIC)


def tooth(rng, size, stretch=(1, 1), blur=0.7):
    """Paper tooth: fine speckle, optionally drawn out along one axis (for the streaks a dry brush leaves)."""
    w, h = max(2, size[0] // stretch[0]), max(2, size[1] // stretch[1])
    im = Image.new("L", (w, h))
    im.putdata([rng.randrange(256) for _ in range(w * h)])
    im = im.filter(ImageFilter.GaussianBlur(blur)).resize(size, Image.BICUBIC)
    return ImageOps.autocontrast(im, cutoff=1)


def stroke(name, seed, size=(560, 164), tone=0.8, rim=(0.26, 0.1), bow=0.05, body=0.64, dry_from=0.76, drops=5, ss=2):
    """One stroke of a loaded brush on rough paper, as an alpha mask. It lands wet on the left and leaves a little
    pool there; its edges waver and feather, and pigment gathers along them as it dries; the colour inside is uneven
    and broken by the paper's tooth; on the right the brush runs dry and each hair leaves off at its own place, the
    last of the paint catching only the high points of the paper. A few drops fall beyond the end."""
    rng = random.Random(seed)
    W, H = size[0] * ss, size[1] * ss
    S = H / 2.0
    lo = grid(rng, (W, H), (int(W / (0.9 * H)) + 2, 3)).load()
    mid = grid(rng, (W, H), (int(W / (0.24 * H)) + 2, 5)).load()
    fine = grid(rng, (W, H), (int(W / (0.06 * H)) + 2, 17)).load()
    blot = grid(rng, (W, H), (int(W / (0.7 * H)) + 2, 3)).load()
    blot2 = grid(rng, (W, H), (int(W / (0.22 * H)) + 2, 5)).load()
    gran = tooth(rng, (W, H), blur=0.9).load()
    streak = tooth(rng, (W, H), stretch=(9, 1), blur=0.8).load()
    wave = grid(rng, (W, 1), (6, 1)).load()      # the stroke's line wandering up and down
    girth = grid(rng, (W, 1), (7, 1)).load()     # its width swelling and thinning
    hairs = grid(rng, (1, H), (1, max(4, H // (6 * ss)))).load()   # where each hair leaves the paper
    phase = rng.uniform(0, math.pi)
    u0, u1 = 0.022, 0.955
    px = []
    for y in range(H):
        end = dry_from + (1 - dry_from) * (0.18 + 0.82 * (hairs[0, y] / 255.0) ** 0.9)
        for x in range(W):
            u = ((x + 0.5) / W - u0) / (u1 - u0)
            if u <= 0 or u >= 1:
                px.append(0)
                continue
            yc = S + S * (bow * math.sin(math.pi * u + phase) + 0.05 * (wave[x, 0] / 255.0 - 0.5) * 2)
            hw = S * body * (1 + 0.09 * (girth[x, 0] / 255.0 - 0.5) * 2)
            if u < 0.035:
                hw *= math.sqrt(max(0.0, 1 - ((0.035 - u) / 0.035) ** 2))
            if u > 0.72:
                hw *= 1 - 0.2 * ((u - 0.72) / 0.28) ** 1.5
            edge = S * (0.15 * (lo[x, y] / 255.0 - 0.5) + 0.1 * (mid[x, y] / 255.0 - 0.5) + 0.055 * (fine[x, y] / 255.0 - 0.5))
            d = hw + edge - abs(y + 0.5 - yc)
            if d <= 0:
                px.append(0)
                continue
            a = min(1.0, d / (0.8 * ss))
            keep = 1.0
            if u > dry_from:
                if u >= end:
                    px.append(0)
                    continue
                p = (u - dry_from) / (end - dry_from)
                keep = max(0.0, min(1.0, (streak[x, y] / 255.0 - (p * 0.9 - 0.14)) * 3.2))
                keep *= min(1.0, (end - u) / 0.012)
            # a little dryness along the upper and lower edges too, late in the stroke
            if u > 0.5 and d < S * 0.16:
                q = (u - 0.5) / 0.5 * (1 - d / (S * 0.16))
                keep *= max(0.0, min(1.0, (streak[x, y] / 255.0 - (q * 0.7 - 0.2)) * 3.0))
            t = tone + 0.11 * (blot[x, y] / 255.0 - 0.5) * 2 + 0.05 * (blot2[x, y] / 255.0 - 0.5) * 2
            t += rim[0] * math.exp(-d / (1.5 * ss)) + rim[1] * math.exp(-d / (7.0 * ss))
            if u < 0.13:
                t += 0.09 * (1 - u / 0.13)
            g = gran[x, y] / 255.0
            t *= 1 - 0.15 * g * g
            px.append(int(255 * a * keep * max(0.0, min(1.0, t))))
    m = Image.new("L", (W, H))
    m.putdata(px)
    dr = ImageDraw.Draw(m)
    for i in range(drops):
        cx = W * rng.uniform(0.9, 0.992) if i else W * rng.uniform(0.3, 0.8)
        cy = S + S * rng.uniform(-0.62, 0.62) if i else S + S * rng.choice((-1, 1)) * rng.uniform(0.82, 0.93)
        r = ss * rng.choice((0.7, 0.9, 1.2, 1.6, 2.3))
        dr.ellipse([cx - r * rng.uniform(1.0, 1.5), cy - r, cx + r * rng.uniform(1.0, 1.5), cy + r], fill=int(255 * rng.uniform(0.6, 0.95)))
    m = m.resize(size, Image.LANCZOS)
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    im.putalpha(m)
    path = os.path.join(OUT, name + ".webp")
    im.save(path, quality=90, alpha_quality=90, method=6, exact=False)
    print(f"{name}.webp  {size[0]}x{size[1]}  {os.path.getsize(path) // 1024} KB")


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
keep(a, "harbour")

# James McNeill Whistler, The Turret Ship, 1887 (etching). A fleet along the horizon.
keep(ink(source("6fd6de33-dda3-dd0e-da4d-167124919f66"), lo=22, hi=110).crop((230, 230, 2800, 1150)), "fleet")

# Francis Seymour Haden, Whistler's House, Old Chelsea, 1863 (etching). Houses and barges on the waterfront.
keep(ink(source("aa9b05b7-bc1d-c6ac-437f-dab5f22685e3"), lo=16, hi=130).crop((250, 180, 2870, 1440)), "waterfront")

# Maxime Lalanne, View of Bordeaux, 1866 (etching). The port and the spire.
a = erase(ink(source("256d8979-5801-7fee-954e-b9f64e808934"), lo=18, hi=140, gamma=0.85), [("r", 2330, 1985, 2700, 2060)], 10)
keep(a.crop((245, 345, 2660, 2040)), "port")

# Elizabeth Murray, Genoa from the Croce di Malta, 1841 (watercolour). The Lanterna above the harbour.
a = ink(source("ebb31959-a861-669b-1deb-f4c04dc7b1fb"), "tone", lo=52, hi=170, gamma=0.75).crop((60, 60, 2940, 2050))
# The sky wash and its clouds come out; the Lanterna keeps the sky to itself.
a = erase(a, [("r", -60, -60, 2940, 330)], 40)
a = erase(a, [("e", 1030, 370, 1180, 540)], 14)
a = erase(a, [("e", 205, 400, 275, 470)], 6)
keep(a, "genoa")

# Henri Charles Guérard, The Basin at Dieppe, 1883/89 (aquatint). The harbour at night, and its lights alone.
L = source("1222c9b7-7114-2853-0b29-b942a2248d79").crop((40, 40, 2960, 1850))
# The artist's pencilled signature in the lower left comes out: the footer's own words sit there.
a = erase(ink(L, "tone", lo=30, hi=190, gamma=1.0), [("r", 120, 1670, 800, 1810)], 16)
save(fade(a, left=0.06, top=0.2, right=0.08, bottom=0.04), "basin", (1300, 2000))
lights = L.point([int(255 * max(0.0, min(1.0, (v - 150) / 70.0)) ** 1.2) for v in range(256)])
save(fade(lights, left=0.06, top=0.3, right=0.07, bottom=0.07), "basin-lights", (1300, 2000))

# The spots. Each is named for what it shows.
spot("frigate", "fleet", (0.48, 0.34, 0.61, 0.92), 150)
spot("yachts", "fleet", (0.15, 0.40, 0.38, 0.97), 280)
spot("sails", "fleet", (0.67, 0.50, 0.87, 0.92), 260)
spot("cloud", "fleet", (0.09, 0.0, 0.31, 0.17), 220, f=0.12)
spot("quay", "harbour", (0.56, 0.35, 0.94, 0.76), 340, gamma=0.72)
spot("lantern", "genoa", (0.42, 0.18, 0.64, 0.52), 260)
spot("villa", "genoa", (0.12, 0.66, 0.44, 0.99), 320)
spot("lugger", "port", (0.11, 0.63, 0.32, 0.85), 260, f=0.2, wipe=[("r", -0.1, -0.1, 0.44, 0.32), ("r", 0.6, -0.1, 1.1, 0.44), ("r", -0.1, -0.1, 1.1, 0.19), ("r", 0.4, -0.1, 0.78, 0.215)])
spot("rowers", "port", (0.35, 0.72, 0.47, 0.81), 150, f=0.22)
spot("talkers", "waterfront", (0.07, 0.64, 0.35, 0.93), 300, wipe=[("e", 0.3, -0.3, 1.2, 0.27), ("r", 0.62, -0.1, 1.1, 0.33)])

# The sign-in page's ship: the large three-master at anchor in Guérard's Basin at Dieppe (the footer's plate), as a
# tone map. components/auth/dither.ts holds its proportions (960 x 681 of the scan) and where its lamps are.
auth_ship("auth-ship", "1222c9b7-7114-2853-0b29-b942a2248d79", (0.345, 0.185, 0.665, 0.545), 480)

# The ink of buttons and links: the sea of David Young Cameron's Robin Hood's Bay, 1907 (etching and drypoint).
# `sea-water` is open water, cut close so that single lines still show at the size of a word: lines with paper
# between them, for behind the words of a button or a link. app/coast.css places it.
CAMERON = "6b04b9b9-7733-54ab-bb8b-74ecde3d6a88"
passage("sea-water", CAMERON, (1800, 1508, 2180, 1600), 400, lo=0.46, hi=0.72, thin=0.85, left=0.2, right=0.34, top=0.3, bottom=0.3, trim=True)

# Not from a drawing: a thin wash of watercolour whose colour has run to its edges, for the water under the bridge.
stroke("paint-c", 58, tone=0.4, rim=(0.5, 0.2), body=0.62, drops=3)
