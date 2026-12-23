"""Generate the netadmin application icon.

Draws a 'LAN hub' motif — a central router node linked to device nodes — on a
rounded blue tile, renders at high resolution for smooth edges, and writes a
multi-size Windows .ico plus a PNG preview.

Run: python assets/make_icon.py
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
S = 1024  # supersampled canvas


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def make() -> Image.Image:
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # vertical gradient background
    top = (37, 99, 164)      # blue
    bottom = (16, 42, 76)    # deep navy
    bg = Image.new("RGBA", (S, S))
    bd = ImageDraw.Draw(bg)
    for y in range(S):
        bd.line([(0, y), (S, y)], fill=lerp(top, bottom, y / S) + (255,))
    img.paste(bg, (0, 0), rounded_mask(S, int(S * 0.22)))

    d = ImageDraw.Draw(img)
    cx = cy = S / 2
    accent = (120, 210, 255, 255)   # light cyan
    node_fill = (240, 248, 255, 255)
    hub_fill = (255, 255, 255, 255)

    # satellite device nodes around the hub
    sats = []
    r_orbit = S * 0.30
    for ang in (-90, -18, 54, 126, 198):   # 5 nodes, pentagon-ish
        a = math.radians(ang)
        sats.append((cx + r_orbit * math.cos(a), cy + r_orbit * math.sin(a)))

    # links first (under nodes)
    for (x, y) in sats:
        d.line([(cx, cy), (x, y)], fill=accent, width=int(S * 0.018))

    # satellite nodes
    rs = S * 0.072
    for (x, y) in sats:
        d.ellipse([x - rs, y - rs, x + rs, y + rs], fill=node_fill)
        d.ellipse([x - rs, y - rs, x + rs, y + rs], outline=accent, width=int(S * 0.012))

    # Wi-Fi arcs above the hub
    for i, rr in enumerate((0.15, 0.21, 0.27)):
        bbox = [cx - S * rr, cy - S * rr, cx + S * rr, cy + S * rr]
        d.arc(bbox, start=215, end=325, fill=accent, width=int(S * 0.016))

    # central hub (router)
    rh = S * 0.105
    d.ellipse([cx - rh, cy - rh, cx + rh, cy + rh], fill=hub_fill)
    d.ellipse([cx - rh, cy - rh, cx + rh, cy + rh], outline=(37, 99, 164, 255),
              width=int(S * 0.016))
    # small dot in hub
    rd = S * 0.03
    d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], fill=(37, 99, 164, 255))

    return img


def main():
    big = make()
    sizes = [256, 128, 64, 48, 32, 16]
    icons = [big.resize((s, s), Image.LANCZOS) for s in sizes]
    ico_path = HERE / "netadmin.ico"
    icons[0].save(ico_path, format="ICO", sizes=[(s, s) for s in sizes])
    big.resize((256, 256), Image.LANCZOS).save(HERE / "netadmin-icon.png")
    print(f"wrote {ico_path} and preview PNG; ico sizes: {sizes}")


if __name__ == "__main__":
    main()
