#!/usr/bin/env python3
import hashlib
import math
import json
import re


def camera_fingerprint(camera_or_readback):
    """Match the runner's SHA-256 camera identity over six 4-decimal coordinates."""
    if isinstance(camera_or_readback, dict) and isinstance(camera_or_readback.get("camera"), dict):
        camera = camera_or_readback["camera"]
        target = camera_or_readback.get("target") or {}
        raw = {"x": camera.get("x"), "y": camera.get("y"), "z": camera.get("z"),
               "targetX": target.get("x"), "targetY": target.get("y"), "targetZ": target.get("z")}
    else:
        raw = camera_or_readback or {}
    fields = ("x", "y", "z", "targetX", "targetY", "targetZ")
    values = []
    for key in fields:
        value = float(raw.get(key))
        rounded = round(value, 4)
        values.append(int(rounded) if rounded.is_integer() else rounded)
    payload = json.dumps(values, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def relative_camera_coordinates(camera_or_readback, ground_y):
    """Return pose coordinates relative to the rendered ground without hash-rounding."""
    if isinstance(camera_or_readback, dict) and isinstance(camera_or_readback.get("camera"), dict):
        camera = camera_or_readback["camera"]
        target = camera_or_readback.get("target") or {}
        raw = {"x": camera.get("x"), "y": float(camera.get("y")) - float(ground_y), "z": camera.get("z"),
               "targetX": target.get("x"), "targetY": float(target.get("y")) - float(ground_y), "targetZ": target.get("z")}
    else:
        camera = camera_or_readback or {}
        raw = {**camera, "y": float(camera.get("y")) - float(ground_y),
               "targetY": float(camera.get("targetY")) - float(ground_y)}
    result = {key: float(raw[key]) for key in ("x", "y", "z", "targetX", "targetY", "targetZ")}
    if not all(math.isfinite(value) for value in result.values()):
        raise ValueError("Non-finite ground-relative camera coordinate.")
    return result


def relative_camera_coordinates_match(first, second, tolerance=.001):
    return all(abs(float(first[key]) - float(second[key])) <= tolerance
               for key in ("x", "y", "z", "targetX", "targetY", "targetZ"))


import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageStat

from sand_region_comparison import analyze_sand_region

root = Path(sys.argv[1] if len(sys.argv) > 1 else "artifacts/hrafn-before-after")
manifest_path = root / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
phases = manifest.get("phases") or []
zones = manifest.get("zones") or []
capture_plan = manifest.get("capturePlan") or {}
capture_scope = str(capture_plan.get("scope") or "full")
expected_frames = int(capture_plan.get("expectedFramesPerBuild") or 0)
if capture_scope == "island-coast-closeup-24":
    def version_tuple(value):
        match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", str(value or "").strip())
        return tuple(map(int, match.groups())) if match else None

    before_version = version_tuple((manifest.get("builds", {}).get("before") or {}).get("build"))
    after_version = version_tuple((manifest.get("builds", {}).get("after") or {}).get("build"))
    if before_version is None or after_version is None or before_version >= after_version:
        raise SystemExit(
            "The Island 1 close-up comparison must use an earlier BEFORE game version than AFTER; "
            f"received {(manifest.get('builds', {}).get('before') or {}).get('build')} -> "
            f"{(manifest.get('builds', {}).get('after') or {}).get('build')}."
        )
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
elif capture_scope == "single-surf-macro":
    if expected_frames != 1 or expected_zones != 1 or capture_plan.get("sourceCoverageIslandCount") != 13 or len(phases) != 1:
        raise SystemExit("The single-frame surf comparison must contain exactly one capture pair and retain the 13-island source index.")
    if capture_plan.get("selectedIslands") != [1] or capture_plan.get("selectedProfiles") != ["surf-foam"]:
        raise SystemExit("The single-frame surf comparison must use Island 1 and the breaking-foam profile.")
    if str(phases[0].get("id")) != "noon" or int(phases[0].get("hour", -1)) != 12 or abs(float(capture_plan.get("waterTime", -999)) - 37.0) > 0.001:
        raise SystemExit("The single-frame surf comparison must use noon lighting and the exact frozen wave phase t=37 seconds.")
elif len(phases) != 4:
    raise SystemExit("Expected four complete day/night comparison phases.")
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
    if len({str(zone.get("cameraFingerprint") or "") for zone in zones}) != 6:
        raise SystemExit("The Island 1 close-up batch must preserve six distinct, independently fingerprinted camera presets.")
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
        if geometry.get("direction") != "land-to-sea":
            raise SystemExit("The close-up camera must face out from the beach toward the water.")
        camera_distance = float(geometry.get("cameraDistanceMeters", 0))
        if not 2.5 <= camera_distance <= 5.0:
            raise SystemExit("The shoreline-detail camera must stay between 2.5 and five metres from the foam or wet/dry boundary.")
        if float(geometry.get("targetRadialDistanceMeters", 0)) <= float(geometry.get("cameraRadialDistanceMeters", 0)):
            raise SystemExit("The close-up camera is facing inland instead of out toward the beach and sea.")
        for row in zone.get("phases") or []:
            if str(row.get("id")) not in expected_phase_ids:
                raise SystemExit("A close-up island 1 camera zone is missing a matching time phase.")
            before = row.get("before") or {}
            after = row.get("after") or {}
            relative_camera_mode = capture_plan.get("cameraMatching") == "ground-relative-translation-preserving-view-direction"
            for capture, zone_fingerprint in ((before, zone.get("baselineCameraFingerprint") if relative_camera_mode else zone.get("cameraFingerprint")), (after, zone.get("cameraFingerprint"))):
                if capture.get("cameraVerified") is not True:
                    raise SystemExit("A close-up capture has an unverified camera.")
                if capture.get("cameraControlMode") != "free":
                    raise SystemExit("A close-up capture camera is not locked in free mode.")
                render_readback = capture.get("cameraReadback") or {}
                if (render_readback.get("source") != "game-owned-capture-camera" or
                    render_readback.get("cameraMode") != "free" or
                    render_readback.get("captureLocked") is not True or
                    render_readback.get("activeCameraMatchesCapture") is not True):
                    raise SystemExit("A close-up capture did not verify the actual Babylon render camera in free mode.")
                render_camera = render_readback.get("camera") or {}
                render_target = render_readback.get("target") or {}
                requested = capture.get("camera") or {}
                for requested_key, actual_key in (("x", "x"), ("y", "y"), ("z", "z")):
                    if requested_key not in requested or actual_key not in render_camera or abs(float(requested[requested_key]) - float(render_camera[actual_key])) > 0.01:
                        raise SystemExit("The Babylon render camera moved more than one centimetre from its requested position: " + requested_key)
                for requested_key, actual_key in (("targetX", "x"), ("targetY", "y"), ("targetZ", "z")):
                    if requested_key not in requested or actual_key not in render_target or abs(float(requested[requested_key]) - float(render_target[actual_key])) > 0.01:
                        raise SystemExit("The Babylon render camera moved more than one centimetre from its requested look target: " + requested_key)
                try:
                    actual_fingerprint = camera_fingerprint(render_readback)
                    planned_fingerprint = camera_fingerprint(requested)
                except (TypeError, ValueError, KeyError) as error:
                    raise SystemExit("A close-up camera fingerprint could not be verified: " + str(error))
                if capture.get("cameraFingerprint") != actual_fingerprint:
                    raise SystemExit("A close-up capture does not match the SHA-256 fingerprint of its live Babylon camera readback.")
                if capture.get("plannedCameraFingerprint") != planned_fingerprint:
                    raise SystemExit("A close-up capture does not match its stored camera preset fingerprint.")
                if zone_fingerprint != planned_fingerprint:
                    raise SystemExit("A close-up zone does not preserve the fingerprint of its build-specific camera preset.")
                if relative_camera_mode:
                    camera_ground_y = float(capture.get("cameraGroundY", float("nan")))
                    camera_clearance = float(requested.get("y", float("nan"))) - camera_ground_y
                    if (not math.isfinite(camera_ground_y) or abs(camera_clearance - .55) > .01 or
                        abs(float(capture.get("cameraSurfaceClearanceMeters", -999)) - .55) > .01):
                        raise SystemExit("Every close-up camera must remain 55 cm above that build's own rendered beach surface.")
                if int(capture.get("width", 0)) != 1704 or int(capture.get("height", 0)) != 960:
                    raise SystemExit("Every close-up capture must retain the full 1704 × 960 image.")
            before_camera = before.get("camera") or {}
            after_camera = after.get("camera") or {}
            camera = row.get("referenceCamera") or before_camera
            required_camera_fields = ("x", "y", "z", "targetX", "targetY", "targetZ")
            if not all(key in camera for key in required_camera_fields) or not all(key in after_camera for key in required_camera_fields):
                raise SystemExit("The before/after camera coordinates are missing from a close-up comparison.")
            if capture_plan.get("cameraMatching") == "ground-relative-translation-preserving-view-direction":
                before_ground = float(before.get("cameraGroundY", float("nan")))
                after_ground = float(after.get("cameraGroundY", float("nan")))
                vertical_offset = before_ground - after_ground
                for key in required_camera_fields:
                    expected_offset = vertical_offset if key in ("y", "targetY") else 0.0
                    if key not in before_camera or key not in after_camera or abs((float(before_camera[key]) - float(after_camera[key])) - expected_offset) > .001:
                        raise SystemExit("The before/after close-up views do not preserve the same ground-relative angle on " + key)
                before_clearance = float(before_camera.get("y", float("nan"))) - before_ground
                after_clearance = float(after_camera.get("y", float("nan"))) - after_ground
                before_target_height = float(before_camera.get("targetY", float("nan"))) - before_ground
                after_target_height = float(after_camera.get("targetY", float("nan"))) - after_ground
                if (abs(before_clearance - .55) > .01 or abs(after_clearance - .55) > .01 or
                    abs(before_target_height - after_target_height) > .001):
                    raise SystemExit("The two close-up cameras must retain 55 cm ground clearance and the same view direction.")
                relative_live_before = relative_camera_coordinates(before.get("cameraReadback") or {}, before_ground)
                relative_live_after = relative_camera_coordinates(after.get("cameraReadback") or {}, after_ground)
                relative_plan_before = relative_camera_coordinates(before_camera, before_ground)
                relative_plan_after = relative_camera_coordinates(after_camera, after_ground)
                if (not relative_camera_coordinates_match(relative_live_before, relative_live_after) or
                    not relative_camera_coordinates_match(relative_plan_before, relative_plan_after) or
                    before.get("cameraFingerprint") != camera_fingerprint(before.get("cameraReadback") or {}) or
                    after.get("cameraFingerprint") != camera_fingerprint(after.get("cameraReadback") or {}) or
                    before.get("plannedCameraFingerprint") != camera_fingerprint(before_camera) or
                    after.get("plannedCameraFingerprint") != camera_fingerprint(after_camera)):
                    raise SystemExit("The close-up pair does not share the same verified ground-relative camera frame.")
            else:
                for key in required_camera_fields:
                    try:
                        shared_value = float(camera[key])
                        before_value = float(before_camera[key])
                        after_value = float(after_camera[key])
                    except (KeyError, TypeError, ValueError):
                        raise SystemExit("Invalid shared camera coordinate in a close-up comparison: " + key)
                    if abs(shared_value - before_value) > 0.001 or abs(shared_value - after_value) > 0.001:
                        raise SystemExit("The before/after close-up camera was not replayed exactly on " + key)
                if before.get("cameraFingerprint") != after.get("cameraFingerprint") or before.get("plannedCameraFingerprint") != after.get("plannedCameraFingerprint"):
                    raise SystemExit("The before/after close-up pair does not share the same live and planned camera fingerprints.")
            captured_distance = math.sqrt(sum((float(after_camera[key]) - float(after_camera[target])) ** 2 for key, target in
                (("x", "targetX"), ("y", "targetY"), ("z", "targetZ"))))
            if not 2.5 <= captured_distance <= 5.0:
                raise SystemExit("A shoreline-detail camera is outside the 2.5–5 metre inspection range: " + str(round(captured_distance, 2)) + " m.")
elif capture_scope == "single-surf-macro":
    selected_islands = capture_plan.get("selectedIslands") or []
    selected_profiles = capture_plan.get("selectedProfiles") or []
    if expected_frames != 1 or expected_zones != 1 or selected_islands != [1] or selected_profiles != ["surf-foam"] or len(phases) != 1:
        raise SystemExit("The one-frame surf A/B must contain exactly one Island 1 foam camera.")
    zone = zones[0]
    if int(zone.get("islandIndex", -1)) != 0 or zone.get("capturePurpose") != "surf-foam":
        raise SystemExit("The single surf A/B contains the wrong island or camera purpose.")
    if str(zone.get("id")) != "coast-island-01-surf-foam":
        raise SystemExit("The one-frame surf camera must use the canonical Island 1 foam zone.")
    if str(phases[0].get("id")) != "noon" or int(phases[0].get("hour", -1)) != 12:
        raise SystemExit("The one-frame surf capture must use noon lighting.")
    geometry = zone.get("cameraGeometry") or {}
    if geometry.get("direction") != "land-to-sea":
        raise SystemExit("The surf camera must face out from the beach toward the water.")
    camera_distance = float(geometry.get("cameraDistanceMeters", 0))
    if not 1.8 <= camera_distance <= 3.0:
        raise SystemExit("The single surf macro camera must stay between 1.8 and three metres from the breaker for a readable low-angle close-up.")
    if abs(float(zone.get("cameraSurfaceClearanceMeters", -999)) - .55) > .01:
        raise SystemExit("The candidate surf camera must be 55 cm above the rendered sand.")
    baseline_clearance = float(zone.get("baselineCameraSurfaceClearanceMeters", -999))
    if abs(baseline_clearance - .55) > .01:
        raise SystemExit("The baseline camera must be 55 cm above the 0.6.404 rendered beach surface.")
    if capture_plan.get("cameraMatching") != "ground-relative-translation-preserving-view-direction":
        raise SystemExit("The surf comparison must declare its ground-relative camera matching method.")
    if abs(float(capture_plan.get("waterTime", -999)) - 37.0) > .001:
        raise SystemExit("The comparison must keep the same mid-break wave time at t=37 seconds.")
    row = (zone.get("phases") or [])[0]
    before, after = row.get("before") or {}, row.get("after") or {}
    for capture in (before, after):
        if capture.get("cameraVerified") is not True:
            raise SystemExit("The single-frame surf image has an unverified camera.")
        if abs(float(capture.get("waterTime", -999)) - 37.0) > .01:
            raise SystemExit("A surf frame does not contain the requested frozen t=37 wave phase.")
        if int(capture.get("width", 0)) != 1704 or int(capture.get("height", 0)) != 960:
            raise SystemExit("The single-frame surf image must retain the full 1704 × 960 capture.")
        readback = capture.get("cameraReadback") or {}
        if readback.get("source") != "game-owned-capture-camera" or readback.get("captureLocked") is not True:
            raise SystemExit("The surf image did not verify the actual locked Babylon camera.")
    fields = ("x", "y", "z", "targetX", "targetY", "targetZ")
    before_camera, after_camera = before.get("camera") or {}, after.get("camera") or {}
    before_ground = float(before.get("cameraGroundY", float("nan")))
    after_ground = float(after.get("cameraGroundY", float("nan")))
    vertical_offset = before_ground - after_ground
    for field in fields:
        expected_offset = vertical_offset if field in ("y", "targetY") else 0.0
        if field not in before_camera or field not in after_camera or abs((float(before_camera[field]) - float(after_camera[field])) - expected_offset) > .001:
            raise SystemExit("The 0.6.404 and 0.6.410 surf captures do not preserve the same ground-relative view on: " + field)
    before_clearance = float(before_camera.get("y", float("nan"))) - before_ground
    after_clearance = float(after_camera.get("y", float("nan"))) - after_ground
    if abs(before_clearance - .55) > .01 or abs(after_clearance - .55) > .01:
        raise SystemExit("Both surf cameras must remain 55 cm above their own rendered beach surface.")
    if abs((float(before_camera.get("targetY")) - before_ground) - (float(after_camera.get("targetY")) - after_ground)) > .001:
        raise SystemExit("The 0.6.404 and 0.6.410 surf cameras do not preserve the same viewing direction.")
    before_live_relative = relative_camera_coordinates(before.get("cameraReadback") or {}, before_ground)
    after_live_relative = relative_camera_coordinates(after.get("cameraReadback") or {}, after_ground)
    before_plan_relative = relative_camera_coordinates(before_camera, before_ground)
    after_plan_relative = relative_camera_coordinates(after_camera, after_ground)
    if (not relative_camera_coordinates_match(before_live_relative, after_live_relative) or
        not relative_camera_coordinates_match(before_plan_relative, after_plan_relative) or
        before.get("cameraFingerprint") != camera_fingerprint(before.get("cameraReadback") or {}) or
        after.get("cameraFingerprint") != camera_fingerprint(after.get("cameraReadback") or {}) or
        before.get("plannedCameraFingerprint") != camera_fingerprint(before_camera) or
        after.get("plannedCameraFingerprint") != camera_fingerprint(after_camera)):
        raise SystemExit("The one-frame surf comparison does not have identical verified ground-relative live and planned camera frames.")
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
elif capture_scope not in ("single-view", "single-surf-macro", "island-coast-40", "island-coast-closeup-24", "island-coast-smoke-4"):
    raise SystemExit("Unknown coastal A/B capture scope: " + capture_scope)
if len(zones) != expected_zones:
    raise SystemExit("The coastal A/B zone count does not match the declared capture scope.")
if capture_plan.get("framesPerBuild") != expected_frames:
    raise SystemExit("The coastal A/B capture plan is incomplete; expected " + str(expected_frames) + " views per build.")
for build_name in ("before", "after"):
    build = manifest.get("builds", {}).get(build_name) or {}
    captures = build.get("captures") or []
    if not build.get("build") or not build.get("revision") or len(captures) != expected_frames:
        raise SystemExit("Build " + build_name + " is missing its version, exact source revision or one of " + str(expected_frames) + " original PNGs.")
if manifest["builds"]["before"]["revision"] == manifest["builds"]["after"]["revision"]:
    raise SystemExit("ANTES and DESPUÉS must reference two distinct source commits; matching human-readable version labels are allowed.")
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
    expected_water_time = float(record.get("waterTime", expected_hour))
    if abs(water_time - expected_water_time) > 0.01:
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
    relative_mode = (before.get("cameraMatching") == "ground-relative-translation-preserving-view-direction" and
                     after.get("cameraMatching") == before.get("cameraMatching"))
    if relative_mode:
        before_ground = float(before.get("cameraGroundY", float("nan")))
        after_ground = float(after.get("cameraGroundY", float("nan")))
        vertical_offset = before_ground - after_ground
        for field in fields:
            try:
                a = float(first[field])
                b = float(second[field])
            except (KeyError, TypeError, ValueError):
                raise SystemExit("Missing camera coordinate " + field + ": " + label)
            expected_offset = vertical_offset if field in ("y", "targetY") else 0.0
            if abs((a - b) - expected_offset) > 0.001:
                raise SystemExit("Ground-relative camera mismatch on " + field + ": " + label)
        before_clearance = float(first.get("y", float("nan"))) - before_ground
        after_clearance = float(second.get("y", float("nan"))) - after_ground
        before_target_height = float(first.get("targetY", float("nan"))) - before_ground
        after_target_height = float(second.get("targetY", float("nan"))) - after_ground
        if (abs(before_clearance - .55) > .01 or abs(after_clearance - .55) > .01 or
            abs(before_target_height - after_target_height) > .001):
            raise SystemExit("Ground-relative camera height or viewing direction mismatch: " + label)
        live_before = relative_camera_coordinates(before.get("cameraReadback") or {}, before_ground)
        live_after = relative_camera_coordinates(after.get("cameraReadback") or {}, after_ground)
        planned_before = relative_camera_coordinates(first, before_ground)
        planned_after = relative_camera_coordinates(second, after_ground)
        if (not relative_camera_coordinates_match(live_before, live_after) or
            not relative_camera_coordinates_match(planned_before, planned_after) or
            before.get("cameraFingerprint") != camera_fingerprint(before.get("cameraReadback") or {}) or
            after.get("cameraFingerprint") != camera_fingerprint(after.get("cameraReadback") or {}) or
            before.get("plannedCameraFingerprint") != camera_fingerprint(first) or
            after.get("plannedCameraFingerprint") != camera_fingerprint(second)):
            raise SystemExit("Ground-relative camera coordinate or fingerprint mismatch: " + label)
    else:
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
    if abs(float(before.get("waterTime", before.get("hour", -999))) - float(after.get("waterTime", after.get("hour", -999)))) > 0.01:
        raise SystemExit("Independent wave-time mismatch: " + label)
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
    "- Fases de luz: " + ", ".join(str(phase.get("id")) + " " + str(phase.get("hour")) + ":00" for phase in phases) + ((" · oleaje congelado t=" + str(capture_plan.get("waterTime")) + " s") if capture_plan.get("waterTime") is not None else ""),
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
    phase_previews = {"before": {}, "after": {}, "difference": {}, "sandDifference": {}, "sandMask": {}, "sideBySide": {}}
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
        # Single deliverable image: matched frames side by side, with the original capture resolution preserved.
        header_height = 64
        divider_width = 6
        comparison_image = Image.new("RGB", (before.width * 2 + divider_width, before.height + header_height), "#08121b")
        draw = ImageDraw.Draw(comparison_image)
        try:
            title_font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
            sub_font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
        except OSError:
            title_font = ImageFont.load_default()
            sub_font = ImageFont.load_default()
        before_build = str((manifest.get("builds", {}).get("before") or {}).get("build") or "ANTES")
        after_build = str((manifest.get("builds", {}).get("after") or {}).get("build") or "DESPUÉS")
        draw.text((24, 10), "ANTES · " + before_build, fill="#f3d9a1", font=title_font)
        draw.text((before.width + divider_width + 24, 10), "DESPUÉS · " + after_build, fill="#f3d9a1", font=title_font)
        draw.text((24, 43), "Misma cámara · misma luz · mismo oleaje", fill="#c6d4dd", font=sub_font)
        draw.text((before.width + divider_width + 24, 43), "Misma cámara · misma luz · mismo oleaje", fill="#c6d4dd", font=sub_font)
        comparison_image.paste(before, (0, header_height))
        comparison_image.paste(after, (before.width + divider_width, header_height))
        draw.rectangle((before.width, 0, before.width + divider_width - 1, before.height + header_height), fill="#d0a45f")
        side_by_side_name = zone_id + "-" + phase_id + "-one-image-ab.jpg"
        phase_previews["sideBySide"][phase_id] = save_full_resolution_preview(comparison_image, side_by_side_name)
        if capture_scope == "single-surf-macro":
            single_frame_path = root / "surf-one-frame-ab.jpg"
            comparison_image.save(single_frame_path, format="JPEG", quality=96, subsampling=0, optimize=True, progressive=True)
            row["singleFrameComparisonImage"] = "surf-one-frame-ab.jpg"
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
    comparison_name = "surf-one-frame-ab.jpg" if capture_scope == "single-surf-macro" else "comparison-" + zone_id + ".jpg"
    # Contact sheet only: it is deliberately separate from the full-resolution viewer assets.
    contact = Image.new("RGB", (contact_before[0].width * 4, contact_before[0].height * 2), "#07101b")
    for index, image in enumerate(contact_before):
        contact.paste(image, (image.width * index, 0))
    for index, image in enumerate(contact_after):
        contact.paste(image, (image.width * index, image.height))
    contact.save(root / ("contact-" + zone_id + ".jpg" if capture_scope == "single-surf-macro" else comparison_name), quality=90, optimize=True, progressive=True)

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
        "singleFrameImage": comparison_name if capture_scope == "single-surf-macro" else None,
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
    "- Antes: " + str(manifest.get("builds", {}).get("before", {}).get("build")) + " · commit " + str(manifest.get("builds", {}).get("before", {}).get("revision", ""))[:12],
    "- Después: " + str(manifest.get("builds", {}).get("after", {}).get("build")) + " · commit " + str(manifest.get("builds", {}).get("after", {}).get("revision", ""))[:12],
    "",
    "Los PNG originales de cada zona y hora se conservan en las carpetas before/ y after/."
])
manifest["zoneSummaries"] = zone_summaries
manifest["reportGeneratedAt"] = datetime.now(timezone.utc).isoformat()
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(root / "report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
print("HRAFN A/B report created: " + str(len(zones)) + " zones × four day/night phases, with horizontal wipe strips and difference maps.")
