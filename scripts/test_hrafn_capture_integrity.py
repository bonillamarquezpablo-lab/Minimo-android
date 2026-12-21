#!/usr/bin/env python3
"""Exercise the current HRAFN A/B manifest gate, including scene readiness, reflections and frame-end evidence."""
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "scripts" / "create_hrafn_ab_report.py"
PHASES = [
    {"id": "dawn", "hour": 6},
    {"id": "noon", "hour": 12},
    {"id": "dusk", "hour": 18},
    {"id": "midnight", "hour": 0},
]


def write_png(path: Path, variant: int, blank: bool = False) -> dict:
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
        overlay = Image.new("RGB", (120, 80), (30 + variant * 20, 85, 110))
        image.paste(overlay, (260, 140))
    image.save(path, format="PNG", optimize=True)
    raw = path.read_bytes()
    return {
        "file": path.relative_to(path.parents[1]).as_posix(),
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "width": size[0],
        "height": size[1],
        "camera": {"x": 10, "y": 5, "z": 20, "targetX": 0, "targetY": 1, "targetZ": 0},
        "cameraVerified": True,
    }


def frame_barrier(method: str) -> dict:
    if method == "manual-static-scene-render":
        return {
            "ready": True,
            "method": method,
            "renderLoopStopped": True,
            "manualFrameRendered": True,
            "sceneReady": True,
            "frameEndSignalled": True,
            "waterReflectionDisabled": False,
            "waterReflectionWasEnabled": True,
            "waterReflectionMeshes": 1042,
        }
    if method == "webgl-canvas-async-blob":
        return {
            "ready": True,
            "method": method,
            "initialFrame": 100,
            "currentFrame": 101,
            "framesDelta": 1,
            "renderLoopKeptRunning": True,
        }
    return {
        "ready": True,
        "method": "paused-loop-babylon-render-target-msaa",
        "renderLoopStopped": True,
    }


