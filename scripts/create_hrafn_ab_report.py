#!/usr/bin/env python3
import hashlib
import math
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageStat

from sand_region_comparison import analyze_sand_region


# The foam view spans the outer wash band; the wet/dry view stays tight on the sand boundary.
# Vertical offsets are checked separately against the live Babylon heightfield below.
CLOSEUP_CAMERA_LIMITS = {
    "surf-foam": {
        "camera_distance": (3.9, 4.2),
        "horizontal_distance": (3.8, 4.2),
        "look_down_angle": (8.0, 14.0),
    },
    "wet-dry-transition": {
        "camera_distance": (1.1, 1.3),
        "horizontal_distance": (1.0, 1.2),
        "look_down_angle": (25.0, 42.0),
    },
}
CLOSEUP_CAMERA_HEIGHTS = {"surf-foam": 0.85, "wet-dry-transition": 0.70}
CLOSEUP_TARGET_CLEARANCE = 0.08
CLOSEUP_SHORE_OFFSETS = {
    "surf-foam": {"camera": -1.2, "target": 2.8},
    "wet-dry-transition": {"camera": -0.55, "target": 0.50},
}


def validate_closeup_camera_geometry(profile, camera_distance, horizontal_distance, look_down_angle, label):
    limits = CLOSEUP_CAMERA_LIMITS.get(profile)
    if limits is None:
        raise SystemExit(label + ": unknown close-up camera profile " + str(profile))
    for metric, actual in (
        ("camera_distance", camera_distance),
        ("horizontal_distance", horizontal_distance),
        ("look_down_angle", look_down_angle),
    ):
        minimum, maximum = limits[metric]
        if not minimum <= actual <= maximum:
            raise SystemExit(
                label + ": " + profile + " " + metric + " must be between "
                + str(minimum) + " and " + str(maximum) + "; got " + str(round(actual, 3))
            )

def validate_closeup_camera_shoreline(profile, geometry, label):
    offsets = CLOSEUP_SHORE_OFFSETS.get(profile)
    if offsets is None:
        raise SystemExit(label + ": unknown shoreline camera profile " + str(profile))
    if geometry.get("shorelineSource") != "live-terrain-water-intersection":
        raise SystemExit(label + ": camera must use the live terrain/water shoreline for this exact angle.")
    try:
        shore_radius = float(geometry["shoreRadiusMeters"])
        island_radius = float(geometry["islandRadiusMeters"])
        camera_radius = float(geometry["cameraRadialDistanceMeters"])
        target_radius = float(geometry["targetRadialDistanceMeters"])
        reference_hour = float(geometry["shorelineReferenceHour"])
    except (KeyError, TypeError, ValueError):
        raise SystemExit(label + ": measured shoreline radius, reference time or camera radial positions are missing.")
    if not all(math.isfinite(value) for value in (shore_radius, island_radius, camera_radius, target_radius, reference_hour)):
        raise SystemExit(label + ": measured shoreline geometry contains non-finite values.")
    if not island_radius * 0.70 <= shore_radius <= island_radius * 1.15:
        raise SystemExit(label + ": measured shoreline is outside the valid island radius.")
    if abs(camera_radius - (shore_radius + offsets["camera"])) > 0.02:
        raise SystemExit(label + ": camera is not at the required landward offset from the measured shoreline.")
    if abs(target_radius - (shore_radius + offsets["target"])) > 0.02:
        raise SystemExit(label + ": look target is not at the required seaward offset from the measured shoreline.")
    if target_radius <= camera_radius:
        raise SystemExit(label + ": camera must face from land toward the measured shoreline.")


def validate_closeup_camera_surface(profile, capture, island_index, label):
    expected_height = CLOSEUP_CAMERA_HEIGHTS.get(profile)
    if expected_height is None:
        raise SystemExit(label + ": unknown camera height profile " + str(profile))
    surface = capture.get("cameraSurfaceReadback") or {}
    if surface.get("source") != "active-babylon-island-heightfield":
        raise SystemExit(label + ": camera height was not measured from the live Babylon island heightfield.")
    if int(surface.get("islandIndex", -1)) != int(island_index):
        raise SystemExit(label + ": camera surface readback belongs to another island.")
    camera = capture.get("camera") or {}
    try:
        camera_ground_y = float(surface["cameraGroundY"])
        target_ground_y = float(surface["targetGroundY"])
        camera_height = float(surface["cameraHeightAboveSurface"])
        target_clearance = float(surface["targetClearanceAboveSurface"])
        actual_camera_height = float(camera["y"]) - camera_ground_y
        actual_target_clearance = float(camera["targetY"]) - target_ground_y
    except (KeyError, TypeError, ValueError):
        raise SystemExit(label + ": the live beach surface heights or camera coordinates are missing.")
    if abs(camera_height - expected_height) > 0.01 or abs(actual_camera_height - expected_height) > 0.03:
        raise SystemExit(label + ": camera is not " + str(expected_height) + " m above the actual sand surface.")
    if abs(target_clearance - CLOSEUP_TARGET_CLEARANCE) > 0.01 or abs(actual_target_clearance - CLOSEUP_TARGET_CLEARANCE) > 0.03:
        raise SystemExit(label + ": the camera target is not 0.08 m above the actual sand surface.")
    if not all(math.isfinite(value) for value in (camera_ground_y, target_ground_y, actual_camera_height, actual_target_clearance)):
        raise SystemExit(label + ": the live beach surface readback contains non-finite heights.")

