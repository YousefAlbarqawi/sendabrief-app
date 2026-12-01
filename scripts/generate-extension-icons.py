#!/usr/bin/env python3
"""Regenerate the Chrome extension icon set from public/logo.png.

The mark is never recoloured — it stays the original black-on-white logo the
web app ships. For the toolbar (which sits on light *and* dark browser chrome)
the mark is placed on a white rounded tile so it reads either way; extension
pages use the bare mark on their own white background, exactly like the app
sidebar does.

Usage:  python3 scripts/generate-extension-icons.py   (run from the repo root)
Requires Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public" / "logo.png"
OUT_DIR = ROOT / "extension" / "icons"

WHITE = (255, 255, 255, 255)
SIZES = (16, 32, 48, 128)
SUPERSAMPLE = 8


def build_tile(mark: Image.Image, size: int, inset: float) -> Image.Image:
    canvas_size = size * SUPERSAMPLE
    tile = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))

    mask = Image.new("L", (canvas_size, canvas_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, canvas_size - 1, canvas_size - 1],
        radius=int(canvas_size * 0.22),
        fill=255,
    )
    tile.paste(Image.new("RGBA", (canvas_size, canvas_size), WHITE), (0, 0), mask)

    box = canvas_size * (1 - inset * 2)
    scale = min(box / mark.width, box / mark.height)
    scaled = mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS)
    tile.paste(scaled, ((canvas_size - scaled.width) // 2, (canvas_size - scaled.height) // 2), scaled)

    return tile.resize((size, size), Image.LANCZOS)


def main() -> None:
    logo = Image.open(SOURCE).convert("RGBA")
    mark = logo.crop(logo.getbbox())  # trim transparent padding

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Bare mark, original colours, for extension pages and the on-page pill.
    scale = 128 / max(mark.size)
    mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS).save(
        OUT_DIR / "mark.png"
    )
    print("wrote icons/mark.png")

    for size in SIZES:
        # 16px needs extra breathing room or the mark's strokes merge together.
        inset = 0.20 if size == 16 else 0.16
        path = OUT_DIR / f"icon{size}.png"
        build_tile(mark, size, inset).save(path)
        print(f"wrote {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
