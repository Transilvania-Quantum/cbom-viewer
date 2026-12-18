"""Make the viewer's favicons from the visual system's mark.

    python scripts/favicon.py

Needs Pillow. Writes src/assets/favicon-32.png and favicon-64.png: the white
mark (tq-mark-white.png, the file the Logos guidance gives for the shell) on a
`shell` navy tile, so the icon reads on light and dark tab strips alike. The
mark is not recoloured. Run it again only if the mark or the shell colour change.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
MARK = ROOT / "docs" / "TQ PQC Tool visuals" / "assets" / "Logos" / "tq-mark-white.png"
OUT = ROOT / "src" / "assets"

SHELL = (0x0E, 0x1B, 0x2E, 255)  # --shell, Paper theme (tokens.css)
WORK = 1024                       # draw large, then downsample once
RADIUS = 0.125                    # radius-sm (4px) on a 32px tile
INSET = 0.16                      # space around the mark, as a share of the tile


def tile() -> Image.Image:
    img = Image.new("RGBA", (WORK, WORK), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, WORK - 1, WORK - 1), radius=round(WORK * RADIUS), fill=SHELL)
    mark = Image.open(MARK).convert("RGBA")
    box = round(WORK * (1 - 2 * INSET))
    scale = box / max(mark.size)
    mark = mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS)
    img.alpha_composite(mark, ((WORK - mark.width) // 2, (WORK - mark.height) // 2))
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    big = tile()
    for size in (32, 64):
        path = OUT / f"favicon-{size}.png"
        big.resize((size, size), Image.LANCZOS).save(path, optimize=True)
        print(path.relative_to(ROOT), path.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