root = Path(sys.argv[1] if len(sys.argv) > 1 else "artifacts/hrafn-before-after")
manifest_path = root / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
phases = manifest.get("phases") or []
zones = manifest.get("zones") or []
capture_plan = manifest.get("capturePlan") or {}
capture_scope = str(capture_plan.get("scope") or "full")
expected_frames = int(capture_plan.get("expectedFramesPerBuild") or 0)
expected_zones = int(capture_plan.get("zones") or 0)
if capture_scope == "single-view":
    if expected_frames not in (1, 4) or expected_zones != 1 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("A manual single-view capture must contain one or four views for one selected island and retain the 13-island world index.")
    if len(phases) != expected_frames:
        raise SystemExit("The manual single-view phase list does not match its requested capture count.")
elif capture_scope == "island-coast-smoke-4":
    if expected_frames != 4 or expected_zones != 2 or len(phases) != 2 or capture_plan.get("selectedIslands") != [1] or capture_plan.get("selectedProfiles") != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The four-frame coastal smoke must cover both close-up profiles and dawn/noon on Island 1.")
    if {str(phase.get("id")) for phase in phases} != {"dawn", "noon"}:
        raise SystemExit("The four-frame coastal smoke must use dawn and noon.")
elif len(phases) != 4:
    raise SystemExit("Expected four complete day/night comparison phases.")
if capture_scope == "island-coast-smoke-4":
    for zone in zones:
        validate_closeup_camera_shoreline(
            str(zone.get("capturePurpose") or ""), zone.get("cameraGeometry") or {},
            "Smoke zone " + str(zone.get("id"))
        )
if capture_scope == "single-coast-zone":
    if expected_frames != 4 or expected_zones != 1 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("The single-zone smoke must contain four captures and retain the verified 13-island source index.")
elif capture_scope == "island-coast-40":
    selected_islands = capture_plan.get("selectedIslands") or []
    selected_profiles = capture_plan.get("selectedProfiles") or []
    actual_islands = sorted({int(zone.get("islandIndex", -1)) for zone in zones})
    actual_profiles = sorted({str(zone.get("capturePurpose") or "") for zone in zones})
    if expected_frames != 40 or expected_zones != 10 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("The island-only beach comparison must contain 40 views across ten zones and retain the verified 13-island source index.")
    if selected_islands != [1] or selected_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The island-only beach comparison must select only island 1 and both coastal viewpoints.")
    if actual_islands != [0] or actual_profiles != ["surf-foam", "wet-dry-transition"] or len(phases) != 4:
        raise SystemExit("The island-only beach comparison contains another island, a missing coastal viewpoint or an incomplete time cycle.")
    angles_by_profile = {"surf-foam": set(), "wet-dry-transition": set()}
    expected_phase_ids = {str(phase.get("id")) for phase in phases}
    for zone in zones:
        profile = str(zone.get("capturePurpose") or "")
        if profile not in angles_by_profile or len(zone.get("phases") or []) != 4:
            raise SystemExit("Every island 1 camera zone must contain four matching time phases.")
        if {str(row.get("id")) for row in (zone.get("phases") or [])} != expected_phase_ids:
            raise SystemExit("An island 1 camera zone is missing a matching time phase.")
        if "-view-" not in str(zone.get("id") or ""):
            raise SystemExit("Every island-only capture must identify its local beach viewpoint.")
        angles_by_profile[profile].add(round(float(zone.get("cameraAngleDegrees")), 3))
    if any(len(angles) != 5 for angles in angles_by_profile.values()):
        raise SystemExit("The island-only comparison must use five distinct nearby camera angles for each coastal viewpoint.")
