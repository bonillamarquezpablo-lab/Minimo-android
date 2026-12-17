#!/usr/bin/env python3
import hashlib
import json
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageStat

root = Path(sys.argv[1] if len(sys.argv) > 1 else "artifacts/hrafn-before-after")
manifest_path = root / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
phases = manifest.get("phases") or []
zones = manifest.get("zones") or []
if len(phases) != 4:
    raise SystemExit("Expected four complete day/night comparison phases.")
if not zones:
    raise SystemExit("No se encontró ninguna zona para la comparación visual.")
phase_ids = [str(phase["id"]) for phase in phases]
preview_dir = root / "previews"
preview_dir.mkdir(parents=True, exist_ok=True)
contact_sheet_width = 480
preview_jpeg_quality = 95
zone_summaries = []
capture_quality = []

def safe_id(value):
    text = re.sub(r"[^a-zA-Z0-9_-]", "-", str(value or "zone"))
    return text[:48] or "zone"

def safe_capture_path(relative):
    candidate = (root / str(relative or "")).resolve()
    root_resolved = root.resolve()
    if candidate == root_resolved or root_resolved not in candidate.parents:
        raise SystemExit("Capture path escapes the evidence directory: " + str(relative))
    if not candidate.is_file():
        raise SystemExit("Missing comparison image: " + str(candidate))
    return candidate


def validate_capture(record, label):
    if not isinstance(record, dict):
        raise SystemExit("Missing capture metadata: " + label)
    if record.get("cameraVerified") is not True:
        raise SystemExit("Camera was not verified: " + label)
    barrier = record.get("frameBarrier") or {}
    before_frame = barrier.get("before")
    after_frame = barrier.get("after")
    if barrier.get("method") != "babylon-render-loop-frame-counter" or not isinstance(before_frame, (int, float)) or not isinstance(after_frame, (int, float)) or after_frame <= before_frame:
        raise SystemExit("No newly presented Babylon render frame was verified: " + label)
    path = safe_capture_path(record.get("file"))
    expected_hash = str(record.get("sha256") or "").lower()
    if not re.fullmatch(r"[a-f0-9]{64}", expected_hash):
        raise SystemExit("Missing or invalid SHA-256 for capture: " + label)
    actual_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    if actual_hash != expected_hash:
        raise SystemExit("Capture SHA-256 mismatch; file may be corrupted or replaced: " + label)
    try:
        with Image.open(path) as source:
            if source.format != "PNG":
                raise SystemExit("Capture is not a PNG: " + label)
            source.verify()
        with Image.open(path) as source:
            image = source.convert("RGB")
    except SystemExit:
        raise
    except Exception as error:
        raise SystemExit("Cannot decode capture " + label + ": " + str(error))
    png = record.get("png") or {}
    if image.width < 640 or image.height < 360:
        raise SystemExit("Capture resolution is too small: " + label + " " + str(image.size))
    if int(png.get("width") or 0) != image.width or int(png.get("height") or 0) != image.height:
        raise SystemExit("PNG dimensions do not match the capture manifest: " + label)
    extrema = image.convert("L").resize((160, 90), Image.Resampling.BILINEAR).getextrema()
    gray_stats = ImageStat.Stat(image.convert("L").resize((160, 90), Image.Resampling.BILINEAR))
    if extrema[1] - extrema[0] < 9 or not gray_stats.stddev or gray_stats.stddev[0] < 1.5:
        raise SystemExit("Capture appears blank, frozen or uniformly rendered: " + label)
    return image, {
        "width": image.width,
        "height": image.height,
        "sha256": actual_hash,
        "bytes": path.stat().st_size,
        "grayStdDev": round(gray_stats.stddev[0], 3),
        "grayRange": int(extrema[1] - extrema[0]),
        "method": record.get("method"),
        "renderFrameDelta": int(after_frame - before_frame)
    }


def camera_sync_delta(before_record, after_record):
    before_view = before_record.get("cameraReadback") or {}
    after_view = after_record.get("cameraReadback") or {}
    deltas = []
    for key in ("camera", "target"):
        left = before_view.get(key) or {}
        right = after_view.get(key) or {}
        if not all(name in left and name in right for name in ("x", "y", "z")):
            raise SystemExit("A/B camera readback is incomplete: " + key)
        deltas.append(math.sqrt(sum((float(left[axis]) - float(right[axis])) ** 2 for axis in ("x", "y", "z"))))
    maximum = max(deltas)
    if maximum > 0.20:
        raise SystemExit("A/B camera mismatch exceeds 20 cm: " + str(round(maximum, 4)) + " m")
    return round(maximum, 4)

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
    "- Integridad de capturas: SHA-256, dimensiones, contenido visual y fotograma de render verificados",
    "- Horas por zona: Amanecer 06:00, mediodía 12:00, atardecer 18:00 y noche 00:00",
    "- Renderer: " + str(manifest.get("renderer", "not recorded")),
    "- Validación A/B: " + str(len(zones) * len(phases)) + " parejas con cámara y render verificados",
    "",
    "ANTES y DESPUÉS usan la misma cámara, zona, semilla y hora en ambos builds. Los originales completos se conservan en before/ y after/.",
    "",
    "| Zona | Isla | Horas comparadas | Diferencia media de píxeles | Vista |",
    "|---|---:|---:|---:|---|"
]

