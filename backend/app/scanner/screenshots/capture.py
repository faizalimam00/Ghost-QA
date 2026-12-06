from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import Page

from app.config import get_settings


def ensure_scan_screenshot_dir(scan_id: str) -> Path:
    settings = get_settings()
    base = Path(settings.SCREENSHOT_STORAGE_DIR) / str(scan_id)
    base.mkdir(parents=True, exist_ok=True)
    return base


def compute_dhash(image: Image.Image, hash_size: int = 8) -> str:
    resized = image.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = list(resized.get_flattened_data() if hasattr(resized, "get_flattened_data") else resized.getdata())
    bits = []
    for row in range(hash_size):
        offset = row * (hash_size + 1)
        for col in range(hash_size):
            bits.append("1" if pixels[offset + col] > pixels[offset + col + 1] else "0")
    return f"{int(''.join(bits), 2):016x}"


def capture_viewport_screenshot(
    page: Page,
    scan_id: str,
    page_index: int,
    device_name: str,
    full_page: bool = False,
) -> dict[str, Any]:
    out_dir = ensure_scan_screenshot_dir(scan_id)
    filename = f"p{page_index}_{device_name}.png"
    abs_path = out_dir / filename
    rel_path = f"{scan_id}/{filename}"

    page.screenshot(path=str(abs_path), full_page=full_page, animations="disabled")

    with Image.open(abs_path) as img:
        width, height = img.size
        dhash = compute_dhash(img)

    return {
        "file_path": rel_path,
        "abs_path": str(abs_path),
        "image_width": width,
        "image_height": height,
        "perceptual_hash": dhash,
        "full_page": full_page,
    }


def normalize_bounding_box(box: dict[str, float] | None, image_width: int, image_height: int) -> dict[str, float] | None:
    if not box or image_width <= 0 or image_height <= 0:
        return None
    x = max(0.0, float(box.get("x", 0.0)))
    y = max(0.0, float(box.get("y", 0.0)))
    w = max(1.0, float(box.get("width", 0.0)))
    h = max(1.0, float(box.get("height", 0.0)))
    return {
        "x": round(x, 1),
        "y": round(y, 1),
        "width": round(w, 1),
        "height": round(h, 1),
        "norm_x": round(min(1.0, x / image_width), 4),
        "norm_y": round(min(1.0, y / image_height), 4),
        "norm_w": round(min(1.0, w / image_width), 4),
        "norm_h": round(min(1.0, h / image_height), 4),
    }


def compute_screenshot_diff(
    baseline_rel_path: str,
    current_rel_path: str,
    ignored_regions: list[dict[str, float]] | None = None,
) -> dict[str, Any]:
    """Compare two screenshots while masking configurable ignored dynamic regions."""
    settings = get_settings()
    root = Path(settings.SCREENSHOT_STORAGE_DIR)
    base_file = root / baseline_rel_path
    curr_file = root / current_rel_path

    if not base_file.exists() or not curr_file.exists():
        return {"available": False, "diff_percent": 0.0, "changed": False}

    with Image.open(base_file).convert("RGB") as img_a, Image.open(curr_file).convert("RGB") as img_b:
        target_size = (min(img_a.width, img_b.width), min(img_a.height, img_b.height))
        a = img_a.crop((0, 0, target_size[0], target_size[1]))
        b = img_b.crop((0, 0, target_size[0], target_size[1]))

        if ignored_regions:
            draw_a = ImageDraw.Draw(a)
            draw_b = ImageDraw.Draw(b)
            for reg in ignored_regions:
                rx = int(reg.get("x", 0) * target_size[0])
                ry = int(reg.get("y", 0) * target_size[1])
                rw = int(reg.get("width", 0) * target_size[0])
                rh = int(reg.get("height", 0) * target_size[1])
                box = [rx, ry, rx + rw, ry + rh]
                draw_a.rectangle(box, fill=(0, 0, 0))
                draw_b.rectangle(box, fill=(0, 0, 0))

        diff = ImageChops.difference(a, b).convert("L")
        hist = diff.histogram()
        # Ignore tiny subpixel anti-aliasing noise (< 18 luminance delta)
        changed_pixels = sum(hist[18:])
        total_pixels = target_size[0] * target_size[1]
        pct = round((changed_pixels / max(1, total_pixels)) * 100.0, 2)
        return {
            "available": True,
            "diff_percent": pct,
            "changed": pct > 1.2,
            "width": target_size[0],
            "height": target_size[1],
            "pair_hash": hashlib.sha1(f"{baseline_rel_path}:{current_rel_path}".encode()).hexdigest()[:12],
        }