def create_fixture(root: Path) -> dict:
    zone = {
        "id": "coast-test-zone",
        "label": "Zona costera de prueba",
        "islandIndex": 0,
        "phases": [],
    }
    before_captures, after_captures = [], []
    camera = {"x": 10, "y": 5, "z": 20, "targetX": 0, "targetY": 1, "targetZ": 0}

    for index, phase in enumerate(PHASES):
        before = write_png(root / "before" / (phase["id"] + ".png"), index)
        after = write_png(root / "after" / (phase["id"] + ".png"), index + 1)
        for record, side in ((before, "before"), (after, "after")):
            record.update({
                "hour": phase["hour"],
                "tide": "natural",
                "waterReadback": {"oceanTime": phase["hour"], "tide": {"mode": "natural"}},
                "camera": dict(camera),
                "frameBarrier": frame_barrier(
                    "manual-static-scene-render" if side == "before"
                    else "paused-loop-babylon-render-target-msaa"
                ),
                "method": "webgl-canvas-toBlob-png" if side == "before" else "babylon-render-target-msaa",
            })
        before_captures.append(before)
        after_captures.append(after)
        zone["phases"].append({
            "id": phase["id"],
            "hour": phase["hour"],
            "before": before,
            "after": after,
            "comparison": None,
        })

    manifest = {
        "schema": 3,
        "method": "capture-integrity-test-fixture",
        "captureSeed": 20261221,
        "renderer": "fixture",
        "phases": PHASES,
        "zones": [zone],
        "capturePlan": {
            "scope": "single-coast-zone",
            "sourceCoverageIslandCount": 13,
            "zones": 1,
            "framesPerBuild": 4,
            "expectedFramesPerBuild": 4,
            "selectedIslands": [1],
            "selectedProfiles": ["wet-dry-transition"],
        },
        "builds": {
            "before": {"build": "0.6.407", "captures": before_captures, "performance": {}},
            "after": {"build": "0.6.409", "captures": after_captures, "performance": {}},
        },
        "beforeUrl": "http://127.0.0.1:4176/",
        "afterUrl": "http://127.0.0.1:4175/",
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
        methods = validation.get("renderFrameBarrierMethods") or {}
        assert methods.get("manual-static-scene-render") == 4
        assert methods.get("paused-loop-babylon-render-target-msaa") == 4

        # A black frame must be rejected even when its SHA-256 is recomputed correctly.
        manifest = create_fixture(root)
        blank_record = manifest["zones"][0]["phases"][0]["after"]
        blank_path = root / blank_record["file"]
        Image.new("RGB", (640, 360), (0, 0, 0)).save(blank_path, format="PNG")
        raw = blank_path.read_bytes()
        blank_record["bytes"] = len(raw)
        blank_record["sha256"] = hashlib.sha256(raw).hexdigest()
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        blank_result = run_report(root)
        assert blank_result.returncode != 0, "A blank frame must be rejected."
        assert "visually blank or nearly uniform" in blank_result.stdout

        # A manual canvas capture must close the Babylon frame before PNG readback.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["before"]["frameBarrier"]["frameEndSignalled"] = False
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        frame_end_result = run_report(root)
        assert frame_end_result.returncode != 0, "A manual frame without endFrame must be rejected."
        assert "did not close the Babylon frame" in frame_end_result.stdout

        # Scene and render-target textures must be ready before a manual frame is accepted.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["before"]["frameBarrier"]["sceneReady"] = False
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        scene_ready_result = run_report(root)
        assert scene_ready_result.returncode != 0, "A manual frame before scene readiness must fail."
        assert "started before the Babylon scene and render targets were ready" in scene_ready_result.stdout

        # The manual frame must keep an active water reflection list.
        manifest = create_fixture(root)
        barrier = manifest["zones"][0]["phases"][0]["before"]["frameBarrier"]
        barrier["waterReflectionWasEnabled"] = False
        barrier["waterReflectionMeshes"] = 0
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        reflection_ready_result = run_report(root)
        assert reflection_ready_result.returncode != 0, "A manual frame without a live water reflection target must fail."
        assert "did not prove that water reflections were active" in reflection_ready_result.stdout

        # A camera mismatch must fail even when both source images are valid.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["after"]["camera"]["x"] = 12
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        camera_result = run_report(root)
        assert camera_result.returncode != 0, "A camera-mismatched A/B pair must fail."
        assert "Camera mismatch on x" in camera_result.stdout

        # A capture without a ready Babylon frame must never become accepted evidence.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["before"]["frameBarrier"]["ready"] = False
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        barrier_result = run_report(root)
        assert barrier_result.returncode != 0, "A capture without a Babylon frame barrier must fail."
        assert "Babylon render-frame barrier missing or not ready" in barrier_result.stdout

        # Render-target stills must prove that their temporary render loop was stopped.
        manifest = create_fixture(root)
        render_target_record = manifest["zones"][0]["phases"][0]["after"]
        render_target_record["frameBarrier"]["renderLoopStopped"] = False
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        render_loop_result = run_report(root)
        assert render_loop_result.returncode != 0, "A render-target still without a stopped-loop record must fail."
        assert "did not record its paused render loop" in render_loop_result.stdout

        # Full-quality capture must not disable water reflections.
        manifest = create_fixture(root)
        manual_record = manifest["zones"][0]["phases"][0]["before"]
        manual_record["frameBarrier"]["waterReflectionDisabled"] = True
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        reflection_result = run_report(root)
        assert reflection_result.returncode != 0, "A static frame that drops water reflections must fail."
        assert "unexpectedly disabled water reflections" in reflection_result.stdout

        # Hash corruption must also be rejected.
        manifest = create_fixture(root)
        manifest["zones"][0]["phases"][0]["after"]["sha256"] = "0" * 64
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        hash_result = run_report(root)
        assert hash_result.returncode != 0, "A hash-mismatched screenshot must fail."
        assert "Capture SHA-256 mismatch" in hash_result.stdout

    print("HRAFN capture integrity: PNG, SHA-256, blank-frame, camera-sync and Babylon frame-barrier tests PASS")


if __name__ == "__main__":
    main()