elif capture_scope == "island-coast-closeup-24":
    selected_islands = capture_plan.get("selectedIslands") or []
    selected_profiles = capture_plan.get("selectedProfiles") or []
    actual_islands = sorted({int(zone.get("islandIndex", -1)) for zone in zones})
    actual_profiles = sorted({str(zone.get("capturePurpose") or "") for zone in zones})
    if expected_frames != 24 or expected_zones != 6 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("The close-up beach comparison must contain 24 views across six zones and retain the verified 13-island source index.")
    if selected_islands != [1] or selected_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The close-up beach comparison must select only island 1 and both coastal viewpoints.")
    if actual_islands != [0] or actual_profiles != ["surf-foam", "wet-dry-transition"] or len(phases) != 4:
        raise SystemExit("The close-up beach comparison contains another island, a missing coastal viewpoint or an incomplete time cycle.")
    angles_by_profile = {"surf-foam": set(), "wet-dry-transition": set()}
    expected_phase_ids = {str(phase.get("id")) for phase in phases}
    for zone in zones:
        profile = str(zone.get("capturePurpose") or "")
        if profile not in angles_by_profile or len(zone.get("phases") or []) != 4:
            raise SystemExit("Every close-up island 1 camera zone must contain four matching time phases.")
        if "-view-" not in str(zone.get("id") or ""):
            raise SystemExit("Every close-up capture must identify its local beach viewpoint.")
        angles_by_profile[profile].add(round(float(zone.get("cameraAngleDegrees")), 3))
        geometry = zone.get("cameraGeometry") or {}
        validate_closeup_camera_shoreline(
            profile, geometry, "Close-up zone " + str(zone.get("id"))
        )
        if geometry.get("direction") != "land-to-sea":
            raise SystemExit("The close-up camera must face out from the beach toward the water.")
        camera_distance = float(geometry.get("cameraDistanceMeters", 0))
        horizontal_distance = float(geometry.get("horizontalDistanceMeters", 0))
        look_down_angle = float(geometry.get("lookDownAngleDegrees", 0))
        validate_closeup_camera_geometry(
            profile, camera_distance, horizontal_distance, look_down_angle,
            "Close-up zone " + str(zone.get("id"))
        )
        if float(geometry.get("targetRadialDistanceMeters", 0)) <= float(geometry.get("cameraRadialDistanceMeters", 0)):
            raise SystemExit("The close-up camera is facing inland instead of out toward the beach and sea.")
        for row in zone.get("phases") or []:
            if str(row.get("id")) not in expected_phase_ids:
                raise SystemExit("A close-up island 1 camera zone is missing a matching time phase.")
            before = row.get("before") or {}
            after = row.get("after") or {}
            for capture in (before, after):
                if capture.get("cameraVerified") is not True:
                    raise SystemExit("A close-up capture has an unverified camera.")
                if capture.get("cameraControlMode") != "free":
                    raise SystemExit("A close-up capture camera is not locked in free mode.")
                render_readback = capture.get("cameraReadback") or {}
                if render_readback.get("source") != "active-babylon-render-camera" or render_readback.get("cameraMode") != "free":
                    raise SystemExit("A close-up capture did not verify the actual Babylon render camera in free mode.")
                render_camera = render_readback.get("camera") or {}
                render_target = render_readback.get("target") or {}
                requested = capture.get("camera") or {}
                for requested_key, actual_key in (("x", "x"), ("y", "y"), ("z", "z")):
                    if requested_key not in requested or actual_key not in render_camera or abs(float(requested[requested_key]) - float(render_camera[actual_key])) > 0.20:
                        raise SystemExit("The Babylon render camera moved away from its requested position: " + requested_key)
                for requested_key, actual_key in (("targetX", "x"), ("targetY", "y"), ("targetZ", "z")):
                    if requested_key not in requested or actual_key not in render_target or abs(float(requested[requested_key]) - float(render_target[actual_key])) > 0.20:
                        raise SystemExit("The Babylon render camera moved away from its requested look target: " + requested_key)
                if int(capture.get("width", 0)) != 1704 or int(capture.get("height", 0)) != 960:
                    raise SystemExit("Every close-up capture must retain the full 1704 × 960 image.")
            before_camera = before.get("camera") or {}
            after_camera = after.get("camera") or {}
            # Same-runtime close-ups store the shared coordinates on each capture.
            # Original-camera-matched runs may additionally carry a row-level referenceCamera.
            camera = row.get("referenceCamera") or before_camera
            required_camera_fields = ("x", "y", "z", "targetX", "targetY", "targetZ")
            if not all(key in camera for key in required_camera_fields) or not all(key in after_camera for key in required_camera_fields):
                raise SystemExit("The before/after camera coordinates are missing from a close-up comparison.")
            for key in required_camera_fields:
                try:
                    shared_value = float(camera[key])
                    before_value = float(before_camera[key])
                    after_value = float(after_camera[key])
                except (KeyError, TypeError, ValueError):
                    raise SystemExit("Invalid shared camera coordinate in a close-up comparison: " + key)
                if abs(shared_value - before_value) > 0.001 or abs(shared_value - after_value) > 0.001:
                    raise SystemExit("The before/after close-up camera was not replayed exactly on " + key)
            for capture, side in ((before, "BEFORE"), (after, "AFTER")):
                validate_closeup_camera_surface(
                    profile, capture, int(zone.get("islandIndex", 0)),
                    "Captured close-up camera " + side
                )
            horizontal_distance = math.hypot(float(camera["x"]) - float(camera["targetX"]),
                float(camera["z"]) - float(camera["targetZ"]))
            if not math.isfinite(horizontal_distance):
                raise SystemExit("Captured close-up camera has an invalid horizontal distance.")
