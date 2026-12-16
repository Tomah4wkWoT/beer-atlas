"""
make_icons.py - draws the app icon (the map's compass rose on parchment).

Needs: pip install pillow
Usage:  python tools/make_icons.py
Writes icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png
and icons/apple-touch-icon.png.
"""
import math
import os

from PIL import Image, ImageDraw

PAPER = (239, 228, 198)
INK = (74, 53, 32)
RED = (184, 81, 58)
GOLD = (230, 204, 110)
FRAME = (217, 182, 90)


def draw_icon(size, content_scale):
    """content_scale < 1 leaves a safe margin (Android may crop icons into circles)."""
    s = 4 * size                                    # draw big, shrink at the end: smooth edges
    img = Image.new("RGB", (s, s), PAPER)
    d = ImageDraw.Draw(img)
    c = s / 2
    R = s / 2 * content_scale

    def pt(angle_deg, radius):
        a = math.radians(angle_deg - 90)
        return (c + radius * math.cos(a), c + radius * math.sin(a))

    # gold ring with ink lines, like the map frame
    d.ellipse([c - R * 0.95, c - R * 0.95, c + R * 0.95, c + R * 0.95], outline=INK, width=int(s * 0.008))
    d.ellipse([c - R * 0.9, c - R * 0.9, c + R * 0.9, c + R * 0.9], outline=FRAME, width=int(s * 0.03))
    d.ellipse([c - R * 0.84, c - R * 0.84, c + R * 0.84, c + R * 0.84], outline=INK, width=int(s * 0.006))

    # compass star: 4 long red points, 4 short gold points
    for angle in (45, 135, 225, 315):
        d.polygon([pt(angle, R * 0.58), pt(angle + 45, R * 0.13), (c, c), pt(angle - 45, R * 0.13)],
                  fill=GOLD, outline=INK, width=int(s * 0.006))
    for angle in (0, 90, 180, 270):
        d.polygon([pt(angle, R * 0.8), pt(angle + 45, R * 0.17), (c, c), pt(angle - 45, R * 0.17)],
                  fill=RED, outline=INK, width=int(s * 0.007))
    r = R * 0.07
    d.ellipse([c - r, c - r, c + r, c + r], fill=INK)
    return img.resize((size, size), Image.LANCZOS)


here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "..", "icons")
os.makedirs(out, exist_ok=True)
draw_icon(192, 0.98).save(os.path.join(out, "icon-192.png"))
draw_icon(512, 0.98).save(os.path.join(out, "icon-512.png"))
draw_icon(512, 0.78).save(os.path.join(out, "icon-maskable-512.png"))
draw_icon(180, 0.9).save(os.path.join(out, "apple-touch-icon.png"))
print("icons written")
