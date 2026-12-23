"""Draws build/icon.ico and build/icon.png. Needs Pillow; only rerun if the design changes."""
from pathlib import Path
from PIL import Image, ImageDraw

KRAFT, RED, GREEN, CREAM = '#e6d2ae', '#c23b14', '#1f3d3b', '#fbf8f2'
S = 8  # the design grid is 128 units; drawn at 8x, then scaled down


def draw(stitched: bool) -> Image.Image:
    img = Image.new('RGBA', (128 * S, 128 * S))
    d = ImageDraw.Draw(img)
    p = lambda pts: [(x * S, y * S) for x, y in pts]
    d.rounded_rectangle([0, 0, 128 * S - 1, 128 * S - 1], 24 * S, fill=KRAFT)
    d.polygon(p([(78, 1), (110, 1), (110, 108), (94, 88), (78, 108)]), fill=RED)
    if stitched:
        for x in (85, 103):
            for y in range(1, 85, 11):
                d.rectangle(p([(x - 1.25, y), (x + 1.25, min(y + 6, 85))]), fill=CREAM)
    # The M as one outline: 12 units thick with a mitred middle
    d.polygon(p([(16, 94), (16, 30.5), (43, 59.4), (70, 30.5), (70, 94),
                 (58, 94), (58, 57), (43, 76.6), (28, 57), (28, 94)]), fill=GREEN)
    return img


out = Path(__file__).parent
sizes = [256, 128, 64, 48, 40, 32, 24, 20, 16]
# Stitching turns to noise on tiny icons, so it is left off below 48 px.
frames = [draw(n >= 48).resize((n, n), Image.LANCZOS) for n in sizes]
frames[0].save(out / 'icon.ico', sizes=[(n, n) for n in sizes], append_images=frames[1:])
draw(True).resize((512, 512), Image.LANCZOS).save(out / 'icon.png')
