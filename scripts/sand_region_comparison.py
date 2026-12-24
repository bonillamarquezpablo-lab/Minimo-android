"""Isolate sand-only image differences from water, foam and sky.

The classifier is deliberately conservative: pixels are included only when their
colour falls in a mineral-sand range in either matched frame. If too little area
matches, the caller receives an explicit unavailable status instead of a misleading
"arena changed" score.
"""
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat


def _range_mask(channel, lower, upper):
    lut = bytes(255 if lower <= value <= upper else 0 for value in range(256))
    return channel.point(lut)


def _sand_colour_mask(image):
    hsv = image.convert("HSV")
    hue, saturation, value = hsv.split()
    # PIL HSV hue is 0..255. This band covers warm beige/mineral sand while
    # excluding the usual blue sea and green vegetation. Saturation keeps white
    # foam out; value admits both wet/dark and dry/lit sand.
    hue_mask = _range_mask(hue, 6, 44)
    saturation_mask = _range_mask(saturation, 14, 210)
    value_mask = _range_mask(value, 28, 248)
    colour_mask = ImageChops.multiply(
        ImageChops.multiply(hue_mask, saturation_mask), value_mask
    )

    # These are land-to-sea close-ups. The top strip is excluded to avoid sky and
    # distant scenery being classified as sand under warm dusk/night lighting.
    roi = Image.new("L", image.size, 0)
    ImageDraw.Draw(roi).rectangle(
        (0, int(image.height * 0.16), image.width - 1, image.height - 1),
        fill=255,
    )
    return ImageChops.multiply(colour_mask, roi).filter(ImageFilter.MaxFilter(3))


def analyze_sand_region(before, after, minimum_coverage=0.003):
    """Return sand-only metrics plus masked difference/mask preview images."""
    before = before.convert("RGB")
    after = after.convert("RGB")
    if before.size != after.size:
        raise ValueError("Sand comparison requires identical before/after image sizes.")

    before_mask = _sand_colour_mask(before)
    after_mask = _sand_colour_mask(after)
    mask = ImageChops.lighter(before_mask, after_mask)
    total_pixels = before.width * before.height
    mask_pixels = mask.histogram()[255]
    coverage = mask_pixels / max(1, total_pixels)
    difference = ImageChops.difference(before, after)

    enough_sand = mask_pixels >= max(256, int(total_pixels * minimum_coverage))
    if enough_sand:
        gray_histogram = difference.convert("L").histogram(mask=mask)
        changed_pixels = sum(gray_histogram[4:])
        mean_rgb_delta = sum(ImageStat.Stat(difference, mask=mask).mean) / 3
        changed_ratio = changed_pixels / mask_pixels
        status = "measured"
    else:
        changed_pixels = None
        mean_rgb_delta = None
        changed_ratio = None
        status = "insufficient-sand-pixels"

    enhanced = ImageEnhance.Contrast(difference).enhance(3.0)
    masked_difference = Image.new("RGB", before.size, (8, 13, 22))
    masked_difference.paste(enhanced, mask=mask)

    mask_preview = Image.new("RGB", before.size, (8, 13, 22))
    mask_preview.paste((211, 177, 119), mask=mask)

    metrics = {
        "status": status,
        "method": "mineral-sand-colour-mask-union-before-after-v1",
        "maskPixelCount": mask_pixels,
        "maskCoveragePct": round(coverage * 100, 3),
        "changedPixels": changed_pixels,
        "changedPixelRatio": round(changed_ratio, 6) if changed_ratio is not None else None,
        "meanAbsoluteRgbDelta": round(mean_rgb_delta, 4) if mean_rgb_delta is not None else None,
        "pixelChangeThreshold": 4,
    }
    return {"metrics": metrics, "mask": mask, "difference": masked_difference, "maskPreview": mask_preview}
