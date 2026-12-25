"""Synthetic tests for the conservative sand-only comparison mask."""
from PIL import Image, ImageDraw

from sand_region_comparison import analyze_sand_region


def test_sand_changes_are_measured_without_water_changes():
    before = Image.new("RGB", (100, 100), (20, 80, 150))
    after = Image.new("RGB", (100, 100), (54, 105, 174))
    draw_before = ImageDraw.Draw(before)
    draw_after = ImageDraw.Draw(after)
    draw_before.rectangle((0, 50, 99, 99), fill=(164, 146, 123))
    draw_after.rectangle((0, 50, 99, 99), fill=(177, 155, 130))

    result = analyze_sand_region(before, after)
    metrics = result["metrics"]
    assert metrics["status"] == "measured"
    assert 49.0 <= metrics["maskCoveragePct"] <= 52.0
    assert metrics["changedPixelRatio"] == 1.0
    assert metrics["meanAbsoluteRgbDelta"] > 5.0
    assert result["difference"].size == before.size


def test_unchanged_sand_reports_zero_change():
    image = Image.new("RGB", (100, 100), (20, 80, 150))
    ImageDraw.Draw(image).rectangle((0, 50, 99, 99), fill=(164, 146, 123))
    metrics = analyze_sand_region(image, image)["metrics"]
    assert metrics["status"] == "measured"
    assert metrics["changedPixelRatio"] == 0.0
    assert metrics["meanAbsoluteRgbDelta"] == 0.0


def test_insufficient_sand_is_not_reported_as_zero_change():
    image = Image.new("RGB", (100, 100), (20, 80, 150))
    metrics = analyze_sand_region(image, image)["metrics"]
    assert metrics["status"] == "insufficient-sand-pixels"
    assert metrics["changedPixelRatio"] is None
