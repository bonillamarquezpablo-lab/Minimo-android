#!/usr/bin/env python3
"""Exercise the A/B image validator with valid, blank and camera-mismatched fixtures."""
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "scripts" / "create_hrafn_ab_report.py"
PHASES = [
    {"id": "dawn", "hour": 6},
    {"id": "noon", "hour": 12},
    {"id": "dusk", "hour": 18},
    {"id": "midnight", "hour": 0},
]


def make_scene(path: Path, variant: int, blank: bool = False) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
    size = (640, 360)
    if blank:
        image = Image.new("RGB", size, (0, 0, 0))
    else:
        gray = Image.linear_gradient("L").resize(size)
        red = Image.eval(gray, lambda value: (value + variant * 17) % 256)
        green = Image.eval(gray, lambda value: (255 - value + variant * 23) % 256)
        blue = Image.eval(gray, lambda value: (value // 2 + variant * 31) % 256)
        image = Image.merge("RGB", (red, green, blue))
        # A visible textured block ensures the source is not an empty gradient.
        overlay = Image.new("RGB", (120, 80), (30 + variant * 20, 85, 110))
        image.paste(overlay, (260, 140))
    image.save(path, format="PNG", optimize=True)
    data = path.read_bytes()
    return {
        "file": path.relative_to(path.parents[1]).as_posix(),
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "png": {"width": size[0], "height": size[1]},
        "method": "game-canvas-readback",
        "camera": {"x": 10, "y": 5, "z": 20, "targetX": 0, "targetY": 1, "targetZ": 0},
        "cameraReadback": {
            "camera": {"x": 10, "y": 5, "z": 20},
            "target": {"x": 0, "y": 1, "z": 0},
        },
        "cameraVerified": True,
        "frameBarrier": {"method": "render-loop-frame-counter", "before": 100, "after": 101, "delta": 1},
        "canvas": {"width": 640, "height": 360, "renderWidth": 640, "renderHeight": 360},
        "clock": {"timeOfDay": 6},
    }


def create_fixture(root: Path) -> dict:
    zones = [{
        "id": "isla-01",
        "label": "Isla 01 — Playa Sur",
        "islandIndex": 0,
        "phases": [],
    }]
    before_captures, after_captures = [], []
    for index, phase in enumerate(PHASES):
        before = make_scene(root / "before" / ("isla-01-" + phase["id"] + ".png"), index)
        after = make_scene(root / "after" / ("isla-01-" + phase["id"] + ".png"), index + 1)
        before["clock"] = {"timeOfDay": phase["hour"]}
        after["clock"] = {"timeOfDay": phase["hour"]}
        before_captures.append(before)
        after_captures.append(after)
        zones[0]["phases"].append({
            "id": phase["id"],
            "hour": phase["hour"],
            "before": before,
            "after": after,
            "comparison": None,
        })
    manifest = {
        "schema": 2,
        "method": "capture-integrity-test-fixture",
        "captureSeed": 20261217,
        "renderer": "fixture",
        "phases": PHASES,
        "zones": zones,
        "builds": {
            "before": {"build": "0.6.407", "captures": before_captures, "performance": {}},
            "after": {"build": "0.6.408", "captures": after_captures, "performance": {}},
        },
    }
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def run_report(root: Path) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(REPORT), str(root)],
        cwd=ROOT,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="elsn-capture-integrity-") as directory:
        root = Path(directory)
        manifest = create_fixture(root)
        valid = run_report(root)
        if valid.returncode != 0:
            raise AssertionError("A valid A/B capture fixture was rejected:\n" + valid.stdout)
        saved = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        validation = saved.get("captureValidation") or {}
        assert validation.get("status") == "passed"
        assert validation.get("verifiedPairs") == 4
        assert validation.get("verifiedImages") == 8
        assert validation.get("sha256VerifiedImages") == 8
        assert validation.get("renderFrameBarriersVerified") == 8

        # A black frame with a freshly recomputed hash must still be rejected.
        after_record = manifest["zones"][0]["phases"][0]["after"]
        image_path = root / after_record["file"]
        blank = Image.new("RGB", (640, 360), (0, 0, 0))
        blank.save(image_path, format="PNG")
        after_bytes = image_path.read_bytes()
        after_record["sha256"] = hashlib.sha256(after_bytes).hexdigest()
        after_record["bytes"] = len(after_bytes)
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        blank_result = run_report(root)
        assert blank_result.returncode != 0, "A blank frame must be rejected."
        assert "blank, frozen or uniformly rendered" in blank_result.stdout

        # A pair whose two screenshots were taken from different cameras must fail.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["after"]["cameraReadback"]["camera"]["x"] = 12
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        camera_result = run_report(root)
        assert camera_result.returncode != 0, "A camera-mismatched A/B pair must be rejected."
        assert "A/B camera mismatch exceeds 20 cm" in camera_result.stdout

        # A capture with no new render-loop frame must also fail.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["before"]["frameBarrier"]["after"] = 100
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        barrier_result = run_report(root)
        assert barrier_result.returncode != 0, "A capture without a new rendered frame must be rejected."
        assert "No newly presented Babylon render frame was verified" in barrier_result.stdout

    print("HRAFN capture integrity: valid image, SHA-256, frame barrier, blank-frame rejection and camera synchronization PASS")


if __name__ == "__main__":
    main()