elif capture_scope == "full":
    if expected_frames != 104 or expected_zones != 26:
        raise SystemExit("The full coastal A/B capture must contain 26 zones and 104 views per build.")
    for zone in zones:
        geometry = zone.get("cameraGeometry") or {}
        if geometry.get("direction") != "land-to-sea":
            raise SystemExit("The full comparison must use a close land-to-sea shoreline view: " + str(zone.get("id")))
        camera_distance = float(geometry.get("cameraDistanceMeters", 0))
        if not 2.5 <= camera_distance <= 5.0:
            raise SystemExit("A full comparison camera is too far from the sand to inspect detail: " + str(zone.get("id")))
        if float(geometry.get("targetRadialDistanceMeters", 0)) <= float(geometry.get("cameraRadialDistanceMeters", 0)):
            raise SystemExit("The full comparison camera is facing inland: " + str(zone.get("id")))
elif capture_scope == "capture-batch":
    selected_islands = capture_plan.get("selectedIslands") or []
    selected_profiles = capture_plan.get("selectedProfiles") or []
    actual_islands = sorted({int(zone.get("islandIndex", -1)) for zone in zones})
    actual_profiles = sorted({str(zone.get("capturePurpose") or "") for zone in zones})
    if expected_frames != 16 or expected_zones != 4 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("The quick capture batch must contain 16 views across four zones and retain the 13-island source index.")
    if selected_islands != [1, 2] or selected_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The quick capture batch must use the exact first two canonical islands and both coastal views.")
    if actual_islands != [0, 1] or actual_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The quick capture batch does not match the selected islands and coastal views.")
    if len(phases) != 4:
        raise SystemExit("The quick capture batch must include all four matching clock phases.")
elif capture_scope == "matched-original-16":
    selected_islands = capture_plan.get("selectedIslands") or []
    selected_profiles = capture_plan.get("selectedProfiles") or []
    actual_islands = sorted({int(zone.get("islandIndex", -1)) for zone in zones})
    actual_profiles = sorted({str(zone.get("capturePurpose") or "") for zone in zones})
    reference_run = str(capture_plan.get("sourceOriginalRunId") or "")
    if expected_frames != 16 or expected_zones != 4 or capture_plan.get("sourceCoverageIslandCount") != 13:
        raise SystemExit("The matched close-up set must contain 16 views across four zones and retain the 13-island source index.")
    if reference_run != "50818288471" or selected_islands != [5, 6] or selected_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The matched close-up set must point to the immutable original 104-pair archive and its selected cameras.")
    if actual_islands != [4, 5] or actual_profiles != ["surf-foam", "wet-dry-transition"]:
        raise SystemExit("The matched close-up zones do not match islands 5 and 6 and both coastal profiles.")
    if capture_plan.get("cameraMatching") != "exact-original-camera-readback" or len(phases) != 4:
        raise SystemExit("The matched close-up set must verify all four original camera phases.")
    for zone in zones:
        if zone.get("sourceOriginalRunId") != reference_run or zone.get("sourceOriginalZoneId") != zone.get("id"):
            raise SystemExit("A close-up zone is not linked to its exact original zone.")
        for row in zone.get("phases") or []:
            before, after = row.get("before") or {}, row.get("after") or {}
            for capture in (before, after):
                if (capture.get("referenceRunId") != reference_run or capture.get("referenceZoneId") != zone.get("id") or
                    capture.get("referenceCameraVerified") is not True or capture.get("cameraVerified") is not True):
                    raise SystemExit("A close-up capture does not prove its original camera position.")
                reference = capture.get("referenceCamera") or {}
                camera = capture.get("camera") or {}
                for key in ("x", "y", "z", "targetX", "targetY", "targetZ"):
                    if key not in reference or key not in camera or abs(float(reference[key]) - float(camera[key])) > 0.001:
                        raise SystemExit("A close-up camera differs from its stored original coordinate: " + key)
elif capture_scope not in ("single-view", "island-coast-40", "island-coast-closeup-24", "island-coast-smoke-4"):
    raise SystemExit("Unknown coastal A/B capture scope: " + capture_scope)
if len(zones) != expected_zones:
    raise SystemExit("The coastal A/B zone count does not match the declared capture scope.")
if capture_plan.get("framesPerBuild") != expected_frames:
    raise SystemExit("The coastal A/B capture plan is incomplete; expected " + str(expected_frames) + " views per build.")
for build_name in ("before", "after"):
    build = manifest.get("builds", {}).get(build_name) or {}
    captures = build.get("captures") or []
    if not build.get("build") or len(captures) != expected_frames:
        raise SystemExit("Build " + build_name + " is missing its verified version or one of " + str(expected_frames) + " original PNGs.")
if manifest["builds"]["before"]["build"] == manifest["builds"]["after"]["build"]:
    raise SystemExit("ANTES and DESPUÉS must reference two distinct game builds.")
if manifest.get("failures"):
    raise SystemExit("The A/B capture manifest contains failures; refusing to publish an incomplete gallery.")
if not zones:
    raise SystemExit("No se encontró ninguna zona para la comparación visual.")
