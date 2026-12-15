#!/usr/bin/env python3
"""Create a compact visual index for all automated scene-inspection captures."""
from __future__ import annotations

import hashlib
import json
import math
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("artifacts/custom-scene-captures")
MANIFEST = OUT / "manifest.json"
THUMB_W, THUMB_H = 320, 180
LABEL_H = 54
GAP = 8
HEADER_H = 58
COLUMNS = 3
BG = (15, 20, 24)
PANEL = (31, 40, 45)
TEXT = (242, 238, 225)
MUTED = (184, 196, 195)


def main() -> None:
    if not MANIFEST.is_file():
        raise SystemExit(f"Capture manifest not found: {MANIFEST}")
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    captures = manifest.get("captures") or []

    available = []
    missing = []
    for entry in captures:
        image_path = OUT / str(entry.get("file", ""))
        if image_path.is_file():
            available.append((entry, image_path))
        else:
            missing.append(str(entry.get("file", "")))
    available.sort(key=lambda pair: (
        str(pair[0].get("zoneId") or ""),
        str((pair[0].get("subject") or {}).get("code") or ""),
        str(pair[0].get("inspectionPurpose") or ""),
        str(pair[0].get("id") or ""),
    ))

    rows = max(1, math.ceil(len(available) / COLUMNS))
    tile_w = THUMB_W
    tile_h = LABEL_H + THUMB_H
    width = COLUMNS * tile_w + (COLUMNS - 1) * GAP
    height = HEADER_H + GAP + rows * (tile_h + GAP)
    sheet = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
    except OSError:
        font = ImageFont.load_default()
    gallery_dir = OUT / "gallery"
    gallery_dir.mkdir(parents=True, exist_ok=True)
    gallery_thumb_dir = gallery_dir / "thumbs"
    gallery_thumb_dir.mkdir(parents=True, exist_ok=True)
    gallery_items = []
    purpose_labels = {
        "zone-overview": "Panorámica",
        "zone-water-overview": "Panorámica desde el agua",
        "structure-high-oblique": "Vista elevada",
        "structure-low-oblique": "Vista a nivel",
        "structure-water-observation": "Vista desde el agua",
    }

    build = manifest.get("build") or "unknown build"
    draw.text((8, 8), f"EL SIN NOMBRE · AUTOMATED SCENE INSPECTION · {len(available)} CAPTURES",
              fill=TEXT, font=font)
    draw.text((8, 28), f"Build: {build} · read-only scene capture · grouped by zone and object",
              fill=MUTED, font=font)

    if not available:
        draw.text((12, HEADER_H + 18), "No hay capturas PNG disponibles. Consulta manifest.json y los fallos de ejecución.", fill=TEXT, font=font)

    for index, (entry, image_path) in enumerate(available):
        col, row = index % COLUMNS, index // COLUMNS
        x = col * (tile_w + GAP)
        y = HEADER_H + GAP + row * (tile_h + GAP)
        draw.rounded_rectangle((x, y, x + tile_w - 1, y + LABEL_H - 1),
                               radius=3, fill=PANEL)
        subject = entry.get("subject") or {}
        zone = entry.get("zoneLabel") or entry.get("zoneId") or "manual camera"
        purpose = entry.get("inspectionPurpose") or "manual-camera"
        title = str(subject.get("name") or zone)
        code = str(subject.get("code") or entry.get("id") or "")
        purpose_label = purpose_labels.get(purpose, purpose.replace("-", " ").capitalize())
        line1 = f"{title}  [{code}]"
        line2 = f"{purpose_label} · {zone}"
        draw.text((x + 7, y + 5), line1, fill=TEXT, font=font)
        draw.text((x + 7, y + 27), line2, fill=MUTED, font=font)
        safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "-", str(entry.get("id") or code or f"capture-{index+1}")).strip("-")[:100]
        gallery_filename = (safe_name or f"capture-{index+1}") + ".jpg"
        gallery_path = gallery_dir / gallery_filename
        with Image.open(image_path) as source:
            original = source.convert("RGB")
            original_size = original.size
            original.save(gallery_path, format="JPEG", quality=94, optimize=True, progressive=True, subsampling=0)
            image_digest = hashlib.sha256(gallery_path.read_bytes()).hexdigest()
            thumb = original.copy()
            thumb.thumbnail((THUMB_W, THUMB_H), Image.Resampling.LANCZOS)
            thumbnail_path = gallery_thumb_dir / gallery_filename
            thumb.save(thumbnail_path, format="JPEG", quality=78, optimize=True, progressive=True)
            tile = Image.new("RGB", (THUMB_W, THUMB_H), BG)
            tile.paste(thumb, ((THUMB_W - thumb.width) // 2, (THUMB_H - thumb.height) // 2))
            sheet.paste(tile, (x, y + LABEL_H))
        subject_name = str(subject.get("name") or title)
        if "water" in purpose:
            category, category_label = "water", "Desde el agua"
        elif "overview" in purpose:
            category, category_label = "panorama", "Panorámica"
        elif "structure" in purpose:
            category, category_label = "structures", "Estructuras"
        else:
            category, category_label = "other", "Otras vistas"
        gallery_items.append({
            "id": str(entry.get("id") or safe_name),
            "file": "gallery/" + gallery_filename,
            "thumbnail": "gallery/thumbs/" + gallery_filename,
            "title": subject_name,
            "subject": subject_name,
            "code": str(subject.get("code") or ""),
            "zone": str(zone),
            "zoneId": str(entry.get("zoneId") or ""),
            "purpose": purpose,
            "purposeLabel": purpose_label,
            "category": category,
            "categoryLabel": category_label,
            "capturedAt": entry.get("capturedAt"),
            "time": entry.get("time"),
            "tide": entry.get("tide"),
            "cameraVerified": bool(entry.get("cameraVerified")),
            "camera": entry.get("camera"),
            "worldTarget": entry.get("worldTarget"),
            "width": original_size[0],
            "height": original_size[1],
            "bytes": gallery_path.stat().st_size,
            "sha256": image_digest
        })
        draw.rectangle((x, y + LABEL_H, x + THUMB_W - 1, y + LABEL_H + THUMB_H - 1),
                       outline=(100, 115, 120), width=1)

    planned = int(manifest.get("expandedShotCount") or manifest.get("requestedPlanCount") or len(captures))
    failed_count = len(manifest.get("failures") or []) + len(missing)
    gallery_failures = list(manifest.get("failures") or []) + [
        {"id": None, "file": filename, "error": "El archivo PNG no existe en el directorio de capturas."}
        for filename in missing
    ]
    gallery_index = {
        "schema": 2,
        "build": build,
        "capturedAt": manifest.get("capturedAt"),
        "finishedAt": manifest.get("finishedAt"),
        "viewport": manifest.get("viewport") or {},
        "planned": planned,
        "captured": len(gallery_items),
        "failed": failed_count,
        "unattempted": max(0, planned - len(gallery_items) - failed_count),
        "complete": len(gallery_items) == planned and failed_count == 0,
        "items": gallery_items,
        "failures": gallery_failures,
        "missingFiles": missing,
    }
    (OUT / "gallery-index.json").write_text(
        json.dumps(gallery_index, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    target = OUT / "contact-sheet.png"
    sheet.save(target, format="PNG", optimize=True)
    summary = {
        "schema": 1,
        "manifest": str(MANIFEST),
        "contactSheet": target.name,
        "successfulCaptures": len(available),
        "missingCaptureFiles": missing,
        "captureFailures": manifest.get("failures") or [],
        "consoleErrors": manifest.get("consoleErrors") or [],
        "pageErrors": manifest.get("pageErrors") or [],
        "zones": manifest.get("zoneInspections") or [],
        "sceneInspection": manifest.get("initialPhysicalAudit") or {},
        "unifiedInspection": manifest.get("unifiedInspection") or {},
        "captures": manifest.get("captureIndex") or [],
        "gallery": gallery_index,
    }
    (OUT / "vision-review-index.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    inspection = manifest.get("initialPhysicalAudit") or {}
    counts = inspection.get("counts") or {}
    candidates = inspection.get("structuralCandidates") or []
    errors = inspection.get("errors") or {}
    report_lines = [
        "# EL SIN NOMBRE — Informe único de inspección",
        "",
        f"- Build: **{build}**",
        f"- Fecha: **{manifest.get('capturedAt') or 'no disponible'}**",
        "- Modo: inspección de lectura; no mueve, oculta ni elimina construcciones",
        f"- Capturas correctas: **{len(available)} / {len(captures)}**",
        f"- Islas: **{counts.get('islands', 'no disponible')}**",
        f"- Objetos estructurales candidatos: **{counts.get('structuralCandidates', len(candidates))}**",
        f"- Cabañas registradas: **{counts.get('huts', 'no disponible')}**",
        f"- Campamentos: **{counts.get('camps', 'no disponible')}**",
        f"- Guarniciones: **{counts.get('garrisons', 'no disponible')}**",
        "",
        f"- Preparación de texturas: **{(manifest.get('readiness') or {}).get('verdict', 'no disponible')}**",
        f"- Escena lista para captura: **{(manifest.get('readiness') or {}).get('ready', 'no disponible')}**",
        f"- Marea registrada: **{((inspection.get('water') or {}).get('debugSnapshot') or {}).get('tide', {}).get('mode', 'no disponible')}**",
        f"- Cámara inicial: **{((inspection.get('water') or {}).get('debugSnapshot') or {}).get('camera', {}).get('position', 'no disponible')}**",
        f"- FPS: **{((inspection.get('water') or {}).get('debugSnapshot') or {}).get('fps', 'no disponible')}**",
        "## Punto de observación y zonas",
        "",
    ]
    for zone in manifest.get("zoneInspections") or []:
        point = zone.get("observationPoint") or {}
        report_lines.append(
            f"- **{zone.get('label') or zone.get('id')}** — centro {zone.get('center')}; "
            f"radio {zone.get('radiusMeters')} m; cámara en agua {point or 'no configurada'}; "
            f"candidatos {zone.get('candidateCount')}; seleccionados {zone.get('selectedTargetCount')}; "
            f"vistas generadas {zone.get('generatedShotCount')}."
        )
        omitted = zone.get("omittedTargets") or []
        if omitted:
            report_lines.append("  - Estructuras detectadas que requieren otra pasada: " +
                                ", ".join(f"{item.get('name')} ({item.get('code')})" for item in omitted))
    report_lines.extend(["", "## Estructuras detectadas", "",
                         "| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Base | Altura | Mallas | Fuente |",
                         "|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|"])
    for item in candidates:
        pos = item.get("position") or {}
        bounds = item.get("bounds") or {}
        report_lines.append(
            f"| {item.get('code') or 'pendiente'} | {item.get('nativeId') or item.get('uniqueId') or '—'} | "
            f"{str(item.get('name') or 'sin nombre').replace('|', '/')} | "
            f"{item.get('kind') or item.get('structuralRole') or 'sin clasificar'} | "
            f"{item.get('island') or 'sin isla'} | {pos.get('x', '—')} | {pos.get('y', '—')} | {pos.get('z', '—')} | "
            f"{bounds.get('bottomY', '—')} | {bounds.get('topY', '—')} | "
            f"{item.get('meshCount', '—')} | {item.get('source', '—')} |"
        )
    report_lines.extend(["", "## Estado de las comprobaciones", ""])
    for key, duration in (inspection.get("phaseTimingsMs") or {}).items():
        report_lines.append(f"- {key}: {duration} ms")
    if errors:
        report_lines.extend(["", "### Errores de secciones", ""])
        for key, error in errors.items():
            report_lines.append(f"- **{key}:** {str(error).splitlines()[0]}")
    if missing:
        report_lines.extend(["", "### Capturas ausentes", ""])
        report_lines.extend(f"- {name}" for name in missing)
    failures = manifest.get("failures") or []
    if failures:
        report_lines.extend(["", "### Fallos de cámara", ""])
        for failure in failures:
            report_lines.append(f"- **{failure.get('id', 'sin ID')}:** {str(failure.get('error', 'error desconocido')).splitlines()[0]}")
    if manifest.get("consoleErrors") or manifest.get("pageErrors"):
        report_lines.extend(["", "### Errores de consola o página", ""])
        report_lines.extend(f"- Consola: {error}" for error in (manifest.get("consoleErrors") or []))
        report_lines.extend(f"- Página: {error}" for error in (manifest.get("pageErrors") or []))
    report_lines.extend(["", "## Archivos incluidos", "",
                         "- contact-sheet.png: índice visual completo en columnas legibles",
                         "- gallery-index.json: catálogo de capturas con categorías, cámara y rutas JPEG completas",
                         "- gallery/: imágenes JPEG individuales de alta resolución, sin recortar",
                         "- gallery/thumbs/: miniaturas ligeras para la galería de navegación",
                         "- vision-review-index.json: inventario, diagnósticos, zonas y relación completa de capturas",
                         "- manifest.json: datos originales de ejecución y telemetría",
                         "- PNG individuales: cada cámara con su identificador y objetivo", ""])
    (OUT / "inspection-report.md").write_text("\n".join(report_lines), encoding="utf-8")
    print(f"SCENE CONTACT SHEET OK: {target} ({width}x{height}; {len(available)} captures)")
    print(f"SCENE GALLERY OK: {len(gallery_items)}/{planned} full-resolution JPEGs in {gallery_dir}")
    if missing:
        print("WARN Missing PNGs: " + ", ".join(missing))


if __name__ == "__main__":
    main()
