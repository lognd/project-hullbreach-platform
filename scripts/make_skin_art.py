"""Generate shop skin art by palette-swapping CC0 grayscale sprites.

WHY: the shop needs one preview per skin item and the game needs matching
32x32 sprites; recoloring one CC0 source keeps the art consistent and the
licensing trivial (see CREDITS.md).

Usage: python scripts/make_skin_art.py SOURCE_DIR
SOURCE_DIR holds player_ship.png (scrittl, CC0). Output locations are fixed
relative to this repository so no command-line value reaches a write path:
the web previews go to web/public/items and the game sprites go to the
sibling game checkout's Assets/Art/Skins.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from PIL import Image

log = logging.getLogger("make_skin_art")

REPO_ROOT = Path(__file__).resolve().parent.parent
WEB_ITEMS_DIR = REPO_ROOT / "web" / "public" / "items"
GAME_SKINS_DIR = (
    REPO_ROOT.parent / "project-hullbreach-game" / "Assets" / "Art" / "Skins"
)

SIZE = 32
PREVIEW_SCALE = 4

# slug -> base colour of the ramp (dark/mid/light are derived from it).
HULL: dict[str, str] = {
    "hull-skin-crimson-hull-wrap": "c0282d",
    "hull-skin-void-black-plating": "4b3a78",
    "hull-skin-solar-flare-livery": "f29a1f",
    "hull-skin-deep-sea-camo": "1f6f8b",
    "hull-skin-nebula-swirl-coat": "9b4fd1",
    "hull-skin-ashen-steel-finish": "8a8f98",
    "hull-skin-polar-white-armor": "cfe6f2",
    "hull-skin-toxic-green-sheen": "5ad12e",
    "hull-skin-royal-gold-trim": "e0b52a",
    "hull-skin-carbon-fiber-weave": "3b4350",
    "hull-skin-ghost-chrome-plating": "9fd8d0",
    "hull-skin-magma-vein-hull": "e2501b",
    "hull-skin-aurora-prism-coat": "3fd6a4",
    "hull-skin-rustbelt-patina": "a0612f",
    "hull-skin-obsidian-glass-finish": "2d6a9f",
}
WEAPON: dict[str, str] = {
    "weapon-skin-plasma-cutter-red": "e03a3a",
    "weapon-skin-ion-blaster-blue": "3a7be0",
    "weapon-skin-railgun-gold-inlay": "e6b422",
    "weapon-skin-cryo-cannon-frost": "8fd8f0",
    "weapon-skin-laser-array-neon": "39ff88",
    "weapon-skin-pulse-rifle-camo": "6b8e3a",
    "weapon-skin-torpedo-bay-stripe": "d9622b",
    "weapon-skin-flak-turret-chrome": "b8c2cc",
    "weapon-skin-beam-emitter-violet": "9a5be0",
    "weapon-skin-mass-driver-black": "50545c",
    "weapon-skin-shock-lance-amber": "f0a020",
    "weapon-skin-nova-charge-skin": "ff6fb0",
    "weapon-skin-quantum-rifle-wrap": "4f5de0",
    "weapon-skin-photon-array-teal": "1fc7c0",
    "weapon-skin-arc-welder-orange": "ff7a1a",
}
TRAIL: dict[str, str] = {
    "engine-trail-comet-tail-blue": "4aa3ff",
    "engine-trail-solar-wind-trail": "ffc23a",
    "engine-trail-nebula-dust-wake": "b46bff",
    "engine-trail-ion-stream-violet": "7a5cff",
    "engine-trail-plasma-ribbon-trail": "ff4fa0",
    "engine-trail-starlight-sparkle": "f4f1c8",
    "engine-trail-void-streak-black": "6a5a8a",
    "engine-trail-fusion-flare-trail": "ff6a2a",
    "engine-trail-aurora-wake": "46e0a0",
    "engine-trail-meteor-shower-trail": "e08a4a",
    "engine-trail-cryo-vapor-trail": "a8e8ff",
    "engine-trail-quantum-ripple-wake": "3ad0e0",
    "engine-trail-solar-flare-burst": "ff9f1c",
    "engine-trail-warp-streak-gold": "f5d142",
    "engine-trail-photon-contrail": "e8f4ff",
}

# Gun-barrel layout in luminance values 0..255, one string per row of 32 cols
# is overkill; the weapon is drawn from rectangles below.
_GUN_RECTS: list[tuple[int, int, int, int, int]] = [
    # x0, y0, x1, y1, luminance (inclusive bounds)
    (13, 3, 18, 6, 200),   # muzzle
    (14, 3, 17, 4, 250),   # muzzle highlight
    (12, 7, 19, 20, 150),  # barrel
    (13, 7, 14, 20, 215),  # barrel light edge
    (18, 7, 19, 20, 90),   # barrel shadow edge
    (9, 21, 22, 27, 110),  # breech
    (10, 21, 21, 22, 180),  # breech light
    (9, 27, 22, 27, 60),   # breech base
    (15, 10, 16, 18, 230),  # charge channel
]


def _hex(value: str) -> tuple[int, int, int]:
    """Parse a 6-digit hex colour."""
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def _ramp(base: str) -> list[tuple[int, int, int]]:
    """Build a 256-step dark->mid->light ramp from one base colour."""
    r, g, b = _hex(base)
    dark = (r * 22 // 100, g * 22 // 100, b * 22 // 100)
    light = tuple(c + (255 - c) * 72 // 100 for c in (r, g, b))
    out: list[tuple[int, int, int]] = []
    for i in range(256):
        t = i / 255
        if t < 0.5:
            u = t / 0.5
            a, z = dark, (r, g, b)
        else:
            u = (t - 0.5) / 0.5
            a, z = (r, g, b), light
        out.append(tuple(round(a[k] + (z[k] - a[k]) * u) for k in range(3)))  # type: ignore[misc]
    return out


def _gradient_map(src: Image.Image, base: str) -> Image.Image:
    """Recolor a grayscale RGBA sprite; pure black outlines stay black."""
    ramp = _ramp(base)
    out = src.convert("RGBA").copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]  # type: ignore[index]
            if a and (r, g, b) != (0, 0, 0):
                px[x, y] = (*ramp[(r + g + b) // 3], a)  # type: ignore[index]
    return out


def _gun_sprite() -> Image.Image:
    """Draw the grayscale cannon base sprite (original work, CC0)."""
    im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    px = im.load()
    for x0, y0, x1, y1, lum in _GUN_RECTS:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px[x, y] = (lum, lum, lum, 255)  # type: ignore[index]
    return im


def _trail_sprite(base: str) -> Image.Image:
    """Draw a tapering exhaust plume (original work, CC0) in one colour."""
    ramp = _ramp(base)
    im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    px = im.load()
    for y in range(2, SIZE):
        t = (y - 2) / (SIZE - 3)  # 0 at the engine, 1 at the tail
        half = max(0, round(5 * (1 - t) ** 0.8))
        alpha = round(255 * (1 - t) ** 0.6)
        for x in range(SIZE // 2 - half - 1, SIZE // 2 + half + 1):
            d = abs(x - (SIZE / 2 - 0.5)) / (half + 1)
            lum = round(255 * (1 - 0.65 * d) * (1 - 0.35 * t))
            px[x, y] = (*ramp[lum], alpha)  # type: ignore[index]
    return im


def _write(img: Image.Image, kind: str, slug: str) -> None:
    """Save the native 32x32 sprite for the game and a scaled web preview."""
    game_dir = GAME_SKINS_DIR / kind
    game_dir.mkdir(parents=True, exist_ok=True)
    WEB_ITEMS_DIR.mkdir(parents=True, exist_ok=True)
    img.save(game_dir / f"{slug}.png")
    preview = img.resize((SIZE * PREVIEW_SCALE,) * 2, Image.NEAREST)
    preview.save(WEB_ITEMS_DIR / f"{slug}.png")
    log.info("wrote %s", slug)


def main(argv: list[str]) -> int:
    """Generate every hull, weapon and trail skin; return a process exit code."""
    if len(argv) != 2:
        log.error("usage: make_skin_art.py SOURCE_DIR")
        return 2
    source = Path(argv[1])
    ship_path = source / "player_ship.png"
    if not ship_path.is_file():
        log.error("missing source sprite %s", ship_path)
        return 1
    ship = Image.open(ship_path)
    gun = _gun_sprite()
    for slug, base in HULL.items():
        _write(_gradient_map(ship, base), "hull", slug)
    for slug, base in WEAPON.items():
        _write(_gradient_map(gun, base), "weapon", slug)
    for slug, base in TRAIL.items():
        _write(_trail_sprite(base), "trail", slug)
    log.info("done: %d sprites", len(HULL) + len(WEAPON) + len(TRAIL))
    return 0


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    sys.exit(main(sys.argv))