phase_ids = [str(phase["id"]) for phase in phases]
preview_dir = root / "previews"
preview_dir.mkdir(parents=True, exist_ok=True)
contact_sheet_width = 480
preview_jpeg_quality = 95
zone_summaries = []

def safe_id(value):
    text = re.sub(r"[^a-zA-Z0-9_-]", "-", str(value or "zone"))
    return text[:48] or "zone"

capture_validation_counts = {
    "verifiedImages": 0,
    "sha256VerifiedImages": 0,
    "renderFrameBarriersVerified": 0,
    "coastalStatePreparedImages": 0,
    "wetDryContrastVerifiedImages": 0,
    "coastalFoamReadyImages": 0,
    "renderFrameBarrierMethods": {}
}

def validate_capture_record(record, expected_hour, label):
    if not isinstance(record, dict):
        raise SystemExit("Missing capture record: " + label)
    if record.get("cameraVerified") is not True:
        raise SystemExit("Unverified camera in capture: " + label)
    if int(record.get("hour", -1)) != int(expected_hour):
        raise SystemExit("Clock phase mismatch in capture: " + label)
    if record.get("tide") != "natural":
        raise SystemExit("Unexpected tide state in capture: " + label)
    water = record.get("waterReadback") or {}
    water_time = float(water.get("oceanTime", -999))
    if abs(water_time - float(expected_hour)) > 0.01:
        raise SystemExit("Internal ocean clock mismatch: " + label)
    if (water.get("tide") or {}).get("mode") != "natural":
        raise SystemExit("Internal tide state mismatch: " + label)

    if "DESPUÉS" in label:
        coastal = record.get("coastalStatePrepared") or {}
        state = coastal.get("state") or {}
        wet_dry = coastal.get("wetDry") or {}
        foam = coastal.get("foam") or {}
        if coastal.get("ready") is not True:
            raise SystemExit("Coastal beach preparation is not ready; refusing after-image: " + label)
        if state.get("complete") is not True or int(state.get("readyCells", 0)) != int(state.get("totalCells", -1)) or int(state.get("textureUploads", 0)) < 1:
            raise SystemExit("Coastal wetness/height state is incomplete; refusing after-image: " + label)
        if wet_dry.get("contrastVerified") is not True:
            raise SystemExit("Wet/dry shoreline contrast was not verified; refusing after-image: " + label)
        if foam.get("ready") is not True or int(foam.get("activeSegments", 0)) < 1:
            raise SystemExit("Shore foam is not ready; refusing after-image: " + label)
        capture_validation_counts["coastalStatePreparedImages"] += 1
        capture_validation_counts["wetDryContrastVerifiedImages"] += 1
        capture_validation_counts["coastalFoamReadyImages"] += 1

    barrier = record.get("frameBarrier") or {}
    method = str(barrier.get("method") or "")
    if barrier.get("ready") is not True:
        raise SystemExit("Babylon render-frame barrier missing or not ready: " + label)
    if method == "manual-static-scene-render":
        if barrier.get("renderLoopStopped") is not True or barrier.get("manualFrameRendered") is not True:
            raise SystemExit("Manual static capture did not render one frame with Babylon paused: " + label)
        if barrier.get("sceneReady") is not True:
            raise SystemExit("Manual static capture started before the Babylon scene and render targets were ready: " + label)
        if barrier.get("frameEndSignalled") is not True:
            raise SystemExit("Manual static capture did not close the Babylon frame: " + label)
        if barrier.get("waterReflectionWasEnabled") is not True or int(barrier.get("waterReflectionMeshes", 0)) < 1:
            raise SystemExit("Manual static capture did not prove that water reflections were active: " + label)
        if barrier.get("waterReflectionDisabled") is not False:
            raise SystemExit("Manual static capture unexpectedly disabled water reflections: " + label)
    elif method == "webgl-canvas-async-blob":
        try:
            initial_frame = int(barrier.get("initialFrame", -1))
            current_frame = int(barrier.get("currentFrame", -1))
            frames_delta = int(barrier.get("framesDelta", 0))
        except (TypeError, ValueError):
            raise SystemExit("Invalid Babylon frame counters: " + label)
        if initial_frame < 0 or current_frame <= initial_frame or frames_delta <= 0 or current_frame - initial_frame != frames_delta:
            raise SystemExit("No newly presented Babylon render frame was verified: " + label)
    elif method == "paused-loop-babylon-render-target-msaa":
        if barrier.get("renderLoopStopped") is not True:
            raise SystemExit("Babylon render-target capture did not record its paused render loop: " + label)
    else:
        raise SystemExit("Unknown or unverified Babylon capture method: " + str(method) + " · " + label)

    if int(record.get("width", 0)) < 640 or int(record.get("height", 0)) < 360:
        raise SystemExit("Capture resolution is below 640x360: " + label)
    filename = record.get("file")
    if not isinstance(filename, str) or not filename or ".." in Path(filename).parts:
        raise SystemExit("Unsafe or missing capture path: " + label)
    path = root / filename
    if not path.is_file():
        raise SystemExit("Missing comparison image: " + str(path))
    raw = path.read_bytes()
    if len(raw) != int(record.get("bytes", -1)):
        raise SystemExit("Capture byte count mismatch: " + label)
    digest = hashlib.sha256(raw).hexdigest()
    if digest != record.get("sha256"):
        raise SystemExit("Capture SHA-256 mismatch: " + label)
    if raw[:8] != bytes.fromhex("89504e470d0a1a0a") or len(raw) < 24:
        raise SystemExit("Capture is not a valid PNG: " + label)
    png_width = int.from_bytes(raw[16:20], "big")
    png_height = int.from_bytes(raw[20:24], "big")
    if (png_width, png_height) != (int(record["width"]), int(record["height"])):
        raise SystemExit("PNG header dimensions mismatch: " + label)
    with Image.open(path) as image:
        image.verify()
    with Image.open(path) as image:
        gray = image.convert("L")
        deviation = ImageStat.Stat(gray).stddev[0]
        low, high = gray.getextrema()
        if deviation < 2.2 or high - low < 9:
            raise SystemExit("Capture is visually blank or nearly uniform: " + label)

    capture_validation_counts["verifiedImages"] += 1
    capture_validation_counts["sha256VerifiedImages"] += 1
    capture_validation_counts["renderFrameBarriersVerified"] += 1
    methods = capture_validation_counts["renderFrameBarrierMethods"]
    methods[method] = methods.get(method, 0) + 1
    return path

