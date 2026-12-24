"""Bake local 3D foliage card textures from Poly Haven's CC0 raster scans.

Run with Pillow installed and the documented source maps in .vite/foliage:
    py -3 src/environment/build-foliage-atlas.py
Only the resulting atlas is used by the game.
"""
from pathlib import Path
from random import Random
import math
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageChops


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / ".vite" / "foliage"
DESTINATION = ROOT / "public" / "foliage" / "tropical-atlas.webp"
CELL = 512
random = Random(1707)
atlas = Image.new("RGBA", (CELL * 4, CELL * 4))


def scanned(name, diffuse="leaves_diff", alpha="leaves_alpha"):
    rgb = Image.open(SOURCE / f"{name}-{diffuse}.jpg").convert("RGB")
    mask = Image.open(SOURCE / f"{name}-{alpha}.png").convert("L")
    # Discard UV gutter bleed and trim dark photographic fringes by one pixel.
    mask = mask.point(lambda value: 0 if value < 24 else value).filter(ImageFilter.MinFilter(3))
    rgb.putalpha(mask)
    return rgb


def crop(source, box):
    result = source.crop(box)
    return result.crop(result.getbbox())


def tint(source, brightness, warmth=0):
    color = ImageEnhance.Brightness(source.convert("RGB")).enhance(brightness)
    r, g, b = color.split()
    color = Image.merge("RGB", (r.point(lambda i: i * (1 + warmth)), g,
                                b.point(lambda i: i * (1 - warmth))))
    color.putalpha(source.getchannel("A"))
    return color


def stamp(target, source, x, y, width, height, angle, brightness, warmth=0):
    piece = tint(source.resize(
        (max(1, int(width)), max(1, int(height))), Image.Resampling.LANCZOS), brightness, warmth)
    piece = piece.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    target.alpha_composite(piece, (round(x - piece.width / 2), round(y - piece.height / 2)))


