#!/usr/bin/env python3
import json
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
preview_width = 480
zone_summaries = []

def safe_id(value):
    text = re.sub(r"[^a-zA-Z0-9_-]", "-", str(value or "zone"))
    return text[:48] or "zone"

def load_rgb(relative):
    path = root / relative
    if not path.is_file():
        raise SystemExit("Missing comparison image: " + str(path))
    with Image.open(path) as image:
        return image.convert("RGB")

def fit_preview(image):
    scale = min(1.0, preview_width / image.width)
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)

report_lines = [
    "# EL SIN NOMBRE — Comparación visual por zonas y horas",
    "",
    "- Método: " + str(manifest.get("method", "same-seed same-camera A/B capture")),
    "- Semilla determinista: " + str(manifest.get("captureSeed", "not recorded")),
    "- Zonas revisadas: " + str(len(zones)),
    "- Horas por zona: Amanecer 06:00, mediodía 12:00, atardecer 18:00 y noche 00:00",
    "- Renderer: " + str(manifest.get("renderer", "not recorded")),
    "- Perfil visual de captura: " + json.dumps(manifest.get("builds", {}).get("after", {}).get("captureVisualProfile", {}), ensure_ascii=False),
    "",
    "ANTES y DESPUÉS usan la misma cámara, zona, semilla y hora. Cada build conserva su propio renderizador nativo salvo que se solicite explícitamente el perfil high-depth. El porcentaje de cambio visible ignora variaciones por píxel inferiores a 12/255; el porcentaje sin umbral se conserva en los datos brutos.",
    "",
    "| Zona | Isla | Horas comparadas | Píxeles con cambio visible (Δ ≥ 12/255) | Vista |",
    "|---|---:|---:|---:|---|"
]

for zone in zones:
    zone_id = safe_id(zone.get("id"))
    zone_label = str(zone.get("label") or zone_id)
    phase_rows = {str(row.get("id")): row for row in (zone.get("phases") or [])}
    before_previews = []
    after_previews = []
    difference_previews = []
    phase_stats = []
    phase_previews = {"before": {}, "after": {}, "difference": {}}
    before_size = None

    for phase in phases:
        phase_id = str(phase["id"])
        row = phase_rows.get(phase_id)
        if not row or not row.get("before") or not row.get("after"):
            raise SystemExit("Missing before/after record for zone " + zone_id + " · " + phase_id)
        before = load_rgb(row["before"]["file"])
        after = load_rgb(row["after"]["file"])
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
        pixel_change_threshold = 12
        raw_changed_pixels = sum(histogram[1:])
        raw_changed_ratio = raw_changed_pixels / max(1, total_pixels)
        # Ignore tiny per-pixel shifts when reporting visible changes; keep the raw ratio for audit.
        changed_pixels = sum(histogram[pixel_change_threshold:])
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
            "pixelChangeThreshold": pixel_change_threshold,
            "changedPixelRatio": round(changed_ratio, 6),
            "rawChangedPixels": raw_changed_pixels,
            "rawChangedPixelRatio": round(raw_changed_ratio, 6),
            "meanAbsoluteRgbDelta": round(mean_rgb_delta, 4),
            "beforeEdgeEnergy": round(before_edge, 4),
            "afterEdgeEnergy": round(after_edge, 4),
            "edgeEnergyDeltaPct": round(edge_delta, 2) if edge_delta is not None else None
        }
        phase_stats.append(changed_ratio)

        before_previews.append(fit_preview(before))
        after_previews.append(fit_preview(after))
        difference_previews.append(fit_preview(enhanced))

        # Keep one full-resolution JPEG for every side and difference map.
        # The Inspector gallery consumes these phase-specific assets directly;
        # compact strips remain available for the report overview.
        for kind, image in (("before", before), ("after", after), ("difference", enhanced)):
            phase_filename = zone_id + "-" + phase_id + "-" + kind + ".png"
            image.convert("RGB").save(
                preview_dir / phase_filename,
                format="PNG",
                optimize=False,
                compress_level=6
            )
            phase_previews[kind][phase_id] = phase_filename

        report_lines.append(
            "| " + zone_label + " · " + phase_id + " | " +
            str(zone.get("islandIndex", "—")) + " | " + str(phase.get("hour")) +
            ":00 | " + str(round(changed_ratio * 100, 2)) + "% | " +
            "before/after + wipe |"
        )

    def save_strip(images, name):
        if not images:
            raise SystemExit("Cannot create an empty comparison preview: " + name)
        width, height = images[0].size
        strip = Image.new("RGB", (width * len(images), height), "#07101b")
        for index, image in enumerate(images):
            if image.size != (width, height):
                raise SystemExit("Preview frame size mismatch in zone " + zone_id)
            strip.paste(image, (width * index, 0))
        target = preview_dir / name
        strip.save(target, quality=84, optimize=True, progressive=True)
        return target.name

    zone_previews = {
        "before": save_strip(before_previews, zone_id + "-before.jpg"),
        "after": save_strip(after_previews, zone_id + "-after.jpg"),
        "difference": save_strip(difference_previews, zone_id + "-difference.jpg")
    }
    zone["previews"] = zone_previews
    zone["phasePreviews"] = phase_previews
    comparison_name = "comparison-" + zone_id + ".jpg"
    # A compact report sheet: first row BEFORE, second row AFTER, four hours left to right.
    first = Image.new("RGB", (before_previews[0].width * 4, before_previews[0].height * 2), "#07101b")
    for index, image in enumerate(before_previews):
        first.paste(image, (image.width * index, 0))
    for index, image in enumerate(after_previews):
        first.paste(image, (image.width * index, image.height))
    first.save(root / comparison_name, quality=88, optimize=True)

    average_changed = sum(phase_stats) / len(phase_stats)
    zone_summaries.append({
        "id": zone_id,
        "label": zone_label,
        "islandIndex": zone.get("islandIndex"),
        "phases": len(phase_stats),
        "averageChangedPixelRatio": round(average_changed, 6),
        "previews": zone_previews,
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
    "Los PNG originales de cada zona y hora se conservan sin pérdida en before/ y after/. Las imágenes por fase del visor también se exportan como PNG sin compresión JPEG."
])
manifest["zoneSummaries"] = zone_summaries
manifest["reportGeneratedAt"] = datetime.now(timezone.utc).isoformat()
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(root / "report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")
print("HRAFN A/B report created: " + str(len(zones)) + " zones × four day/night phases, with horizontal wipe strips and difference maps.")