def validate_camera_pair(before, after, label):
    fields = ("x", "y", "z", "targetX", "targetY", "targetZ")
    first = before.get("camera") or {}
    second = after.get("camera") or {}
    for field in fields:
        try:
            a = float(first[field])
            b = float(second[field])
        except (KeyError, TypeError, ValueError):
            raise SystemExit("Missing camera coordinate " + field + ": " + label)
        if abs(a - b) > 0.001:
            raise SystemExit("Camera mismatch on " + field + ": " + label)
    if before.get("tide") != after.get("tide") or before.get("hour") != after.get("hour"):
        raise SystemExit("Clock/tide mismatch: " + label)
    before_water = before.get("waterReadback") or {}
    after_water = after.get("waterReadback") or {}
    if abs(float(before_water.get("oceanTime", -999)) - float(after_water.get("oceanTime", -999))) > 0.01:
        raise SystemExit("Internal water clock mismatch: " + label)
    if (before_water.get("tide") or {}).get("mode") != (after_water.get("tide") or {}).get("mode"):
        raise SystemExit("Internal tide mode mismatch: " + label)

def load_rgb(relative):
    path = root / relative
    if not path.is_file():
        raise SystemExit("Missing comparison image: " + str(path))
    with Image.open(path) as image:
        return image.convert("RGB")

def make_contact_preview(image):
    scale = min(1.0, contact_sheet_width / image.width)
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)

def save_full_resolution_preview(image, filename):
    target = preview_dir / filename
    image.save(target, format="JPEG", quality=preview_jpeg_quality, subsampling=0,
               optimize=True, progressive=True)
    return target.name

report_lines = [
    "# EL SIN NOMBRE — Comparación visual por zonas y horas",
    "",
    "- Método: " + str(manifest.get("method", "same-seed same-camera A/B capture")),
    "- Semilla determinista: " + str(manifest.get("captureSeed", "not recorded")),
    "- Zonas revisadas: " + str(len(zones)),
    "- Enfoque: prueba A/B de texturas costeras (espuma/rompiente y transición arena húmeda/seca)",
    "- Integridad: cámara, marea, hora, resolución, PNG y SHA-256 verificados para cada imagen",
    "- Horas por zona: Amanecer 06:00, mediodía 12:00, atardecer 18:00 y noche 00:00",
    "- Renderer: " + str(manifest.get("renderer", "not recorded")),
    "",
    "ANTES y DESPUÉS usan la misma cámara, zona, semilla y hora en ambos builds. Los originales completos se conservan en before/ y after/.",
    "",
    "| Zona | Isla | Hora | Diferencia imagen completa | Diferencia solo arena | Vista |",
    "|---|---:|---:|---:|---:|---|"
]

