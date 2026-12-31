"""Album covers from inside the audio files, and the colour that stands for each.

Covers are stored once per audio file, in two sizes. The way the colour is chosen is
adapted from apple-music-rust (MIT), see THIRD_PARTY.md.
"""

import colorsys
import io
import logging
from pathlib import Path
from typing import Literal

import numpy as np
from sqlalchemy.orm import Session
from tinytag import TinyTag

from app.config import settings
from app.database.models import Track

try:
    from PIL import Image
except ImportError:  # An update may arrive before its new dependencies
    Image = None

logger = logging.getLogger(__name__)

CoverSize = Literal["small", "large"]
SIZES: dict[str, int] = {"small": 144, "large": 720}
JPEG_QUALITY = 86
HUE_BINS = 24
# Greyer or darker pixels say nothing about the colour of a cover
LEAST_VIVID = 0.12
# How much of a cover has to be colourful, or its average is used
LEAST_WEIGHT = 0.003


def _cover_file(source_key: str, size: str) -> Path:
    return settings.cover_path_resolved / f"{Path(source_key).stem}-{size}.jpg"


def main_color(image: "Image.Image") -> str:
    """The most vivid colour that takes up a good part of a picture, as #rrggbb."""
    pixels = np.asarray(image.convert("RGB").resize((32, 32))).reshape(-1, 3).tolist()
    weight = [0.0] * HUE_BINS
    total = [[0.0, 0.0, 0.0] for _ in range(HUE_BINS)]
    for pixel in pixels:
        r, g, b = (channel / 255 for channel in pixel)
        hue, saturation, value = colorsys.rgb_to_hsv(r, g, b)
        if saturation < LEAST_VIVID or value < LEAST_VIVID:
            continue
        index = min(HUE_BINS - 1, int(hue * HUE_BINS))
        vivid = saturation * saturation * value
        weight[index] += vivid
        for i, channel in enumerate((r, g, b)):
            total[index][i] += channel * vivid
    best = max(range(HUE_BINS), key=weight.__getitem__)
    if weight[best] > LEAST_WEIGHT * len(pixels):
        color = [channel / weight[best] for channel in total[best]]
    else:
        color = [sum(pixel[i] for pixel in pixels) / len(pixels) / 255 for i in range(3)]
    return "#" + "".join(f"{round(channel * 255):02x}" for channel in color)


def store_cover(audio_path: Path, source_key: str) -> str | None:
    """Save the cover of an audio file under the name of its contents.

    Returns:
        Its main colour, an empty string if the file has no usable cover, or None if
        covers can't be handled because Pillow is not installed.
    """
    if Image is None:
        return None
    try:
        art = TinyTag.get(str(audio_path), image=True).images.any
        if not art:
            return ""
        with Image.open(io.BytesIO(art.data)) as opened:
            picture = opened.convert("RGB")
    except Exception as exc:  # Damaged pictures come in every shape
        logger.warning("No usable cover in %s: %s", audio_path.name, exc)
        return ""
    settings.cover_path_resolved.mkdir(parents=True, exist_ok=True)
    side = min(picture.size)
    left, top = (picture.width - side) // 2, (picture.height - side) // 2
    square = picture.crop((left, top, left + side, top + side))
    for size, pixels in SIZES.items():
        resized = square.resize((min(side, pixels),) * 2, Image.Resampling.LANCZOS)
        target = _cover_file(source_key, size)
        partial = target.with_suffix(".tmp")
        resized.save(partial, "JPEG", quality=JPEG_QUALITY, optimize=True)
        partial.replace(target)
    return main_color(square)


def get_cover(audio_path: Path, source_key: str, size: CoverSize) -> Path | None:
    """The stored cover of an audio file, saved again if it went missing."""
    file = _cover_file(source_key, size)
    if not file.is_file() and audio_path.is_file():
        store_cover(audio_path, source_key)
    return file if file.is_file() else None


def delete_covers(source_key: str) -> None:
    """Remove the stored covers of a deleted song."""
    for size in SIZES:
        _cover_file(source_key, size).unlink(missing_ok=True)


def find_missing_covers(db: Session, stopped=lambda: False) -> None:
    """Look for the covers of songs imported before covers were shown."""
    if Image is None:
        logger.warning("Covers need Pillow. Run: pip install -r requirements.txt")
        return
    for (track_id,) in db.query(Track.id).filter(Track.cover_color.is_(None)).order_by(Track.id).all():
        if stopped():
            return
        track = db.get(Track, track_id)
        if track and track.audio_path.is_file():
            track.cover_color = store_cover(track.audio_path, track.source_key)
            db.commit()
