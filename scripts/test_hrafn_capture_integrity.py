#!/usr/bin/env python3
"""Exercise HRAFN A/B integrity, including the 24-view Island 1 same-runtime-camera replay path."""
import hashlib
import json
import math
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


def write_png(path: Path, variant: int, blank: bool = False, size=(640, 360)) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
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


def camera_fingerprint(camera_or_readback: dict) -> str:
    if isinstance(camera_or_readback.get("camera"), dict):
        camera = camera_or_readback["camera"]
        target = camera_or_readback.get("target") or {}
        raw = {"x": camera.get("x"), "y": camera.get("y"), "z": camera.get("z"),
               "targetX": target.get("x"), "targetY": target.get("y"), "targetZ": target.get("z")}
    else:
        raw = camera_or_readback
    values = []
    for key in ("x", "y", "z", "targetX", "targetY", "targetZ"):
        value = round(float(raw[key]), 4)
        values.append(int(value) if value.is_integer() else value)
    return hashlib.sha256(json.dumps(values, separators=(",", ":")).encode()).hexdigest()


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


def coastal_state_prepared() -> dict:
    """Complete deterministic coastal readiness evidence for accepted after-image fixtures."""
    return {
        "ready": True,
        "state": {"complete": True, "readyCells": 100, "totalCells": 100, "textureUploads": 1},
        "wetDry": {"contrastVerified": True, "wetSamples": 12, "drySamples": 36, "wetPeak": 0.72, "dryMinimum": 0.0},
        "foam": {"ready": True, "activeSegments": 48, "validSegments": 48},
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
            if side == "after":
                record["coastalStatePrepared"] = coastal_state_prepared()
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
            # Product VERSION labels may match even when the exact game source commits differ.
            "before": {"build": "0.6.409", "revision": "a" * 40, "buildIdentity": "0.6.409@aaaaaaaaaaaa", "captures": before_captures, "performance": {}},
            "after": {"build": "0.6.409", "revision": "b" * 40, "buildIdentity": "0.6.409@bbbbbbbbbbbb", "captures": after_captures, "performance": {}},
        },
        "beforeUrl": "http://127.0.0.1:4176/",
        "afterUrl": "http://127.0.0.1:4175/",
    }
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def create_closeup_fixture(root: Path) -> dict:
    root.mkdir(parents=True, exist_ok=True)
    zones = []
    before_captures, after_captures = [], []
    phases = list(PHASES)
    phase_profiles = [
        ("surf-foam", 58.0, 1.15, 0.08),
        ("wet-dry-transition", 56.6, 0.95, 0.08),
    ]
    for profile, target_radius, camera_y, target_y in phase_profiles:
        for view_index, angle_degrees in enumerate((23, 45, 67), start=1):
            angle = math.radians(angle_degrees)
            camera_radius = 54.0
            radial_x, radial_z = math.sin(angle), math.cos(angle)
            camera = {
                "x": camera_radius * radial_x, "y": camera_y, "z": camera_radius * radial_z,
                "targetX": target_radius * radial_x, "targetY": target_y, "targetZ": target_radius * radial_z,
            }
            distance = math.sqrt(sum((camera[a] - camera[b]) ** 2 for a, b in (("x", "targetX"), ("y", "targetY"), ("z", "targetZ"))))
            zone_id = f"coast-island-01-{profile}-view-{view_index:02d}"
            zone = {
                "id": zone_id, "label": zone_id, "islandIndex": 0, "capturePurpose": profile,
                "cameraAngleDegrees": angle_degrees,
                "cameraGeometry": {
                    "direction": "land-to-sea", "shoreRadiusMeters": 55.2,
                    "cameraRadialDistanceMeters": camera_radius, "targetRadialDistanceMeters": target_radius,
                    "cameraDistanceMeters": distance,
                },
                "phases": [],
            }
            for index, phase in enumerate(phases):
                before_path = root / "before" / zone_id / (phase["id"] + ".png")
                after_path = root / "after" / zone_id / (phase["id"] + ".png")
                before = write_png(before_path, index, size=(1704, 960))
                after = write_png(after_path, index + 1, size=(1704, 960))
                before["file"] = before_path.relative_to(root).as_posix()
                after["file"] = after_path.relative_to(root).as_posix()
                camera_readback = {
                    "source": "game-owned-capture-camera",
                    "camera": {"x": camera["x"], "y": camera["y"], "z": camera["z"]},
                    "target": {"x": camera["targetX"], "y": camera["targetY"], "z": camera["targetZ"]},
                    "cameraMode": "free", "captureLocked": True,
                    "activeCameraMatchesCapture": True,
                }
                planned_fingerprint = camera_fingerprint(camera)
                live_fingerprint = camera_fingerprint(camera_readback)
                zone["camera"] = dict(camera)
                zone["cameraFingerprint"] = planned_fingerprint
                for record, side in ((before, "before"), (after, "after")):
                    record.update({
                        "hour": phase["hour"], "tide": "natural",
                        "waterReadback": {"oceanTime": phase["hour"], "tide": {"mode": "natural"}},
                        "camera": dict(camera), "cameraVerified": True,
                        "cameraReadback": camera_readback,
                        "cameraFingerprint": live_fingerprint,
                        "plannedCameraFingerprint": planned_fingerprint,
                        "cameraControlMode": "free",
                        "frameBarrier": frame_barrier("manual-static-scene-render" if side == "before" else "paused-loop-babylon-render-target-msaa"),
                        "method": "webgl-canvas-toBlob-png" if side == "before" else "babylon-render-target-msaa",
                        "cameraProfile": profile, "cameraAngleDegrees": angle_degrees,
                    })
                    if side == "after":
                        record["coastalStatePrepared"] = coastal_state_prepared()
                before_captures.append(before)
                after_captures.append(after)
                zone["phases"].append({
                    "id": phase["id"], "hour": phase["hour"], "before": before, "after": after, "comparison": None,
                })
            zones.append(zone)
    manifest = {
        "schema": 3, "method": "same-runtime-camera-replay-closeup-regression-fixture",
        "captureSeed": 20261221, "renderer": "fixture", "phases": phases, "zones": zones,
        "capturePlan": {
            "scope": "island-coast-closeup-24", "sourceCoverageIslandCount": 13,
            "zones": 6, "framesPerBuild": 24, "expectedFramesPerBuild": 24,
            "selectedIslandIndex": 0, "selectedIslands": [1],
            "selectedProfiles": ["surf-foam", "wet-dry-transition"], "selectedPhase": "all",
            "cameraMatching": "same-runtime-camera-replay",
        },
        "builds": {
            # This close-up fixture models the user's installed release-to-candidate comparison.
            "before": {"build": "0.6.404", "revision": "a" * 40, "buildIdentity": "0.6.404@aaaaaaaaaaaa", "captures": before_captures, "performance": {}},
            "after": {"build": "0.6.409", "revision": "b" * 40, "buildIdentity": "0.6.409@bbbbbbbbbbbb", "captures": after_captures, "performance": {}},
        },
        "beforeUrl": "http://127.0.0.1:4176/", "afterUrl": "http://127.0.0.1:4175/",
    }
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest

def create_ground_relative_closeup_fixture(root: Path) -> dict:
    """Emit the R10 camera contract: two elevations, one shared ground-relative view."""
    manifest = create_closeup_fixture(root)
    manifest["capturePlan"]["cameraMatching"] = "ground-relative-translation-preserving-view-direction"
    vertical_offset = 0.7115
    candidate_ground = 0.1291
    baseline_ground = candidate_ground + vertical_offset
    for zone in manifest["zones"]:
        candidate = dict(zone["camera"])
        candidate.update({"y": candidate_ground + .55, "targetY": candidate_ground})
        baseline = {**candidate, "y": candidate["y"] + vertical_offset,
                    "targetY": candidate["targetY"] + vertical_offset}
        zone.update({
            "camera": candidate, "cameraFingerprint": camera_fingerprint(candidate),
            "baselineCamera": baseline, "baselineCameraFingerprint": camera_fingerprint(baseline),
            "cameraMatching": manifest["capturePlan"]["cameraMatching"],
            "cameraGroundY": candidate_ground, "baselineCameraGroundY": baseline_ground,
            "baselineCameraSurfaceClearanceMeters": .55,
            "baselineCameraVerticalOffsetMeters": vertical_offset,
        })
        distance = math.sqrt(sum((candidate[a] - candidate[b]) ** 2 for a, b in
            (("x", "targetX"), ("y", "targetY"), ("z", "targetZ"))))
        zone["cameraGeometry"]["cameraDistanceMeters"] = distance
        for row in zone["phases"]:
            for side, record, camera, ground in (
                ("before", row["before"], baseline, baseline_ground),
                ("after", row["after"], candidate, candidate_ground),
            ):
                readback = {
                    "source": "game-owned-capture-camera",
                    "camera": {"x": camera["x"], "y": camera["y"], "z": camera["z"]},
                    "target": {"x": camera["targetX"], "y": camera["targetY"], "z": camera["targetZ"]},
                    "cameraMode": "free", "captureLocked": True,
                    "activeCameraMatchesCapture": True,
                }
                record.update({
                    "camera": dict(camera), "cameraReadback": readback,
                    "cameraFingerprint": camera_fingerprint(readback),
                    "plannedCameraFingerprint": camera_fingerprint(camera),
                    "cameraGroundY": ground, "cameraSurfaceClearanceMeters": .55,
                    "cameraMatching": manifest["capturePlan"]["cameraMatching"],
                })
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
        assert validation.get("coastalStatePreparedImages") == 4
        assert validation.get("wetDryContrastVerifiedImages") == 4
        assert validation.get("coastalFoamReadyImages") == 4
        methods = validation.get("renderFrameBarrierMethods") or {}
        assert methods.get("manual-static-scene-render") == 4
        assert methods.get("paused-loop-babylon-render-target-msaa") == 4
        assert saved["builds"]["before"]["build"] == saved["builds"]["after"]["build"]
        assert saved["builds"]["before"]["revision"] != saved["builds"]["after"]["revision"]

        # A/B must still reject two builds when both point to the exact same source commit.
        manifest = create_fixture(root)
        manifest["builds"]["after"]["revision"] = manifest["builds"]["before"]["revision"]
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        same_commit_result = run_report(root)
        assert same_commit_result.returncode != 0, "An identical source commit must be rejected."
        assert "two distinct source commits" in same_commit_result.stdout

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

        # Reproduce the six-zone Island 1 close-up manifest emitted by same-runtime camera replay.
        closeup_root = Path(directory) / "closeup"
        closeup_manifest = create_closeup_fixture(closeup_root)
        closeup_result = run_report(closeup_root)
        if closeup_result.returncode != 0:
            raise AssertionError("A valid 24-view Island 1 close-up bundle was rejected:\\n" + closeup_result.stdout)
        closeup_saved = json.loads((closeup_root / "manifest.json").read_text(encoding="utf-8"))
        assert closeup_saved["builds"]["before"]["build"] == "0.6.404"
        assert closeup_saved["builds"]["after"]["build"] == "0.6.409"
        closeup_validation = closeup_saved.get("captureValidation") or {}
        assert closeup_validation.get("status") == "passed"
        assert closeup_validation.get("verifiedPairs") == 24
        assert closeup_validation.get("verifiedImages") == 48
        assert closeup_validation.get("sha256VerifiedImages") == 48
        assert closeup_validation.get("renderFrameBarriersVerified") == 48

        # The live Babylon camera readback and planned preset must have matching SHA-256 identities.
        closeup_manifest = create_closeup_fixture(closeup_root)
        closeup_manifest["zones"][0]["phases"][0]["before"]["cameraFingerprint"] = "0" * 64
        (closeup_root / "manifest.json").write_text(json.dumps(closeup_manifest, indent=2), encoding="utf-8")
        fingerprint_result = run_report(closeup_root)
        assert fingerprint_result.returncode != 0, "A mismatched live camera fingerprint must be rejected."
        assert "SHA-256 fingerprint of its live Babylon camera readback" in fingerprint_result.stdout

        # All six Island 1 camera presets must be distinct, not six labels over a reused camera.
        closeup_manifest = create_closeup_fixture(closeup_root)
        closeup_manifest["zones"][1]["cameraFingerprint"] = closeup_manifest["zones"][0]["cameraFingerprint"]
        (closeup_root / "manifest.json").write_text(json.dumps(closeup_manifest, indent=2), encoding="utf-8")
        duplicate_camera_result = run_report(closeup_root)
        assert duplicate_camera_result.returncode != 0, "A duplicated close-up camera preset must be rejected."
        assert "six distinct, independently fingerprinted camera presets" in duplicate_camera_result.stdout

        # Reject the old failure mode: a camera-follow render must not pass as close-up evidence.
        bad_camera_manifest = create_closeup_fixture(closeup_root)
        bad_camera_manifest["zones"][0]["phases"][0]["after"]["cameraControlMode"] = "follow"
        (closeup_root / "manifest.json").write_text(json.dumps(bad_camera_manifest, indent=2), encoding="utf-8")
        bad_camera_result = run_report(closeup_root)
        assert bad_camera_result.returncode != 0, "A close-up image captured while follow mode is active must be rejected."
        assert "not locked in free mode" in bad_camera_result.stdout

        # Change only the requested DESPUÉS camera. Its live Babylon readback must expose the drift.
        # This specifically exercises the first, game-render-camera guard rather than a later pair check.
        closeup_manifest = create_closeup_fixture(closeup_root)
        closeup_manifest["zones"][0]["phases"][0]["after"]["camera"]["x"] += 1
        (closeup_root / "manifest.json").write_text(json.dumps(closeup_manifest, indent=2), encoding="utf-8")
        closeup_camera_result = run_report(closeup_root)
        assert closeup_camera_result.returncode != 0, "A close-up pair with a different replayed camera must fail."
        assert "The Babylon render camera moved more than one centimetre from its requested position" in closeup_camera_result.stdout

        # R10 accepts separate world-space Y positions only when both cameras are 55 cm above their own beaches
        # and the live + planned camera frames match after subtracting each build's measured ground elevation.
        relative_root = Path(directory) / "ground-relative-closeup"
        relative_manifest = create_ground_relative_closeup_fixture(relative_root)
        relative_result = run_report(relative_root)
        if relative_result.returncode != 0:
            raise AssertionError("A valid ground-relative close-up bundle was rejected:\\n" + relative_result.stdout)
        relative_saved = json.loads((relative_root / "manifest.json").read_text(encoding="utf-8"))
        relative_validation = relative_saved.get("captureValidation") or {}
        assert relative_validation.get("status") == "passed"
        assert relative_validation.get("verifiedPairs") == 24
        first_relative_pair = relative_saved["zones"][0]["phases"][0]
        before_camera = first_relative_pair["before"]["camera"]
        after_camera = first_relative_pair["after"]["camera"]
        ground_offset = first_relative_pair["before"]["cameraGroundY"] - first_relative_pair["after"]["cameraGroundY"]
        assert abs((before_camera["y"] - after_camera["y"]) - ground_offset) <= .001
        assert abs((before_camera["targetY"] - after_camera["targetY"]) - ground_offset) <= .001
        assert abs(before_camera["y"] - first_relative_pair["before"]["cameraGroundY"] - .55) <= .01
        assert abs(after_camera["y"] - first_relative_pair["after"]["cameraGroundY"] - .55) <= .01

        # The new mode must reject a baseline camera which is not 55 cm above its own measured sand.
        relative_manifest = create_ground_relative_closeup_fixture(relative_root)
        relative_record = relative_manifest["zones"][0]["phases"][0]["before"]
        relative_record["camera"]["y"] += .10
        relative_record["cameraReadback"]["camera"]["y"] += .10
        relative_record["cameraFingerprint"] = camera_fingerprint(relative_record["cameraReadback"])
        relative_record["plannedCameraFingerprint"] = camera_fingerprint(relative_record["camera"])
        relative_manifest["zones"][0]["baselineCameraFingerprint"] = relative_record["plannedCameraFingerprint"]
        (relative_root / "manifest.json").write_text(json.dumps(relative_manifest, indent=2), encoding="utf-8")
        bad_clearance_result = run_report(relative_root)
        assert bad_clearance_result.returncode != 0, "A baseline camera with a wrong ground clearance must be rejected."
        assert "55 cm above that build's own rendered beach surface" in bad_clearance_result.stdout

                # Close-up output must not require row.referenceCamera when the camera exists on both image records.

    print("HRAFN capture integrity: PNG, SHA-256, blank-frame, camera-sync, close-up camera replay and Babylon frame-barrier tests PASS")


if __name__ == "__main__":
    main()