for zone in zones:
    zone_id = safe_id(zone.get("id"))
    zone_label = str(zone.get("label") or zone_id)
    phase_rows = {str(row.get("id")): row for row in (zone.get("phases") or [])}
    contact_before = []
    contact_after = []
    contact_sand_items = []
    phase_stats = []
    sand_phase_stats = []
    sand_coverage_stats = []
    phase_previews = {"before": {}, "after": {}, "difference": {}, "sandDifference": {}, "sandMask": {}}
    before_size = None

    for phase in phases:
        phase_id = str(phase["id"])
        row = phase_rows.get(phase_id)
        if not row or not row.get("before") or not row.get("after"):
            raise SystemExit("Missing before/after record for zone " + zone_id + " · " + phase_id)
        pair_label = zone_id + " · " + phase_id
        before_path = validate_capture_record(row["before"], phase.get("hour"), pair_label + " ANTES")
        after_path = validate_capture_record(row["after"], phase.get("hour"), pair_label + " DESPUÉS")
        validate_camera_pair(row["before"], row["after"], pair_label)
        before = load_rgb(str(before_path.relative_to(root)))
        after = load_rgb(str(after_path.relative_to(root)))
        if before.size != after.size:
            raise SystemExit(
                "Viewport mismatch in " + zone_id + "/" + phase_id +
                ": before=" + str(before.size) + ", after=" + str(after.size) +
                ". The report will not resize or conceal an invalid comparison."
            )
        if before_size is not None and before.size != before_size:
            raise SystemExit("Capture viewport changed within zone " + zone_id)
        before_size = before.size

        difference = ImageChops.difference(before, after)
        enhanced = ImageEnhance.Contrast(difference).enhance(3.0)
        sand_result = analyze_sand_region(before, after)
        sand_metrics = sand_result["metrics"]
        if sand_metrics["changedPixelRatio"] is not None:
            sand_phase_stats.append(sand_metrics["changedPixelRatio"])
        if sand_metrics["status"] == "measured":
            sand_coverage_stats.append(sand_metrics["maskCoveragePct"])
        histogram = difference.convert("L").histogram()
        total_pixels = before.width * before.height
        changed_pixels = sum(histogram[1:])
        changed_ratio = changed_pixels / max(1, total_pixels)
        mean_rgb_delta = sum(ImageStat.Stat(difference).mean) / 3
        before_edge = ImageStat.Stat(before.convert("L").filter(ImageFilter.FIND_EDGES)).mean[0]
        after_edge = ImageStat.Stat(after.convert("L").filter(ImageFilter.FIND_EDGES)).mean[0]
        edge_delta = ((after_edge / before_edge) - 1) * 100 if before_edge > 0 else None

        row["comparison"] = {
            "width": before.width,
            "height": before.height,
            "changedPixels": changed_pixels,
            "totalPixels": total_pixels,
            "changedPixelRatio": round(changed_ratio, 6),
            "meanAbsoluteRgbDelta": round(mean_rgb_delta, 4),
            "beforeEdgeEnergy": round(before_edge, 4),
            "afterEdgeEnergy": round(after_edge, 4),
            "edgeEnergyDeltaPct": round(edge_delta, 2) if edge_delta is not None else None,
            "sandRegion": sand_metrics
        }
        phase_stats.append(changed_ratio)

        # Viewer assets stay at the original capture dimensions. Only the separate
        # report contact sheet is downscaled; it is never used by the interactive viewer.
        phase_previews["before"][phase_id] = save_full_resolution_preview(
            before, zone_id + "-" + phase_id + "-before.jpg"
        )
        phase_previews["after"][phase_id] = save_full_resolution_preview(
            after, zone_id + "-" + phase_id + "-after.jpg"
        )
        phase_previews["difference"][phase_id] = save_full_resolution_preview(
            enhanced, zone_id + "-" + phase_id + "-difference.jpg"
        )
        phase_previews["sandDifference"][phase_id] = save_full_resolution_preview(
            sand_result["difference"], zone_id + "-" + phase_id + "-sand-difference.jpg"
        )
        phase_previews["sandMask"][phase_id] = save_full_resolution_preview(
            sand_result["maskPreview"], zone_id + "-" + phase_id + "-sand-mask.jpg"
        )
        contact_before.append(make_contact_preview(before))
        contact_after.append(make_contact_preview(after))
        contact_sand_items.append(make_contact_preview(sand_result["difference"]))

        report_lines.append(
            "| " + zone_label + " · " + phase_id + " | " +
            str(zone.get("islandIndex", "—")) + " | " + str(phase.get("hour")) +
            ":00 | " + str(round(changed_ratio * 100, 2)) + "% | " +
            (str(round(sand_metrics["changedPixelRatio"] * 100, 2)) + "%" if sand_metrics["changedPixelRatio"] is not None else "n/d") + " | " +
            "before/after + wipe |"
        )

    zone["phasePreviews"] = phase_previews
    comparison_name = "comparison-" + zone_id + ".jpg"
    # Contact sheet only: it is deliberately separate from the full-resolution viewer assets.
    contact = Image.new("RGB", (contact_before[0].width * 4, contact_before[0].height * 2), "#07101b")
    for index, image in enumerate(contact_before):
        contact.paste(image, (image.width * index, 0))
    for index, image in enumerate(contact_after):
        contact.paste(image, (image.width * index, image.height))
    contact.save(root / comparison_name, quality=90, optimize=True, progressive=True)

    # Third contact-sheet row isolates mineral sand changes; water, foam and sky
    # remain visible only in the two original comparison rows above.
    contact_sand = Image.new("RGB", (contact_sand_items[0].width * len(contact_sand_items), contact_sand_items[0].height), "#07101b")
    for index, preview in enumerate(contact_sand_items):
        contact_sand.paste(preview, (preview.width * index, 0))
    sand_comparison_name = "sand-comparison-" + zone_id + ".jpg"
    contact_sand.save(root / sand_comparison_name, quality=90, optimize=True, progressive=True)

    average_changed = sum(phase_stats) / len(phase_stats)
    average_sand_changed = sum(sand_phase_stats) / len(sand_phase_stats) if sand_phase_stats else None
    average_sand_coverage = sum(sand_coverage_stats) / len(sand_coverage_stats) if sand_coverage_stats else None
    zone_summaries.append({
        "id": zone_id,
        "label": zone_label,
        "islandIndex": zone.get("islandIndex"),
        "phases": len(phase_stats),
        "averageChangedPixelRatio": round(average_changed, 6),
        "averageSandChangedPixelRatio": round(average_sand_changed, 6) if average_sand_changed is not None else None,
        "averageSandMaskCoveragePct": round(average_sand_coverage, 3) if average_sand_coverage is not None else None,
        "phasePreviews": phase_previews,
        "comparisonImage": comparison_name,
        "sandComparisonImage": sand_comparison_name
    })