def tile(index, texture):
    ox = (index % 4) * CELL
    oy = (index // 4) * CELL
    # Eight pixels of padding guard against inter-tile bleeding in mipmaps.
    texture = texture.resize((CELL - 16, CELL - 16), Image.Resampling.LANCZOS)
    atlas.paste(texture, (ox + 8, oy + 8))


island = scanned("island_tree_01")
leaves = [crop(island, box) for box in [(0, 0, 160, 545), (161, 0, 360, 410),
          (361, 0, 510, 395), (511, 0, 700, 400), (710, 0, 865, 435),
          (0, 590, 196, 1024), (206, 585, 390, 1024), (406, 590, 610, 1024)]]
pachira = scanned("pachira_aquatica_01")
compound = [crop(pachira, box) for box in [(0, 42, 534, 520), (487, 0, 950, 498)]]
jacaranda = scanned("jacaranda_tree")
mask = Image.new("L", jacaranda.size)
ImageDraw.Draw(mask).polygon([(151, 209), (160, 5), (1023, 5), (1023, 500),
                            (459, 495), (290, 300), (160, 257)], fill=255)
main_twig = jacaranda.copy()
main_twig.putalpha(ImageChops.multiply(mask, jacaranda.getchannel("A")))
fine_twigs = [crop(main_twig, (150, 0, 1024, 500)), crop(jacaranda, (241, 602, 1024, 1024))]
fern = scanned("fern_02", "Diffuse", "Alpha")
fern = crop(fern, (317, 0, 493, 820))
grass = scanned("grass_bermuda_01", "Diffuse", "Alpha")
grass_sprigs = [crop(grass, box) for box in [(0, 38, 324, 312), (337, 0, 486, 325),
                (534, 0, 697, 250), (35, 396, 208, 572), (272, 390, 500, 581),
                (534, 332, 742, 569), (774, 320, 984, 575), (441, 654, 645, 1024)]]


def cluster(seed, kind):
    """Several irregular foliage masses assembled as a single cutout draw."""
    rng = Random(seed)
    result = Image.new("RGBA", (CELL, CELL))
    twig = ImageDraw.Draw(result)
    centers = []
    for j in range(12):
        a = j * 2.39996
        r = 23 + rng.random() * 159
        x, y = 256 + math.cos(a) * r, 256 + math.sin(a) * r * .83
        centers.append((x, y))
        twig.line((256, 290, x, y), fill=(75, 64, 40, 255), width=rng.randint(2, 4))
    # Layering darkened leaves behind sunlit leaves bakes local occlusion.
    for layer in range(3):
        for cx, cy in centers:
            count = 6 if kind == "fine" else 13
            for _ in range(count):
                a = rng.random() * math.tau
                r = math.sqrt(rng.random()) * rng.uniform(29, 68)
                x = cx + math.cos(a) * r
                y = cy + math.sin(a) * r * .73
                if kind == "fine":
                    source = rng.choice(fine_twigs)
                    w = rng.uniform(69, 136)
                    h = w * rng.uniform(.37, .62)
                elif kind == "compound":
                    source = rng.choice(compound)
                    w = rng.uniform(48, 91)
                    h = w * rng.uniform(.72, .91)
                else:
                    source = rng.choice(leaves)
                    h = rng.uniform(19, 57)
                    w = h * rng.uniform(.41, .72)
                light = (.69 + layer * .13) * rng.uniform(.73, 1.29) * (.82 if kind == "fine" else 1)
                stamp(result, source, x, y, w, h, rng.uniform(-180, 180), light, rng.uniform(-.09, .05))
    return result


clusters = [cluster(105, "broad"), cluster(241, "broad"), cluster(45, "fine"), cluster(992, "compound")]


def distant_tree(tall=False, shrub=False):
    """Compose a matching tree silhouette for far forest cards."""
    result = Image.new("RGBA", (CELL, CELL))
    draw = ImageDraw.Draw(result)
    base = (256, 506)
    rng = Random(360 if tall else 121 if shrub else 69)
    height = 464
    trunk_top = (240, 120 if tall else 143)
    draw.polygon([base, (239, 504), (234, 320), (239, trunk_top[1]),
                  (249, trunk_top[1]), (250, 320), (268, 503)], fill=(105, 91, 67, 255))
    nodes = []
    for idx in range(15 if tall else 13):
        angle = idx * 2.399963
        spread = (145 if not tall else 122) * (0.85 + rng.random() * .2)
        vertical = .39 + rng.random() * .51
        cx = 256 + math.cos(angle) * spread * (1.14 - vertical * .65)
        cy = 506 - vertical * height
        w = rng.uniform(228, 280) * (.87 if tall else 1)
        h = w * (.78 if tall else .70)
        draw.line((250, cy + 100, cx, cy), fill=(98, 85, 61, 255), width=rng.randint(4, 9))
        nodes.append((cx, cy, w, h))
    nodes.append((246, 115 if tall else 125, 195 if tall else 244, 177))
    for idx, (x, y, w, h) in enumerate(nodes):
        # Canopy photos have their own leaf overlap shading.
        source = clusters[(idx + (2 if tall else 0)) % (3 if tall else 2)]
        stamp(result, source, x, y, w, h, rng.uniform(-24, 24), rng.uniform(.94, 1.22))
    if shrub:
        result = result.crop((25, 50, 487, 410))
    return result


def grass_tuft():
    result = Image.new("RGBA", (CELL, CELL))
    for i in range(18):
        h = random.uniform(150, 445)
        w = h * random.uniform(.26, .73)
        x = 256 + random.uniform(-155, 155)
        stamp(result, random.choice(grass_sprigs), x, 485 - h / 2,
              w, h, random.uniform(-15, 15), random.uniform(.78, 1.18))
    return result


def dense_canopy():
    """Continuous leafy texture inside the silhouette cards."""
    result = Image.new("RGBA", (CELL, CELL), (44, 63, 31, 255))
    rng = Random(91)
    for layer in range(3):
        for y in range(0, 560, 27):
            for x in range(0, 560, 29):
                h = rng.uniform(25, 65)
                w = h * rng.uniform(.43, .77)
                stamp(result, rng.choice(leaves), x + rng.uniform(-23, 23), y + rng.uniform(-22, 22),
                      w, h, rng.uniform(-180, 180), (.65 + layer * .17) * rng.uniform(.8, 1.24), rng.uniform(-.08, .03))
    return result


def banana_leaf():
    """Author a torn banana blade with long parallel venation."""
    image = Image.new("RGBA", (CELL, CELL))
    draw = ImageDraw.Draw(image)
    rng = Random(117)
    for y in range(12, 502):
        t = (y - 12) / 490
        half = 184 * math.sin(math.pi * t) ** .53 * (1 - .09 * t)
        center = 256 + 18 * math.sin(t * math.pi)
        for x in range(round(center - half), round(center + half)):
            d = abs(x - center) / max(1, half)
            vein = (math.sin((t + d * .09) * 286) * .5 + .5) ** 15
            highlight = 1.10 - .24 * d + .08 * math.sin(t * 10)
            color = tuple(round(c * highlight + 13 * vein + rng.uniform(-2, 2)) for c in (83, 113, 47))
            image.putpixel((x, y), (*color, 255))
    for y in [102, 149, 208, 237, 310, 394, 425]:
        side = rng.choice([-1, 1])
        target = 256 + side * rng.randint(47, 140)
        draw.line((0 if side < 0 else CELL, y, target, y - rng.randint(6, 29)), fill=(57, 76, 40, 0),
                  width=rng.randint(3, 10))
    draw.line((256, 14, 257, 502), fill=(159, 172, 75, 255), width=4)
    return image


tile(0, Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255)))
tile(1, Image.open(SOURCE / "jacaranda_tree-trunk_diff.jpg").convert("RGBA").crop((253, 453, 415, 776)))
for i, foliage in enumerate(clusters):
    tile(i + 2, foliage)
tile(6, fern)
tile(7, grass_tuft())
tile(8, banana_leaf())
tile(9, distant_tree())
tile(10, distant_tree(tall=True))
tile(11, distant_tree(shrub=True))
tile(12, fine_twigs[0].rotate(90, expand=True))
tile(13, compound[0])
tile(14, dense_canopy())
tile(15, grass_tuft())
# Preserve leaf-like RGB in fully transparent pixels for stable mip filtering.
alpha = atlas.getchannel("A")
color = Image.composite(atlas.convert("RGB"), Image.new("RGB", atlas.size, (68, 91, 47)),
                        alpha.point(lambda value: 255 if value else 0))
color.putalpha(alpha)
DESTINATION.parent.mkdir(parents=True, exist_ok=True)
color.save(DESTINATION, format="WEBP", lossless=False, quality=90, alpha_quality=100, exact=True, method=6)
print(DESTINATION, DESTINATION.stat().st_size)