for zone in zones:
    zone_id = safe_id(zone.get("id"))
    zone_label = str(zone.get("label") or zone_id)
    phase_rows = {str(row.get("id")): row for row in (zone.get("phases") or [])}
    contact_before = []
    contact_after = []
    phase_stats = []
    phase_previews = {"before": {}, "after": {}, "difference": {}}
    before_size = None

    for phase in phases:
        phase_id = str(phase["id"])
        row = phase_rows.get(phase_id)
        if not row or not row.get("before") or not row.get("after"):
            raise SystemExit("Missing before/after record for zone " + zone_id + " · " + phase_id)
        before_record = row["before"]
        after_record = row["after"]
        before, before_validation = validate_capture(before_record, zone_id + "/" + phase_id + " ANTES")
        after, after_validation = validate_capture(after_record, zone_id + "/" + phase_id + " DESPUÉS")
        camera_delta = camera_sync_delta(before_record, after_record)
        capture_quality.extend((before_validation, after_validation))
        row["captureValidation"] = {
            "before": before_validation,
            "after": after_validation,
            "cameraSyncDeltaMeters": camera_delta,
            "cameraVerified": True,
            "renderFrameBarrierVerified": True
        }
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
            "cameraSyncDeltaMeters": camera_delta,
            "beforeGrayStdDev": before_validation["grayStdDev"],
            "afterGrayStdDev": after_validation["grayStdDev"]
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
        contact_before.append(make_contact_preview(before))
        contact_after.append(make_contact_preview(after))

        report_lines.append(
            "| " + zone_label + " · " + phase_id + " | " +
            str(zone.get("islandIndex", "—")) + " | " + str(phase.get("hour")) +
            ":00 | " + str(round(changed_ratio * 100, 2)) + "% | " +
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

    average_changed = sum(phase_stats) / len(phase_stats)
    zone_summaries.append({
        "id": zone_id,
        "label": zone_label,
        "islandIndex": zone.get("islandIndex"),
        "phases": len(phase_stats),
        "averageChangedPixelRatio": round(average_changed, 6),
        "phasePreviews": phase_previews,
        "comparisonImage": comparison_name
    })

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
    "## Interpretación",
    "",
    "El barrido horizontal muestra la misma escena antes y después. El mapa de diferencias amplifica los píxeles modificados. Los cambios pueden proceder de geometría, materiales, iluminación, vegetación o animación; requieren revisión visual y no equivalen por sí solos a una valoración automática de calidad.",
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
expected_pairs = len(zones) * len(phases)
recorded_before = sum(len((build or {}).get("captures") or []) for build in [manifest.get("builds", {}).get("before")])
recorded_after = sum(len((build or {}).get("captures") or []) for build in [manifest.get("builds", {}).get("after")])
if recorded_before != expected_pairs or recorded_after != expected_pairs or len(capture_quality) != expected_pairs * 2:
    raise SystemExit("Capture completeness failure: expected " + str(expected_pairs) +
                     " A/B pairs, got before=" + str(recorded_before) +
                     " after=" + str(recorded_after) + " validatedImages=" + str(len(capture_quality)))
manifest["captureValidation"] = {
    "status": "passed",
    "expectedPairs": expected_pairs,
    "verifiedPairs": expected_pairs,
    "verifiedImages": len(capture_quality),
    "blankOrCorruptImages": 0,
    "sha256VerifiedImages": sum(1 for item in capture_quality if item.get("sha256")),
    "renderFrameBarriersVerified": sum(1 for item in capture_quality if item.get("renderFrameDelta", 0) > 0),
    "minimumGrayStdDev": min(item["grayStdDev"] for item in capture_quality),
    "minimumGrayRange": min(item["grayRange"] for item in capture_quality)
}
manifest["zoneSummaries"] = zone_summaries
manifest["reportGeneratedAt"] = datetime.now(timezone.utc).isoformat()
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(root / "report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
print("HRAFN A/B report created: " + str(len(zones)) + " zones × four day/night phases, with horizontal wipe strips and difference maps.")