manifest["captureValidation"] = {
    "status": "passed",
    "verifiedPairs": len(zones) * len(phases),
    "verifiedImages": capture_validation_counts["verifiedImages"],
    "sha256VerifiedImages": capture_validation_counts["sha256VerifiedImages"],
    "renderFrameBarriersVerified": capture_validation_counts["renderFrameBarriersVerified"],
    "coastalStatePreparedImages": capture_validation_counts["coastalStatePreparedImages"],
    "wetDryContrastVerifiedImages": capture_validation_counts["wetDryContrastVerifiedImages"],
    "coastalFoamReadyImages": capture_validation_counts["coastalFoamReadyImages"],
    "renderFrameBarrierMethods": capture_validation_counts["renderFrameBarrierMethods"]
}

report_lines.extend([
    "",
    "## Rendimiento — emulación móvil",
    "",
    "| Métrica | Antes | Después |",
    "|---|---:|---:|"
])
before_perf = (manifest.get("builds", {}).get("before") or {}).get("performance") or {}
after_perf = (manifest.get("builds", {}).get("after") or {}).get("performance") or {}
for label, before_value, after_value in (
    ("FPS mediana", before_perf.get("medianFps"), after_perf.get("medianFps")),
    ("FPS mínimo muestreado", before_perf.get("minimumFps"), after_perf.get("minimumFps")),
    ("Frame time p95 (ms)", before_perf.get("medianFrameP95Ms"), after_perf.get("medianFrameP95Ms")),
    ("Frame time p99 (ms)", before_perf.get("medianFrameP99Ms"), after_perf.get("medianFrameP99Ms")),
    ("CPU actualización mundo (ms)", before_perf.get("medianWorldUpdateCpuMs"), after_perf.get("medianWorldUpdateCpuMs")),
    ("CPU envío de render (ms)", before_perf.get("medianRenderSubmissionCpuMs"), after_perf.get("medianRenderSubmissionCpuMs")),
    ("Draw calls", before_perf.get("medianDrawCalls"), after_perf.get("medianDrawCalls")),
    ("DPR efectivo de entrada FSR1", (before_perf.get("fsr1") or {}).get("effectiveSourceDpr"), (after_perf.get("fsr1") or {}).get("effectiveSourceDpr")),
):
    report_lines.append("| " + label + " | " + (str(before_value) if before_value is not None else "n/d") + " | " + (str(after_value) if after_value is not None else "n/d") + " |")

report_lines.extend([
    "",
    "## Integridad de la evidencia",
    "",
    "Cada imagen ha superado comprobación de resolución, integridad PNG, tamaño, SHA-256, hora, marea y barrera de fotograma Babylon. También se comprueban las coordenadas idénticas de cámara en cada pareja. Una evidencia incompleta o distinta detiene el informe.",
    "",
    "## Interpretación",
    "",
    "El barrido horizontal muestra la misma zona costera antes y después. El mapa de diferencias amplifica los píxeles modificados. Los cambios miden diferencia visual; no equivalen por sí solos a una valoración automática de calidad.",
    "",
    "Renderer de CI: ANGLE SwiftShader (software). El perfil móvil es una emulación y no mide la GPU Adreno física.",
    "",
    "## Builds comparadas",
    "",
    "- Antes: " + str(manifest.get("beforeUrl")),
    "- Después: " + str(manifest.get("afterUrl")),
    "",
    "Los PNG originales de cada zona y hora se conservan en las carpetas before/ y after/."
])
manifest["zoneSummaries"] = zone_summaries
manifest["reportGeneratedAt"] = datetime.now(timezone.utc).isoformat()
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(root / "report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
print("HRAFN A/B report created: " + str(len(zones)) + " zones × four day/night phases, with horizontal wipe strips and difference maps.")
