"""The oval a pen draws round a button's words, and the bubble inside it (app/coast.css, "Inked buttons").

Both are drawn here, by rule, and are nobody else's drawing: a nib that lands at the upper left, goes once round
clockwise and on past where it began, spreading on the way down the page and closing on the way up, and leaving in
a flick. Prints the two as SVG path data in a box 200 wide and 60 tall, to be pasted into coast.css. With a file
name as its argument it also saves a picture of them at the sizes of the buttons (needs Pillow).

    python3 -I scripts/art/make-oval.py [preview.png]
"""
import math
import sys

W, H = 200.0, 60.0
CX, CY = 100.0, 30.0
START = 206.0  # degrees: where the pen lands, at the upper left
TURNS = 1.17   # once round, and on over the top again
TILT = -1.8


def centre(t):
    """Where the pen is, t turns after it landed."""
    th = math.radians(START + 360.0 * t)
    c, s = math.cos(th), math.sin(th)
    n = 2.0 / 2.3  # a little squarer than an ellipse, so the words have room
    x = math.copysign(abs(c) ** n, c)
    y = math.copysign(abs(s) ** n, s)
    grow = t / TURNS  # the loop opens as it goes: its end lies outside its start
    a = 89.5 + 6.0 * grow
    b = 21.8 + 5.2 * grow ** 1.3
    # No hand draws the same curve twice: the right end is rounder than the left, and the line wanders.
    wob = 1 + 0.022 * c + 0.024 * math.sin(2 * th + 0.9) + 0.015 * math.sin(3 * th + 2.3) + 0.006 * math.sin(5 * th + 0.4)
    x, y = a * wob * x, b * wob * y
    r = math.radians(TILT)
    return CX + x * math.cos(r) - y * math.sin(r), CY + x * math.sin(r) + y * math.cos(r)


def pressure(s, down):
    """How wide the line is. `s`: how far along the stroke, 0 to 1. `down`: how much the pen is moving down the
    page, -1 to 1."""
    thin, thick = 1.35, 3.5
    w = thin + (thick - thin) * (0.5 + 0.5 * down) ** 1.25
    land = min(1.0, s / 0.03) ** 0.6
    lift = min(1.0, (1 - s) / 0.15) ** 1.1
    return w * land * lift * (0.94 + 0.06 * math.sin(23 * s + 1.0))


def ring(n=140):
    """The line itself, as the outline of a shape: one edge out, the other edge back."""
    left, right = [], []
    for i in range(n + 1):
        s = i / n
        x, y = centre(s * TURNS)
        x2, y2 = centre(s * TURNS + 0.0015)
        d = math.hypot(x2 - x, y2 - y)
        nx, ny = -(y2 - y) / d, (x2 - x) / d
        w = pressure(s, (y2 - y) / d) / 2
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    return left + right[::-1]


def bubble(n=44):
    """What the line encloses on its first time round."""
    return [centre(i / n) for i in range(n)]


def mid(p, q):
    return (p[0] + q[0]) / 2, (p[1] + q[1]) / 2


def path(pts):
    """A closed path through the middles of the points' sides, bent at the points."""
    f = lambda v: ("%.1f" % v).rstrip("0").rstrip(".")
    m = mid(pts[-1], pts[0])
    d = "M%s %s" % (f(m[0]), f(m[1]))
    for i, p in enumerate(pts):
        m = mid(p, pts[(i + 1) % len(pts)])
        d += "Q%s %s %s %s" % (f(p[0]), f(p[1]), f(m[0]), f(m[1]))
    return d + "Z"


def flatten(pts, per=6):
    """The shape `path` draws, as a polygon (for the preview)."""
    out = []
    for i, p in enumerate(pts):
        a, b = mid(pts[i - 1], p), mid(p, pts[(i + 1) % len(pts)])
        for k in range(per):
            u = k / per
            out.append(tuple((1 - u) ** 2 * a[j] + 2 * u * (1 - u) * p[j] + u * u * b[j] for j in (0, 1)))
    return out


def preview(name):
    from PIL import Image, ImageDraw

    def render(size, ink, paper, fill, scale=4):
        w, h = size
        im = Image.new("RGB", (w * scale, h * scale), paper)
        dr = ImageDraw.Draw(im)
        sx, sy = w * scale / W, h * scale / H
        if fill:
            dr.polygon([(x * sx, y * sy) for x, y in flatten(bubble())], fill=ink)
        dr.polygon([(x * sx, y * sy) for x, y in flatten(ring())], fill=ink)
        return im.resize((w, h), Image.LANCZOS)

    light, blue, dark, lavender = (238, 231, 213), (43, 63, 160), (12, 10, 20), (179, 162, 255)
    sizes = [(184, 54), (206, 54), (150, 40), (98, 40), (74, 40)]
    sheet = Image.new("RGB", (820, 560), light)
    sheet.paste(Image.new("RGB", (820, 150), dark), (0, 160))
    x = 16
    for s in sizes:
        sheet.paste(render(s, blue, light, False), (x, 16))
        sheet.paste(render(s, blue, light, True), (x, 86))
        sheet.paste(render(s, lavender, dark, False), (x, 172))
        sheet.paste(render(s, lavender, dark, True), (x, 240))
        x += s[0] + 22
    sheet.paste(render((736, 216), blue, light, False), (42, 328))
    sheet.save(name)


if __name__ == "__main__":
    print("ring:", path(ring()))
    print("bubble:", path(bubble()))
    if len(sys.argv) > 1:
        preview(sys.argv[1])
