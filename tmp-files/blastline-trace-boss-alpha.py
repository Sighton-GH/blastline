import json
from collections import defaultdict
from math import hypot
from pathlib import Path

from PIL import Image, ImageDraw

sources = Path("art-staging/codex-blastline/runtime")
rigs = [
    ("reaper", "boss-bridge-reaper.webp", 150, 48, 192, (120, 88), (21, 158), (218, 158)),
    ("marshal", "boss-iron-marshal.webp", 226, 0, 230, (115, 135), (28, 152), (201, 152)),
    ("engine", "boss-scarlet-engine.webp", 184, 0, 240, (120, 110), (62, 24), (175, 24)),
]


def line_distance(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    frac = min(1, max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) if a != b else 0
    return hypot(p[0] - a[0] - frac * dx, p[1] - a[1] - frac * dy)


def simplify(points, tolerance=2.85):
    if len(points) <= 2:
        return points
    middle = max(range(1, len(points) - 1), key=lambda i: line_distance(points[i], points[0], points[-1]))
    if line_distance(points[middle], points[0], points[-1]) <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[:middle + 1], tolerance)[:-1] + simplify(points[middle:], tolerance)


def contours(alpha):
    # A two-pixel grid ignores antialiasing noise without filling the gaps
    # under the Reaper's arms or between the different bosses' boots.
    w, h = (alpha.width + 1) // 2, (alpha.height + 1) // 2
    padded = Image.new("L", (w * 2, h * 2))
    padded.paste(alpha, (0, 0))
    px = padded.resize((w, h), Image.Resampling.BOX).load()
    solid = lambda x, y: 0 <= x < w and 0 <= y < h and px[x, y] >= 165
    edges = defaultdict(set)
    for y in range(h):
        for x in range(w):
            if not solid(x, y):
                continue
            if not solid(x, y - 1):
                edges[(x, y)].add((x + 1, y))
            if not solid(x + 1, y):
                edges[(x + 1, y)].add((x + 1, y + 1))
            if not solid(x, y + 1):
                edges[(x + 1, y + 1)].add((x, y + 1))
            if not solid(x - 1, y):
                edges[(x, y + 1)].add((x, y))
    result = []
    while edges:
        start = min(edges)
        current, future = start, min(edges[start])
        line = [start]
        while True:
            edges[current].remove(future)
            if not edges[current]:
                del edges[current]
            if future == start:
                break
            line.append(future)
            cand = edges[future]
            dx, dy = future[0] - current[0], future[1] - current[1]
            x, y = future
            choices = ((x - dy, y + dx), (x + dx, y + dy), (x + dy, y - dx), (x - dx, y - dy))
            current, future = future, next(p for p in choices if p in cand)
        area = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(line, line[1:] + line[:1]))
        if abs(area) < 48:
            continue
        points = [(2 * x, 2 * y) for x, y in line]
        i = max(range(1, len(points)), key=lambda i: hypot(points[i][0] - points[0][0], points[i][1] - points[0][1]))
        points = simplify(points[:i + 1])[:-1] + simplify(points[i:] + [points[0]])[:-1]
        result.append(points)
    return sorted(result, key=lambda loop: -len(loop))


board = Image.new("RGB", (825, 310), "#28485a")
out = {}
for index, (key, filename, cut, edge_l, edge_r, aim, left, right) in enumerate(rigs):
    image = Image.open(sources / filename).convert("RGBA")
    alpha = image.getchannel("A")
    w, h = image.size
    split = w // 2
    static = alpha.copy()
    static.paste(0, (edge_l, cut, edge_r, h))
    parts = [static]
    for l, r in [(edge_l, split), (split, edge_r)]:
        layer = Image.new("L", (w, h))
        layer.paste(alpha.crop((l, cut, r, h)), (l, cut))
        parts.append(layer)
    loops = [contours(each) for each in parts]
    xy = (15 + index * 275, 28)
    board.paste(image, xy, image)
    draw = ImageDraw.Draw(board)
    draw.text((xy[0], 8), f"{key}: base / left / right; white muzzle, yellow aim", fill="white")
    for color, shapes in zip(["#41caff", "#79ff8c", "#ff7eff"], loops):
        for shape in shapes:
            draw.line([(xy[0]+x, xy[1]+y) for x,y in shape+[shape[0]]], fill=color, width=1)
    for (x, y), color in [(aim, "#fafa50"), (left, "#ffffff"), (right, "#ffffff")]:
        draw.ellipse((xy[0]+x-2, xy[1]+y-2, xy[0]+x+2, xy[1]+y+2), fill=color)
    out[key] = [[sum((list(p) for p in shape), []) for shape in shapes] for shapes in loops]
board.save("/tmp/blastline-boss-contours-preview.png")
for key, groups in out.items():
    print(f"  {key}: [")
    for group in groups:
        print("    [")
        for shape in group:
            print("      " + json.dumps(shape) + ",")
        print("    ],")
    print("  ],")
