"""
make_glyphs.py - turns a font file into the "glyphs" the map uses for its labels.

MapLibre can't use normal font files for map labels. It needs every letter
pre-drawn as a small blurry-edged picture (a "signed distance field"), packed in
groups of 256 characters. This script makes those for EB Garamond and stores them
in data/glyphs.js, so the map works offline and when opened by double-click.

You only need it again to change the font. Needs: pip install fonttools numpy
Usage:
    python tools/make_glyphs.py <EBGaramond[wght].ttf> <EBGaramond-Italic[wght].ttf>
"""
import base64
import json
import os
import sys

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

SIZE = 24          # MapLibre draws glyphs at 24 px
BUFFER = 3         # empty border around each glyph picture
RADIUS = 8         # how far the blurry edge reaches, in px
CUTOFF = 0.25      # where the letter edge sits in the 0-255 range
BASELINE = 25      # MapLibre's vertical reference (measured from its own fonts)
RANGES = [0, 256, 512, 7680, 7936, 8192]   # Latin, Latin Extended, punctuation

regular_path, italic_path = sys.argv[1], sys.argv[2]
FONTSTACKS = {
    "EB Garamond Regular": (regular_path, {"wght": 400}),
    "EB Garamond SemiBold": (regular_path, {"wght": 600}),
    "EB Garamond Italic": (italic_path, {"wght": 400}),
}


class FlattenPen(BasePen):
    """Collects the outline of a letter as straight line pieces."""

    def __init__(self, glyphset):
        super().__init__(glyphset)
        self.contours, self.cur = [], []

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, 9):
            t = i / 8
            mt = 1 - t
            self.cur.append((mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0],
                             mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for i in range(1, 7):
            t = i / 6
            mt = 1 - t
            self.cur.append((mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
                             mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]))

    def _closePath(self):
        if len(self.cur) > 2:
            self.contours.append(self.cur)
        self.cur = []

    _endPath = _closePath


def sdf_glyph(contours, scale):
    """Returns (bitmap bytes, width, height, left, top) for one letter."""
    segs = []
    for c in contours:
        pts = np.array(c, dtype=float) * scale
        segs.append(np.stack([pts, np.roll(pts, -1, axis=0)], axis=1))
    segs = np.concatenate(segs)                      # (S, 2, 2)
    xmin, ymin = segs[:, :, 0].min(), segs[:, :, 1].min()
    xmax, ymax = segs[:, :, 0].max(), segs[:, :, 1].max()
    left, top_px = int(np.floor(xmin)), int(np.ceil(ymax))
    w, h = int(np.ceil(xmax)) - left, top_px - int(np.floor(ymin))
    W, H = w + 2 * BUFFER, h + 2 * BUFFER

    xs = left - BUFFER + np.arange(W) + 0.5
    ys = top_px + BUFFER - np.arange(H) - 0.5
    px, py = np.meshgrid(xs, ys)
    P = np.stack([px.ravel(), py.ravel()], axis=1)[:, None, :]   # (N, 1, 2)
    A, B = segs[None, :, 0, :], segs[None, :, 1, :]               # (1, S, 2)
    AB = B - A
    t = np.clip(((P - A) * AB).sum(-1) / np.maximum((AB * AB).sum(-1), 1e-12), 0, 1)
    dist = np.sqrt((((A + t[..., None] * AB) - P) ** 2).sum(-1)).min(axis=1)

    # Inside or outside? Non-zero winding rule, like real font rendering.
    ay, by = A[..., 1], B[..., 1]
    y = P[..., 1]
    cross = (AB[..., 0] * (y - ay) - AB[..., 1] * (P[..., 0] - A[..., 0]))
    up = (ay <= y) & (by > y) & (cross > 0)
    down = (ay > y) & (by <= y) & (cross < 0)
    winding = up.sum(1) - down.sum(1)
    signed = np.where(winding != 0, -dist, dist)

    values = np.clip(np.round(255 - 255 * (signed / RADIUS + CUTOFF)), 0, 255).astype(np.uint8)
    return values.tobytes(), w, h, left, top_px - BASELINE


# ---- tiny protobuf writer (the file format MapLibre expects) ----
def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append(b | (0x80 if n else 0))
        if not n:
            return bytes(out)


def field(num, wire, payload):
    key = varint((num << 3) | wire)
    if wire == 0:
        return key + varint(payload)
    return key + varint(len(payload)) + payload


def zigzag(n):
    return (n << 1) ^ (n >> 31)


def build_range(font, glyphset, cmap, start, name, scale):
    glyphs = b""
    for code in range(start, start + 256):
        gname = cmap.get(code)
        if gname is None:
            continue
        advance = int(round(font["hmtx"][gname][0] * scale))
        pen = FlattenPen(glyphset)
        glyphset[gname].draw(pen)
        g = field(1, 0, code)
        if pen.contours:
            bitmap, w, h, left, top = sdf_glyph(pen.contours, scale)
            g += field(2, 2, bitmap)
        else:
            w = h = left = 0
            top = -BASELINE
        g += field(3, 0, w) + field(4, 0, h) + field(5, 0, zigzag(left)) + field(6, 0, zigzag(top)) + field(7, 0, advance)
        glyphs += field(3, 2, g)
    stack = field(1, 2, name.encode()) + field(2, 2, f"{start}-{start + 255}".encode()) + glyphs
    return field(1, 2, stack)


out = {}
for name, (path, location) in FONTSTACKS.items():
    font = TTFont(path)
    glyphset = font.getGlyphSet(location=location)
    cmap = font.getBestCmap()
    scale = SIZE / font["head"].unitsPerEm
    out[name] = {}
    for start in RANGES:
        if any(c in cmap for c in range(start, start + 256)):
            out[name][f"{start}-{start + 255}"] = base64.b64encode(
                build_range(font, glyphset, cmap, start, name, scale)).decode()
    print(name, "ranges:", list(out[name]))

here = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(here, "..", "data", "glyphs.js")
with open(path, "w", encoding="utf-8") as fh:
    fh.write("// Generated by tools/make_glyphs.py from EB Garamond (SIL Open Font License, see fonts/OFL.txt).\n")
    fh.write("window.MAP_GLYPHS = ")
    json.dump(out, fh, separators=(",", ":"))
    fh.write(";\n")
print(f"wrote {os.path.getsize(path) / 1e6:.2f} MB to data/glyphs.js")
