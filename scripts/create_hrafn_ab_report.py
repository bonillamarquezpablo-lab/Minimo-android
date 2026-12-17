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
if (manifest.get("captureIntegrity") or {}).get("status") != "verified":
    raise SystemExit("La comparación no supera la puerta de integridad; no se generará una galería válida.");
phase_ids = [str(phase["id"]) for phase in phases]
preview_dir = root / "previews"
preview_dir.mkdir(parents=True, exist_ok=True)
contact_sheet_width = 480
preview_jpeg_quality = 95
zone_summaries = []

def safe_id(value):
    text = re.sub(r"[^a-zA-Z0-9_-]", "-", str(value or "zone"))
    return text[:48] or "zone"

def load_rgb(capture, zone_id, phase_id, side):
    relative = str(capture.get("file") or "")
    path = (root / relative).resolve()
    if root.resolve() not in path.parents or not path.is_file():
        raise SystemExit("Missing or unsafe comparison image: " + str(path))
    raw = path.read_bytes()
    expected_hash = str(capture.get("sha256") or "").lower()
    actual_hash = hashlib.sha256(raw).hexdigest()
    if not re.fullmatch(r"[a-f0-9]{64}", expected_hash) or actual_hash != expected_hash:
        raise SystemExit("SHA-256 mismatch for " + zone_id + "/" + phase_id + "/" + side)
    with Image.open(path) as image:
        image.verify()
    with Image.open(path) as image:
        if image.format != "PNG":
            raise SystemExit("Original evidence must remain a PNG: " + relative)
        if image.width != int(capture.get("width") or 0) or image.height != int(capture.get("height") or 0):
            raise SystemExit("PNG dimension metadata mismatch: " + relative)
        if image.width < 640 or image.height < 360:
            raise SystemExit("PNG dimensions below evidence minimum: " + relative)
        rgb = image.convert("RGB")
    gray = rgb.convert("L")
    deviation = ImageStat.Stat(gray).stddev[0]
    histogram = gray.histogram()
    populated_bins = sum(1 for count in histogram if count > 0)
    mean_luminance = ImageStat.Stat(gray).mean[0]
    if deviation < 4.0 or populated_bins < 24 or mean_luminance < 2.0 or mean_luminance > 253.0:
        raise SystemExit("Blank, flat or corrupted-looking frame rejected: " + relative +
                         " (stddev=" + str(round(deviation, 2)) +
                         ", bins=" + str(populated_bins) +
                         ", mean=" + str(round(mean_luminance, 2)) + ")")
    return rgb

def ensure_synced_pair(before, after, zone_id, phase_id, manifest_seed):
    for side, capture in (("before", before), ("after", after)):
        if capture.get("cameraVerified") is not True:
            raise SystemExit("Camera verification missing for " + zone_id + "/" + phase_id + "/" + side)
        barrier = capture.get("frameBarrier") or {}
        if barrier.get("ready") is not True:
            raise SystemExit("Babylon render-frame barrier missing for " + zone_id + "/" + phase_id + "/" + side)
        if int(capture.get("captureSeed", -1)) != int(manifest_seed):
            raise SystemExit("Capture seed mismatch for " + zone_id + "/" + phase_id + "/" + side)
    if before.get("width") != after.get("width") or before.get("height") != after.get("height"):
        raise SystemExit("Viewport mismatch in " + zone_id + "/" + phase_id)
    if before.get("hour") != after.get("hour") or before.get("tide") != after.get("tide"):
        raise SystemExit("Clock or tide mismatch in " + zone_id + "/" + phase_id)
    before_view = (before.get("cameraReadback") or {})
    after_view = (after.get("cameraReadback") or {})
    for key in ("camera", "target"):
        for axis in ("x", "y", "z"):
            a = (before_view.get(key) or {}).get(axis)
            b = (after_view.get(key) or {}).get(axis)
            if a is None or b is None or abs(float(a) - float(b)) > 0.20:
                raise SystemExit("Actual camera " + key + "." + axis + " mismatch in " + zone_id + "/" + phase_id)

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
    "- Horas por zona: Amanecer 06:00, mediodía 12:00, atardecer 18:00 y noche 00:00",
    "- Renderer: " + str(manifest.get("renderer", "not recorded")),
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
        ensure_synced_pair(row["before"], row["after"], zone_id, phase_id, manifest.get("captureSeed"))
        before = load_rgb(row["before"], zone_id, phase_id, "before")
        after = load_rgb(row["after"], zone_id, phase_id, "after")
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
            "edgeEnergyDeltaPct": round(edge_delta, 2) if edge_delta is not None else None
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
manifest["zoneSummaries"] = zone_summaries
manifest["reportGeneratedAt"] = datetime.now(timezone.utc).isoformat()
manifest["captureIntegrity"]["reportValidation"] = {
    "status": "verified",
    "pngSha256": "all originals rehashed",
    "dimensions": "matched across every A/B pair",
    "pixelVariance": "all frames passed non-blank checks",
    "cameraClockTide": "all pairs synchronized"
}
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(root / "report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
print("HRAFN A/B report created: " + str(len(zones)) + " zones × four day/night phases, with horizontal wipe strips and difference maps.")
