#!/usr/bin/env python3
"""Build an autonomous same-origin GitHub Pages package for EL SIN NOMBRE."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError
import base64
import hashlib
import json
import math
import os
import re
import struct
import shutil
import threading
import subprocess
import sys
import tempfile
import time
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
VERSION_FILE = ROOT / "VERSION"
VERSION_TOKEN = "__ELSN_GAME_VERSION__"


def read_game_version() -> str:
    try:
        version = VERSION_FILE.read_text(encoding="utf-8").strip()
    except OSError as error:
        raise SystemExit(f"No se pudo leer la versión oficial {VERSION_FILE}: {error}")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise SystemExit(f"VERSION debe contener una versión semántica X.Y.Z; recibida: {version!r}")
    return version


GAME_VERSION = read_game_version()
USER_AGENT = f"EL-SIN-NOMBRE-WebBuild/{GAME_VERSION} (+https://github.com/bonillamarquezpablo-lab/Minimo-android)"
BABYLON_VERSION = "9.35.0"
TIMEOUT = 90

# Public redistributable dependencies: Babylon.js (Apache-2.0), models/audio (CC0).
DOWNLOADS = {
    "assets/vendor/babylon.js": (
        f"https://cdn.babylonjs.com/v{BABYLON_VERSION}/babylon.js", 500_000, "script"
    ),
    "assets/vendor/babylonjs.loaders.min.js": (
        f"https://cdn.babylonjs.com/v{BABYLON_VERSION}/loaders/babylonjs.loaders.min.js", 20_000, "script"
    ),
    "assets/vendor/meshopt_decoder.js": (
        "https://cdn.babylonjs.com/meshopt_decoder.js", 2_000, "script"
    ),
    # Grab3D publishes each rigged variant in its own `<slug>-rigged` package,
    # separate from the static model package, as declared by its rigged.files API.
    "assets/models/viking-rigged.glb": (
        "https://grab3d.com/dl/viking-rigged/viking-rigged.glb", 1_000_000, "glb"
    ),
    "assets/models/armored-knight-rigged.glb": (
        "https://grab3d.com/dl/armored-knight-rigged/armored-knight-rigged.glb", 1_000_000, "glb"
    ),
    "assets/models/man-base-character-rigged.glb": (
        "https://grab3d.com/dl/man-base-character-rigged/man-base-character-rigged.glb", 1_000_000, "glb"
    ),
    "assets/downloads/Ground060_2K-JPG.zip": (
        "https://ambientcg.com/get?file=Ground060_2K-JPG.zip", 1_000_000, "zip"
    ),
    "assets/models/Seagull.glb": (
        "https://polyfork.dev/cdn/herring-gull-base.glb", 500_000, "glb"
    ),
    "assets/models/forest/mature-scots-pine-tree.glb": (
        "https://files.innerscene.com/library/mature-scots-pine-tree-280307e1/e52dca598822dfa9ffa9/mature-scots-pine-tree.glb", 500_000, "glb"
    ),
    "assets/models/forest/mature-norway-spruce-tree.glb": (
        "https://files.innerscene.com/library/mature-norway-spruce-tree-48c2566f/a285b3017c941e802efc/mature-norway-spruce-tree.glb", 500_000, "glb"
    ),
    "assets/models/forest/oak-textured.glb": (
        "https://grab3d.com/dl/oak-tree/oak-tree.glb", 1_500_000, "glb"
    ),
    "assets/models/wildlife/Deer.glb": (
        "https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/0128ca510d653bb04d6d1e4885bd8890b5050b4f/public/glb/animals_pack/Deer.glb", 100_000, "glb"
    ),
    "assets/models/wildlife/Stag.glb": (
        "https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/0128ca510d653bb04d6d1e4885bd8890b5050b4f/public/glb/animals_pack/Stag.glb", 100_000, "glb"
    ),
    "assets/models/wildlife/Wolf.glb": (
        "https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/0128ca510d653bb04d6d1e4885bd8890b5050b4f/public/glb/animals_pack/Wolf.glb", 100_000, "glb"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/leaves01.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/leaves01.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/leaves02.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/leaves02.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/mud02.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/mud02.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/gravel.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/gravel.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/stone01.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/stone01.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/wood01.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/wood01.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/wood02.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/wood02.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-footsteps/wood03.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-footsteps/wood03.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-battle/battle_sound_effects/swish_2.wav": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-battle/battle_sound_effects/swish_2.wav", 5_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-battle/battle_sound_effects/swish_3.wav": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-battle/battle_sound_effects/swish_3.wav", 5_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/oga-battle/battle_sound_effects/swish_4.wav": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/oga-battle/battle_sound_effects/swish_4.wav", 5_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/impact-sounds/impactMetal_medium_000.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/impact-sounds/impactMetal_medium_000.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/impact-sounds/impactMetal_medium_003.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/impact-sounds/impactMetal_medium_003.ogg", 2_000, "audio"
    ),
    "assets/audio/cc0-game-sfx/impact-sounds/impactMetal_heavy_001.ogg": (
        "https://raw.githubusercontent.com/Mcamento8/open-game-sfx-index/main/audio/impact-sounds/impactMetal_heavy_001.ogg", 2_000, "audio"
    ),
    "assets/audio/kenney-rpg-audio/chop.ogg": (
        "https://raw.githubusercontent.com/rowink/CC0-Sounds-Web/main/public/sounds/kenney_rpgaudio/Audio/chop.ogg", 2_000, "audio"
    ),
}


ASSET_CACHE_SCHEMA_VERSION = 2
ASSET_CACHE_TRANSFORM_VERSION = "procedural-vertex-coat-v6-neutral-scene-root-v4"
_ASSET_CACHE_MANIFEST = None
_ASSET_CACHE_MANIFEST_LOCK = threading.RLock()


def _asset_processing_version(relative: str, kind: str) -> str:
    if kind == "glb" and relative.startswith("assets/models/wildlife/"):
        return ASSET_CACHE_TRANSFORM_VERSION
    return "identity-v1"


def _asset_spec_fingerprint(relative: str, url: str, minimum: int, kind: str) -> str:
    payload = {
        "schema": ASSET_CACHE_SCHEMA_VERSION,
        "path": relative,
        "url": url,
        "minimumBytes": int(minimum),
        "kind": kind,
        "processing": _asset_processing_version(relative, kind),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def asset_cache_fingerprint() -> str:
    """Stable identity for the complete external-asset set; excludes game-only code changes."""
    assets = [
        {
            "path": relative,
            "url": url,
            "minimumBytes": int(minimum),
            "kind": kind,
            "processing": _asset_processing_version(relative, kind),
        }
        for relative, (url, minimum, kind) in sorted(DOWNLOADS.items())
    ]
    payload = {
        "schema": ASSET_CACHE_SCHEMA_VERSION,
        "babylon": BABYLON_VERSION,
        "assets": assets,
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()[:20]


def _asset_cache_manifest_path() -> Path:
    return ROOT / ".asset-cache" / "asset-cache-manifest.json"


def _load_asset_cache_manifest() -> dict:
    global _ASSET_CACHE_MANIFEST
    with _ASSET_CACHE_MANIFEST_LOCK:
        if _ASSET_CACHE_MANIFEST is not None:
            return _ASSET_CACHE_MANIFEST
        manifest_path = _asset_cache_manifest_path()
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if manifest.get("schemaVersion") != ASSET_CACHE_SCHEMA_VERSION or not isinstance(manifest.get("entries"), dict):
                raise ValueError("unsupported cache manifest schema")
            _ASSET_CACHE_MANIFEST = manifest
        except FileNotFoundError:
            _ASSET_CACHE_MANIFEST = {"schemaVersion": ASSET_CACHE_SCHEMA_VERSION, "entries": {}}
        except Exception as exc:
            print(f"WARN Asset cache manifest ignored ({exc}); entries will be downloaded and re-verified.")
            _ASSET_CACHE_MANIFEST = {"schemaVersion": ASSET_CACHE_SCHEMA_VERSION, "entries": {}}
        return _ASSET_CACHE_MANIFEST


def _write_asset_cache_manifest_locked() -> None:
    manifest_path = _asset_cache_manifest_path()
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    temporary = manifest_path.with_name(manifest_path.name + ".tmp")
    temporary.write_text(
        json.dumps(_ASSET_CACHE_MANIFEST, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )
    os.replace(temporary, manifest_path)


def _invalidate_asset_cache_entry(relative: str) -> None:
    with _ASSET_CACHE_MANIFEST_LOCK:
        manifest = _load_asset_cache_manifest()
        manifest["entries"].pop(relative, None)
        _write_asset_cache_manifest_locked()
    (ROOT / ".asset-cache" / relative).unlink(missing_ok=True)


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _validate_cached_asset(path: Path, relative: str, kind: str) -> None:
    if kind != "glb":
        return
    if relative.startswith("assets/models/wildlife/"):
        validate_rigged_animal_glb(path, relative)
    elif path.name in {"viking-rigged.glb", "armored-knight-rigged.glb", "man-base-character-rigged.glb"}:
        validate_rigged_character_glb(path, relative)
    else:
        read_glb_document(path)


def restore_verified_asset_cache(url: str, destination: Path, minimum: int, kind: str) -> dict | None:
    """Restore one asset only when its spec, exact size, SHA-256 and format still match."""
    relative = destination.relative_to(DIST).as_posix()
    cache_file = ROOT / ".asset-cache" / relative
    manifest = _load_asset_cache_manifest()
    entry = manifest["entries"].get(relative)
    expected_spec = _asset_spec_fingerprint(relative, url, minimum, kind)
    if not isinstance(entry, dict) or entry.get("specFingerprint") != expected_spec:
        # Keep a SHA-verified previous wildlife build as a migration input only.
        # fetch() will re-run the new GLB root/coat pipeline before it can be published.
        legacy_wildlife_processing = (
            kind == "glb"
            and relative.startswith("assets/models/wildlife/")
            and entry.get("url") == url
            and entry.get("kind") == kind
            and entry.get("processing") in {"procedural-vertex-coat-v3-skeleton-root-v1", "procedural-vertex-coat-v5-source-skeleton-root-v3"}
        ) if isinstance(entry, dict) else False
        if legacy_wildlife_processing:
            return None
        if cache_file.exists():
            cache_file.unlink(missing_ok=True)
        if entry is not None:
            _invalidate_asset_cache_entry(relative)
        return None
    try:
        size = cache_file.stat().st_size
        expected_size = int(entry.get("bytes") or 0)
        expected_digest = str(entry.get("sha256") or "")
        if size < minimum or size != expected_size or len(expected_digest) != 64:
            raise ValueError("cached size or manifest metadata mismatch")
        digest = _sha256_file(cache_file)
        if digest != expected_digest:
            raise ValueError("cached SHA-256 mismatch")
        if entry.get("processing") != _asset_processing_version(relative, kind):
            raise ValueError("cached processing version mismatch")
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cache_file, destination)
        _validate_cached_asset(destination, relative, kind)
        print(f"OK {relative}: {size:,} bytes (asset cache SHA-256 verified)")
        return {"path": relative, "bytes": size, "sha256": digest, "source": "verified-asset-cache"}
    except Exception as exc:
        print(f"WARN {relative}: cache rejected ({exc}); downloading a clean copy.", file=sys.stderr)
        destination.unlink(missing_ok=True)
        _invalidate_asset_cache_entry(relative)
        return None


def restore_legacy_wildlife_glb_cache(url: str, destination: Path, minimum: int) -> dict | None:
    """Copy a previously SHA-verified wildlife GLB only as input to the new processing pipeline."""
    relative = destination.relative_to(DIST).as_posix()
    if not relative.startswith("assets/models/wildlife/"):
        return None
    cache_file = ROOT / ".asset-cache" / relative
    manifest = _load_asset_cache_manifest()
    entry = manifest["entries"].get(relative)
    if not isinstance(entry, dict):
        return None
    if (
        entry.get("url") != url
        or entry.get("kind") != "glb"
        or entry.get("processing") not in {"procedural-vertex-coat-v3-skeleton-root-v1", "procedural-vertex-coat-v5-source-skeleton-root-v3"}
    ):
        return None
    try:
        size = cache_file.stat().st_size
        expected_size = int(entry.get("bytes") or 0)
        expected_digest = str(entry.get("sha256") or "")
        if size < minimum or size != expected_size or len(expected_digest) != 64:
            raise ValueError("legacy wildlife cache size or manifest metadata mismatch")
        digest = _sha256_file(cache_file)
        if digest != expected_digest:
            raise ValueError("legacy wildlife cache SHA-256 mismatch")
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cache_file, destination)
        print(f"OK {relative}: {size:,} bytes (legacy wildlife input SHA-256 verified; will be reprocessed)")
        return {"path": relative, "bytes": size, "sha256": digest, "source": "verified-legacy-wildlife-input"}
    except Exception as exc:
        print(f"WARN {relative}: legacy wildlife cache rejected ({exc}); downloading a clean copy.", file=sys.stderr)
        _invalidate_asset_cache_entry(relative)
        destination.unlink(missing_ok=True)
        return None


def persist_verified_asset_cache(url: str, destination: Path, minimum: int, kind: str) -> dict:
    """Atomically save a fully processed asset and its integrity record."""
    relative = destination.relative_to(DIST).as_posix()
    size = destination.stat().st_size
    if size < minimum:
        raise RuntimeError(f"Refusing to cache undersized asset {relative}: {size} bytes")
    digest = _sha256_file(destination)
    cache_file = ROOT / ".asset-cache" / relative
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    temporary_asset = cache_file.with_name(cache_file.name + ".tmp")
    shutil.copy2(destination, temporary_asset)
    os.replace(temporary_asset, cache_file)
    entry = {
        "url": url,
        "kind": kind,
        "minimumBytes": int(minimum),
        "specFingerprint": _asset_spec_fingerprint(relative, url, minimum, kind),
        "processing": _asset_processing_version(relative, kind),
        "bytes": size,
        "sha256": digest,
    }
    with _ASSET_CACHE_MANIFEST_LOCK:
        manifest = _load_asset_cache_manifest()
        manifest["entries"][relative] = entry
        _write_asset_cache_manifest_locked()
    return {"path": relative, "bytes": size, "sha256": digest, "source": "downloaded-and-cached"}


def read_glb_document(path: Path) -> dict:
    raw = path.read_bytes()
    if len(raw) < 20 or raw[:4] != b"glTF":
        raise RuntimeError(f"Invalid GLB header: {path.name}")
    version = int.from_bytes(raw[4:8], "little")
    declared_length = int.from_bytes(raw[8:12], "little")
    if version != 2 or declared_length != len(raw):
        raise RuntimeError(
            f"Invalid GLB v2 length for {path.name}: version={version}, "
            f"declared={declared_length}, actual={len(raw)}"
        )
    offset = 12
    document = None
    while offset + 8 <= len(raw):
        chunk_length = int.from_bytes(raw[offset:offset + 4], "little")
        chunk_type = raw[offset + 4:offset + 8]
        offset += 8
        end = offset + chunk_length
        if end > len(raw):
            raise RuntimeError(f"Truncated GLB chunk in {path.name}")
        if chunk_type == b"JSON":
            document = json.loads(raw[offset:end].decode("utf-8").rstrip("\x00 "))
            break
        offset = end
    if not isinstance(document, dict) or not isinstance(document.get("asset"), dict):
        raise RuntimeError(f"Missing glTF JSON document in {path.name}")
    return document



def _read_glb_payload(path: Path) -> tuple[dict, bytearray, list[tuple[bytes, bytes]]]:
    raw = path.read_bytes()
    if len(raw) < 20 or raw[:4] != b"glTF" or int.from_bytes(raw[4:8], "little") != 2:
        raise RuntimeError(f"Invalid GLB v2 container: {path.name}")
    offset = 12
    document = None
    binary = None
    chunks: list[tuple[bytes, bytes]] = []
    while offset + 8 <= len(raw):
        chunk_length = int.from_bytes(raw[offset:offset + 4], "little")
        chunk_type = raw[offset + 4:offset + 8]
        offset += 8
        end = offset + chunk_length
        if end > len(raw):
            raise RuntimeError(f"Truncated GLB chunk in {path.name}")
        payload = raw[offset:end]
        offset = end
        chunks.append((chunk_type, payload))
        if chunk_type == b"JSON":
            document = json.loads(payload.decode("utf-8").rstrip(chr(0) + " "))
        elif chunk_type == b"BIN" + bytes([0]):
            binary = bytearray(payload)
    if not isinstance(document, dict) or binary is None:
        raise RuntimeError(f"GLB is missing JSON or embedded BIN data: {path.name}")
    return document, binary, chunks


def _write_glb_payload(path: Path, document: dict, binary: bytearray,
                       chunks: list[tuple[bytes, bytes]]) -> None:
    buffers = document.setdefault("buffers", [])
    if not buffers:
        buffers.append({"byteLength": len(binary)})
    buffers[0]["byteLength"] = len(binary)
    json_payload = json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_payload += b" " * ((-len(json_payload)) % 4)
    binary_payload = bytes(binary)
    binary_payload += bytes([0]) * ((-len(binary_payload)) % 4)
    output = bytearray(b"glTF" + struct.pack("<II", 2, 0))
    wrote_json = False
    wrote_binary = False
    for chunk_type, payload in chunks:
        if chunk_type == b"JSON":
            payload = json_payload
            wrote_json = True
        elif chunk_type == b"BIN" + bytes([0]):
            payload = binary_payload
            wrote_binary = True
        output.extend(struct.pack("<I4s", len(payload), chunk_type))
        output.extend(payload)
    if not wrote_json:
        raise RuntimeError(f"GLB JSON chunk disappeared while writing {path.name}")
    if not wrote_binary:
        output.extend(struct.pack("<I4s", len(binary_payload), b"BIN" + bytes([0])))
        output.extend(binary_payload)
    struct.pack_into("<I", output, 8, len(output))
    path.write_bytes(output)


def _read_glb_position_accessor(document: dict, binary: bytearray, accessor_index: int) -> list[tuple[float, float, float]]:
    accessors = document.get("accessors") or []
    views = document.get("bufferViews") or []
    accessor = accessors[accessor_index]
    if accessor.get("componentType") != 5126 or accessor.get("type") != "VEC3":
        raise RuntimeError("Animal POSITION accessor must use FLOAT VEC3 data")
    if accessor.get("sparse"):
        raise RuntimeError("Sparse animal POSITION accessors are not supported by the coat-color baker")
    view = views[accessor["bufferView"]]
    if view.get("buffer", 0) != 0:
        raise RuntimeError("Animal POSITION accessor references a non-embedded buffer")
    stride = int(view.get("byteStride") or 12)
    if stride < 12:
        raise RuntimeError("Animal POSITION accessor has an invalid byte stride")
    start = int(view.get("byteOffset") or 0) + int(accessor.get("byteOffset") or 0)
    count = int(accessor["count"])
    end = start + max(0, count - 1) * stride + 12
    if start < 0 or end > len(binary):
        raise RuntimeError("Animal POSITION accessor exceeds the embedded GLB buffer")
    return [struct.unpack_from("<3f", binary, start + index * stride) for index in range(count)]


def repair_terrestrial_animal_skin_roots(document: dict, label: str) -> list[dict]:
    """Normalize every animal skin to the identity scene root above all weighted joints."""
    species = Path(label).stem.lower()
    if species not in {"wolf", "stag", "deer"}:
        raise RuntimeError(f"Unknown terrestrial species for skin-root repair: {label}")
    nodes = document.get("nodes") or []
    skins = document.get("skins") or []
    if not nodes or not skins:
        raise RuntimeError(f"{label}: cannot normalize an animal GLB without nodes and skins")

    parents = {}
    for parent_index, node in enumerate(nodes):
        for child_index in node.get("children") or []:
            child_index = int(child_index)
            if child_index < 0 or child_index >= len(nodes):
                raise RuntimeError(f"{label}: node {parent_index} has invalid child index {child_index}")
            if child_index in parents:
                raise RuntimeError(f"{label}: node {child_index} has more than one parent")
            parents[child_index] = parent_index

    def descends_from(node_index: int, ancestor_index: int) -> bool:
        visited = set()
        cursor = node_index
        while cursor not in visited:
            if cursor == ancestor_index:
                return True
            visited.add(cursor)
            if cursor not in parents:
                return False
            cursor = parents[cursor]
        raise RuntimeError(f"{label}: cycle detected in the glTF node hierarchy")

    scene_roots = [
        index for index, node in enumerate(nodes)
        if str(node.get("name") or "") == "RootNode" and index not in parents
    ]
    if len(scene_roots) != 1:
        raise RuntimeError(
            f"{label}: expected exactly one top-level RootNode for the animal hierarchy; found {scene_roots}"
        )
    root_index = scene_roots[0]
    root = nodes[root_index]

    def near_identity(values, expected, tolerance=1e-6):
        return (
            isinstance(values, (list, tuple))
            and len(values) == len(expected)
            and all(abs(float(actual) - float(target)) <= tolerance for actual, target in zip(values, expected))
        )

    if (
        not near_identity(root.get("translation", [0, 0, 0]), [0, 0, 0])
        or not near_identity(root.get("rotation", [0, 0, 0, 1]), [0, 0, 0, 1])
        or not near_identity(root.get("scale", [1, 1, 1]), [1, 1, 1])
    ):
        raise RuntimeError(f"{label}: top-level RootNode must have an identity transform")

    repairs = []
    normalized_skins = []
    for skin_index, skin in enumerate(skins):
        joints = [int(index) for index in (skin.get("joints") or [])]
        if len(set(joints)) != len(joints) or not joints or any(index < 0 or index >= len(nodes) for index in joints):
            raise RuntimeError(f"{label}: skin {skin_index} has invalid, duplicate or empty joint indices")
        outside = [joint for joint in joints if not descends_from(joint, root_index)]
        if outside:
            raise RuntimeError(
                f"{label}: neutral RootNode does not contain every skin joint in skin {skin_index}: {outside}"
            )

        # Quaternius uses Body for the main spine, but weighted IK leg joints are
        # siblings of Body under AnimalArmature. AnimalArmature itself carries a
        # 100x scale and a 90-degree rotation. RootNode is the identity ancestor
        # of both branches, so it preserves every bone and avoids making that
        # transform-only container the skeleton's effective root.
        source_root = skin.get("skeleton")
        skin_extras = skin.setdefault("extras", {})
        if source_root != root_index:
            if "elsnOriginalSkeletonRoot" not in skin_extras:
                skin_extras["elsnOriginalSkeletonRoot"] = source_root
            skin["skeleton"] = root_index
            repairs.append({
                "skin": skin_index,
                "originalRoot": source_root,
                "repairedRoot": root_index,
                "repairedRootName": "RootNode",
            })
        skin_extras["elsnSkeletonRootRepair"] = {
            "algorithm": "animal-neutral-scene-root-v4",
            "rootName": "RootNode",
            "rootNode": root_index,
        }
        normalized_skins.append({
            "skin": skin_index,
            "rootNode": root_index,
            "rootName": "RootNode",
            "jointCount": len(joints),
        })

    document.setdefault("extras", {})["elsnAnimalSkinRoot"] = {
        "algorithm": "animal-neutral-scene-root-v4",
        "species": species,
        "skins": normalized_skins,
        "rootNode": root_index,
        "rootName": "RootNode",
        "repairs": repairs,
    }
    return repairs


def bake_procedural_animal_vertex_colors(path: Path, label: str) -> int:
    """Bake subtle coat color variation into glTF COLOR_0 without changing rigs or animation."""
    species = path.stem.lower()
    if species not in {"wolf", "stag", "deer"}:
        raise RuntimeError(f"Unknown terrestrial species for appearance baking: {label}")
    document, binary, chunks = _read_glb_payload(path)
    repair_terrestrial_animal_skin_roots(document, label)
    primitives = []
    global_min = [float("inf")] * 3
    global_max = [float("-inf")] * 3
    for mesh in document.get("meshes") or []:
        for primitive in mesh.get("primitives") or []:
            attributes = primitive.get("attributes") or {}
            if "JOINTS_0" not in attributes or "WEIGHTS_0" not in attributes:
                continue
            positions = _read_glb_position_accessor(document, binary, int(attributes["POSITION"]))
            material_index = primitive.get("material")
            materials = document.get("materials") or []
            material_name = str(materials[material_index].get("name") or "") if material_index is not None and material_index < len(materials) else ""
            lowered_name = material_name.lower()
            if any(token in lowered_name for token in ("eye", "nose", "black")):
                continue
            primitives.append((primitive, positions))
            for position in positions:
                for axis in range(3):
                    global_min[axis] = min(global_min[axis], position[axis])
                    global_max[axis] = max(global_max[axis], position[axis])
    if not primitives:
        return 0
    ranges = [max(1e-9, global_max[axis] - global_min[axis]) for axis in range(3)]
    added_vertices = 0
    accessors = document.setdefault("accessors", [])
    buffer_views = document.setdefault("bufferViews", [])
    for primitive, positions in primitives:
        colors = bytearray()
        for x, y, z in positions:
            x_norm = (x - global_min[0]) / ranges[0]
            y_norm = (y - global_min[1]) / ranges[1]
            z_norm = (z - global_min[2]) / ranges[2]
            broad_pattern = math.sin(y_norm * 41.0 + math.sin(x_norm * 17.0 + z_norm * 5.0) * 1.7) * math.cos(z_norm * 19.0 - x_norm * 11.0)
            fine_pattern = math.sin(y_norm * 103.0 + x_norm * 57.0 + z_norm * 71.0)
            mottling = 0.045 * broad_pattern + 0.018 * fine_pattern
            lower_flank = 1.0 - y_norm
            if species == "wolf":
                coat = 0.88 + 0.18 * lower_flank + mottling
                red = coat * (1.02 + 0.025 * broad_pattern)
                green = coat * (1.00 + 0.018 * fine_pattern)
                blue = coat * (0.94 - 0.020 * broad_pattern)
            else:
                coat = 0.91 + 0.13 * lower_flank + mottling
                red = coat * (1.035 + 0.022 * broad_pattern)
                green = coat * (1.00 + 0.018 * fine_pattern)
                blue = coat * (0.91 - 0.020 * broad_pattern)
            colors.extend(struct.pack(
                "<4f",
                max(0.55, min(1.25, red)),
                max(0.55, min(1.25, green)),
                max(0.55, min(1.25, blue)),
                1.0,
            ))
        while len(binary) % 4:
            binary.append(0)
        byte_offset = len(binary)
        binary.extend(colors)
        view_index = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": byte_offset,
            "byteLength": len(colors),
            "target": 34962,
        })
        accessor_index = len(accessors)
        accessors.append({
            "bufferView": view_index,
            "byteOffset": 0,
            "componentType": 5126,
            "count": len(positions),
            "type": "VEC4",
        })
        primitive.setdefault("attributes", {})["COLOR_0"] = accessor_index
        added_vertices += len(positions)
    if species == "wolf":
        for material in document.get("materials") or []:
            pbr = material.get("pbrMetallicRoughness") or {}
            if material.get("name") == "Main":
                pbr["baseColorFactor"] = [0.255, 0.265, 0.255, 1.0]
            elif material.get("name") == "Main_Light":
                pbr["baseColorFactor"] = [0.42, 0.43, 0.40, 1.0]
    total_skinned_vertices = sum(
        int(document["accessors"][primitive["attributes"]["POSITION"]].get("count") or 0)
        for mesh in (document.get("meshes") or [])
        for primitive in (mesh.get("primitives") or [])
        if "JOINTS_0" in (primitive.get("attributes") or []) and "WEIGHTS_0" in (primitive.get("attributes") or [])
    )
    coverage = added_vertices / max(1, total_skinned_vertices)
    if coverage < 0.90:
        raise RuntimeError(
            f"{label}: generated coat colors cover only {coverage:.1%} of skinned vertices "
            f"({added_vertices}/{total_skinned_vertices}); minimum is 90%."
        )
    document.setdefault("extras", {})["elsnAnimalCoat"] = {
        "algorithm": ASSET_CACHE_TRANSFORM_VERSION,
        "species": species,
        "vertices": added_vertices,
        "skinnedVertices": total_skinned_vertices,
        "coverage": round(coverage, 5),
    }
    _write_glb_payload(path, document, binary, chunks)
    return added_vertices


def validate_rigged_character_glb(path: Path, label: str) -> dict:
    document = read_glb_document(path)
    meshes = document.get("meshes") or []
    skins = document.get("skins") or []
    animations = document.get("animations") or []
    materials = document.get("materials") or []
    textures = document.get("textures") or []
    images = document.get("images") or []
    max_joints = max((len(skin.get("joints") or []) for skin in skins), default=0)
    if not meshes or not skins or len(animations) < 2:
        raise RuntimeError(
            f"{label}: rigged character must contain meshes, skins, and walk/run animation clips "
            f"(meshes={len(meshes)}, skins={len(skins)}, animations={len(animations)})"
        )
    if max_joints < 16:
        raise RuntimeError(f"{label}: humanoid rig is incomplete ({max_joints} joints; expected >=16)")
    if not materials or not textures or not images:
        raise RuntimeError(
            f"{label}: original PBR appearance data is incomplete "
            f"(materials={len(materials)}, textures={len(textures)}, images={len(images)})"
        )
    if any(not (mesh.get("primitives") or []) for mesh in meshes):
        raise RuntimeError(f"{label}: one or more GLB meshes have no primitives")
    return document

def validate_rigged_animal_glb(path: Path, label: str) -> dict:
    document = read_glb_document(path)
    meshes = document.get("meshes") or []
    skins = document.get("skins") or []
    animations = document.get("animations") or []
    materials = document.get("materials") or []
    max_joints = max((len(skin.get("joints") or []) for skin in skins), default=0)
    if not meshes or not skins or not animations:
        raise RuntimeError(
            f"{label}: animal GLB must contain visible geometry, a rig and animation clips "
            f"(meshes={len(meshes)}, skins={len(skins)}, animations={len(animations)})"
        )
    if max_joints < 8:
        raise RuntimeError(f"{label}: animal rig is incomplete ({max_joints} joints; expected >=8)")
    nodes = document.get("nodes") or []
    parents = {
        int(child): parent_index
        for parent_index, node in enumerate(nodes)
        for child in (node.get("children") or [])
    }
    root_metadata = ((document.get("extras") or {}).get("elsnAnimalSkinRoot") or {})
    if root_metadata.get("algorithm") != "animal-neutral-scene-root-v4":
        raise RuntimeError(f"{label}: normalized identity scene-root metadata is missing")
    root_index = root_metadata.get("rootNode")
    if not isinstance(root_index, int) or root_index < 0 or root_index >= len(nodes):
        raise RuntimeError(f"{label}: normalized scene-root index is invalid")
    if str(nodes[root_index].get("name") or "") != "RootNode" or root_metadata.get("rootName") != "RootNode":
        raise RuntimeError(f"{label}: normalized skin root must be the identity RootNode")
    root_node = nodes[root_index]
    if (
        root_node.get("translation", [0, 0, 0]) != [0, 0, 0]
        or root_node.get("rotation", [0, 0, 0, 1]) != [0, 0, 0, 1]
        or root_node.get("scale", [1, 1, 1]) != [1, 1, 1]
    ):
        raise RuntimeError(f"{label}: normalized RootNode is not identity-transformed")
    normalized_skins = root_metadata.get("skins")
    if not isinstance(normalized_skins, list) or len(normalized_skins) != len(skins):
        raise RuntimeError(f"{label}: normalized skin-root manifest does not match the skin count")
    for skin_index, skin in enumerate(skins):
        metadata = normalized_skins[skin_index]
        skin_root_index = metadata.get("rootNode") if isinstance(metadata, dict) else None
        joints = [int(index) for index in (skin.get("joints") or [])]
        if skin_root_index != root_index or skin.get("skeleton") != root_index:
            raise RuntimeError(
                f"{label}: skin {skin_index} must use the neutral RootNode "
                f"(skeleton={skin.get('skeleton')}, root={skin_root_index})"
            )
        if metadata.get("rootName") != "RootNode":
            raise RuntimeError(f"{label}: skin {skin_index} root metadata does not name RootNode")
        for joint in joints:
            cursor = joint
            visited = set()
            while cursor != root_index and cursor in parents and cursor not in visited:
                visited.add(cursor)
                cursor = parents[cursor]
            if cursor != root_index:
                raise RuntimeError(
                    f"{label}: skin {skin_index} joint {joint} is outside the neutral RootNode hierarchy"
                )
        skin_metadata = (skin.get("extras") or {}).get("elsnSkeletonRootRepair") or {}
        if skin_metadata.get("algorithm") != "animal-neutral-scene-root-v4" or skin_metadata.get("rootNode") != root_index:
            raise RuntimeError(f"{label}: skin {skin_index} lacks matching neutral RootNode metadata")
    animation_names = [re.sub(r"[^a-z0-9]", "", str(item.get("name") or "").lower()) for item in animations]
    missing_clips = [clip for clip in ("idle", "walk", "gallop") if not any(name == clip or name.endswith(clip) for name in animation_names)]
    if missing_clips:
        raise RuntimeError(f"{label}: animal GLB is missing required locomotion clips {missing_clips}; found {animation_names}")
    if not materials or any(not (mesh.get("primitives") or []) for mesh in meshes):
        raise RuntimeError(f"{label}: one or more animal meshes/materials are missing")
    coat = ((document.get("extras") or {}).get("elsnAnimalCoat") or {})
    if coat.get("algorithm") != ASSET_CACHE_TRANSFORM_VERSION or coat.get("species") != path.stem.lower():
        raise RuntimeError(f"{label}: generated species-specific coat colors are missing")
    skinned_vertex_count = sum(
        int(document["accessors"][primitive["attributes"]["POSITION"]].get("count") or 0)
        for mesh in meshes
        for primitive in (mesh.get("primitives") or [])
        if "JOINTS_0" in (primitive.get("attributes") or {}) and "WEIGHTS_0" in (primitive.get("attributes") or {})
    )
    generated_vertices = int(coat.get("vertices") or 0)
    generated_skinned_vertices = int(coat.get("skinnedVertices") or 0)
    coverage = generated_vertices / max(1, skinned_vertex_count)
    if generated_skinned_vertices != skinned_vertex_count or coverage < 0.90:
        raise RuntimeError(
            f"{label}: generated coat coverage is incomplete "
            f"({generated_vertices}/{skinned_vertex_count} skinned vertices; {coverage:.1%}, expected >=90%)"
        )
    for mesh in meshes:
        for primitive in mesh.get("primitives") or []:
            attributes = primitive.get("attributes") or {}
            if "JOINTS_0" not in attributes or "WEIGHTS_0" not in attributes:
                continue
            if "COLOR_0" not in attributes:
                continue
            color_accessor = document["accessors"][attributes["COLOR_0"]]
            vertex_count = int(document["accessors"][attributes["POSITION"]].get("count") or 0)
            if color_accessor.get("type") not in ("VEC3", "VEC4") or int(color_accessor.get("count") or 0) != vertex_count:
                raise RuntimeError(f"{label}: malformed vertex-color stream on a skinned animal primitive")
    return document


def fetch(url: str, destination: Path, minimum: int, kind: str) -> dict:
    destination.parent.mkdir(parents=True, exist_ok=True)
    relative = destination.relative_to(DIST).as_posix()
    cached = restore_verified_asset_cache(url, destination, minimum, kind)
    if cached is not None:
        return cached
    last_error = None
    for attempt in range(1, 5):
        try:
            req = Request(url, headers={
                "User-Agent": USER_AGENT,
                "Accept": "*/*",
            })
            with urlopen(req, timeout=TIMEOUT) as response, destination.open("wb") as out:
                status = getattr(response, "status", 200)
                if status != 200:
                    raise RuntimeError(f"HTTP {status} for {url}")
                digest = hashlib.sha256()
                size = 0
                while True:
                    chunk = response.read(1024 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
                    digest.update(chunk)
                    size += len(chunk)
            if size < minimum:
                raise RuntimeError(f"File too small ({size} bytes): {url}")
            relative = destination.relative_to(DIST).as_posix()
            if kind == "glb":
                if destination.name in {
                    "viking-rigged.glb",
                    "armored-knight-rigged.glb",
                    "man-base-character-rigged.glb",
                }:
                    document = validate_rigged_character_glb(destination, relative)
                    print(
                        f"OK rigged GLB {relative}: "
                        f"{len(document.get('meshes') or [])} meshes, "
                        f"{max((len(s.get('joints') or []) for s in (document.get('skins') or [])), default=0)} joints, "
                        f"{len(document.get('animations') or [])} clips, "
                        f"{len(document.get('images') or [])} texture images."
                    )
                elif destination.parent.name == "wildlife":
                    baked_vertices = bake_procedural_animal_vertex_colors(destination, relative)
                    document = validate_rigged_animal_glb(destination, relative)
                    size = destination.stat().st_size
                    digest = None  # The final processed file is streamed and hashed when persisted.
                    print(
                        f"OK animated animal GLB {relative}: "
                        f"{len(document.get('meshes') or [])} meshes, "
                        f"{max((len(s.get('joints') or []) for s in (document.get('skins') or [])), default=0)} joints, "
                        f"{len(document.get('animations') or [])} clips, "
                        f"{baked_vertices:,} coat vertices baked, "
                        f"{sum(1 for mesh in (document.get('meshes') or []) for primitive in (mesh.get('primitives') or []) if 'COLOR_0' in (primitive.get('attributes') or {}))} vertex-coloured primitives."
                    )
                else:
                    read_glb_document(destination)
            return persist_verified_asset_cache(url, destination, minimum, kind)
        except Exception as exc:
            last_error = exc
            destination.unlink(missing_ok=True)
            if attempt < 4:
                time.sleep(attempt * 2)
    # GitHub Raw may be transiently unavailable or throttled on CI. For the three
    # pinned Quaternius animals, retry through GitHub's official Contents API raw media
    # endpoint before giving up. The URL is still pinned to the same immutable commit.
    if kind == "glb" and relative.startswith("assets/models/wildlife/"):
        source_name = destination.name
        if source_name in {"Deer.glb", "Stag.glb", "Wolf.glb"}:
            api_url = (
                "https://api.github.com/repos/trebeljahr/quaternius-showcase/contents/"
                + "public/glb/animals_pack/" + source_name
                + "?ref=0128ca510d653bb04d6d1e4885bd8890b5050b4f"
            )
            api_error = None
            for api_attempt in range(1, 4):
                try:
                    api_request = Request(api_url, headers={
                        "User-Agent": USER_AGENT,
                        "Accept": "application/vnd.github.raw",
                        "X-GitHub-Api-Version": "2022-11-28",
                    })
                    with urlopen(api_request, timeout=TIMEOUT) as response, destination.open("wb") as out:
                        status = getattr(response, "status", 200)
                        if status != 200:
                            raise RuntimeError(f"GitHub Contents API HTTP {status} for {source_name}")
                        header = response.read(12)
                        if len(header) != 12 or header[:4] != b"glTF" or struct.unpack_from("<I", header, 4)[0] != 2:
                            raise RuntimeError(f"GitHub Contents API did not return a binary glTF v2 for {source_name}")
                        out.write(header)
                        size = len(header)
                        while True:
                            chunk = response.read(1024 * 1024)
                            if not chunk:
                                break
                            out.write(chunk)
                            size += len(chunk)
                    if size < minimum:
                        raise RuntimeError(f"GitHub Contents API returned an undersized {source_name}: {size} bytes")
                    bake_procedural_animal_vertex_colors(destination, relative)
                    document = validate_rigged_animal_glb(destination, relative)
                    persisted = persist_verified_asset_cache(url, destination, minimum, kind)
                    print(
                        f"OK animated animal GLB {relative}: "
                        f"{len(document.get('meshes') or [])} meshes, "
                        f"{max((len(s.get('joints') or []) for s in (document.get('skins') or [])), default=0)} joints, "
                        f"{len(document.get('animations') or [])} clips, "
                        f"source=GitHub Contents API pinned fallback."
                    )
                    return persisted
                except Exception as exc:
                    api_error = exc
                    destination.unlink(missing_ok=True)
                    if api_attempt < 3:
                        time.sleep(api_attempt)
            if api_error is not None:
                last_error = RuntimeError(f"Raw URL failed ({last_error}); GitHub Contents API fallback failed ({api_error})")

    # The repository may already contain a verified vendor copy. Prefer that immutable
    # local dependency when a CDN blocks CI (403/rate-limit); never publish a partial file.
    repository_fallback = ROOT / destination.relative_to(DIST)
    legacy_wildlife = restore_legacy_wildlife_glb_cache(url, destination, minimum) if kind == "glb" else None
    fallback = destination if legacy_wildlife is not None else repository_fallback
    if fallback.is_file():
        size = fallback.stat().st_size
        if size >= minimum:
            if fallback.resolve() != destination.resolve():
                shutil.copy2(fallback, destination)
            digest = hashlib.sha256()
            with destination.open("rb") as source:
                for chunk in iter(lambda: source.read(1024 * 1024), b""):
                    digest.update(chunk)
            if kind == "glb":
                relative = destination.relative_to(DIST).as_posix()
                if relative.startswith("assets/models/wildlife/"):
                    existing = read_glb_document(destination)
                    coat = ((existing.get("extras") or {}).get("elsnAnimalCoat") or {})
                    if coat.get("algorithm") != ASSET_CACHE_TRANSFORM_VERSION or coat.get("species") != destination.stem.lower():
                        bake_procedural_animal_vertex_colors(destination, relative)
                    validate_rigged_animal_glb(destination, relative)
                    size = destination.stat().st_size
                elif destination.name in {"viking-rigged.glb", "armored-knight-rigged.glb", "man-base-character-rigged.glb"}:
                    validate_rigged_character_glb(destination, relative)
                else:
                    read_glb_document(destination)
            persist_verified_asset_cache(url, destination, minimum, kind)
            print(f"OK {destination.relative_to(DIST).as_posix()}: {size:,} bytes (verified repository fallback)")
            return {
                "path": destination.relative_to(DIST).as_posix(),
                "bytes": size,
                "sha256": _sha256_file(destination),
                "source": "repository-fallback",
            }
    raise RuntimeError(f"Could not download {url}: {last_error}") from last_error

MESHOPT_MODELS = (
    "assets/models/viking-rigged.glb",
    "assets/models/armored-knight-rigged.glb",
    "assets/models/man-base-character-rigged.glb",
)


def meshopt_compress_models(results: list[dict]) -> None:
    """Compress geometry/animation streams; preserve original textures and material data."""
    npm = shutil.which("npm")
    if not npm:
        print("WARN Meshopt omitted: npm is not available; original GLBs remain untouched.")
        return

    try:
        with tempfile.TemporaryDirectory(prefix="norse-meshopt-") as tool_dir:
            install = subprocess.run(
                [
                    npm, "install", "--prefix", tool_dir, "--no-save", "--no-package-lock",
                    "--no-audit", "--no-fund", "@gltf-transform/cli@4.5.1",
                ],
                capture_output=True, text=True, timeout=300,
            )
            if install.returncode != 0:
                raise RuntimeError((install.stderr or install.stdout)[-4000:])
            cli = Path(tool_dir) / "node_modules" / ".bin" / "gltf-transform"
            if not cli.exists():
                raise RuntimeError("gltf-transform executable was not installed.")

            # Process every model to temporary output before replacing any source file.
            outputs = []
            for relative in MESHOPT_MODELS:
                source = DIST / relative
                if not source.exists():
                    raise RuntimeError(f"Missing model: {relative}")
                temp_output = Path(tool_dir) / (Path(relative).stem + ".meshopt.glb")
                command = [
                    str(cli), "meshopt", str(source), str(temp_output),
                    "--level", "high",
                    "--quantize-position", "16", "--quantize-normal", "16",
                    "--quantize-texcoord", "16", "--quantize-color", "16",
                    "--quantize-weight", "16",
                ]
                result = subprocess.run(command, capture_output=True, text=True, timeout=240)
                if result.returncode != 0 or not temp_output.exists():
                    raise RuntimeError(
                        f"Meshopt failed for {relative}: {(result.stderr or result.stdout)[-3000:]}"
                    )
                raw = temp_output.read_bytes()
                if len(raw) < 20 or raw[:4] != b"glTF":
                    raise RuntimeError(f"Invalid optimized GLB: {relative}")
                doc = validate_rigged_character_glb(temp_output, relative)
                if "EXT_meshopt_compression" not in set(doc.get("extensionsUsed", [])):
                    raise RuntimeError(f"EXT_meshopt_compression missing: {relative}")
                outputs.append((relative, source, temp_output, len(raw)))

            by_path = {item["path"]: item for item in results}
            for relative, source, output, optimized_size in outputs:
                original_size = source.stat().st_size
                if optimized_size >= original_size:
                    print(f"WARN Meshopt did not reduce {relative}; original retained.")
                    continue
                raw = output.read_bytes()
                shutil.copy2(output, source)
                item = by_path[relative]
                item["bytes"] = optimized_size
                item["sha256"] = hashlib.sha256(raw).hexdigest()
                item["compression"] = "EXT_meshopt_compression"
                item["originalBytes"] = original_size
                print(
                    f"OK Meshopt {relative}: {original_size:,} → {optimized_size:,} bytes "
                    f"({(original_size-optimized_size)/1048576:.2f} MiB saved; textures untouched)"
                )
    except Exception as exc:
        print(f"WARN Meshopt skipped; original models retained: {exc}", file=sys.stderr)


def main() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True)

    # The Inspector is a first-class part of every complete website build.
    inspector_source = ROOT / "inspector"
    inspector_target = DIST / "inspector"
    if not (inspector_source / "index.html").is_file():
        raise SystemExit("Falta inspector/index.html; no se puede publicar una versión sin Inspector Center.")
    shutil.copytree(inspector_source, inspector_target)

    source_html = ROOT / "index.html"
    if not source_html.exists():
        raise SystemExit("Falta index.html en el repositorio.")
    html = source_html.read_text(encoding="utf-8")
    # 0.6.360: only live combat entities may own damage authority.
    combat_damage_marker = "if(!attacker||!attacker.alive||attacker.recruited||attacker.surrendered)return false;"
    combat_damage_replacement = "if(!attacker||!attacker.alive||attacker.parts&&attacker.parts.alive===false||attacker.recruited||attacker.surrendered)return false;"
    if html.count(combat_damage_marker) != 1:
        raise SystemExit("No se encontró la validación única de entidades de combate.")
    html = html.replace(combat_damage_marker, combat_damage_replacement, 1)
    enemy_ai_alive_marker = "if(!e.alive||e.recruited)continue;"
    enemy_ai_alive_replacement = "if(!e.alive||e.parts&&e.parts.alive===false||e.recruited)continue;"
    if html.count(enemy_ai_alive_marker) != 1:
        raise SystemExit("No se encontró el filtro único de enemigos vivos.")
    html = html.replace(enemy_ai_alive_marker, enemy_ai_alive_replacement, 1)

    # 0.6.360: unify all humanoid overlays under one measured anchor.
    badge_kind_marker = "  const kind=faction==='friendly'?'friendly':'enemy';"
    if html.count(badge_kind_marker) != 1: raise SystemExit("Badge function marker not unique")
    html = html.replace(badge_kind_marker,badge_kind_marker+"\n  const overlayAnchor=ensureNpcOverlayAnchor(parts)||root;",1)
    badge_create_marker = "badge.parent=root;badge.position=v(0,2.66,0);"
    if html.count(badge_create_marker) != 1: raise SystemExit("Badge creation marker not unique")
    html = html.replace(badge_create_marker,"badge.parent=overlayAnchor;badge.position=v(0,.34,0);",1)
    badge_repair_marker = "}else if(parts.factionBadge.parent!==root){\n   parts.factionBadge.parent=root;parts.factionBadge.position=v(0,2.66,0);"
    if html.count(badge_repair_marker) != 1: raise SystemExit("Badge repair marker not unique")
    html = html.replace(badge_repair_marker,"}else if(parts.factionBadge.parent!==overlayAnchor){\n   parts.factionBadge.parent=overlayAnchor;parts.factionBadge.position=v(0,.34,0);",1)
    village_health_marker = """   let back=B.MeshBuilder.CreatePlane('guardHealthBack',{width:1.15,height:.12},scene);back.parent=ch.root;back.position=v(0,2.02,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=M.red;
   let front=B.MeshBuilder.CreatePlane('guardHealth',{width:1.1,height:.09},scene);front.parent=ch.root;front.position=v(0,2.03,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('EnemyHealth'+index+i,'#76a75a');"""
    village_health_replacement = """   const overlayAnchor=ensureNpcOverlayAnchor(ch)||ch.root;
   let back=B.MeshBuilder.CreatePlane('guardHealthBack',{width:1.15,height:.12},scene);back.parent=overlayAnchor;back.position=v(0,.03,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=M.red;
   let front=B.MeshBuilder.CreatePlane('guardHealth',{width:1.1,height:.09},scene);front.parent=overlayAnchor;front.position=v(0,.04,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('EnemyHealth'+index+i,'#76a75a');
   ch.overlayHealthMeshes=[{mesh:back,y:.03,z:0},{mesh:front,y:.04,z:-.02}];"""
    if html.count(village_health_marker) != 1: raise SystemExit("Village health marker not unique")
    html=html.replace(village_health_marker,village_health_replacement,1)
    island_health_marker = """  const back=B.MeshBuilder.CreatePlane('IslandGuardHealthBack_'+islandIndex,{width:1.08,height:.11},scene);
  back.parent=parts.root;back.position=v(0,2.02,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=M.red;
  const front=B.MeshBuilder.CreatePlane('IslandGuardHealth_'+islandIndex,{width:1.04,height:.085},scene);
  front.parent=parts.root;front.position=v(0,2.03,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('IslandGuardHealthFront_'+islandIndex,'#76a75a');"""
    island_health_replacement = """  const overlayAnchor=ensureNpcOverlayAnchor(parts)||parts.root;
  const back=B.MeshBuilder.CreatePlane('IslandGuardHealthBack_'+islandIndex,{width:1.08,height:.11},scene);back.parent=overlayAnchor;back.position=v(0,.03,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=M.red;
  const front=B.MeshBuilder.CreatePlane('IslandGuardHealth_'+islandIndex,{width:1.04,height:.085},scene);front.parent=overlayAnchor;front.position=v(0,.04,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('IslandGuardHealthFront_'+islandIndex,'#76a75a');
  parts.overlayHealthMeshes=[{mesh:back,y:.03,z:0},{mesh:front,y:.04,z:-.02}];"""
    if html.count(island_health_marker) != 1: raise SystemExit("Island guard health marker not unique")
    html=html.replace(island_health_marker,island_health_replacement,1)
    home_health_marker = """  const back=B.MeshBuilder.CreatePlane('HomeGuardHealthBack_'+i,{width:1.02,height:.105},scene);back.parent=parts.root;back.position=v(0,2.02,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=mat('HomeGuardHealthDark_'+i,'#1d3b2d');
  const front=B.MeshBuilder.CreatePlane('HomeGuardHealth_'+i,{width:1.0,height:.078},scene);front.parent=parts.root;front.position=v(0,2.03,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('HomeGuardHealthGreen_'+i,'#86c77a');"""
    home_health_replacement = """  const overlayAnchor=ensureNpcOverlayAnchor(parts)||parts.root;
  const back=B.MeshBuilder.CreatePlane('HomeGuardHealthBack_'+i,{width:1.02,height:.105},scene);back.parent=overlayAnchor;back.position=v(0,.03,0);back.billboardMode=B.Mesh.BILLBOARDMODE_ALL;back.material=mat('HomeGuardHealthDark_'+i,'#1d3b2d');
  const front=B.MeshBuilder.CreatePlane('HomeGuardHealth_'+i,{width:1.0,height:.078},scene);front.parent=overlayAnchor;front.position=v(0,.04,-.02);front.billboardMode=B.Mesh.BILLBOARDMODE_ALL;front.material=mat('HomeGuardHealthGreen_'+i,'#86c77a');
  parts.overlayHealthMeshes=[{mesh:back,y:.03,z:0},{mesh:front,y:.04,z:-.02}];"""
    if html.count(home_health_marker) != 1: raise SystemExit("Home guard health marker not unique")
    html=html.replace(home_health_marker,home_health_replacement,1)
    invasion_health_marker = "  function ensureInvasionHealthBars(ship,crewman){\n   if(!crewman.healthBack){"
    invasion_health_replacement = "  function ensureInvasionHealthBars(ship,crewman){\n   const overlayAnchor=ensureNpcOverlayAnchor(crewman&&crewman.parts)||(crewman&&crewman.parts&&crewman.parts.root);\n   if(!crewman.healthBack){"
    if html.count(invasion_health_marker) != 1: raise SystemExit("Invasion hp marker not unique")
    html=html.replace(invasion_health_marker,invasion_health_replacement,1)
    html=html.replace("crewman.healthBack.parent=crewman.parts.root;crewman.healthBack.position=v(0,2.02,0);","crewman.healthBack.parent=overlayAnchor;crewman.healthBack.position=v(0,.03,0);",1)
    html=html.replace("crewman.healthMesh.parent=crewman.parts.root;crewman.healthMesh.position=v(0,2.03,-.02);","crewman.healthMesh.parent=overlayAnchor;crewman.healthMesh.position=v(0,.04,-.02);",1)
    invasion_health_return = "   }\n   return {healthBack:crewman.healthBack,healthMesh:crewman.healthMesh};\n  }\n  function createIslandInvasionUnit"
    invasion_health_return_replacement = "   }\n   if(overlayAnchor){crewman.healthBack.parent=overlayAnchor;crewman.healthBack.position=v(0,.03,0);crewman.healthMesh.parent=overlayAnchor;crewman.healthMesh.position=v(0,.04,-.02);crewman.parts.overlayHealthMeshes=[{mesh:crewman.healthBack,y:.03,z:0},{mesh:crewman.healthMesh,y:.04,z:-.02}];}\n   return {healthBack:crewman.healthBack,healthMesh:crewman.healthMesh};\n  }\n  function createIslandInvasionUnit"
    if html.count(invasion_health_return) != 1: raise SystemExit("Invasion hp return marker not unique")
    html=html.replace(invasion_health_return,invasion_health_return_replacement,1)

    # 0.6.352: stable player-model weapon parenting and defensive grip calibration.
    weapon_parent_marker = "realWeaponHolder.parent=realPlayerModelPivot||socket;"
    if html.count(weapon_parent_marker) != 1:
        raise SystemExit("No se encontró la asignación única del anclaje del arma.")
    html = html.replace(weapon_parent_marker, "realWeaponHolder.parent=socket||realPlayerModelPivot;", 1)
    weapon_sync_parent_marker = "const holderParent=socket||realPlayerModelPivot;"
    if html.count(weapon_sync_parent_marker) != 1:
        raise SystemExit("No se encontró el padre único del anclaje dinámico del arma.")
    html = html.replace(weapon_sync_parent_marker, "const holderParent=equippedWeapon==='club'?realPlayerModelPivot:(socket||realPlayerModelPivot);", 1)
    weapon_grip_guard_marker = "    holderParent.computeWorldMatrix(true);\n    const inverseParent=holderParent.getWorldMatrix().clone();"
    weapon_grip_guard_replacement = """    const pivotPosition=realPlayerModelPivot.getAbsolutePosition();
    if(!gripWorld||!Number.isFinite(gripWorld.x)||B.Vector3.Distance(gripWorld,pivotPosition)<.25||B.Vector3.Distance(gripWorld,pivotPosition)>2.25){
     gripWorld=pivotPosition.add(modelRight.scale(.29)).add(worldUp.scale(.92)).add(modelForward.scale(.06));
     stickAxis=forwardCarryAxis.clone();
    }
    if(realWeaponHolder.parent!==holderParent)realWeaponHolder.parent=holderParent;
    holderParent.computeWorldMatrix(true);
    const inverseParent=holderParent.getWorldMatrix().clone();"""
    if html.count(weapon_grip_guard_marker) != 1:
        raise SystemExit("No se encontró el bloque único para validar la posición mundial de la empuñadura.")
    html = html.replace(weapon_grip_guard_marker, weapon_grip_guard_replacement, 1)
    fallback_body_marker = "parts.body.setEnabled(false);parts.body=visualBody;parts.head=rig.head||null;"
    fallback_body_replacement = "parts.proceduralFallbackBody=parts.body;parts.body.setEnabled(false);parts.body=visualBody;parts.head=rig.head||null;"
    if html.count(fallback_body_marker) != 1:
        raise SystemExit("No se encontró la sustitución visual transaccional del NPC.")
    html = html.replace(fallback_body_marker, fallback_body_replacement, 1)
    gull_speed_marker = "speed:.064+i*.006"
    if html.count(gull_speed_marker) != 1:
        raise SystemExit("No se encontró la velocidad inicial única de la bandada.")
    html = html.replace(gull_speed_marker, "speed:.18+i*.014", 1)

    # 0.6.352: restore imported humanoid actor visibility after transactional GLB attachment.
    warrior_mesh_visibility_marker = """  const filterResult=filterNpcEquipmentMeshes(meshes,isCivilian);
  meshes=filterResult.meshes;"""
    warrior_mesh_visibility_replacement = """  const filterResult=filterNpcEquipmentMeshes(meshes,isCivilian);
  meshes=filterResult.meshes;
  meshes.forEach(mesh=>{try{mesh.setEnabled(true);}catch(_){}mesh.isVisible=true;mesh.visibility=1;});"""
    if html.count(warrior_mesh_visibility_marker) != 1:
        raise SystemExit("No se encontró el filtro único de visibilidad de mallas NPC.")
    html = html.replace(warrior_mesh_visibility_marker,warrior_mesh_visibility_replacement,1)

    warrior_attach_marker = "parts.realHuman={roots,meshes,groups,walk,run,idle,attack,current:null,rig,rest,sword,modelRoot,visualBody,isRaiderCrew,weaponSocketNode,role,manualGaitAvailable:!!(rig.leftUpperLeg&&rig.rightUpperLeg),manualGaitReady:!!(rig.leftUpperLeg&&rig.rightUpperLeg&&rig.leftLowerLeg&&rig.rightLowerLeg),modelForwardOffset:NPC_HUMAN_FORWARD_OFFSET,shadowCasterMeshes,shadowCasterActive:true,phaseOffset:index*1.37};"
    warrior_attach_replacement = warrior_attach_marker.replace("phaseOffset:index*1.37};", "phaseOffset:index*1.37,visualBodyLocalPosition:visualBody.position.clone(),modelRootLocalPosition:modelRoot.position.clone()};") + "visualBody.setEnabled(true);modelRoot.setEnabled(true);parts.root.setEnabled(true);roots.forEach(root=>{try{root.setEnabled(true);}catch(_){}});meshes.forEach(mesh=>{try{mesh.setEnabled(true);}catch(_){}mesh.isVisible=true;mesh.visibility=1;});"
    if html.count(warrior_attach_marker) != 1:
        raise SystemExit("No se encontró la asignación única del rig humano NPC.")
    html = html.replace(warrior_attach_marker,warrior_attach_replacement,1)

    # Recover a nearby actor root if an earlier scene lifecycle step disabled it.
    npc_visual_lod_marker = "const wasVisible=real.distanceVisible!==false,wantVisible=wasVisible?d2<(hideRadius*hideRadius):d2<(showRadius*showRadius);\n    if(wantVisible!==wasVisible){real.distanceVisible=wantVisible;parts.root.setEnabled(wantVisible);}"
    npc_visual_lod_replacement = "const wasVisible=real.distanceVisible!==false,rootEnabled=typeof parts.root.isEnabled==='function'?parts.root.isEnabled():true,wantVisible=wasVisible?d2<(hideRadius*hideRadius):d2<(showRadius*showRadius);\n    if(wantVisible!==wasVisible||(wantVisible&&!rootEnabled)){real.distanceVisible=wantVisible;parts.root.setEnabled(wantVisible);}"
    if html.count(npc_visual_lod_marker) != 1:
        raise SystemExit("No se encontró el bloque único de LOD visual de NPC.")
    html = html.replace(npc_visual_lod_marker,npc_visual_lod_replacement,1)

    # Make the starting club a clearly readable wooden staff while retaining its weapon system.
    club_shaft_marker = "capsule('RealCastawayStickShaft',club,[0,-.04,0],1.22,.061,M.woodDark,[.025,0,.015]);"
    club_shaft_replacement = "capsule('RealCastawayStickShaft',club,[0,.68,0],1.34,.078,M.woodLight,[.025,0,.015]);\n  capsule('RealCastawayStickBranch',club,[.055,1.14,.008],.29,.047,M.woodDark,[0,0,-.70]);"
    if html.count(club_shaft_marker) != 1:
        raise SystemExit("No se encontró la geometría única del palo inicial.")
    html = html.replace(club_shaft_marker,club_shaft_replacement,1)

    club_axis_marker = "const forwardCarryAxis=modelForward.clone().add(new B.Vector3(0,.24,0)).normalize();"
    club_axis_replacement = "const forwardCarryAxis=modelForward.clone().scale(.62).add(worldUp.scale(.78)).normalize();"
    if html.count(club_axis_marker) != 1:
        raise SystemExit("No se encontró el eje único del palo equipado.")
    html = html.replace(club_axis_marker,club_axis_replacement,1)
    html = html.replace("gripWorld.addInPlace(modelRight.scale(.012));","gripWorld.addInPlace(modelRight.scale(.055));",1)
    weapon_group_marker = "const club=makeGroup('Club');club.position.y=-.20;"
    if html.count(weapon_group_marker) != 1: raise SystemExit("Club group marker not unique")
    html = html.replace(weapon_group_marker, "const club=makeGroup('Club');club.position.y=0;", 1)
    weapon_grip_marker = "capsule('RealCastawayStickGrip',club,[0,.20,.025],.34,.076,M.leather);"
    if html.count(weapon_grip_marker) != 1: raise SystemExit("Club grip marker not unique")
    html = html.replace(weapon_grip_marker, "capsule('RealCastawayStickGrip',club,[0,0,.025],.31,.076,M.leather);", 1)
    weapon_knot_marker = "sphere('RealCastawayStickKnot',club,[-.025,.52,.015],[.11,.12,.105],M.wood,[.15,0,.12]);"
    if html.count(weapon_knot_marker) != 1: raise SystemExit("Club knot marker not unique")
    html = html.replace(weapon_knot_marker, "sphere('RealCastawayStickKnot',club,[-.025,1.31,.015],[.11,.12,.105],M.wood,[.15,0,.12]);", 1)


    # 0.6.352: dense flagship ground cover; constrained devices retain the prior safe density.
    grass_density_marker = "const qualityGrassDensity=isTouchDevice?(islandIndex===0?8.8:5.8):(islandIndex===0?8.2:5.8);"
    grass_density_replacement = "const qualityGrassDensity=isTouchDevice?(isConstrainedMobile?(islandIndex===0?8.8:5.8):(islandIndex===0?10.4:7.0)):(islandIndex===0?8.8:6.2);"
    if html.count(grass_density_marker) != 1:
        raise SystemExit("No se encontró exactamente una densidad de hierba de Calidad para la nueva vegetación.")
    html = html.replace(grass_density_marker, grass_density_replacement, 1)

    # Smaller spatial tiles preserve every grass tuft and its 12-blade close LOD,
    # while making frustum culling and distance LOD granular enough for flagship phones.
    grass_chunk_marker = "const chunkSize=56,grassBatches=new Map();"
    grass_chunk_replacement = "const chunkSize=32,grassBatches=new Map();"
    if html.count(grass_chunk_marker) != 1:
        raise SystemExit("No se encontró el tamaño único de los bloques espaciales de hierba.")
    html = html.replace(grass_chunk_marker, grass_chunk_replacement, 1)

    # Keep a visible instanced grass layer in Performance; low-end devices retain a smaller budget.
    performance_density_marker = "const performanceDensity=isConstrainedMobile?(isUltraLowEndMobile?.22:(isGalaxyA12NachoPerformance?.18:.26)):(isTouchDevice?.36:.50);"
    performance_density_replacement = "const performanceDensity=isConstrainedMobile?(isUltraLowEndMobile?.22:(isGalaxyA12NachoPerformance?.18:.26)):(isTouchDevice?.46:.58);"
    if html.count(performance_density_marker) != 1:
        raise SystemExit("No se encontró exactamente el presupuesto de hierba del perfil Rendimiento.")
    html = html.replace(performance_density_marker, performance_density_replacement, 1)

    # More blades per tuft, using a tapered five-vertex blade profile.
    leaf_count_marker = "const leavesPerClump=isPerformanceMode?8:10;"
    if html.count(leaf_count_marker) != 1:
        raise SystemExit("No se encontró el número de hojas por mata.")
    html = html.replace(leaf_count_marker, "const leavesPerClump=isPerformanceMode?8:12;", 1)

    leaf_geometry_marker = """   for(const row of rows){
    positions.push(row.cx-px*row.w,row.cy,row.cz-pz*row.w,row.cx+px*row.w,row.cy,row.cz+pz*row.w);
    const shade=shades[shadeIndex%shades.length];
    for(let side=0;side<2;side++){
     const f=row.tint*(side===0?.95:1.05);
     colors.push(Math.min(1,shade[0]*f),Math.min(1,shade[1]*f),Math.min(1,shade[2]*f),1);
    }
   }
   indices.push(base,base+2,base+1,base+1,base+2,base+3,base+2,base+4,base+3,base+3,base+4,base+5);"""
    leaf_geometry_replacement = """    for(let rowIndex=0;rowIndex<2;rowIndex++){
     const row=rows[rowIndex];
     positions.push(row.cx-px*row.w,row.cy,row.cz-pz*row.w,row.cx+px*row.w,row.cy,row.cz+pz*row.w);
     const shade=shades[shadeIndex%shades.length];
     for(let side=0;side<2;side++){
      const f=row.tint*(side===0?.95:1.05);
      colors.push(Math.min(1,shade[0]*f),Math.min(1,shade[1]*f),Math.min(1,shade[2]*f),1);
     }
    }
    const tip=rows[2],tipShade=shades[shadeIndex%shades.length],tipTint=tip.tint*1.06;
    positions.push(tip.cx,tip.cy,tip.cz);
    colors.push(Math.min(1,tipShade[0]*tipTint),Math.min(1,tipShade[1]*tipTint),Math.min(1,tipShade[2]*tipTint),1);
    indices.push(base,base+2,base+1,base+1,base+2,base+3,base+2,base+4,base+3);"""
    if html.count(leaf_geometry_marker) != 1:
        raise SystemExit("No se encontró la geometría de hoja 3D original para optimizar su perfil.")
    html = html.replace(leaf_geometry_marker, leaf_geometry_replacement, 1)

    # GPU vertex displacement animates all thin instances without CPU vertex-buffer uploads.
    grass_material_marker = "const gm=new B.StandardMaterial('NordicGroundCoverMaterial',scene);if(!staging)grassBatchMaterial=gm;else if(grassStagingResources)grassStagingResources.material=gm;"

    grass_tint_marker = "const tint=rand(.93,1.06);batch.colors.push(tint,rand(.96,1.03),rand(.90,.99),1);"
    grass_tint_replacement = "const tint=rand(.88,1.12);batch.colors.push(tint,rand(.90,1.10),rand(.82,1.06),1);"
    if html.count(grass_tint_marker) != 1:
        raise SystemExit("No se encontró la variación cromática por mata.")
    html = html.replace(grass_tint_marker, grass_tint_replacement, 1)


    grass_batch_marker = """  for(const batch of grassBatches.values()){
   const grassMesh=new B.Mesh('NordicGroundCover_'+batch.islandIndex+'_'+batch.cellX+'_'+batch.cellZ,scene);
   vertexData.applyToMesh(grassMesh);grassMesh.material=gm;grassMesh.setEnabled(!staging);grassMesh.isPickable=false;grassMesh.receiveShadows=false;buildGrassMeshes.push(grassMesh);
   // Keep the source clump on the ground plane; instance transforms contain the actual terrain height.
   grassMesh.position.set(0,0,0);grassMesh.computeWorldMatrix(true);
   grassMesh.thinInstanceSetBuffer('matrix',new Float32Array(batch.matrices),16,true);
   grassMesh.thinInstanceSetBuffer('color',new Float32Array(batch.colors),4,true);
   grassMesh.thinInstanceCount=batch.matrices.length/16;grassMesh.thinInstanceRefreshBoundingInfo(true);
   grassMesh.doNotSyncBoundingInfo=false;
   let batchX=0,batchZ=0;for(let matrixOffset=12;matrixOffset<batch.matrices.length;matrixOffset+=16){batchX+=batch.matrices[matrixOffset];batchZ+=batch.matrices[matrixOffset+2];}
   const batchInstances=Math.max(1,batch.matrices.length/16);
   buildGrassBatches.push({mesh:grassMesh,x:batchX/batchInstances,z:batchZ/batchInstances,islandIndex:batch.islandIndex});
   grassUploadBatch++;
   if(performance.now()-grassUploadSliceStartedAt>=grassBuildSliceBudgetMs){await yieldStartupFrame();grassUploadSliceStartedAt=performance.now();}
  }"""
    grass_batch_replacement = """  for(const batch of grassBatches.values()){
   let batchX=0,batchZ=0;for(let matrixOffset=12;matrixOffset<batch.matrices.length;matrixOffset+=16){batchX+=batch.matrices[matrixOffset];batchZ+=batch.matrices[matrixOffset+2];}
   const batchInstances=Math.max(1,batch.matrices.length/16),centerX=batchX/batchInstances,centerZ=batchZ/batchInstances;
   const initialLod=selectGrassLod(centerX,centerZ,focusX,focusZ);
   const grassMesh=new B.Mesh('NordicGroundCover_'+batch.islandIndex+'_'+batch.cellX+'_'+batch.cellZ,scene);
   grassLodVertexData[initialLod].applyToMesh(grassMesh);grassMesh.material=gm;grassMesh.setEnabled(!staging);grassMesh.isPickable=false;grassMesh.receiveShadows=false;buildGrassMeshes.push(grassMesh);
   // Keep source tufts at the ground plane; instance transforms contain the actual terrain height.
   grassMesh.position.set(0,0,0);grassMesh.computeWorldMatrix(true);
   grassMesh.thinInstanceSetBuffer('matrix',new Float32Array(batch.matrices),16,true);
   grassMesh.thinInstanceSetBuffer('color',new Float32Array(batch.colors),4,true);
   grassMesh.thinInstanceCount=batch.matrices.length/16;grassMesh.thinInstanceRefreshBoundingInfo(true);
   grassMesh.doNotSyncBoundingInfo=false;
   buildGrassBatches.push({mesh:grassMesh,x:centerX,z:centerZ,islandIndex:batch.islandIndex,lod:initialLod,lodVertexData:grassLodVertexData,selectLod:selectGrassLod});
   grassUploadBatch++;
   if(performance.now()-grassUploadSliceStartedAt>=grassBuildSliceBudgetMs){await yieldStartupFrame();grassUploadSliceStartedAt=performance.now();}
  }"""
    if html.count(grass_batch_marker) != 1:
        raise SystemExit("No se encontró el bucle de carga de los lotes de hierba.")
    html = html.replace(grass_batch_marker, grass_batch_replacement, 1)

    grass_material_replacement = grass_material_marker + """

   // Distance LOD geometry: all tuft locations remain; only blades per tuft change.
   const grassLodLeafCounts=[leavesPerClump,Math.max(4,Math.floor(leavesPerClump*.42)),Math.max(2,Math.floor(leavesPerClump*.20))];
   const createGrassLodVertexData=bladeCount=>{
    const lodPositions=[],lodIndices=[],lodColors=[],lodNormals=[];
    for(let lodBlade=0;lodBlade<bladeCount;lodBlade++){
     const sourceBlade=Math.min(leavesPerClump-1,Math.floor((lodBlade+.5)*leavesPerClump/bladeCount));
     const sourceVertex=sourceBlade*5,targetVertex=lodPositions.length/3;
     for(let vertex=0;vertex<5;vertex++){
      const positionOffset=(sourceVertex+vertex)*3,colorOffset=(sourceVertex+vertex)*4;
      lodPositions.push(positions[positionOffset],positions[positionOffset+1],positions[positionOffset+2]);
      lodColors.push(colors[colorOffset],colors[colorOffset+1],colors[colorOffset+2],colors[colorOffset+3]);
     }
     const sourceIndex=sourceBlade*9;
     for(let index=0;index<9;index++)lodIndices.push(targetVertex+(indices[sourceIndex+index]-sourceVertex));
    }
    B.VertexData.ComputeNormals(lodPositions,lodIndices,lodNormals);
    const data=new B.VertexData();data.positions=lodPositions;data.indices=lodIndices;data.normals=lodNormals;data.colors=lodColors;
    return data;
   };
   const grassLodVertexData=[vertexData,createGrassLodVertexData(grassLodLeafCounts[1]),createGrassLodVertexData(grassLodLeafCounts[2])];
   const grassLodNearMeters=isConstrainedMobile?26:(isPerformanceMode?34:(isTouchDevice?(highHeadroomQualityMobile?22:48):64));
   const grassLodMidMeters=isConstrainedMobile?76:(isPerformanceMode?108:(isTouchDevice?(highHeadroomQualityMobile?64:136):182));
   const selectGrassLod=(x,z,focusX,focusZ,previousLod=-1)=>{
    const fx=Number.isFinite(focusX)?focusX:player.root.position.x,fz=Number.isFinite(focusZ)?focusZ:player.root.position.z;
    const distance=Math.hypot(x-fx,z-fz);
    if(previousLod<0)return distance<grassLodNearMeters?0:(distance<grassLodMidMeters?1:2);
    if(previousLod===0&&distance<=grassLodNearMeters+10)return 0;
    if(previousLod===2&&distance>=grassLodMidMeters-16)return 2;
    if(distance<grassLodNearMeters-10)return 0;
    if(distance<grassLodMidMeters-16)return 1;
    return 2;
   };

   let grassWindCachedFrameId=-1,grassWindCachedTime=0;
   const grassWindTimeForCurrentFrame=()=>{
    const frameId=typeof scene.getFrameId==='function'?scene.getFrameId():NaN;
    if(!Number.isFinite(frameId)||frameId!==grassWindCachedFrameId){
     grassWindCachedFrameId=Number.isFinite(frameId)?frameId:-1;
     grassWindCachedTime=performance.now()*.001;
    }
    return grassWindCachedTime;
   };

   class NordicGrassWindPlugin extends B.MaterialPluginBase{
    constructor(material){
     super(material,'NordicGrassWind',200,{NORSE_GRASS_WIND:true});
     this.strength=isPerformanceMode?.40:(isConstrainedMobile?.72:1.0);
     this._enable(true);
    }
    getClassName(){return 'NordicGrassWindPlugin';}
    isCompatible(shaderLanguage){return shaderLanguage===B.ShaderLanguage.GLSL;}
    prepareDefines(defines,_scene,mesh){defines.NORSE_GRASS_WIND=true;if(mesh&&mesh.hasThinInstances===true)defines.INSTANCES=true;}
    getUniforms(){
     return {
      ubo:[{name:'grassWindTime',size:1,type:'float'},{name:'grassWindStrength',size:1,type:'float'}],
      vertex:'#ifdef NORSE_GRASS_WIND\\nuniform float grassWindTime;\\nuniform float grassWindStrength;\\n#endif'
     };
    }
    _bindWind(uniformBuffer){
     if(!uniformBuffer||typeof uniformBuffer.updateFloat!=='function')return;
     uniformBuffer.updateFloat('grassWindTime',grassWindTimeForCurrentFrame());
     uniformBuffer.updateFloat('grassWindStrength',this.strength);
    }
    bindForSubMesh(uniformBuffer){this._bindWind(uniformBuffer);}
    hardBindForSubMesh(uniformBuffer){this._bindWind(uniformBuffer);}
    getCustomCode(shaderType,shaderLanguage){
     if(shaderType!=='vertex'||shaderLanguage!==B.ShaderLanguage.GLSL)return null;
     return {CUSTOM_VERTEX_UPDATE_POSITION:
      '#ifdef NORSE_GRASS_WIND\\n'+
      'float grassWindHeight=clamp(positionUpdated.y/0.42,0.0,1.0);\\n'+
      'float grassWindFlex=grassWindHeight*grassWindHeight;\\n'+
      'float grassWindSeed=0.0;\\n'+
      '#ifdef INSTANCESCOLOR\\n'+
      'grassWindSeed=instanceColor.r*6.2831853+instanceColor.g*2.173;\\n'+
      '#endif\\n'+
      'float grassWindPhase=grassWindTime*1.08+grassWindSeed+positionUpdated.x*4.4+positionUpdated.z*5.1;\\n'+
      'float grassWindWave=sin(grassWindPhase)*0.72+sin(grassWindPhase*0.47+1.8)*0.28;\\n'+
      'float grassWindCross=cos(grassWindPhase*0.73+0.9);\\n'+
      'positionUpdated.x+=(grassWindWave*0.052+grassWindCross*0.014)*grassWindFlex*grassWindStrength;\\n'+
      'positionUpdated.z+=(grassWindCross*0.034+grassWindWave*0.010)*grassWindFlex*grassWindStrength;\\n'+
      '#endif'
     };
    }
   }
   const grassWindPlugin=new NordicGrassWindPlugin(gm);
   window.__ELSN_GRASS_WIND__={enabled:true,mode:'gpu-vertex-displacement',uniformBinding:'hardBindForSubMesh',profile:isPerformanceMode?'performance':'quality',leavesPerClump:leavesPerClump};"""
    if html.count(grass_material_marker) != 1:
        raise SystemExit("No se encontró el material único de la hierba para instalar el viento GPU.")
    html = html.replace(grass_material_marker, grass_material_replacement, 1)

    # Keep a visible instanced grass population in both profiles.
    want_marker = "const want=isPerformanceMode?0:Math.max(1,Math.round(baseWant*qualityGrassDensity*areaFraction));"
    want_replacement = "const want=Math.max(1,Math.round(baseWant*(isPerformanceMode?performanceDensity:qualityGrassDensity)*areaFraction));"
    if html.count(want_marker) != 1:
        raise SystemExit("No se encontró la decisión única de población de hierba por perfil.")
    html = html.replace(want_marker, want_replacement, 1)

    stream_skip_marker = "async function streamActiveIslandGrass(index,focusX,focusZ,force=false){\n  if(isPerformanceMode)return;"
    if html.count(stream_skip_marker) != 1:
        raise SystemExit("No se encontró el guard de desactivación del streaming de hierba en Rendimiento.")
    html = html.replace(stream_skip_marker, "async function streamActiveIslandGrass(index,focusX,focusZ,force=false){", 1)
    update_skip_marker = "function updateActiveIslandGrass(dt){\n  if(isPerformanceMode||window.__ELSN_GRASS_TEST_STREAM_LOCK__===true)return;"
    if html.count(update_skip_marker) != 1:
        raise SystemExit("No se encontró el guard de desactivación de actualización de hierba en Rendimiento.")
    html = html.replace(update_skip_marker, "function updateActiveIslandGrass(dt){\n  if(window.__ELSN_GRASS_TEST_STREAM_LOCK__===true)return;", 1)

    grass_current_island_marker = """  const focus=player.root.position;
  let currentIsland=-1,bestRatio=Infinity;
  for(let i=0;i<land.length;i++){
   const island=land[i],ratio=Math.hypot(focus.x-island.x,focus.z-island.z)/island.r;
   if(ratio<bestRatio){bestRatio=ratio;currentIsland=i;}
  }
  if(onShip||bestRatio>1.09)currentIsland=-1;"""
    grass_current_island_replacement = """  const focus=player.root.position;
  syncActiveBeachIsland();
  const grassIslandLimitSquared=onShip?4:1.1881;
  const currentIsland=activeBeachIslandNearestRatioSquared<=grassIslandLimitSquared?activeBeachIslandNearestIndex:-1;"""
    if html.count(grass_current_island_marker) != 1:
        raise SystemExit("No se encontró el escaneo único de islas de hierba antes de aplicar sus transformaciones.")
    html = html.replace(grass_current_island_marker, grass_current_island_replacement, 1)

    initial_grass_marker = """ // La hierba existe únicamente en Calidad y solo en un radio local alrededor del jugador.
 // Rendimiento no crea geometría, buffers ni materiales de hierba.
 if(!isPerformanceMode){
  const initialGrassIslandIndex=landIslandIndex(player.root.position.x,player.root.position.z);
  grassStreamActiveIslandIndex=initialGrassIslandIndex;
  grassStreamCenterX=player.root.position.x;grassStreamCenterZ=player.root.position.z;
  const initialGrassStartedAt=performance.now();
  await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);
  recordStartupTask('Hierba 3D inicial de Calidad',initialGrassStartedAt,performance.now(),'ready',{clumps:grassInstanceCount,batches:grassBatchCount,island:initialGrassIslandIndex});
  console.info('Hierba cercana de la isla inicial preparada.',{profile:activeGraphicsProfile,island:land[initialGrassIslandIndex]&&land[initialGrassIslandIndex].name,clumps:grassInstanceCount,batches:grassBatchCount,radiusMeters:92});
 }else{
  grassStreamActiveIslandIndex=-1;grassDebugClumpCount=0;grassDebugBatchCount=0;grassDebugIslandStats.length=0;
  console.info('Hierba desactivada en modo Rendimiento.');
 }"""
    initial_grass_replacement = """ // La isla inicial se prepara con toda su superficie interior útil antes de abrir la partida.
 const initialGrassIslandIndex=landIslandIndex(player.root.position.x,player.root.position.z);
 if(!Number.isInteger(initialGrassIslandIndex)||!land[initialGrassIslandIndex])throw new Error('No se pudo identificar la isla inicial para completar su hierba.');
 grassStreamActiveIslandIndex=initialGrassIslandIndex;
 grassStreamCenterX=land[initialGrassIslandIndex].x;grassStreamCenterZ=land[initialGrassIslandIndex].z;
 const initialGrassStartedAt=performance.now();
 await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);
 const initialGrassStats=grassDebugIslandStats.find(stat=>Number(stat.islandIndex)===initialGrassIslandIndex)||null;
 if(!initialGrassStats||Number(initialGrassStats.placed)<Number(initialGrassStats.target)||Number(initialGrassStats.fillPct)<100)throw new Error('La cobertura completa de hierba de la isla inicial quedó incompleta: '+JSON.stringify(initialGrassStats));
 recordStartupTask('Hierba 3D de isla inicial',initialGrassStartedAt,performance.now(),'ready',{clumps:grassInstanceCount,batches:grassBatchCount,island:initialGrassIslandIndex,coverage:'full-usable-island',fillPct:initialGrassStats.fillPct,target:initialGrassStats.target,placed:initialGrassStats.placed,profile:activeGraphicsProfile,wind:'gpu-vertex-displacement'});
 console.info('Toda la superficie interior útil de la isla inicial tiene hierba; las demás islas se generan al acercarse.',{profile:activeGraphicsProfile,island:land[initialGrassIslandIndex].name,clumps:grassInstanceCount,batches:grassBatchCount,coverage:'full-usable-island',fillPct:initialGrassStats.fillPct});"""

    if html.count(initial_grass_marker) != 1:
        raise SystemExit("No se encontró el bloque único de hierba inicial que desactivaba Rendimiento.")
    html = html.replace(initial_grass_marker, initial_grass_replacement, 1)

    # Keep one persistent coast cache per island. Island transitions only toggle visibility;
    # they must never dispose and rebuild the beach, seabed or wave meshes during gameplay.
    coastal_visibility_anchor = """ const tidalFoamMeshes=[];
 let tidalFoamLastUpdateMs=0,tidalFoamMaxUpdateMs=0;"""
    coastal_visibility_replacement = """ const tidalFoamMeshes=[];
 function setCoastalIslandSystemsVisible(index,visible){
  const show=!!visible,seabed=coastalSeabedMeshes[index],layer=livingBeachLayers[index];
  if(seabed&&!seabed.isDisposed?.())seabed.isVisible=show;
  if(layer&&layer.mesh&&!layer.mesh.isDisposed?.())layer.mesh.isVisible=show;
  for(const foam of tidalFoamMeshes){
   if(foam.index!==index)continue;
   for(const mesh of [foam.mesh,foam.waveBodyMesh,foam.washMesh]){
    if(mesh&&!mesh.isDisposed?.())mesh.isVisible=show;
   }
  }
 }
 let tidalFoamLastUpdateMs=0,tidalFoamMaxUpdateMs=0;"""
    if html.count(coastal_visibility_anchor) != 1:
        raise SystemExit("No se encontró el punto único para la visibilidad de la caché costera.")
    html = html.replace(coastal_visibility_anchor,coastal_visibility_replacement,1)

    coastal_lifecycle_marker = """ function ensureActiveCoastalIslandSystems(index){
  if(!Number.isInteger(index)||index<0||index>=land.length)return;
  if(!coastalSeabedMeshes[index])buildCoastalSeabed(land[index],index);
  if(!livingBeachLayers[index])buildLivingBeachLayer(land[index],index);
 }
 function disposeActiveCoastalIslandSystems(index){
  if(!Number.isInteger(index)||index<0)return;
  const previousIndex=index;
  GroundDynamics.cancelBeachWorkForIsland(previousIndex);
  const layer=livingBeachLayers[index];
  if(layer){
   try{layer.mesh.dispose(false,false);}catch(_){}
   try{layer.material.dispose(false,false);}catch(_){}
   try{layer.coastalStateTexture.dispose();}catch(_){}
   livingBeachLayers[index]=null;
  }
  const seabed=coastalSeabedMeshes[index];
  if(seabed){
   try{seabed.dispose(false,false);}catch(_){}
   coastalSeabedMeshes[index]=null;
  }
 }"""
    coastal_lifecycle_replacement = """ function ensureActiveCoastalIslandSystems(index){
  if(!Number.isInteger(index)||index<0||index>=land.length)return;
  if(!coastalSeabedMeshes[index])buildCoastalSeabed(land[index],index);
  if(!livingBeachLayers[index])buildLivingBeachLayer(land[index],index);
  setCoastalIslandSystemsVisible(index,true);
 }
 function disposeActiveCoastalIslandSystems(index){
  if(!Number.isInteger(index)||index<0)return;
  const previousIndex=index;
  GroundDynamics.cancelBeachWorkForIsland(previousIndex);
  // Keep the prepared GPU buffers and materials resident. A later visit changes only
  // visibility; no geometry, texture or shader allocation is allowed during travel.
  setCoastalIslandSystemsVisible(index,false);
 }"""
    if html.count(coastal_lifecycle_marker) != 1:
        raise SystemExit("No se encontró el ciclo de vida único de los sistemas costeros.")
    html = html.replace(coastal_lifecycle_marker,coastal_lifecycle_replacement,1)

    tidal_sync_marker = """ let activeTidalFoamIslandIndex=-2;
 function syncActiveTidalFoamIsland(){
  const focus=getActorWorldFocusPosition();
  if(!focus||!Number.isFinite(focus.x)||!Number.isFinite(focus.z))return Promise.resolve(false);
  const nextIndex=activeBeachIslandIndex;
  const hasCompletedMesh=tidalFoamMeshes.some(item=>item&&item.index===nextIndex);
  if(nextIndex===activeTidalFoamIslandIndex&&(hasCompletedMesh||nextIndex<0||tidalFoamBuildPromise))return tidalFoamBuildPromise||Promise.resolve(true);
  while(tidalFoamMeshes.length){
   const previous=tidalFoamMeshes.pop();
   for(const mesh of [previous.mesh,previous.waveBodyMesh,previous.washMesh]){
    try{mesh?.material?.dispose(false,false);}catch(_){}
    try{mesh?.dispose(false,false);}catch(_){}
   }
  }
  activeTidalFoamIslandIndex=nextIndex;
  const generation=++tidalFoamBuildGeneration;
  if(nextIndex<0){tidalFoamBuildPromise=null;return Promise.resolve(true);}
  const pending=buildTidalFoam(land[nextIndex],nextIndex,generation);
  tidalFoamBuildPromise=pending.finally(()=>{if(generation===tidalFoamBuildGeneration)tidalFoamBuildPromise=null;});
  // animateWater may request the same promise without awaiting it; attach a handler while
  // preserving rejection for the explicit startup barrier and diagnostic caller.
  tidalFoamBuildPromise.catch(()=>{});
  return tidalFoamBuildPromise;
 }"""
    tidal_sync_replacement = """ let activeTidalFoamIslandIndex=-2;
 function syncActiveTidalFoamIsland(){
  const focus=getActorWorldFocusPosition();
  if(!focus||!Number.isFinite(focus.x)||!Number.isFinite(focus.z))return Promise.resolve(false);
  const nextIndex=activeBeachIslandIndex;
  if(nextIndex!==activeTidalFoamIslandIndex){
   if(activeTidalFoamIslandIndex>=0)setCoastalIslandSystemsVisible(activeTidalFoamIslandIndex,false);
   activeTidalFoamIslandIndex=nextIndex;
   ++tidalFoamBuildGeneration;
   tidalFoamBuildPromise=null;
  }else if(tidalFoamBuildPromise)return tidalFoamBuildPromise;
  if(nextIndex<0)return Promise.resolve(true);
  ensureActiveCoastalIslandSystems(nextIndex);
  const activeFoam=tidalFoamMeshes.find(item=>item&&item.index===nextIndex);
  setCoastalIslandSystemsVisible(nextIndex,true);
  if(activeFoam)return Promise.resolve(true);
  const generation=++tidalFoamBuildGeneration;
  const pending=buildTidalFoam(land[nextIndex],nextIndex,generation);
  tidalFoamBuildPromise=pending.finally(()=>{if(generation===tidalFoamBuildGeneration)tidalFoamBuildPromise=null;});
  // The animation loop may request the same build without awaiting it.
  tidalFoamBuildPromise.catch(()=>{});
  return tidalFoamBuildPromise;
 }
 async function prepareActiveCoastalIslandSystemsBeforeEntry(){
  const started=performance.now(),index=activeBeachIslandIndex;
  if(!Number.isInteger(index)||index<0||index>=land.length)throw new Error('No se pudo identificar la isla inicial para preparar su costa.');
  ensureActiveCoastalIslandSystems(index);
  await syncActiveTidalFoamIsland();
  const foam=tidalFoamMeshes.find(item=>item.index===index);
  const ready=!!coastalSeabedMeshes[index]&&!!livingBeachLayers[index]&&!!foam;
  if(!ready)throw new Error('Costa incompleta en la isla inicial '+(index+1)+': fondo, playa o espuma sin preparar.');
  setCoastalIslandSystemsVisible(index,true);
  const result={ready,activeIslandIndex:index,preparedIslandCount:1,seabedReady:!!coastalSeabedMeshes[index],beachReady:!!livingBeachLayers[index],foamReady:!!foam,totalWorldIslands:land.length,mode:'active-island-only'};
  window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__=result;
  recordStartupTask('Costa de la isla inicial',started,performance.now(),result.ready?'ready':'failed',result);
  if(!ready)throw new Error('No se pudo completar la costa de la isla inicial: '+JSON.stringify(result));
  return result;
 }"""
    if html.count(tidal_sync_marker) != 1:
        raise SystemExit("No se encontró la función única de cambio de espuma costera.")
    html = html.replace(tidal_sync_marker,tidal_sync_replacement,1)

    foam_reset_marker = "if(foamDue){tidalFoamWorkElapsed=tidalFoamAccumulator;tidalFoamAccumulator=0;tidalFoamWorkPending=true;for(const foam of tidalFoamMeshes)foam._norseUpdateColumn=0;}"
    foam_reset_replacement = "if(foamDue){tidalFoamWorkElapsed=tidalFoamAccumulator;tidalFoamAccumulator=0;tidalFoamWorkPending=true;const activeFoam=tidalFoamMeshes.find(foam=>foam.index===activeTidalFoamIslandIndex);if(activeFoam)activeFoam._norseUpdateColumn=0;}"
    if html.count(foam_reset_marker) != 1:
        raise SystemExit("No se encontró el reinicio único del cursor de espuma.")
    html=html.replace(foam_reset_marker,foam_reset_replacement,1)

    foam_update_marker = """for(const foam of tidalFoamMeshes){
   const {island,segments,rows,cols,radialOffsets,positions,colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh"""
    foam_update_replacement = """for(const foam of tidalFoamMeshes){
   if(foam.index!==activeTidalFoamIslandIndex)continue;
   const {island,segments,rows,cols,radialOffsets,positions,colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh"""
    if html.count(foam_update_marker) != 1:
        raise SystemExit("No se encontró el bucle único de actualización de espuma.")
    html=html.replace(foam_update_marker,foam_update_replacement,1)

    # Wildlife source models are downloaded one at a time, then instantiated one at a time.
    wildlife_download_marker = "  await Promise.all(kinds.map(async kind=>{try{wildlifeBlobs.set(kind,await downloadWildlifeBlob(kind));}catch(err){console.warn('Modelo animal no disponible ('+kind+'):',err);}}));"
    wildlife_download_replacement = """  for(let kindIndex=0;kindIndex<kinds.length;kindIndex++){
   const kind=kinds[kindIndex];
   try{wildlifeBlobs.set(kind,await downloadWildlifeBlob(kind));}
   catch(err){console.warn('Modelo animal no disponible ('+kind+'):',err);}
   if(kindIndex+1<kinds.length)await yieldSpatialWorkFrame();
  }"""
    if html.count(wildlife_download_marker) != 1:
        raise SystemExit("No se encontró la descarga paralela única de GLB de fauna.")
    html=html.replace(wildlife_download_marker,wildlife_download_replacement,1)

    # Work is spread over more frames; no mesh rows, columns or material detail are removed.
    coast_budget_marker = "BEACH_WORK_BUDGET_MS=isTouchDevice?1.5:2.0"
    coast_budget_replacement = "BEACH_WORK_BUDGET_MS=isTouchDevice?0.75:1.4"
    if html.count(coast_budget_marker) != 1:
        raise SystemExit("No se encontró exactamente un presupuesto de trabajo costero.")
    html = html.replace(coast_budget_marker, coast_budget_replacement, 1)

    # Civilian smiths must not spawn a rigid hammer on a hand/forearm bone.
    # It intersected the hand during idle/walk clips and read as an unexplained brown prop.
    smith_hammer_marker = """  }else if(job===1){
   const hammerParent=rig.hand||rig.forearm||modelRoot,hammer=new B.TransformNode('SmithHammer_'+index,scene);hammer.parent=hammerParent;
   hammer.position=hammerParent===modelRoot?v(.34*inv,.98*inv,.14*inv):v(0,-.12*inv,.08*inv);
   capsule('SmithHammerHandle_'+index,hammer,[0,-.10*inv,0],.50*inv,.025*inv,M.woodLight);
   box('SmithHammerHead_'+index,hammer,[0,.13*inv,0],[.22*inv,.13*inv,.16*inv],M.darkMetal);
  }else if(job===2){"""
    smith_hammer_replacement = """  }else if(job===1){
   // Keep the smith's hands clear; work tools are represented at the anvil, not rigidly bound to a skinned hand.
  }else if(job===2){"""
    if html.count(smith_hammer_marker) != 1:
        raise SystemExit("No se encontró la única herramienta rígida de mano del herrero.")
    html = html.replace(smith_hammer_marker, smith_hammer_replacement, 1)

    # Replace the handmade triangle forest with three complete, local CC0 GLB tree models.
    tree_rebuild_start = "  function createTree(x,z,scale=1){"
    tree_rebuild_end = " function isSafeShrubGroundPoint(is,x,z){"
    if html.count(tree_rebuild_start) != 1 or html.count(tree_rebuild_end) != 1:
        raise SystemExit("No se encontró un único generador de árboles para sustituir.")
    tree_start = html.index(tree_rebuild_start)
    tree_end = html.index(tree_rebuild_end, tree_start)
    tree_rebuild_code = """ const forestTreeAssetSpecs=[
  {kind:'pine',label:'Pino silvestre',url:'./assets/models/forest/mature-scots-pine-tree.glb',targetHeight:6.2,requiresTexture:true},
  {kind:'spruce',label:'Pícea de Noruega',url:'./assets/models/forest/mature-norway-spruce-tree.glb',targetHeight:5.8,requiresTexture:true},
  {kind:'oak',label:'Roble PBR 2K',url:'./assets/models/forest/oak-textured.glb',targetHeight:5.6,requiresTexture:true}
 ];
 const forestTreeTemplates=new Map();
 const forestInstancingStats={templates:0,treeInstances:0,instanceMeshes:0,sourceMeshes:0,templateMeshes:0,templateBuildMs:0,perTreeGlbClones:0,sharedGeometry:true,sourceVisibilityStrategy:'offscreen-template-roots'};
 window.__ELSN_FOREST_INSTANCING_STATS__=()=>({...forestInstancingStats});
  const forestTreeSpacingStats={placed:0,relocated:0,skipped:0,minGapMeters:6.5};
  function findForestTreePlacement(x,z,canopyRadius){
   const islandIndex=landIslandIndex(x,z),island=land[islandIndex];
   if(!island)return null;
   const acceptable=(cx,cz)=>{
    if(landIslandIndex(cx,cz)!==islandIndex||!isSafeIslandGroundPoint(island,cx,cz,4.4,.70,.52))return false;
    for(const other of trees){
     if(!other||other.alive===false)continue;
     const dx=cx-other.x,dz=cz-other.z;
     const otherRadius=Math.max(3.0,Number(other.canopyRadius)||3.0);
     const required=Math.max(forestTreeSpacingStats.minGapMeters,(canopyRadius+otherRadius)*1.12);
     if(dx*dx+dz*dz<required*required)return false;
    }
    // Trees are planted incrementally beside rocks; reject a new tree if an earlier
    // resource deposit already occupies its trunk footprint.
    for(const rock of rocks){
     if(!rock||rock.alive===false)continue;
     const dx=cx-rock.x,dz=cz-rock.z;
     const required=(Number(rock.radius)||.7)+.9+.45;
     if(dx*dx+dz*dz<required*required)return false;
    }
    return true;
   };
   if(acceptable(x,z))return {x,z};
   const phase=Math.atan2(z-island.z,x-island.x);
   for(let ring=1;ring<=16;ring++){
    const distance=ring*.8,steps=ring<4?16:24;
    for(let step=0;step<steps;step++){
     const angle=phase+step*Math.PI*2/steps+(ring%2)*.09;
     const candidateX=x+Math.cos(angle)*distance,candidateZ=z+Math.sin(angle)*distance;
     if(acceptable(candidateX,candidateZ))return {x:candidateX,z:candidateZ};
    }
   }
   return null;
  }
  window.__ELSN_FOREST_TREE_SPACING__=()=>{const live=trees.filter(tree=>tree&&tree.alive);let overlapPairs=0,rockOverlapPairs=0,minCenterDistance=Infinity,minRockTreeClearance=Infinity;for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){const a=live[i],c=live[j],distance=Math.hypot(a.x-c.x,a.z-c.z);minCenterDistance=Math.min(minCenterDistance,distance);const required=Math.max(forestTreeSpacingStats.minGapMeters,(Math.max(3,Number(a.canopyRadius)||3)+Math.max(3,Number(c.canopyRadius)||3))*1.12);if(distance<required-.05)overlapPairs++;}for(const tree of live)for(const rock of rocks){if(!rock||rock.alive===false)continue;const clearance=Math.hypot(tree.x-rock.x,tree.z-rock.z)-(Number(tree.radius)||.9)-(Number(rock.radius)||.7)-.45;minRockTreeClearance=Math.min(minRockTreeClearance,clearance);if(clearance<-.05)rockOverlapPairs++;}return {...forestTreeSpacingStats,treeCount:live.length,overlapPairs,rockOverlapPairs,minCenterDistanceMeters:Number.isFinite(minCenterDistance)?Number(minCenterDistance.toFixed(2)):null,minRockTreeClearanceMeters:Number.isFinite(minRockTreeClearance)?Number(minRockTreeClearance.toFixed(3)):null};};
 async function loadForestTreeTemplates(){
  const started=performance.now();
  const loaded=await Promise.all(forestTreeAssetSpecs.map(async spec=>{
   const modelStarted=performance.now(),controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),60000);let blob;
   try{
    const response=await fetch(spec.url,{mode:'same-origin',cache:'force-cache',credentials:'same-origin',signal:controller.signal});
    if(!response.ok)throw new Error('HTTP '+response.status+' · '+spec.label);
    blob=await response.blob();
   }catch(error){
    if(error&&error.name==='AbortError')throw new Error('La descarga del árbol '+spec.label+' superó 60 segundos.');
    throw error;
   }finally{clearTimeout(timer);}
   if(!blob||blob.size<(spec.kind==='oak'?1000000:500000))throw new Error('Modelo forestal incompleto: '+spec.label+' ('+(blob?blob.size:0)+' bytes)');
   const objectUrl=URL.createObjectURL(blob);let container;
   try{
    container=await timedGlbStage('Árbol 3D · '+spec.label,'importación Babylon',()=>B.SceneLoader.LoadAssetContainerAsync('',objectUrl,scene,null,'.glb'),blob.size);
   }finally{URL.revokeObjectURL(objectUrl);}
   const sourceMeshes=container&&(container.meshes||[]).filter(mesh=>mesh&&mesh.getTotalVertices&&mesh.getTotalVertices()>0)||[];
   const textureCount=container&&(container.textures||[]).filter(Boolean).length||0;
   const materialCount=container&&(container.materials||[]).filter(Boolean).length||0;
   if(!container||typeof container.addAllToScene!=='function'||!sourceMeshes.length||!materialCount){
    throw new Error('El GLB forestal no contiene mallas y materiales instanciables: '+spec.label);
   }
   if(spec.requiresTexture&&textureCount<1)throw new Error('El modelo forestal '+spec.label+' llegó sin mapas de textura.');
   // Build one immutable, material-merged source per species. Every placed tree
   // becomes an InstancedMesh sharing the same vertex/index buffers and PBR materials.
   // The old path cloned the complete GLB and re-merged all geometry for every tree.
   container.addAllToScene();
   const templateRoot=new B.TransformNode('NorseForestTemplate_'+spec.kind,scene);
   const importedRoots=container.rootNodes||[];
   if(!importedRoots.length)throw new Error('El GLB forestal no produjo raíces: '+spec.label);
   importedRoots.forEach(node=>{node.parent=templateRoot;node.setEnabled(true);});
   const templateSourceMeshes=getRootMeshes(importedRoots);
   const bounds=boundsForMeshes(templateSourceMeshes),sourceHeight=Math.max(.001,bounds.height);
   mergeStaticDecorByMaterial(templateRoot,'NorseForestTemplate_'+spec.kind);
   const templateMeshes=templateRoot.getChildMeshes(false).filter(mesh=>mesh&&mesh.getTotalVertices&&mesh.getTotalVertices()>0);
   if(!templateMeshes.length||templateMeshes.length>Math.max(4,templateSourceMeshes.length)){
    throw new Error('La plantilla forestal no pudo compactarse por material: '+spec.label);
   }
   // InstancedMesh.visibility is source-owned in Babylon; instance writes are ignored.
   // Keep shared source visibility at 1 and park only the template root outside world bounds.
   // Each instance is detached to its own visualRoot, so its local transform and geometry stay unchanged.
   templateMeshes.forEach(mesh=>{mesh.isVisible=true;mesh.visibility=1;mesh.isPickable=false;mesh.receiveShadows=false;mesh.alwaysSelectAsActiveMesh=false;mesh.__elsnForestTemplateSource=true;});
   templateRoot.position.y=-100000;templateRoot.computeWorldMatrix(true);templateMeshes.forEach(mesh=>mesh.computeWorldMatrix(true));
   recordStartupTask('Modelo forestal · '+spec.label,modelStarted,performance.now(),'ready',{bytes:blob.size,materials:materialCount,textures:textureCount,sourceMeshes:templateSourceMeshes.length,templateMeshes:templateMeshes.length,source:'Innerscene CC0 shared-instancing'});
   return {spec,container,templateRoot,templateMeshes,bounds,sourceHeight,sourceMeshCount:templateSourceMeshes.length,textureCount,materialCount};
  }));
  loaded.forEach(item=>{
   forestTreeTemplates.set(item.spec.kind,item);
   forestInstancingStats.templates++;
   forestInstancingStats.sourceMeshes+=Number(item.sourceMeshCount)||0;
   forestInstancingStats.templateMeshes+=item.templateMeshes.length;
  });
  forestInstancingStats.templateBuildMs=Number((performance.now()-started).toFixed(2));
  window.__ELSN_FOREST_TREES__={ready:forestTreeTemplates.size===3,species:Array.from(forestTreeTemplates.keys()),loaded:forestTreeTemplates.size,assets:loaded.map(item=>({kind:item.spec.kind,materials:item.materialCount,textures:item.textureCount}))};
  recordStartupTask('Modelos completos del bosque',started,performance.now(),'ready',{species:Array.from(forestTreeTemplates.keys()),loaded:forestTreeTemplates.size,source:'Innerscene CC0'});
  if(forestTreeTemplates.size!==3)throw new Error('No se cargaron los tres modelos forestales obligatorios.');
 }
 function createTree(x,z,scale=1){
  const roll=Math.random(),kind=roll<.39?'pine':roll<.72?'spruce':'oak';
  const spec=forestTreeTemplates.get(kind);
  if(!spec)throw new Error('Modelo forestal obligatorio ausente: '+kind);
  const root=new B.TransformNode('NorseForestTree_'+kind,scene);
  const canopy=new B.TransformNode('TreeCanopyWindPivot_'+kind,scene);canopy.parent=root;
  const visualRoot=new B.TransformNode('TreeGLBVisual_'+kind,scene);visualRoot.parent=canopy;
  const serial=(window.__ELSN_FOREST_INSTANCE_ID=(window.__ELSN_FOREST_INSTANCE_ID||0)+1);
  const bounds=spec.bounds,sourceHeight=spec.sourceHeight;
  if(!Array.isArray(spec.templateMeshes)||!spec.templateMeshes.length)throw new Error('La plantilla forestal compartida no tiene geometría: '+spec.spec.label);
  const placedScale=(spec.spec.targetHeight/sourceHeight)*scale,pivotY=sourceHeight*.58;
  const meshes=spec.templateMeshes.map((sourceMesh,index)=>{
   if(!sourceMesh||sourceMesh.isDisposed?.()||typeof sourceMesh.createInstance!=='function')throw new Error('No se pudo crear la instancia forestal '+spec.spec.label+' #'+index);
   const instance=sourceMesh.createInstance('NorseForestTree_'+kind+'_'+serial+'_'+index);
   instance.parent=visualRoot;instance.setEnabled(true);instance.isVisible=true;
   instance.isPickable=false;instance.receiveShadows=true;instance.alwaysSelectAsActiveMesh=false;
   return instance;
  });
  if(!meshes.length)throw new Error('El modelo forestal no produjo instancias renderizables: '+spec.spec.label);

  visualRoot.position.set(-(bounds.min.x+bounds.max.x)*.5,-bounds.min.y-pivotY,-(bounds.min.z+bounds.max.z)*.5);
  canopy.position.y=pivotY;
  root.scaling.setAll(placedScale);
  const baseYaw=rand(0,Math.PI*2);root.rotation.y=baseYaw;
  meshes.forEach(mesh=>{mesh.isPickable=false;mesh.receiveShadows=true;mesh.alwaysSelectAsActiveMesh=false;});
  const horizontalSpan=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)*placedScale;
  const conifer=kind==='pine'||kind==='spruce';
  const canopyRadius=Math.max(conifer?3.6:3.0,Math.min(conifer?5.2:4.6,horizontalSpan*(conifer?0.70:0.62)));
  const placement=findForestTreePlacement(x,z,canopyRadius);
  if(!placement){forestTreeSpacingStats.skipped++;root.dispose(false,false);return null;}
  if(Math.hypot(placement.x-x,placement.z-z)>.10)forestTreeSpacingStats.relocated++;
  forestTreeSpacingStats.placed++;x=placement.x;z=placement.z;
  forestInstancingStats.treeInstances++;
  forestInstancingStats.instanceMeshes+=meshes.length;
  root.position=v(x,renderedTerrainSurfaceAt(x,z),z);root.computeWorldMatrix(true);
  return {root,canopy,x,z,radius:Math.max(.62,Math.min(1.45,horizontalSpan*.24)),canopyRadius,hp:3,alive:true,hitFlash:0,falling:null,fallX:0,fallZ:0,species:kind,baseYaw,baseYOffset:0,windPhase:rand(0,Math.PI*2),modelLabel:spec.spec.label,modelMeshCount:meshes.length,height:spec.spec.targetHeight*scale};
 }
"""
    html = html[:tree_start] + tree_rebuild_code + html[tree_end:]
    forest_planting_marker = " land.forEach((is,idx)=>{"
    if html.count(forest_planting_marker) != 1:
        raise SystemExit("No se encontró el único bloque de plantación de árboles del archipiélago.")
    html = html.replace(forest_planting_marker, " await loadForestTreeTemplates();\n const forestPlantingStartedAt=performance.now(),plantedForestIslands=new Set();\n async function plantForestForIsland(idx,isInitial=false){\n  if(!Number.isInteger(idx)||idx<0||idx>=land.length||plantedForestIslands.has(idx))return false;\n  const is=land[idx],forestPlantSliceStartedAt={value:performance.now()},forestIslandStartedAt=performance.now(),treesBefore=trees.length,rocksBefore=rocks.length;", 1)
    tree_push_marker = "trees.push(createTree(x,z,rand(.78,1.12)));"
    tree_push_replacement = "const plantedTree=createTree(x,z,rand(.78,1.12));if(plantedTree)trees.push(plantedTree);if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}"
    if html.count(tree_push_marker) != 1:
        raise SystemExit("No se encontró el único punto de inserción de árboles del archipiélago.")
    html = html.replace(tree_push_marker,tree_push_replacement,1)

    forest_loop_end_marker = "   rocks.push(createRock(x,z));\n  }\n });\n // A recognisable longship"
    forest_loop_end_replacement = "   const placedRock=createRock(x,z);if(placedRock)rocks.push(placedRock);\n   if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}\n  }\n  if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}\n  plantedForestIslands.add(idx);\n  recordStartupTask(isInitial?'Plantación inicial de bosque':'Streaming de bosque isla '+idx,forestIslandStartedAt,performance.now(),'ready',{islandIndex:idx,treeCount:trees.length-treesBefore,rockCount:rocks.length-rocksBefore});\n  return true;\n }\n const initialForestIslandIndex=initialTerrainIslandIndex;\n await plantForestForIsland(initialForestIslandIndex,true);\n recordStartupTask('Plantación inicial de bosque',forestPlantingStartedAt,performance.now(),'ready',{...forestTreeSpacingStats,treeCount:trees.length,rockPlacement:mineableRockPlacementStats,preparedIslands:[...plantedForestIslands]});\n // A recognisable longship"
    if html.count(forest_loop_end_marker) != 1:
        raise SystemExit("No se encontró el cierre único de la generación forestal.")
    html = html.replace(forest_loop_end_marker,forest_loop_end_replacement,1)

    tree_reset_marker = "tree.root.setEnabled(true);tree.root.position=v(tree.x,terrainSurfaceAt(tree.x,tree.z),tree.z);tree.root.rotation.set(0,tree.baseYaw||0,0);"
    tree_reset_replacement = "tree.root.setEnabled(true);tree.root.position=v(tree.x,renderedTerrainSurfaceAt(tree.x,tree.z)+(tree.baseYOffset||0),tree.z);tree.root.rotation.set(0,tree.baseYaw||0,0);"
    if html.count(tree_reset_marker) != 1:
        raise SystemExit("No se encontró la única restauración de posición de los árboles.")
    html = html.replace(tree_reset_marker,tree_reset_replacement,1)

    glb_timing_marker = "const glbTimingRecords=[];"
    if html.count(glb_timing_marker) != 1:
        raise SystemExit("No se encontró la declaración única de telemetría GLB.")
    html = html.replace(glb_timing_marker,"// GLB timing records initialized at startGame before required forest imports.",1)

    # Paint every startup milestone synchronously before expensive scene work.
    # Previously setLoadingProgress() only queued requestAnimationFrame(); a long
    # synchronous Babylon/world-construction task could therefore leave the visible
    # indicator at 0% even after bootEngine() had advanced to 2%, 38% or 40%.
    progress_marker = """function setLoadingProgress(value,label){
 trackStartupPerfStage(value,label);
 targetLoadProgress=Math.max(targetLoadProgress,Math.min(100,Math.max(0,Number(value)||0)));
 if(label&&loadText)loadText.textContent=label;
 if(!loadProgressAnimation)loadProgressAnimation=requestAnimationFrame(paintLoadingProgress);
}"""
    progress_replacement = """const startupProgressSteps=[
 {title:'MOTOR 3D',detail:'Despertando la maquinaria del mundo…'},
 {title:'EL MUNDO',detail:'Dando forma a las islas y a la costa…'},
 {title:'PERSONAJES',detail:'Reuniendo guardianes y guerreros…'},
 {title:'FAUNA',detail:'Despertando la vida de las islas…'},
 {title:'GRÁFICOS',detail:'Encendiendo luz, agua y atmósfera…'},
 {title:'LA PARTIDA',detail:'Todo está preparado para zarpar…'}
];
let startupProgressActiveIndex=-1,startupProgressStageStartedAt=performance.now();
function ensureStartupProgressPanel(){
 let panel=document.getElementById('elsnStartupProgressPanel');
 if(panel)return panel;
 const style=document.createElement('style');
 style.id='elsn-startup-progress-style';
 style.textContent=[
  '#elsnStartupProgressPanel{position:fixed;inset:0;z-index:2147482000;pointer-events:none;color:#f4ead8;font-family:Georgia,serif}',
  '#elsnStartupProgressPanel *{box-sizing:border-box}',
  '#elsnStartupProgressPanel::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 17% 39%,rgba(179,137,79,.13),transparent 43%),radial-gradient(ellipse at 82% 18%,rgba(73,124,119,.23),transparent 42%),linear-gradient(180deg,rgba(2,10,13,.02) 0%,rgba(2,10,13,.03) 64%,rgba(2,9,11,.57) 82%,rgba(2,8,10,.94) 100%);pointer-events:none}',
  '#elsnStartupProgressPanel::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(210,173,111,.5),transparent)}',
  '#elsnStartupProgressPanel .elsn-sp-content{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(780px,100%);padding:18px clamp(22px,6vw,68px) calc(20px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(3,11,13,0) 0%,rgba(3,11,13,.46) 22%,rgba(3,11,13,.88) 100%);border-top:1px solid rgba(205,166,102,.24)}',
  '#elsnStartupProgressPanel .elsn-sp-brand{display:flex;align-items:center;gap:9px;margin-bottom:11px;color:rgba(229,203,159,.78);font:700 9px/1.2 system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase}',
  '#elsnStartupProgressPanel .elsn-sp-mark{display:inline-grid;place-items:center;width:20px;height:20px;border:1px solid rgba(220,181,116,.54);border-radius:50%;color:#e3c18b;font:16px/1 Georgia,serif}',
  '#elsnStartupProgressPanel .elsn-sp-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:10px}',
  '#elsnStartupProgressPanel .elsn-sp-stage{display:block;color:#f1dfc0;font:700 clamp(20px,4vw,29px)/1.05 Georgia,serif;letter-spacing:.075em;text-transform:uppercase;text-shadow:0 2px 18px rgba(0,0,0,.5)}',
  '#elsnStartupProgressPanel .elsn-sp-percent{flex:none;color:#f0d5a7;font:600 20px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums}',
  '#elsnStartupProgressPanel .elsn-sp-track{height:3px;width:100%;overflow:hidden;background:rgba(255,255,255,.15);box-shadow:0 1px 8px rgba(0,0,0,.35)}',
  '#elsnStartupProgressPanel .elsn-sp-fill{display:block;width:0;height:100%;background:linear-gradient(90deg,#9c7543,#f1d6a1);box-shadow:0 0 14px rgba(221,179,111,.55);transition:width .32s ease-out}',
  '#elsnStartupProgressPanel .elsn-sp-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;color:rgba(244,234,216,.86);font:500 11px/1.35 system-ui,sans-serif}',
  '#elsnStartupProgressPanel .elsn-sp-action{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:.015em}',
  '#elsnStartupProgressPanel .elsn-sp-elapsed{flex:none;color:rgba(225,194,143,.78);font-variant-numeric:tabular-nums;letter-spacing:.08em}',
  '#elsnStartupProgressPanel .elsn-sp-segments{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;margin-top:12px}',
  '#elsnStartupProgressPanel .elsn-sp-segment{height:2px;background:rgba(255,255,255,.15);transition:background .25s ease,box-shadow .25s ease}',
  '#elsnStartupProgressPanel .elsn-sp-segment.is-done{background:rgba(207,171,111,.66)}',
  '#elsnStartupProgressPanel .elsn-sp-segment.is-active{background:#efd09b;box-shadow:0 0 9px rgba(239,208,155,.45)}',
  '#loading .loadBottom{display:none!important}',
  'body.game-running #elsnStartupProgressPanel{display:none!important;visibility:hidden!important;opacity:0!important}',
  '@media(max-width:480px){#elsnStartupProgressPanel .elsn-sp-content{padding:14px 22px calc(15px + env(safe-area-inset-bottom,0px))}#elsnStartupProgressPanel .elsn-sp-brand{margin-bottom:8px;font-size:8px;letter-spacing:.19em}#elsnStartupProgressPanel .elsn-sp-heading{margin-bottom:8px}#elsnStartupProgressPanel .elsn-sp-stage{font-size:23px}#elsnStartupProgressPanel .elsn-sp-percent{font-size:18px}#elsnStartupProgressPanel .elsn-sp-footer{margin-top:8px;font-size:10px}#elsnStartupProgressPanel .elsn-sp-segments{margin-top:10px;gap:4px}}',
  '@media(prefers-reduced-motion:reduce){#elsnStartupProgressPanel .elsn-sp-fill,#elsnStartupProgressPanel .elsn-sp-segment{transition:none}}'
 ].join('');
 document.head.appendChild(style);
 panel=document.createElement('section');
 panel.id='elsnStartupProgressPanel';
 panel.setAttribute('role','status');
 panel.setAttribute('aria-live','polite');
 panel.innerHTML='<div class="elsn-sp-content"><div class="elsn-sp-brand"><span class="elsn-sp-mark" aria-hidden="true">ᚠ</span><span>EL SIN NOMBRE · SAGA DEL NORTE</span></div><div class="elsn-sp-heading"><strong class="elsn-sp-stage" id="elsnStartupProgressStage">MOTOR 3D</strong><span class="elsn-sp-percent" id="elsnStartupProgressPercent">0%</span></div><div class="elsn-sp-track" id="elsnStartupProgressTrack" role="progressbar" aria-label="Preparación de la partida" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="elsn-sp-fill" id="elsnStartupProgressFill"></span></div><div class="elsn-sp-footer"><span class="elsn-sp-action" id="elsnStartupProgressAction">Despertando la maquinaria del mundo…</span><span class="elsn-sp-elapsed" id="elsnStartupProgressElapsed">00 s</span></div><div class="elsn-sp-segments" aria-hidden="true">'+startupProgressSteps.map((step,index)=>'<span class="elsn-sp-segment" data-step="'+index+'"></span>').join('')+'</div></div>';
 document.body.appendChild(panel);
 if(!window.__ELSN_STARTUP_PROGRESS_TIMER__)window.__ELSN_STARTUP_PROGRESS_TIMER__=window.setInterval(()=>{
  const loading=document.getElementById('loading');
  if(!loading||getComputedStyle(loading).display==='none'||document.body.classList.contains('game-running')){
   panel.remove();
   window.clearInterval(window.__ELSN_STARTUP_PROGRESS_TIMER__);
   window.__ELSN_STARTUP_PROGRESS_TIMER__=null;
   return;
  }
  const elapsed=document.getElementById('elsnStartupProgressElapsed');
  if(elapsed&&startupProgressActiveIndex>=0)elapsed.textContent=String(Math.max(0,Math.floor((performance.now()-startupProgressStageStartedAt)/1000))).padStart(2,'0')+' s';
 },1000);
 return panel;
}
function renderStartupProgress(value,label){
 const panel=ensureStartupProgressPanel();
 if(!panel)return;
 const progress=Math.max(0,Math.min(100,Number(value)||0));
 const index=progress>=100?5:progress>=93?4:progress>=87?3:progress>=82?2:progress>=40?1:0;
 if(index!==startupProgressActiveIndex){startupProgressActiveIndex=index;startupProgressStageStartedAt=performance.now();}
 const step=startupProgressSteps[index];
 const heading=panel.querySelector('#elsnStartupProgressStage');
 const percent=panel.querySelector('#elsnStartupProgressPercent');
 const fill=panel.querySelector('#elsnStartupProgressFill');
 const track=panel.querySelector('#elsnStartupProgressTrack');
 const action=panel.querySelector('#elsnStartupProgressAction');
 const elapsed=panel.querySelector('#elsnStartupProgressElapsed');
 if(heading)heading.textContent=step.title;
 if(percent)percent.textContent=Math.floor(progress)+'%';
 if(fill)fill.style.width=progress.toFixed(2)+'%';
 if(track)track.setAttribute('aria-valuenow',String(Math.round(progress)));
 if(action)action.textContent=label||step.detail;
 if(elapsed)elapsed.textContent=String(Math.max(0,Math.floor((performance.now()-startupProgressStageStartedAt)/1000))).padStart(2,'0')+' s';
 panel.querySelectorAll('[data-step]').forEach(node=>{
  const current=Number(node.getAttribute('data-step'));
  node.classList.toggle('is-done',current<index);
  node.classList.toggle('is-active',current===index);
 });
}
function setLoadingProgress(value,label){
 trackStartupPerfStage(value,label);
 targetLoadProgress=Math.max(targetLoadProgress,Math.min(100,Math.max(0,Number(value)||0)));
 currentLoadProgress=targetLoadProgress;
 if(loadProgressAnimation)cancelAnimationFrame(loadProgressAnimation);
 loadProgressAnimation=0;lastLoadProgressFrame=0;
 if(label&&loadText)loadText.textContent=label;
 if(loadProgressBar)loadProgressBar.style.width=currentLoadProgress.toFixed(2)+'%';
 if(loadProgressLabel)loadProgressLabel.textContent=Math.floor(currentLoadProgress)+'%';
 if(loadProgressTrack)loadProgressTrack.setAttribute('aria-valuenow',String(Math.round(currentLoadProgress)));
 renderStartupProgress(currentLoadProgress,label);
}"""

    # Late optional loaders must never recreate or update the startup HUD during gameplay.
    progress_replacement = progress_replacement.replace(
        "function setLoadingProgress(value,label){\n trackStartupPerfStage(value,label);",
        "function setLoadingProgress(value,label){\n if(document.body.classList.contains('game-running')){\n  trackStartupPerfStage(value,label);\n  const panel=document.getElementById('elsnStartupProgressPanel');if(panel)panel.remove();\n  const timer=window.__ELSN_STARTUP_PROGRESS_TIMER__;if(timer){clearInterval(timer);window.__ELSN_STARTUP_PROGRESS_TIMER__=null;}\n  return;\n }\n trackStartupPerfStage(value,label);",
        1,
    )

    # Retire the startup panel synchronously at the gameplay handoff.
    startup_handoff_marker = "gameStarted=true;startupTaskCurrent='inicio de la partida';"
    startup_handoff_replacement = "if(!(Number(startupTimeline.gameStartedAt)>0)){startupTimeline.gameStartedAt=performance.now();startupTimeline.gameStartElapsedMs=Number((startupTimeline.gameStartedAt-startupTimelineBootAt).toFixed(1));}gameStarted=true;fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;const startupProgressPanel=document.getElementById('elsnStartupProgressPanel');if(startupProgressPanel)startupProgressPanel.remove();const startupProgressTimer=window.__ELSN_STARTUP_PROGRESS_TIMER__;if(startupProgressTimer){clearInterval(startupProgressTimer);window.__ELSN_STARTUP_PROGRESS_TIMER__=null;}startupTaskCurrent='inicio de la partida';if(window.__ELSN_OPTIONAL_NPC_MODELS__?.state==='queued-after-entry'&&!(Number(window.__ELSN_OPTIONAL_NPC_MODELS__.enteredAt)>0))window.__ELSN_OPTIONAL_NPC_MODELS__.enteredAt=Number(startupTimeline.gameStartedAt)||performance.now();if(window.__ELSN_OPTIONAL_NPC_MODELS__?.state==='queued-after-entry'&&typeof scheduleOptionalNpcModels==='function')scheduleOptionalNpcModels();"
    if html.count(startup_handoff_marker) != 1:
        raise SystemExit("No se encontró el traspaso único de portada a partida para retirar el HUD.")
    html = html.replace(startup_handoff_marker, startup_handoff_replacement, 1)

    # Keep the intro card covering the canvas until three real gameplay frames
    # have passed. The first frames can then settle the active camera and upload
    # their prepared scene state without exposing a partial/black/flash frame.
    gameplay_transition_marker = "document.body.classList.remove('booting','boot-failed','intro-open');document.body.classList.add('game-running');NorseAudio.unlock();if(introOverlay){introOverlay.classList.remove('open');introOverlay.setAttribute('aria-hidden','true');}"
    gameplay_transition_replacement = """document.body.classList.remove('booting','boot-failed','intro-open');document.body.classList.add('game-running');NorseAudio.unlock();if(introOverlay){introOverlay.classList.remove('open');introOverlay.setAttribute('aria-hidden','true');}"""
    if html.count(gameplay_transition_marker) != 1:
        raise SystemExit("No se encontró la transición única de la pantalla de introducción a la campaña.")
    html = html.replace(gameplay_transition_marker, gameplay_transition_replacement, 1)

    # Keep the source scheduler: fauna loads after entry only when frame pacing is stable and the browser is idle.
    if html.count(progress_marker) != 1:
        raise SystemExit("No se encontró la función única de progreso de carga.")
    html = html.replace(progress_marker, progress_replacement, 1)

    # Yield once before synchronous world construction so the browser can paint
    # the real 40% milestone instead of freezing on the initial 0% frame.
    game_start_marker = """ async function startGame(){
 let player=null;
 setLoadingProgress(40,'Preparando el mundo…');
 try{"""
    game_start_replacement = """ async function startGame(){
 let player=null;
 const yieldStartupFrame=()=>new Promise(resolve=>{let settled=false,rafId=0,timer=0;const finish=()=>{if(settled)return;settled=true;if(timer)clearTimeout(timer);resolve();};timer=setTimeout(()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);finish();},50);try{if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(finish);}catch(_){finish();}});
 const glbTimingRecords=[];
 window.__elSinNombreGlbTimings=glbTimingRecords;
 setLoadingProgress(40,'Preparando el mundo…');
 await yieldStartupFrame();await yieldStartupFrame();
 try{"""
    if html.count(game_start_marker) != 1:
        raise SystemExit("No se encontró el inicio único de startGame para liberar el primer fotograma.")
    html = html.replace(game_start_marker, game_start_replacement, 1)

    # Mobile startup: let the browser stream/compile the bundled Babylon scripts natively.
    # Fetching the complete engine into TextDecoder strings and re-wrapping it in a Blob
    # duplicates several MB and delays script compilation on mid-range Android devices.
    for old_priority, new_priority in (('fetchpriority="low"', 'fetchpriority="high"'),):
        if html.count(old_priority) < 2:
            raise SystemExit("No se encontraron los dos preloads del motor Babylon.")
        html = html.replace(old_priority, new_priority, 2)

    # All fallback engine/GLTF loader mirrors must match the bundled Babylon version.
    # This step must be idempotent: the source may already carry the pinned version.
    legacy_fallback_count = html.count("7.54.3")
    if legacy_fallback_count:
        html = html.replace("7.54.3", BABYLON_VERSION)
    fallback_version_count = html.count(BABYLON_VERSION)
    if fallback_version_count < 4:
        raise SystemExit("No se pudieron sincronizar los mirrors de Babylon y GLTF loader.")

    native_script_marker = "script.async=true;script.src=url;script.referrerPolicy='strict-origin-when-cross-origin';"
    if html.count(native_script_marker) != 1:
        raise SystemExit("No se encontró exactamente el cargador dinámico de scripts críticos.")
    html = html.replace(native_script_marker, "script.async=false;script.fetchPriority='high';script.src=url;script.referrerPolicy='strict-origin-when-cross-origin';", 1)
    default_timeout_marker = "function loadEngine(url,timeoutMs=7000,check=null){"
    if html.count(default_timeout_marker) != 1:
        raise SystemExit("No se encontró exactamente el plazo predeterminado del cargador Babylon.")
    html = html.replace(default_timeout_marker, "function loadEngine(url,timeoutMs=30000,check=null){", 1)

    loader_start = html.find("async function loadSameOriginScriptWithProgress(")
    loader_end = html.find("async function installCachedRuntime(", loader_start)
    if loader_start < 0 or loader_end <= loader_start:
        raise SystemExit("No se encontró el cargador de scripts Babylon para optimizar el arranque móvil.")
    native_loader = r"""async function loadEngineWithCache(url,timeoutMs=30000,check=null,progressStart=0,progressEnd=0,label='Cargando recurso'){
 const started=performance.now(),resolved=new URL(url,document.baseURI),sameOrigin=resolved.origin===location.origin;
 const source=sameOrigin?'same-origin-native-script':'external-script';
 try{if(performance.setResourceTimingBufferSize)performance.setResourceTimingBufferSize(256);}catch(_){}
 // Hand the same-origin URL directly to Chromium. The browser streams, parses and compiles
 // the script itself; do not duplicate the multi-megabyte engine in fetch buffers or a Blob.
 setLoadingProgress(progressStart,label+' · carga nativa del navegador…');
 let result;
 try{result=await loadEngine(resolved.href,timeoutMs,check);}
 catch(error){result={ok:false,reason:error&&error.message?error.message:String(error),url:resolved.href};}
 let entry=null;
 try{
  const entries=performance.getEntriesByName(resolved.href,'resource');
  entry=entries.slice().reverse().find(item=>Number(item.startTime)>=started-1)||null;
 }catch(_){}
 const timingValue=key=>{const value=entry?Number(entry[key]):NaN;return Number.isFinite(value)?Number(value.toFixed(1)):null;};
 const transferSize=timingValue('transferSize'),encodedBodySize=timingValue('encodedBodySize'),decodedBodySize=timingValue('decodedBodySize');
 const cacheStatus=sameOrigin&&entry?(transferSize===0&&decodedBodySize>0?'cached':transferSize>0?'network':'unknown'):'unknown';
 const safeUrl=resolved.origin===location.origin?resolved.pathname:resolved.origin+resolved.pathname;
 const record={capturedAt:new Date().toISOString(),url:safeUrl,label:String(label||'Cargando recurso').slice(0,80),ok:!!(result&&result.ok),source,durationMs:Number((performance.now()-started).toFixed(1)),cacheStatus,transferSize,encodedBodySize,decodedBodySize,reason:result&&result.reason||''};
 const diagnostics=window.__ELSN_RUNTIME_SCRIPT_LOADS||(window.__ELSN_RUNTIME_SCRIPT_LOADS=[]);
 diagnostics.push(record);
 if(diagnostics.length>16)diagnostics.splice(0,diagnostics.length-16);
 window.__ELSN_RUNTIME_SCRIPT_LOADS_SNAPSHOT=()=>{const rows=Array.isArray(window.__ELSN_RUNTIME_SCRIPT_LOADS)?window.__ELSN_RUNTIME_SCRIPT_LOADS:[];return {count:rows.length,failed:rows.filter(row=>!row.ok).length,cached:rows.filter(row=>row.cacheStatus==='cached').length,network:rows.filter(row=>row.cacheStatus==='network').length,unknown:rows.filter(row=>row.cacheStatus==='unknown').length,slowest:rows.slice().sort((a,b)=>(b.durationMs||0)-(a.durationMs||0)).slice(0,5)};};
 if(result&&result.ok)setLoadingProgress(progressEnd,label+(cacheStatus==='cached'?' recuperado de caché.':' listo.'));
 return {...(result||{ok:false,reason:'fallo desconocido',url:resolved.href}),cached:cacheStatus==='cached',source:record.source,durationMs:record.durationMs,cacheStatus,transferSize,encodedBodySize,decodedBodySize};
}
"""
    html = html[:loader_start] + native_loader + html[loader_end:]
    html, mirror_timeout_count = re.subn(
        r"loadEngineWithCache\(url,7000,check,segmentStart,segmentEnd,label\)",
        "loadEngineWithCache(url,30000,check,segmentStart,segmentEnd,label)", html, count=1
    )
    if mirror_timeout_count != 1:
        raise SystemExit("No se pudo ampliar el plazo del cargador local de Babylon.")
    html, embedded_timeout_count = re.subn(
        r"loadEngine\(url,5500,check\)",
        "loadEngine(url,20000,check)", html, count=1
    )
    if embedded_timeout_count != 1:
        raise SystemExit("No se pudo ampliar el plazo del cargador en navegadores integrados.")

    # Full pre-entry resource contract: local fauna, strict imports and progress phases.
    wildlife_remote_root = " const WILDLIFE_ASSET_ROOT='https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/'+WILDLIFE_SOURCE_COMMIT+'/public/glb/animals_pack/';"
    wildlife_local_root = " const WILDLIFE_ASSET_ROOT=new URL('./assets/models/wildlife/',document.baseURI).href;"
    if html.count(wildlife_remote_root) != 1:
        raise SystemExit("No se encontró la única fuente externa de los GLB de fauna.")
    html = html.replace(wildlife_remote_root, wildlife_local_root, 1)

    # Persist the three pinned animal GLBs independently of the Service Worker
    # control state on the very first visit. A later SW release preserves this bucket.
    wildlife_loader_marker = " async function downloadWildlifeBlob(kind){"
    wildlife_cache_code = """ const WILDLIFE_MODEL_CACHE='el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root';
 const wildlifeStartupTrace={kind:null,stage:'idle',startedAt:0,updatedAt:0,lastError:null,history:[]};
 window.__ELSN_WILDLIFE_STARTUP_TRACE__=wildlifeStartupTrace;
 function markWildlifeStartupTrace(kind,stage,detail=null){
  const now=performance.now();
  if(kind!==wildlifeStartupTrace.kind){wildlifeStartupTrace.kind=kind;wildlifeStartupTrace.startedAt=now;}
  wildlifeStartupTrace.stage=stage;wildlifeStartupTrace.updatedAt=now;
  wildlifeStartupTrace.history.push({kind,stage,atMs:Number(now.toFixed(1)),detail:detail&&typeof detail==='object'?detail:null});
  if(wildlifeStartupTrace.history.length>24)wildlifeStartupTrace.history.splice(0,wildlifeStartupTrace.history.length-24);
  if(stage.endsWith('-failed')||stage.endsWith('-timeout'))wildlifeStartupTrace.lastError=detail||stage;
 }
 async function wildlifeCacheOperation(kind,stage,operation,timeoutMs=1500){
  markWildlifeStartupTrace(kind,stage+'-start');
  let timer=null;
  const pending=Promise.resolve().then(operation).then(value=>({ok:true,value}),error=>({ok:false,error}));
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,timeout:true}),Math.max(500,timeoutMs));});
  const result=await Promise.race([pending,timeout]);
  if(timer!==null)clearTimeout(timer);
  if(!result.ok){
   markWildlifeStartupTrace(kind,stage+(result.timeout?'-timeout':'-failed'),{timeout:!!result.timeout,error:result.error?String(result.error.message||result.error).slice(0,180):null});
   return result;
  }
  markWildlifeStartupTrace(kind,stage+'-ready');
  return result;
 }
 async function readWildlifeModelCache(kind){
  if(!window.caches||typeof window.caches.open!=='function'){markWildlifeStartupTrace(kind,'cache-unavailable');return null;}
  const definition=WILDLIFE_MODEL_DEFS[kind];if(!definition)return null;
  const url=new URL(encodeURIComponent(definition.file),WILDLIFE_ASSET_ROOT).href;
  try{
   const opened=await wildlifeCacheOperation(kind,'cache-open',()=>window.caches.open(WILDLIFE_MODEL_CACHE),1500);
   if(!opened.ok)return null;
   const matched=await wildlifeCacheOperation(kind,'cache-match',()=>opened.value.match(url),1500);
   if(!matched.ok||!matched.value)return null;
   const loaded=await wildlifeCacheOperation(kind,'cache-blob-read',()=>matched.value.blob(),2500);
   if(!loaded.ok||!loaded.value)return null;
   const validated=await wildlifeCacheOperation(kind,'cache-glb-validation',()=>isValidWildlifeGLB(loaded.value,kind),2500);
   if(validated.ok&&validated.value){markWildlifeStartupTrace(kind,'cache-hit',{bytes:loaded.value.size});return loaded.value;}
   if(!validated.ok)return null;
   await wildlifeCacheOperation(kind,'cache-delete-invalid',()=>opened.value.delete(url),750);
   console.warn('Se eliminó una copia de fauna inválida:',kind);
  }catch(error){
   markWildlifeStartupTrace(kind,'cache-read-failed',{error:String(error&&error.message||error).slice(0,180)});
   console.info('La caché persistente de fauna no está disponible; se descargará el GLB local:',error);
  }
  return null;
 }
 async function saveWildlifeModelCache(kind,blob){
  if(!window.caches||typeof window.caches.open!=='function')return false;
  const definition=WILDLIFE_MODEL_DEFS[kind];if(!definition)return false;
  const url=new URL(encodeURIComponent(definition.file),WILDLIFE_ASSET_ROOT).href;
  try{
   const opened=await wildlifeCacheOperation(kind,'cache-write-open',()=>window.caches.open(WILDLIFE_MODEL_CACHE),1200);
   if(!opened.ok)return false;
   const stored=await wildlifeCacheOperation(kind,'cache-write',()=>opened.value.put(url,new Response(blob,{headers:{'Content-Type':'model/gltf-binary','Cache-Control':'public, max-age=31536000'}})),1500);
   if(!stored.ok){console.info('La fauna queda lista en memoria; se omitió una caché persistente lenta:',kind);return false;}
   return true;
  }catch(error){
   markWildlifeStartupTrace(kind,'cache-write-failed',{error:String(error&&error.message||error).slice(0,180)});
   console.info('El GLB de fauna está listo para esta sesión, pero no pudo persistirse:',kind,error);return false;
  }
 }
"""
    if html.count(wildlife_loader_marker) != 1:
        raise SystemExit("No se encontró el cargador único de modelos animales para añadir Cache API.")
    html = html.replace(wildlife_loader_marker, wildlife_cache_code + wildlife_loader_marker, 1)

    animal_dimensions_marker = "const width=sourceBounds.max.x-sourceBounds.min.x,depth=sourceBounds.max.z-sourceBounds.min.z;"
    animal_silhouette_text = "Silueta animal anormalmente estrecha; se descarta para no mostrar extremidades sueltas."
    if html.count(animal_dimensions_marker) != 1 or html.count(animal_silhouette_text) != 1:
        raise SystemExit("No se encontró la única comprobación geométrica de fauna.")
    animal_dimensions_at = html.index(animal_dimensions_marker) + len(animal_dimensions_marker)


    animal_text_at = html.index(animal_silhouette_text, animal_dimensions_at)
    animal_check_end = html.index("');", animal_text_at) + 3
    animal_silhouette_replacement = "\n   const animalSkinningMeshes=meshes.filter(mesh=>mesh.skeleton&&Number(mesh.numBoneInfluencers)>0);\n   const softwareSkinningRenderer=/SwiftShader|llvmpipe|software/i.test(graphicsRenderer);const forceCpuSkinning=window.__ELSN_FORCE_CPU_SKINNING__===true,forceGpuSkinning=window.__ELSN_FORCE_GPU_SKINNING__===true;if(forceCpuSkinning&&forceGpuSkinning)throw new Error('El diagnóstico de fauna no puede forzar CPU y GPU skinning a la vez.');const useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&softwareSkinningRenderer);animalSkinningMeshes.forEach(mesh=>{mesh.computeBonesUsingShaders=!useCpuSkinning;mesh.alwaysSelectAsActiveMesh=true;});\n   (imported.skeletons||[]).forEach(skeleton=>{try{if(typeof skeleton.prepare==='function')skeleton.prepare();}catch(_){}});\n   const horizontalMin=Math.max(.055,sourceBounds.height*.045),horizontalMajor=Math.max(.18,sourceBounds.height*.14);\n   if(Math.min(width,depth)<horizontalMin||Math.max(width,depth)<horizontalMajor)throw new Error('Silueta animal degenerada; dimensiones X/Z '+width.toFixed(3)+'/'+depth.toFixed(3)+' m para altura '+sourceBounds.height.toFixed(3)+' m.');"
    html = html[:animal_dimensions_at] + animal_silhouette_replacement + html[animal_check_end:]
    animal_skinning_mode_marker = "skinnedVertexCount,dimensions:{width:Number(width.toFixed(3))"
    animal_skinning_mode_replacement = "skinnedVertexCount,skinningMode:useCpuSkinning?'cpu':'gpu',skinRoots:(sourceJson.skins||[]).map((skin,skinIndex)=>({skin:skinIndex,rootNode:skin.skeleton,rootName:String(sourceJson.nodes?.[skin.skeleton]?.name||'')})),dimensions:{width:Number(width.toFixed(3))"
    if html.count(animal_skinning_mode_marker) != 1:
        raise SystemExit("No se encontró el único objeto animal para registrar el modo de skinning.")
    html = html.replace(animal_skinning_mode_marker, animal_skinning_mode_replacement, 1)


    wildlife_download_head = "  const definition=WILDLIFE_MODEL_DEFS[kind];if(!definition)throw new Error('Especie desconocida: '+kind);"
    wildlife_download_cached = wildlife_download_head + "\n  markWildlifeStartupTrace(kind,'cache-read');const cached=await readWildlifeModelCache(kind);if(cached){markWildlifeStartupTrace(kind,'blob-from-cache',{bytes:cached.size});return cached;}markWildlifeStartupTrace(kind,'network-fetch-start');"
    if html.count(wildlife_download_head) != 1:
        raise SystemExit("No se encontró la cabecera de descarga de fauna.")
    html = html.replace(wildlife_download_head, wildlife_download_cached, 1)

    wildlife_blob_ready = "    if(!await isValidGLB(blob))throw new Error(kind+': archivo GLB no válido.');\n    return blob;"
    wildlife_blob_persist = "    markWildlifeStartupTrace(kind,'glb-validation');if(!await isValidWildlifeGLB(blob,kind))throw new Error(kind+': archivo GLB no válido o rig sin reparar.');\n    markWildlifeStartupTrace(kind,'cache-persist-scheduled');void saveWildlifeModelCache(kind,blob);\n    markWildlifeStartupTrace(kind,'blob-ready',{bytes:blob.size});return blob;"
    if html.count(wildlife_blob_ready) != 1:
        raise SystemExit("No se encontró el punto único para persistir cada GLB de fauna validado.")
    html = html.replace(wildlife_blob_ready, wildlife_blob_persist, 1)

    wildlife_stream_read_marker = "    const blob=await Promise.race([responseBlobWithProgress(response,'Cargando modelo animal · '+kind.toUpperCase(),68,70),timeout]);"
    wildlife_stream_read_replacement = "    markWildlifeStartupTrace(kind,'network-response-ready',{status:response.status});\n    markWildlifeStartupTrace(kind,'glb-stream-read');\n"+wildlife_stream_read_marker
    if html.count(wildlife_stream_read_marker) != 1:
        raise SystemExit("No se encontró el punto único de lectura del cuerpo GLB de fauna.")
    html = html.replace(wildlife_stream_read_marker, wildlife_stream_read_replacement, 1)

    wildlife_download_catch_marker = """   }catch(err){
    controller.abort();
    failures.push(String(err&&err.message||err).slice(0,180));
    console.warn('Fuente de fauna no disponible; se probará la siguiente:',{kind,source:index===0?'GitHub Raw':'jsDelivr',error:failures[failures.length-1]});"""
    wildlife_download_catch_replacement = """   }catch(err){
    markWildlifeStartupTrace(kind,'download-failed',{error:String(err&&err.message||err).slice(0,180)});
    controller.abort();
    failures.push(String(err&&err.message||err).slice(0,180));
    console.warn('Fuente de fauna no disponible; se probará la siguiente:',{kind,source:index===0?'GitHub Raw':'jsDelivr',error:failures[failures.length-1]});"""
    if html.count(wildlife_download_catch_marker) != 1:
        raise SystemExit("No se encontró el catch único de descarga GLB de fauna.")
    html = html.replace(wildlife_download_catch_marker, wildlife_download_catch_replacement, 1)


    glb_validator_marker = " async function isValidGLB(blob){\n  if(!(blob instanceof Blob)||blob.size<500000)return false;\n  try{const bytes=await blob.slice(0,4).arrayBuffer();const magic=new Uint8Array(bytes);return magic.length===4&&magic[0]===0x67&&magic[1]===0x6c&&magic[2]===0x54&&magic[3]===0x46;}catch(_){return false;}\n }"
    glb_validator_required = r""" async function inspectGLBContainer(blob){
  if(!(blob instanceof Blob)||blob.size<500000)return null;
  try{
   const header=new DataView(await blob.slice(0,12).arrayBuffer());
   if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||header.getUint32(8,true)!==blob.size)return null;
   let offset=12,chunkIndex=0,json=null,binBytes=0;
   while(offset<blob.size){
    if(offset+8>blob.size)return null;
    const chunkHeader=new DataView(await blob.slice(offset,offset+8).arrayBuffer());
    const chunkLength=chunkHeader.getUint32(0,true),chunkType=chunkHeader.getUint32(4,true);
    offset+=8;
    if(chunkLength%4!==0||chunkLength<=0||offset+chunkLength>blob.size)return null;
    if(chunkIndex===0){
     if(chunkType!==0x4e4f534a)return null;
     json=JSON.parse(await blob.slice(offset,offset+chunkLength).text());
    }else if(chunkType===0x004e4942)binBytes+=chunkLength;
    offset+=chunkLength;chunkIndex++;
   }
   if(offset!==blob.size||!json||json.asset?.version!=='2.0')return null;
   const meshes=json.meshes||[],nodes=json.nodes||[],skins=json.skins||[],animations=json.animations||[],accessors=json.accessors||[],views=json.bufferViews||[],buffers=json.buffers||[];
   if(!meshes.length||!nodes.length)return null;
   if(buffers.length>1||(buffers.length===1&&(buffers[0].uri||!Number.isFinite(buffers[0].byteLength)||buffers[0].byteLength>binBytes)))return null;
   for(const view of views){
    if(!Number.isInteger(view.buffer)||view.buffer<0||view.buffer>=Math.max(1,buffers.length))return null;
    const end=(Number(view.byteOffset)||0)+(Number(view.byteLength)||0);
    if(!Number.isFinite(end)||end<0||(buffers.length&&end>buffers[view.buffer].byteLength))return null;
   }
   for(const accessor of accessors){
    if(accessor.bufferView!==undefined&&(!Number.isInteger(accessor.bufferView)||accessor.bufferView<0||accessor.bufferView>=views.length))return null;
    if(!Number.isFinite(accessor.count)||accessor.count<=0)return null;
   }
   for(const node of nodes){
    if(node.mesh!==undefined&&(!Number.isInteger(node.mesh)||node.mesh<0||node.mesh>=meshes.length))return null;
    if(node.skin!==undefined&&(!Number.isInteger(node.skin)||node.skin<0||node.skin>=skins.length))return null;
   }
   for(const mesh of meshes){
    if(!Array.isArray(mesh.primitives)||!mesh.primitives.length)return null;
    for(const primitive of mesh.primitives){
     if(!primitive.attributes||!Number.isInteger(primitive.attributes.POSITION)||primitive.attributes.POSITION<0||primitive.attributes.POSITION>=accessors.length)return null;
     if(primitive.indices!==undefined&&(!Number.isInteger(primitive.indices)||primitive.indices<0||primitive.indices>=accessors.length))return null;
    }
   }
   return {json,binBytes};
  }catch(_){return null;}
 }
 // Generic GLB validation is shared by the protagonist, NPCs, birds and wildlife.
 // Species-specific rig/coat checks must never reject a valid non-wildlife model.
 async function isValidGLB(blob){
  return !!(await inspectGLBContainer(blob));
 }
 async function isValidWildlifeGLB(blob,kind){
  const record=await inspectGLBContainer(blob);
  if(!record)return false;
  const json=record.json||{},skins=json.skins||[],animations=json.animations||[],nodes=json.nodes||[],meshes=json.meshes||[],accessors=json.accessors||[];
  const expectedSpecies=String(kind||'').toLowerCase();
  if(!['deer','stag','wolf'].includes(expectedSpecies))return false;

  // A previous Cache API bucket could contain the original, syntactically valid
  // Quaternius GLB whose skin.skeleton points at an incomplete branch instead of
  // the neutral identity RootNode. Babylon can otherwise deform it into
  // a fragmented/X-shaped pose. Only accept this build's repaired and coat-baked GLB.
  const rootMeta=(json.extras||{}).elsnAnimalSkinRoot||{};
  const rootIndex=Number(rootMeta.rootNode);
  if(rootMeta.algorithm!=='animal-neutral-scene-root-v4'||rootMeta.species!==expectedSpecies||
     !Number.isInteger(rootIndex)||rootIndex<0||rootIndex>=nodes.length||
     String(nodes[rootIndex]?.name||'')!=='RootNode'||rootMeta.rootName!=='RootNode')return false;

  const parents=new Int32Array(nodes.length);parents.fill(-1);
  for(let parentIndex=0;parentIndex<nodes.length;parentIndex++){
   for(const childValue of nodes[parentIndex]?.children||[]){
    const child=Number(childValue);
    if(!Number.isInteger(child)||child<0||child>=nodes.length||child===parentIndex||parents[child]!==-1)return false;
    parents[child]=parentIndex;
   }
  }
  const descendsFromRoot=jointIndex=>{
   let cursor=jointIndex;const visited=new Set();
   while(Number.isInteger(cursor)&&cursor>=0&&cursor<nodes.length&&!visited.has(cursor)){
    if(cursor===rootIndex)return true;
    visited.add(cursor);cursor=parents[cursor];
   }
   return false;
  };
  if(!skins.length||skins.some(skin=>{
   const repair=(skin.extras||{}).elsnSkeletonRootRepair||{};
   return skin.skeleton!==rootIndex||!Array.isArray(skin.joints)||skin.joints.length<12||
    repair.algorithm!=='animal-neutral-scene-root-v4'||repair.rootNode!==rootIndex||repair.rootName!=='RootNode'||
    skin.joints.some(joint=>!Number.isInteger(joint)||joint<0||joint>=nodes.length||!descendsFromRoot(joint));
  }))return false;

  let skinnedVertexCount=0,hasSkinnedPrimitive=false;
  for(const mesh of meshes)for(const primitive of mesh.primitives||[]){
   const attrs=primitive.attributes||{};
   if(attrs.JOINTS_0===undefined||attrs.WEIGHTS_0===undefined)continue;
   const positionAccessor=accessors[attrs.POSITION],jointAccessor=accessors[attrs.JOINTS_0],weightAccessor=accessors[attrs.WEIGHTS_0];
   if(!positionAccessor||!jointAccessor||!weightAccessor||
      positionAccessor.type!=='VEC3'||jointAccessor.type!=='VEC4'||weightAccessor.type!=='VEC4'||
      positionAccessor.count!==jointAccessor.count||positionAccessor.count!==weightAccessor.count)return false;
   skinnedVertexCount+=Number(positionAccessor.count)||0;hasSkinnedPrimitive=true;
  }
  const coat=(json.extras||{}).elsnAnimalCoat||{};
  const coatCoverage=Number(coat.vertices)/Math.max(1,skinnedVertexCount);
  if(!hasSkinnedPrimitive||skinnedVertexCount<600||coat.algorithm!=='procedural-vertex-coat-v6-neutral-scene-root-v4'||
     coat.species!==expectedSpecies||Number(coat.skinnedVertices)!==skinnedVertexCount||
     !Number.isFinite(coatCoverage)||coatCoverage<.90||!Number.isFinite(Number(coat.coverage))||Number(coat.coverage)<.90)return false;

  const normalizedNames=animations.map(animation=>String(animation.name||'').toLowerCase().replace(/[^a-z0-9]/g,''));
  const hasClip=clip=>normalizedNames.some(name=>name===clip||name.endsWith(clip));
  return animations.some(animation=>Array.isArray(animation.channels)&&animation.channels.length>0&&Array.isArray(animation.samplers)&&animation.samplers.length>0)&&
   hasClip('idle')&&hasClip('walk')&&hasClip('gallop')&&
   nodes.some(node=>Number.isInteger(node.mesh)&&Number.isInteger(node.skin));
 }
 async function waitForAnimalTextures(meshes,kind,timeoutMs=30000){
  const list=Array.from(meshes||[]),textures=new Set();
  if(!list.length)throw new Error(kind+': no hay mallas para validar su presentación.');
  for(const mesh of list){
   if(!mesh||!(mesh.getTotalVertices&&mesh.getTotalVertices()>0))throw new Error(kind+': se ha importado una malla sin geometría.');
   const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   for(const material of materials)if(material&&typeof material.getActiveTextures==='function'){
    for(const texture of material.getActiveTextures()||[])if(texture)textures.add(texture);
   }
  }
  const started=performance.now();
  // Avoid synchronous per-mesh material readiness probes here: on CPU/SwiftShader they can repeat shader work for every
  // animal material before the first scene render. Geometry/rig validity is checked above;
  // actual material readiness belongs to Babylon's active-view warm-up and visual acceptance.
  const pendingTextures=()=>Array.from(textures).filter(texture=>typeof texture.isReady==='function'&&!texture.isReady());
  await new Promise((resolve,reject)=>{
   let settled=false,timer=null;
   const finish=error=>{if(settled)return;settled=true;if(timer!==null)clearTimeout(timer);if(error)reject(error);else resolve();};
   const check=()=>{
    const pending=pendingTextures();
    if(!pending.length)return finish(null);
    if(performance.now()-started>=timeoutMs)return finish(new Error(kind+': texturas pendientes '+pending.length+'/'+textures.size+'; la compilación de materiales se delega al primer render de la escena.'));
    setTimeout(check,100);
   };
   timer=setTimeout(()=>{const pending=pendingTextures();finish(new Error(kind+': espera de texturas agotada; '+pending.length+'/'+textures.size+' pendientes.'));},timeoutMs+250);
   check();
  });
  return {count:textures.size,geometryValidatedMeshes:list.length,waitedMs:Number((performance.now()-started).toFixed(1)),shaderReadiness:'deferred-to-initial-view-warmup'};
 }"""
    if html.count(glb_validator_marker) != 1:
        raise SystemExit("No se encontró el validador GLB único.")
    html = html.replace(glb_validator_marker, glb_validator_required, 1)

    wildlife_import_snapshot_marker = "  let imported=null,objectUrl=null,actor=null;\n  try{\n   // Import each GLB independently into the live scene; never clone a skinned mesh/skeleton.\n   objectUrl=URL.createObjectURL(blob);"
    wildlife_import_snapshot_marker_replacement = "  let imported=null,objectUrl=null,actor=null;\n  const beforeMeshes=new Set(scene.meshes||[]),beforeNodes=new Set(scene.transformNodes||[]),beforeSkeletons=new Set(scene.skeletons||[]),beforeGroups=new Set(scene.animationGroups||[]);\n  try{\n   markWildlifeStartupTrace(kind,'glb-container-inspection');\n   const glbRecord=await inspectGLBContainer(blob),sourceJson=glbRecord&&glbRecord.json;\n   if(!sourceJson||!(sourceJson.skins||[]).some(skin=>Array.isArray(skin.joints)&&skin.joints.length>=12)||!(sourceJson.animations||[]).some(animation=>Array.isArray(animation.channels)&&animation.channels.length>0&&Array.isArray(animation.samplers)&&animation.samplers.length>0)||!(sourceJson.nodes||[]).some(node=>Number.isInteger(node.mesh)&&Number.isInteger(node.skin)))throw new Error(kind+': el GLB no contiene un cuerpo riggeado y clips de animación completos.');\n   objectUrl=URL.createObjectURL(blob);"
    if html.count(wildlife_import_snapshot_marker) != 1:
        raise SystemExit("No se encontró el marcador único: wildlife_import_snapshot_marker.")
    html = html.replace(wildlife_import_snapshot_marker, wildlife_import_snapshot_marker_replacement, 1)

    wildlife_babylon_import_marker = "   imported=await timedGlbStage('Fauna '+kind,'importación Babylon',()=>B.SceneLoader.ImportMeshAsync('',objectUrl,'',scene,undefined,'.glb'),blob.size);"
    wildlife_babylon_import_replacement = wildlife_babylon_import_marker + "\n   markWildlifeStartupTrace(kind,'babylon-import-ready');"
    if html.count(wildlife_babylon_import_marker) != 1:
        raise SystemExit("No se encontró el punto único de importación Babylon de fauna.")
    html = html.replace(wildlife_babylon_import_marker, wildlife_babylon_import_replacement, 1)

    wildlife_animal_marker = "const animal={kind,root:actor,"
    wildlife_animal_replacement = "const animal={textureReadiness,kind,root:actor,"
    if html.count(wildlife_animal_marker) != 1:
        raise SystemExit("No se encontró el actor único de fauna para adjuntar el estado de texturas.")
    html = html.replace(wildlife_animal_marker, wildlife_animal_replacement, 1)

    wildlife_mesh_texture_marker = "   const meshes=getRootMeshes(roots).filter(mesh=>mesh.getTotalVertices()>0);\n   if(!meshes.length)throw new Error('GLB sin malla visible.');"
    wildlife_mesh_texture_marker_replacement = "   const meshes=getRootMeshes(roots).filter(mesh=>mesh.getTotalVertices()>0);\n   if(!meshes.length)throw new Error('GLB sin malla visible.');\n   markWildlifeStartupTrace(kind,'texture-readiness');\n   const textureReadiness=await waitForAnimalTextures(meshes,kind);\n   markWildlifeStartupTrace(kind,'rig-validation');"
    if html.count(wildlife_mesh_texture_marker) != 1:
        raise SystemExit("No se encontró el marcador único: wildlife_mesh_texture_marker.")
    html = html.replace(wildlife_mesh_texture_marker, wildlife_mesh_texture_marker_replacement, 1)

    wildlife_animation_marker = "   const groups=imported.animationGroups||[],clips=chooseWildlifeClips(groups);"
    wildlife_animation_marker_replacement = "   const groups=imported.animationGroups||[],clips=chooseWildlifeClips(groups);\n   if(!groups.some(group=>group&&group.targetedAnimations&&group.targetedAnimations.length>0)||!clips.idle||!clips.walk||!clips.run||clips.walk===clips.idle||clips.run===clips.walk||clips.run===clips.idle)throw new Error(kind+': el rig necesita clips Idle, Walk y Gallop/Run distintos y reproducibles.');"
    if html.count(wildlife_animation_marker) != 1:
        raise SystemExit("No se encontró el marcador único: wildlife_animation_marker.")
    html = html.replace(wildlife_animation_marker, wildlife_animation_marker_replacement, 1)

    wildlife_cleanup_marker = "   if(imported){try{(imported.animationGroups||[]).forEach(group=>group.stop());(imported.skeletons||[]).forEach(skeleton=>skeleton.dispose());(imported.meshes||[]).forEach(mesh=>mesh.dispose(false,true));(imported.transformNodes||[]).forEach(node=>node.dispose(false,true));}catch(_){}}"
    wildlife_cleanup_marker_replacement = "   const partialGroups=Array.from(scene.animationGroups||[]).filter(group=>!beforeGroups.has(group));partialGroups.forEach(group=>{try{group.stop();group.dispose();}catch(_){}}); \n   const partialMeshes=Array.from(scene.meshes||[]).filter(mesh=>!beforeMeshes.has(mesh));partialMeshes.forEach(mesh=>{try{if(!(mesh.isDisposed&&mesh.isDisposed()))mesh.dispose(false,true);}catch(_){}}); \n   const partialNodes=Array.from(scene.transformNodes||[]).filter(node=>!beforeNodes.has(node));partialNodes.forEach(node=>{try{if(!(node.isDisposed&&node.isDisposed()))node.dispose(false,true);}catch(_){}}); \n   const partialSkeletons=Array.from(scene.skeletons||[]).filter(skeleton=>!beforeSkeletons.has(skeleton));partialSkeletons.forEach(skeleton=>{try{skeleton.dispose();}catch(_){}});"
    if html.count(wildlife_cleanup_marker) != 1:
        raise SystemExit("No se encontró el marcador único: wildlife_cleanup_marker.")
    html = html.replace(wildlife_cleanup_marker, wildlife_cleanup_marker_replacement, 1)

    wildlife_spawn_count_marker = "const animalCount=isPerformanceMode?0:(idx===0?3:0);"
    wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"
    if html.count(wildlife_spawn_count_marker) != 1:
        raise SystemExit("No se encontró el contador de fauna terrestre inicial.")
    html = html.replace(wildlife_spawn_count_marker, wildlife_spawn_count_replacement, 1)

    # Give each animal a clear foreground; dense broadleaf shrubs must not hide imported bodies.
    wildlife_clearance_marker = "trees.some(t=>Math.hypot(x-t.x,z-t.z)<(t.radius||.6)+3.0)||\n        wildlifeSpawnSpecs.some(other=>Math.hypot(x-other.x,z-other.z)<5.6)"
    wildlife_clearance_replacement = "trees.some(t=>Math.hypot(x-t.x,z-t.z)<(t.radius||.6)+3.0)||\n        naturalShrubs.some(b=>Math.hypot(x-b.x,z-b.z)<(b.radius||.9)+3.0)||\n        rocks.some(r=>Math.hypot(x-r.x,z-r.z)<(r.radius||.8)+2.2)||\n        wildlifeSpawnSpecs.some(other=>Math.hypot(x-other.x,z-other.z)<5.6)"
    if html.count(wildlife_clearance_marker) != 1:
        raise SystemExit("No se encontró el punto único para despejar los puntos de aparición de fauna.")
    html = html.replace(wildlife_clearance_marker, wildlife_clearance_replacement, 1)

    wildlife_retry_marker = " function loadWildlifeModels(){\n  if(!wildlifeModelsLoadPromise)wildlifeModelsLoadPromise=loadWildlifeModelsOnce();\n  return wildlifeModelsLoadPromise;\n }"
    wildlife_retry_replacement = " function loadWildlifeModels(){\n  if(!wildlifeModelsLoadPromise)wildlifeModelsLoadPromise=loadWildlifeModelsOnce().catch(error=>{\n   for(const animal of ambientFauna.splice(0)){\n    const root=animal.root;try{(animal.groups||[]).forEach(group=>{try{group.stop();group.dispose();}catch(_){}});}catch(_){}\n    for(let i=managedWorldShadowGroups.length-1;i>=0;i--){const entry=managedWorldShadowGroups[i];if(entry&&entry.root===root){if(entry.active&&shadowGen)for(const mesh of entry.meshes||[]){try{shadowGen.removeShadowCaster(mesh);}catch(_){}}managedActiveWorldShadowCount=Math.max(0,managedActiveWorldShadowCount-(entry.meshes||[]).length);managedWorldShadowGroups.splice(i,1);}}\n    try{if(root&&!(root.isDisposed&&root.isDisposed()))root.dispose(false,true);}catch(_){}\n   }\n   wildlifeBlobs.clear();wildlifeModelsLoadPromise=null;throw error;\n  });\n  return wildlifeModelsLoadPromise;\n }"
    if html.count(wildlife_retry_marker) != 1:
        raise SystemExit("No se encontró la promesa única de fauna para reintentar sin duplicados.")
    html = html.replace(wildlife_retry_marker, wildlife_retry_replacement, 1)

    wildlife_empty = "  if(!wildlifeSpawnSpecs.length)return 0;"
    wildlife_required = "  if(wildlifeSpawnSpecs.length!==3)throw new Error('RECURSO OBLIGATORIO: fauna inicial incompleta; se esperaban 3 animales y se encontraron '+wildlifeSpawnSpecs.length+'.');"
    if html.count(wildlife_empty) != 1:
        raise SystemExit("No se encontró la comprobación de fauna inicial vacía.")
    html = html.replace(wildlife_empty, wildlife_required, 1)

    wildlife_download = "  await Promise.all(kinds.map(async kind=>{try{wildlifeBlobs.set(kind,await downloadWildlifeBlob(kind));}catch(err){console.warn('Modelo animal no disponible ('+kind+'):',err);}}));"
    wildlife_download_required = """  for(let kindIndex=0;kindIndex<kinds.length;kindIndex++){
   const kind=kinds[kindIndex];
   try{wildlifeBlobs.set(kind,await downloadWildlifeBlob(kind));}
   catch(err){console.warn('Modelo animal no disponible ('+kind+'):',err);}
   if(kindIndex+1<kinds.length)await yieldSpatialWorkFrame();
  }"""
    # The earlier spatial transform may already have converted this exact download.
    # Preserve that serial stage; the final memory-policy transform below keeps
    # sequential downloads on peak-memory devices and the parallel Quality preload.
    if html.count(wildlife_download) == 1:
        html = html.replace(wildlife_download, wildlife_download_required, 1)
    elif html.count(wildlife_download_required) != 1:
        raise SystemExit("No se encontró una descarga serial única de modelos de fauna.")

    wildlife_ground = "if(!homeIsland||!isSafeIslandGroundPoint(homeIsland,x,z,Infinity,1.05,.52))return null;"
    wildlife_ground_required = "if(!homeIsland)throw new Error('La isla de destino de '+kind+' no existe.');if(!isSafeIslandGroundPoint(homeIsland,x,z,Infinity,1.05,.52))throw new Error('No hay un punto de apoyo válido para '+kind+' en la isla inicial.');"
    if html.count(wildlife_ground) != 1:
        raise SystemExit("No se encontró la validación del punto de apoyo de fauna.")
    html = html.replace(wildlife_ground, wildlife_ground_required, 1)

    wildlife_import_failure = "   console.warn('Fauna descartada: importación GLB incompleta ('+kind+')',err);\n   if(/agotó el plazo/i.test(String(err&&err.message||err)))throw err;\n   return null;"
    wildlife_import_required = "   wildlifeReadinessRecords.push({kind,state:'failed',error:String(err&&err.message||err)});\n   console.error('Falló la importación de fauna obligatoria ('+kind+'):',err);\n   throw new Error('RECURSO OBLIGATORIO: fauna '+kind+' · '+String(err&&err.message||err));"
    if html.count(wildlife_import_failure) != 1:
        raise SystemExit("No se encontró el fallback que ocultaba los fallos de importación animal.")
    html = html.replace(wildlife_import_failure, wildlife_import_required, 1)

    wildlife_instance = "   if(animal){ambientFauna.push(animal);loaded++;}\n   recordStartupTask('Fauna GLB '+spec.kind+' #'+index,modelStarted,performance.now(),animal?'ready':'fallback',{island:spec.homeIslandIndex});"
    wildlife_instance_required = "   if(!animal)throw new Error('RECURSO OBLIGATORIO: no se pudo montar '+spec.kind+' en la isla '+spec.homeIslandIndex+'.');\n   wildlifeReadinessRecords.push({kind:spec.kind,state:'ready',island:spec.homeIslandIndex,meshes:animal.meshCount,skinnedVertices:animal.skinnedVertexCount,skinningMode:animal.skinningMode||'unknown',skinRoots:animal.skinRoots||[],bones:animal.skeletonBoneCount,textures:animal.textureReadiness.count,textureWaitMs:animal.textureReadiness.waitedMs});\n   ambientFauna.push(animal);loaded++;\n   recordStartupTask('Fauna GLB '+spec.kind+' #'+index,modelStarted,performance.now(),'ready',{island:spec.homeIslandIndex});"
    if html.count(wildlife_instance) != 1:
        raise SystemExit("No se encontró el montaje individual de fauna.")
    html = html.replace(wildlife_instance, wildlife_instance_required, 1)

    wildlife_completion = "  recordStartupTask('Fauna GLB · cola completa',wildlifeLoadStarted,performance.now(),'complete',{loaded,requested:wildlifeSpawnSpecs.length});"
    wildlife_complete_required = "  if(loaded!==wildlifeSpawnSpecs.length)throw new Error('RECURSO OBLIGATORIO: fauna incompleta '+loaded+'/'+wildlifeSpawnSpecs.length+'.');\n"+wildlife_completion
    if html.count(wildlife_completion) != 1:
        raise SystemExit("No se encontró el cierre de la cola de fauna.")
    html = html.replace(wildlife_completion, wildlife_complete_required, 1)

    # The source loader already requires all five real gulls and yields between instances.
    if html.count("if(realBirds.length===5){") != 1:
        raise SystemExit("El cargador de gaviotas no valida exactamente cinco instancias riggeadas.")
    gull_size_marker = "if(!(blob&&blob.size>100000))throw new Error('GLB de gaviota vacío o incompleto');"
    if html.count(gull_size_marker) != 1:
        raise SystemExit("No se encontró el umbral mínimo del GLB de gaviota.")
    html = html.replace(gull_size_marker, "if(!(blob&&blob.size>50000))throw new Error('GLB de gaviota vacío o incompleto');", 1)
    gull_root_marker = "const actor=new B.TransformNode('RealSeagullActor_'+i,scene);roots.forEach(r=>{r.parent=actor;r.setEnabled(true);});"
    gull_root_replacement = "const actor=new B.TransformNode('RealSeagullActor_'+i,scene),visualRoot=new B.TransformNode('GullVisualCenter_'+i,scene);visualRoot.parent=actor;roots.forEach(r=>{r.parent=visualRoot;r.setEnabled(true);});"
    if html.count(gull_root_marker) != 1:
        raise SystemExit("No se encontró la única raíz de las gaviotas GLB.")
    html = html.replace(gull_root_marker,gull_root_replacement,1)

    gull_animation_marker = "const groups=inst.animationGroups||[],fly=groups.find(g=>/walk|fly|flap/i.test(g.name))||groups.find(g=>/idle/i.test(g.name))||groups[0]||null;"
    gull_animation_replacement = ""
    if html.count(gull_animation_marker) != 1:
        raise SystemExit("No se encontró el selector único de animación de las gaviotas.")
    html = html.replace(gull_animation_marker,gull_animation_replacement,1)

    # Select the native flight clip before building the rig; the old declaration
    # lived after the rig marker and caused a temporal-dead-zone startup crash.
    gull_legacy_animation_marker = "groups.forEach(g=>{try{g.stop();}catch(_){}});if(fly){fly.start(true,1.0);fly.speedRatio=.95+Math.random()*.12;}"
    gull_legacy_animation_replacement = "nativeFlightClip.speedRatio=.95+Math.random()*.12;"
    if html.count(gull_legacy_animation_marker) != 1:
        raise SystemExit("No se encontró el bloque de animación heredado de las gaviotas.")
    html = html.replace(gull_legacy_animation_marker,gull_legacy_animation_replacement,1)

    gull_rig_marker = "const meshes=getRootMeshes(roots);if(!meshes.length){actor.dispose(false,true);continue;}"
    gull_skinning_replacement = "const gullGeneratedIndices=[];for(const mesh of meshes){const vertexCount=Number(mesh?.getTotalVertices?.())||0,indexCount=Number(mesh?.getTotalIndices?.())||0;if(vertexCount>0&&indexCount===0&&vertexCount%3===0){const IndexArray=vertexCount>65535?Uint32Array:Uint16Array,generatedIndices=new IndexArray(vertexCount);for(let index=0;index<vertexCount;index++)generatedIndices[index]=index;mesh.setIndices(generatedIndices,vertexCount,false);gullGeneratedIndices.push({name:String(mesh.name||mesh.id||''),vertexCount,indexCount:Number(mesh.getTotalIndices?.())||0});}}const gullSkinningMeshes=meshes.filter(mesh=>mesh&&mesh.skeleton&&Number(mesh.numBoneInfluencers)>0);if(!gullSkinningMeshes.length){actor.dispose(false,true);throw new Error('La gaviota GLB no contiene una malla con skinning óseo activo.');}const forceCpuSkinning=window.__ELSN_FORCE_CPU_SKINNING__===true,forceGpuSkinning=window.__ELSN_FORCE_GPU_SKINNING__===true;if(forceCpuSkinning&&forceGpuSkinning){actor.dispose(false,true);throw new Error('El diagnóstico de gaviotas no puede forzar CPU y GPU skinning a la vez.');}const softwareSkinningRenderer=/SwiftShader|llvmpipe|software/i.test(graphicsRenderer),useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&softwareSkinningRenderer);const gullGeometryIsolation=[];gullSkinningMeshes.forEach(mesh=>{if(mesh.isAnInstance===true||typeof mesh.makeGeometryUnique!=='function'){actor.dispose(false,true);throw new Error('Cada gaviota necesita una malla clonada con geometría independiente para su esqueleto.');}const sharedGeometryId=mesh.geometry?.uniqueId;mesh.makeGeometryUnique();const geometry=mesh.geometry,geometryUsers=Array.isArray(geometry?.meshes)?geometry.meshes.length:0;if(!geometry||geometryUsers!==1){actor.dispose(false,true);throw new Error('La geometría esquelética de cada gaviota debe pertenecer a una sola malla: '+String(mesh.name||'gull')+' · usuarios='+geometryUsers);}gullGeometryIsolation.push({mesh:String(mesh.name||''),sourceGeometryId:sharedGeometryId,geometryId:geometry.uniqueId,geometryUsers});mesh.computeBonesUsingShaders=!useCpuSkinning;mesh.alwaysSelectAsActiveMesh=true;if(mesh.material){mesh.material.backFaceCulling=false;mesh.material.twoSidedLighting=true;}});const gullSkeletons=[...new Set(gullSkinningMeshes.map(mesh=>mesh.skeleton).filter(Boolean))];"
    gull_rig_replacement = gull_rig_marker + gull_skinning_replacement + "const groups=inst.animationGroups||[],nativeFlightClip=groups.find(group=>/fly/i.test(String(group.name||'')))||null,fly=nativeFlightClip;if(!nativeFlightClip){actor.dispose(false,true);throw new Error('El GLB de gaviota no contiene un clip Fly válido.');}groups.forEach(group=>{try{if(group!==nativeFlightClip)group.stop();}catch(_){}});const rigNodes=[...roots];for(let cursor=0;cursor<rigNodes.length;cursor++){const children=typeof rigNodes[cursor].getChildren==='function'?rigNodes[cursor].getChildren():[];for(const child of children)rigNodes.push(child);}const findPart=name=>rigNodes.find(node=>new RegExp('^'+name+'(?:_|$)','i').test(node.name||''))||null,leftWing=findPart('LeftWing'),rightWing=findPart('RightWing'),tail=findPart('Tail'),head=findPart('Head'),neck=findPart('Neck'),jaw=findPart('Jaw'),leftHindUpLeg=findPart('LeftHindUpLeg'),rightHindUpLeg=findPart('RightHindUpLeg'),leftHindLeg=findPart('LeftHindLeg'),rightHindLeg=findPart('RightHindLeg');const requiredFlightParts=[leftWing,rightWing,tail,head,neck,leftHindUpLeg,rightHindUpLeg,leftHindLeg,rightHindLeg];if(requiredFlightParts.some(node=>!node)){actor.dispose(false,true);throw new Error('El GLB de gaviota no contiene todas las articulaciones de vuelo: alas, cabeza, cuello y patas traseras.');}const referenceFlightRig=realBirds.length?realBirds[0].flightRig:null;nativeFlightClip.start(true,1,nativeFlightClip.from,nativeFlightClip.to);let bodyAxis,alignmentPitchDegrees,alignmentDot;const alignAxis=(from,to)=>{const a=from.normalizeToNew(),b=to.normalizeToNew(),dot=B.Scalar.Clamp(B.Vector3.Dot(a,b),-1,1);if(dot<-.9999)return B.Quaternion.RotationAxis(B.Axis.X,Math.PI);const cross=B.Vector3.Cross(a,b),q=new B.Quaternion(cross.x,cross.y,cross.z,1+dot);q.normalize();return q;};if(referenceFlightRig){const referenceQuaternion=referenceFlightRig.visualRoot.rotationQuaternion;if(!referenceQuaternion){actor.dispose(false,true);throw new Error('La gaviota de referencia no tiene una alineación anatómica válida.');}visualRoot.rotationQuaternion=referenceQuaternion.clone();bodyAxis=referenceFlightRig.bodyAxis.clone();alignmentPitchDegrees=referenceFlightRig.alignment.pitchResidualDegrees;alignmentDot=referenceFlightRig.alignment.forwardDot;}else{gullSkeletons.forEach(skeleton=>{try{if(typeof skeleton.prepare==='function')skeleton.prepare();}catch(error){console.warn('Preparación del esqueleto de gaviota aplazada:',error);}});if(typeof nativeFlightClip.goToFrame!=='function'){actor.dispose(false,true);throw new Error('Babylon no puede evaluar la pose nativa Fly para alinear el cuerpo.');}nativeFlightClip.goToFrame(nativeFlightClip.from+(nativeFlightClip.to-nativeFlightClip.from)*.5);rigNodes.forEach(node=>{try{node.computeWorldMatrix(true);}catch(_){}});actor.computeWorldMatrix(true);const actorInverse=actor.getWorldMatrix().clone().invert();bodyAxis=B.Vector3.TransformNormal(head.getAbsolutePosition().subtract(tail.getAbsolutePosition()).normalize(),actorInverse).normalize();visualRoot.rotationQuaternion=alignAxis(bodyAxis,new B.Vector3(0,0,1));visualRoot.computeWorldMatrix(true);rigNodes.forEach(node=>{try{node.computeWorldMatrix(true);}catch(_){}});actor.computeWorldMatrix(true);const alignedBodyAxis=B.Vector3.TransformNormal(head.getAbsolutePosition().subtract(tail.getAbsolutePosition()).normalize(),actorInverse).normalize();alignmentPitchDegrees=Math.asin(B.Scalar.Clamp(alignedBodyAxis.y,-1,1))*180/Math.PI;alignmentDot=B.Vector3.Dot(alignedBodyAxis,new B.Vector3(0,0,1));}if(!Number.isFinite(alignmentPitchDegrees)||alignmentDot<.995){actor.dispose(false,true);throw new Error('La gaviota no quedó horizontal en pose Fly: pitch residual '+alignmentPitchDegrees.toFixed(2)+' grados.');}const flightRig={actor,visualRoot,importedRoots:roots,hierarchyNodes:rigNodes,meshes,geometryIsolation:gullGeometryIsolation,generatedIdentityIndices:gullGeneratedIndices,skinningMode:useCpuSkinning?'cpu':'gpu',skinnedMeshCount:gullSkinningMeshes.length,skeletonCount:gullSkeletons.length,firstFlightMesh:meshes.find(mesh=>mesh&&mesh.getTotalVertices&&mesh.getTotalVertices()>0)||null,bodyAxis,alignment:{source:'native-Fly-midpoint',pitchResidualDegrees:alignmentPitchDegrees,forwardDot:alignmentDot},leftWing:{node:leftWing},rightWing:{node:rightWing},tail:{node:tail},head:{node:head},neck:{node:neck},leftHindUpLeg:{node:leftHindUpLeg},rightHindUpLeg:{node:rightHindUpLeg},leftHindLeg:{node:leftHindLeg},rightHindLeg:{node:rightHindLeg},animationGroup:nativeFlightClip};"
    if html.count(gull_rig_marker) != 1:
        raise SystemExit("No se encontró el punto único para validar los pivotes anatómicos de gaviota.")
    html = html.replace(gull_rig_marker, gull_rig_replacement, 1)

    if html.count("throw new Error('El GLB debe crear cinco gaviotas completas; se crearon '+realBirds.length+'/5.');") != 1:
        raise SystemExit("El cargador debe rechazar cualquier grupo de gaviotas incompleto.")
    # Normalize gulls by the largest 3D model extent so rotated GLB axes cannot inflate the flock.
    # The target wingspan is biological in-world scale, independent of the source model's up-axis.
    gull_scale_marker = "const bounds=boundsForMeshes(meshes),height=Math.max(.001,bounds.height),scale=1.65/height;actor.scaling.setAll(scale);actor.position=v(initialGullFocus.x+Math.cos(i*1.25)*3,10+i%3*1.4-bounds.min.y*scale,initialGullFocus.z+Math.sin(i*1.25)*3);"
    gull_scale_replacement = "nativeFlightClip.stop();nativeFlightClip.goToFrame(nativeFlightClip.from);let flightEnvelope=null;const sampleCount=9,from=Number(nativeFlightClip.from)||0,to=Number(nativeFlightClip.to)||from;for(let sample=0;sample<sampleCount;sample++){nativeFlightClip.goToFrame(from+(to-from)*(sample/(sampleCount-1)));scene.incrementRenderId();gullSkeletons.forEach(skeleton=>{try{skeleton.prepare(true);}catch(_){}});rigNodes.forEach(node=>{try{node.computeWorldMatrix(true);}catch(_){}});const poseBounds=boundsForMeshes(meshes);if(!flightEnvelope)flightEnvelope={min:poseBounds.min.clone(),max:poseBounds.max.clone()};else{flightEnvelope.min.x=Math.min(flightEnvelope.min.x,poseBounds.min.x);flightEnvelope.min.y=Math.min(flightEnvelope.min.y,poseBounds.min.y);flightEnvelope.min.z=Math.min(flightEnvelope.min.z,poseBounds.min.z);flightEnvelope.max.x=Math.max(flightEnvelope.max.x,poseBounds.max.x);flightEnvelope.max.y=Math.max(flightEnvelope.max.y,poseBounds.max.y);flightEnvelope.max.z=Math.max(flightEnvelope.max.z,poseBounds.max.z);}}const envelopeWidth=flightEnvelope.max.x-flightEnvelope.min.x,envelopeHeight=flightEnvelope.max.y-flightEnvelope.min.y,envelopeDepth=flightEnvelope.max.z-flightEnvelope.min.z,sourceMaxExtent=Math.max(envelopeWidth,envelopeHeight,envelopeDepth);if(!Number.isFinite(sourceMaxExtent)||sourceMaxExtent<.10)throw new Error('Envolvente Fly de gaviota inválida: '+JSON.stringify({index:i,sourceMaxExtent,envelopeWidth,envelopeHeight,envelopeDepth}));const targetGullMaxExtentMeters=.55,scale=targetGullMaxExtentMeters/sourceMaxExtent;if(!Number.isFinite(scale)||scale<=0||scale>12)throw new Error('Factor de escala de gaviota fuera de rango: '+JSON.stringify({index:i,scale,sourceMaxExtent}));const sourceCenter=new B.Vector3((flightEnvelope.min.x+flightEnvelope.max.x)*.5,(flightEnvelope.min.y+flightEnvelope.max.y)*.5,(flightEnvelope.min.z+flightEnvelope.max.z)*.5);visualRoot.position.copyFrom(sourceCenter.scale(-1));actor.scaling.setAll(scale);actor.computeWorldMatrix(true);visualRoot.computeWorldMatrix(true);rigNodes.forEach(node=>{try{node.computeWorldMatrix(true);}catch(_){}});gullSkeletons.forEach(skeleton=>{try{skeleton.prepare(true);}catch(_){}});const fittedBounds=boundsForMeshes(meshes),fittedWidth=fittedBounds.max.x-fittedBounds.min.x,fittedHeight=fittedBounds.max.y-fittedBounds.min.y,fittedDepth=fittedBounds.max.z-fittedBounds.min.z,fittedMaxExtent=Math.max(fittedWidth,fittedHeight,fittedDepth);if(!Number.isFinite(fittedMaxExtent)||fittedMaxExtent<.53||fittedMaxExtent>.57)throw new Error('La gaviota '+(i+1)+'/5 no respeta su límite geométrico individual de 0,55 m: '+JSON.stringify({fittedMaxExtent,fittedWidth,fittedHeight,fittedDepth}));const geometryBoundsLocal={min:{x:flightEnvelope.min.x-sourceCenter.x,y:flightEnvelope.min.y-sourceCenter.y,z:flightEnvelope.min.z-sourceCenter.z},max:{x:flightEnvelope.max.x-sourceCenter.x,y:flightEnvelope.max.y-sourceCenter.y,z:flightEnvelope.max.z-sourceCenter.z},dimensions:{width:envelopeWidth*scale,height:envelopeHeight*scale,depth:envelopeDepth*scale},source:'nine-frame-Fly-animation-envelope',sampleCount:9,scale};actor.geometryBoundsLocal=geometryBoundsLocal;const geometryEntry={id:actor.name,index:i,dimensions:geometryBoundsLocal.dimensions,scale,sampleCount:9,source:geometryBoundsLocal.source};gullGeometryBounds.push(geometryEntry);window.__ELSN_GULL_GEOMETRY_BOUNDS__=gullGeometryBounds;const alt=10+i%3*1.45;actor.position=v(initialGullFocus.x+Math.cos(i*1.25)*(18+i*2.5),alt,initialGullFocus.z+Math.sin(i*1.25)*(18+i*2.5));actor.metadata=Object.assign({},actor.metadata||{},{biologicalScale:{source:{width:envelopeWidth,height:envelopeHeight,depth:envelopeDepth},rendered:{width:fittedWidth,height:fittedHeight,depth:fittedDepth},maximumExtentMeters:fittedMaxExtent},geometryBounds:geometryEntry});nativeFlightClip.goToFrame(from);nativeFlightClip.start(true,1,nativeFlightClip.from,nativeFlightClip.to);nativeFlightClip.speedRatio=.95+Math.random()*.12;"

    # Preserve the Polyfork model's native single material and colours.
    # Remove only the legacy subdued tint block; retain bounds, transforms and flight setup.
    gull_material_registry_marker = "const realBirds=[];"
    gull_material_registry_replacement = "    const realBirds=[];const gullGeometryBounds=[];"
    if html.count(gull_material_registry_marker) != 1:
        raise SystemExit("No se encontró el registro único de instancias de gaviota.")
    html = html.replace(gull_material_registry_marker, gull_material_registry_replacement, 1)
    gull_material_style_start = "const subduedMaterials=new Set();"
    gull_material_style_end = gull_scale_marker
    style_anchor = html.find(gull_rig_replacement)
    style_start = html.find(gull_material_style_start, style_anchor)
    style_end = html.find(gull_material_style_end, style_start)
    if style_anchor < 0 or style_start < 0 or style_end <= style_start:
        raise SystemExit(
            "No se pudo aislar el tinte artificial de la gaviota: "
            f"anchor={style_anchor}, styleStart={style_start}, styleEnd={style_end}."
        )
    html = html[:style_start] + html[style_end:]

    # Insert the individual nine-frame flight envelope only after removing the
    # legacy tint block, so style cleanup cannot slice away the new geometry code.
    if html.count(gull_scale_marker) != 1:
        raise SystemExit("No se encontró la única escala geométrica de las cinco gaviotas.")
    html = html.replace(gull_scale_marker, gull_scale_replacement, 1)

    gull_wing_push_marker = "realBirds.push({root:actor,real:true,groups,animation:fly,phase:i*1.25,radius:18+i*2.5,alt:10+i%3*1.45,speed:.18+i*.014,centerX:initialGullFocus.x,centerZ:initialGullFocus.z});"
    gull_wing_push_replacement = "realBirds.push({root:actor,real:true,groups,flightRig,animation:nativeFlightClip,phase:i*1.25,radius:18+i*2.5,alt:10+i%3*1.45,speed:.18+i*.014,flightClockOrigin:null,flightDistanceMeters:0,flightStallSeconds:0,flightVisualStallSeconds:0,flightCenterX:initialGullFocus.x,flightCenterZ:initialGullFocus.z});"
    if html.count(gull_wing_push_marker) != 1:
        raise SystemExit("No se encontró el registro único de las articulaciones de gaviota.")
    html = html.replace(gull_wing_push_marker, gull_wing_push_replacement, 1)

    # Destination-island grass preloading is now calculated inside the cached
    # active-island scan (2.0 island radii while aboard a ship). Avoid rewriting
    # the old grass scan here, because it is replaced by the shared cache below.

    # Prepare only the active island's local grass patch before entry; other islands are streamed on approach.
    grass_coverage_marker = "const safeLandRadius=island.r*.70;\n   const centerX=Number.isFinite(focusX)?focusX:island.x,centerZ=Number.isFinite(focusZ)?focusZ:island.z;\n   const radius=Math.min(92,safeLandRadius);\n   const areaFraction=Math.min(1,(radius*radius)/(safeLandRadius*safeLandRadius));"
    grass_coverage_replacement = "const hasCentralSettlement=settlements.some(point=>Math.hypot(point[0]-island.x,point[1]-island.z)<=island.r*.15);\n   const safeLandRadius=island.r*(hasCentralSettlement?.88:.70);\n   const centerX=island.x,centerZ=island.z;\n   const radius=safeLandRadius;\n   const areaFraction=1;"
    if html.count(grass_coverage_marker) != 1:
        raise SystemExit("No se encontró exactamente una generación local de hierba para convertirla en cobertura completa.")
    html = html.replace(grass_coverage_marker, grass_coverage_replacement, 1)

    # Make the complete archipelago vegetation reproducible. A stable per-island
    # PRNG keeps patrols and before/after captures comparable; Math.random() in
    # the previous implementation changed the grass layout on every restart.
    grass_function_start_marker = "async function createRealGrass(onlyIslandIndex=null,focusX=null,focusZ=null,staging=false){"
    grass_function_end_marker = "\n async function streamActiveIslandGrass(index,focusX,focusZ,force=false){"
    grass_function_start = html.find(grass_function_start_marker)
    grass_function_end = html.find(grass_function_end_marker, grass_function_start)
    if grass_function_start < 0 or grass_function_end <= grass_function_start:
        raise SystemExit("No se encontró el constructor único de hierba para fijar su semilla.")
    grass_function = html[grass_function_start:grass_function_end]

    # Increase candidate-grid resolution without lowering the requested tuft count.
    # Keep the original physical minimum spacing exactly while sampling a finer grid.
    grass_grid_resolution_marker = "const gridSide=Math.ceil(Math.sqrt(want*1.60)),cellSize=(radius*2)/gridSide;"
    grass_grid_resolution_replacement = "const candidateGridFactor=hasCentralSettlement?2.40:2.50;\n   const gridSide=Math.ceil(Math.sqrt(want*candidateGridFactor)),cellSize=(radius*2)/gridSide;\n   const spacingReferenceCellSize=(radius*2)/Math.ceil(Math.sqrt(want*1.60));\n   const minSpacing=hasCentralSettlement?spacingReferenceCellSize*.24:cellSize*.30;\n   const minSpacingSq=minSpacing*minSpacing;"
    if grass_function.count(grass_grid_resolution_marker) != 1:
        raise SystemExit("No se encontró la resolución espacial única del generador de hierba.")
    grass_function = grass_function.replace(grass_grid_resolution_marker, grass_grid_resolution_replacement, 1)

    grass_min_spacing_marker = "const minSpacing=cellSize*.24,minSpacingSq=minSpacing*minSpacing;"
    grass_min_spacing_replacement = ""
    if grass_function.count(grass_min_spacing_marker) != 1:
        raise SystemExit("No se encontró la separación física única entre matas de hierba.")
    grass_function = grass_function.replace(grass_min_spacing_marker, grass_min_spacing_replacement, 1)

    grass_random_anchor = "  const buildGrassBatches=[],buildGrassMeshes=[],buildGrassIslandStats=[];"
    grass_random_code = """  let grassRandomState=0x6d2b79f5;
  const grassRandom=()=>{
   let t=grassRandomState+=0x6D2B79F5;
   t=Math.imul(t^(t>>>15),t|1);
   t^=t+Math.imul(t^(t>>>7),t|61);
   return ((t^(t>>>14))>>>0)/4294967296;
  };
  const grassRand=(min,max)=>min+grassRandom()*(max-min);
  const buildGrassBatches=[],buildGrassMeshes=[],buildGrassIslandStats=[];"""
    if grass_function.count(grass_random_anchor) != 1:
        raise SystemExit("No se encontró el inicializador único del constructor de hierba.")
    grass_function = grass_function.replace(grass_random_anchor, grass_random_code, 1)
    grass_island_seed_marker = "const island=land[islandIndex],baseWant=islandIndex===0?6500:(islandIndex<4?1050:520);"
    grass_island_seed_replacement = """const island=land[islandIndex];
   let grassIslandSeed=2166136261;const grassIslandName=String(island.name||islandIndex);
   for(let seedIndex=0;seedIndex<grassIslandName.length;seedIndex++)grassIslandSeed=Math.imul(grassIslandSeed^grassIslandName.charCodeAt(seedIndex),16777619);
   grassRandomState=(grassIslandSeed^Math.imul(islandIndex+1,0x9e3779b1))>>>0;
   if(!grassRandomState)grassRandomState=0x6d2b79f5;
   const baseWant=islandIndex===0?6500:(islandIndex<4?1050:520);"""
    if grass_function.count(grass_island_seed_marker) != 1:
        raise SystemExit("No se encontró el objetivo único de población de hierba por isla.")
    grass_function = grass_function.replace(grass_island_seed_marker, grass_island_seed_replacement, 1)
    grass_function = grass_function.replace("rand(", "grassRand(")
    grass_function = grass_function.replace("Math.random()", "grassRandom()")
    # Retain exact per-island grass rejection evidence. This does not change placement,
    # density, clearance radii or quality geometry; it explains why a target was not met.
    grass_rejection_stats_anchor = "  function grassPlacementBlocked(x,z){"
    grass_rejection_stats_replacement = "  let activeGrassPlacementRejects=null;\n  function grassPlacementBlocked(x,z){"
    if grass_function.count(grass_rejection_stats_anchor) != 1:
        raise SystemExit("No se encontró el evaluador único de obstáculos de la hierba.")
    grass_function = grass_function.replace(grass_rejection_stats_anchor, grass_rejection_stats_replacement, 1)

    grass_tree_rock_reject_anchor = "     if(dx*dx+dz*dz<radius*radius)return true;"
    grass_tree_rock_reject_replacement = """     if(dx*dx+dz*dz<radius*radius){
      if(activeGrassPlacementRejects){
       if(entry.kind==='tree')activeGrassPlacementRejects.treeClearance++;
       else activeGrassPlacementRejects.rockClearance++;
      }
      return true;
     }"""
    if grass_function.count(grass_tree_rock_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de separación de árboles y rocas.")
    grass_function = grass_function.replace(grass_tree_rock_reject_anchor, grass_tree_rock_reject_replacement, 1)

    grass_trail_reject_anchor = "     if(dx*dx+dz*dz<ref.limitSquared)return true;"
    grass_trail_reject_replacement = """     if(dx*dx+dz*dz<ref.limitSquared){
      if(activeGrassPlacementRejects)activeGrassPlacementRejects.trailClearance++;
      return true;
     }"""
    if grass_function.count(grass_trail_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de separación de caminos.")
    grass_function = grass_function.replace(grass_trail_reject_anchor, grass_trail_reject_replacement, 1)

    grass_settlement_reject_anchor = "     const dx=x-ref.x,dz=z-ref.z;if(dx*dx+dz*dz<ref.limitSquared)return true;"
    grass_settlement_reject_replacement = """     const dx=x-ref.x,dz=z-ref.z;if(dx*dx+dz*dz<ref.limitSquared){
      if(activeGrassPlacementRejects)activeGrassPlacementRejects.settlementClearance++;
      return true;
     }"""
    if grass_function.count(grass_settlement_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de separación de asentamientos.")
    grass_function = grass_function.replace(grass_settlement_reject_anchor, grass_settlement_reject_replacement, 1)

    grass_collider_reject_anchor = "     if(ref.type==='circle'){const radius=ref.r+.25;if(dx*dx+dz*dz<radius*radius)return true;}\n     else if(Math.abs(dx)<ref.hx+.25&&Math.abs(dz)<ref.hz+.25)return true;"
    grass_collider_reject_replacement = """     if(ref.type==='circle'){const radius=ref.r+.25;if(dx*dx+dz*dz<radius*radius){
      if(activeGrassPlacementRejects)activeGrassPlacementRejects.worldColliderClearance++;
      return true;
     }}
     else if(Math.abs(dx)<ref.hx+.25&&Math.abs(dz)<ref.hz+.25){
      if(activeGrassPlacementRejects)activeGrassPlacementRejects.worldColliderClearance++;
      return true;
     }"""
    if grass_function.count(grass_collider_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de colisiones del mundo.")
    grass_function = grass_function.replace(grass_collider_reject_anchor, grass_collider_reject_replacement, 1)

    grass_island_counters_anchor = "   let placed=0,tries=0;"
    grass_island_counters_replacement = """   let placed=0,tries=0;\n   const attemptLimit=want*(hasCentralSettlement?16:8);
   const rejectionCounts={terrainOrSlope:0,occupiedGridCell:0,minimumSpacing:0,treeClearance:0,rockClearance:0,trailClearance:0,settlementClearance:0,worldColliderClearance:0};
   activeGrassPlacementRejects=rejectionCounts;"""
    if grass_function.count(grass_island_counters_anchor) != 1:
        raise SystemExit("No se encontró el contador de intentos por isla.")
    grass_function = grass_function.replace(grass_island_counters_anchor, grass_island_counters_replacement, 1)

    grass_terrain_reject_anchor = "    const sampledGroundY=grassGroundSample(x,z);if(sampledGroundY===null)return false;"
    grass_terrain_reject_replacement = "    const sampledGroundY=grassGroundSample(x,z);if(sampledGroundY===null){rejectionCounts.terrainOrSlope++;return false;}"
    if grass_function.count(grass_terrain_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo del muestreo de terreno.")
    grass_function = grass_function.replace(grass_terrain_reject_anchor, grass_terrain_reject_replacement, 1)

    grass_grid_reject_anchor = "    if(occupiedGridCells[gridCell])return false;"
    grass_grid_reject_replacement = "    if(occupiedGridCells[gridCell]){rejectionCounts.occupiedGridCell++;return false;}"
    if grass_function.count(grass_grid_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de celda de hierba ocupada.")
    grass_function = grass_function.replace(grass_grid_reject_anchor, grass_grid_reject_replacement, 1)

    grass_spacing_reject_anchor = "     const neighbourOffset=neighbourCell*2,sx=x-placedGridPositions[neighbourOffset],sz=z-placedGridPositions[neighbourOffset+1];if(sx*sx+sz*sz<minSpacingSq)return false;"
    grass_spacing_reject_replacement = "     const neighbourOffset=neighbourCell*2,sx=x-placedGridPositions[neighbourOffset],sz=z-placedGridPositions[neighbourOffset+1];if(sx*sx+sz*sz<minSpacingSq){rejectionCounts.minimumSpacing++;return false;}"
    if grass_function.count(grass_spacing_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo de separación entre matas.")
    grass_function = grass_function.replace(grass_spacing_reject_anchor, grass_spacing_reject_replacement, 1)
    grass_attempt_limit_marker = "while(placed<want&&tries<want*8){"
    grass_attempt_limit_replacement = "while(placed<want&&tries<attemptLimit){"
    if grass_function.count(grass_attempt_limit_marker) != 1:
        raise SystemExit("No se encontró el límite único de intentos por isla para integrar el presupuesto de asentamientos.")
    grass_function = grass_function.replace(grass_attempt_limit_marker, grass_attempt_limit_replacement, 1)

    grass_blocked_reject_anchor = "    if(grassPlacementBlocked(x,z))return false;"
    grass_blocked_reject_replacement = "    if(grassPlacementBlocked(x,z))return false;"
    if grass_function.count(grass_blocked_reject_anchor) != 1:
        raise SystemExit("No se encontró el rechazo final de despeje de hierba.")
    grass_function = grass_function.replace(grass_blocked_reject_anchor, grass_blocked_reject_replacement, 1)

    grass_stats_anchor = "   buildGrassIslandStats.push({islandIndex,name:island.name||('ISLA '+(islandIndex+1)),target:want,placed,fillPct:Math.round(placed/Math.max(1,want)*100),occupiedCells:occupiedGridCellCount,totalGridCells,gridPct:Math.min(100,Math.round(occupiedGridCellCount/totalGridCells*100))});"
    grass_stats_replacement = "   buildGrassIslandStats.push({islandIndex,name:island.name||('ISLA '+(islandIndex+1)),target:want,placed,unplaced:Math.max(0,want-placed),attempts:tries,maxAttempts:attemptLimit,attemptBudgetExhausted:placed<want&&tries>=attemptLimit,centralSettlement:hasCentralSettlement,safeLandRadius:Number(safeLandRadius.toFixed(2)),samplingRadius:Number(radius.toFixed(2)),candidateGridFactor,candidateGridSide:gridSide,candidateCellSize:Number(cellSize.toFixed(3)),minSpacingMeters:Number(minSpacing.toFixed(3)),attemptsUsed:tries,attemptLimit,attemptsExhausted:tries>=attemptLimit&&placed<want,rejectionReasons:Object.assign({},rejectionCounts),fillPct:Math.round(placed/Math.max(1,want)*100),occupiedCells:occupiedGridCellCount,totalGridCells,gridPct:Math.min(100,Math.round(occupiedGridCellCount/totalGridCells*100))});"
    if grass_function.count(grass_stats_anchor) != 1:
        raise SystemExit("No se encontró el informe único de cobertura de hierba por isla.")
    grass_function = grass_function.replace(grass_stats_anchor, grass_stats_replacement, 1)

    if "Math.random(" in grass_function or "rand(" in grass_function:
        raise SystemExit("El constructor de hierba conserva una fuente de aleatoriedad no determinista.")
    html = html[:grass_function_start] + grass_function + html[grass_function_end:]
    
    # Publish the generator's measured fill and rejection evidence to the isolated patrol.
    # This is read-only instrumentation; it does not modify placement, clearance or density.
    grass_stream_stats_marker = "islands.push({islandIndex,name:island.name||('ISLA '+(islandIndex+1)),target:stat?.target??null,instances:stat?.placed??null,batches,active:grassStreamActiveIslandIndex===islandIndex});"
    grass_stream_stats_replacement = "islands.push({islandIndex,name:island.name||('ISLA '+(islandIndex+1)),target:stat?.target??null,instances:stat?.placed??null,batches,fillPct:stat?.fillPct??null,gridPct:stat?.gridPct??null,attempts:stat?.attempts??null,maxAttempts:stat?.maxAttempts??null,unplaced:stat?.unplaced??null,attemptBudgetExhausted:stat?.attemptBudgetExhausted===true,rejectionReasons:stat?.rejectionReasons??null,centralSettlement:stat?.centralSettlement===true,safeLandRadius:stat?.safeLandRadius??null,samplingRadius:stat?.samplingRadius??null,candidateGridFactor:stat?.candidateGridFactor??null,candidateGridSide:stat?.candidateGridSide??null,candidateCellSize:stat?.candidateCellSize??null,minSpacingMeters:stat?.minSpacingMeters??null,attemptsUsed:stat?.attemptsUsed??null,attemptLimit:stat?.attemptLimit??null,attemptsExhausted:stat?.attemptsExhausted===true,active:grassStreamActiveIslandIndex===islandIndex});"
    if html.count(grass_stream_stats_marker) != 1:
        raise SystemExit("No se encontró el informe de streaming secuencial de hierba por isla.")
    html = html.replace(grass_stream_stats_marker, grass_stream_stats_replacement, 1)

    # Same-island movement deliberately does not rebuild or recenter the resident field.
    grass_swap_center_marker = "grassStreamActiveIslandIndex=index;grassStreamCenterX=grassCenterX;grassStreamCenterZ=grassCenterZ;"
    grass_swap_center_replacement = "grassStreamActiveIslandIndex=index;grassStreamCenterX=grassCenterX;grassStreamCenterZ=grassCenterZ;"
    if html.count(grass_swap_center_marker) != 1:
        raise SystemExit("No se encontró la actualización única del centro de hierba tras el cambio de isla.")
    html = html.replace(grass_swap_center_marker, grass_swap_center_replacement, 1)

    grass_stream_center_marker = "const targetIsland=land[index],grassCenterX=targetIsland?targetIsland.x:focusX,grassCenterZ=targetIsland?targetIsland.z:focusZ;"
    grass_stream_center_replacement = "const targetIsland=land[index],grassCenterX=Number.isFinite(focusX)?focusX:(targetIsland?targetIsland.x:0),grassCenterZ=Number.isFinite(focusZ)?focusZ:(targetIsland?targetIsland.z:0);"
    if html.count(grass_stream_center_marker) != 1:
        raise SystemExit("No se encontró el centro original del streaming de hierba.")
    html = html.replace(grass_stream_center_marker, grass_stream_center_replacement, 1)

    # Reuse prebuilt island fields; the force flag remains available only for explicit diagnostics.
    grass_same_island_marker = "  const sameIsland=index===grassStreamActiveIslandIndex;\n  if(sameIsland&&!force){grassSameIslandSkipCount++;return;}"
    grass_same_island_replacement = "  const sameIsland=index===grassStreamActiveIslandIndex;\n  if(sameIsland&&!force){grassSameIslandSkipCount++;return;}"
    if html.count(grass_same_island_marker) != 1:
        raise SystemExit("No se encontró el guard único de isla/centro para el streaming de hierba.")
    html = html.replace(grass_same_island_marker, grass_same_island_replacement, 1)


    # The isolated 13-island audit rebuilds the active starter patch, not just remote islands.
    grass_force_stream_signature_marker = "async function streamActiveIslandGrass(index,focusX,focusZ,force=false){"
    grass_force_stream_signature_replacement = "async function streamActiveIslandGrass(index,focusX,focusZ,force=false){"
    if html.count(grass_force_stream_signature_marker) != 1:
        raise SystemExit("No se encontró la firma única del streaming de hierba para habilitar reconstrucción forzada.")
    html = html.replace(grass_force_stream_signature_marker, grass_force_stream_signature_replacement, 1)
    grass_force_stream_probe_marker = "if(islandIndex!==grassStreamActiveIslandIndex)await streamActiveIslandGrass(islandIndex,island.x,island.z);"
    grass_force_stream_probe_replacement = "if(islandIndex!==grassStreamActiveIslandIndex)await streamActiveIslandGrass(islandIndex,island.x,island.z);"
    if html.count(grass_force_stream_probe_marker) != 1:
        raise SystemExit("No se encontró el recorrido único de streaming de hierba para reconstruir cada isla.")
    html = html.replace(grass_force_stream_probe_marker, grass_force_stream_probe_replacement, 1)


    grass_visibility_cache_marker = "const qualityGrassLodBatches=[];let qualityGrassLodAccumulator=0,qualityGrassVisibleBatchCount=0;"
    grass_visibility_cache_replacement = "const qualityGrassLodBatches=[];const qualityGrassBatchesByIsland=new Map();let grassLastVisibilityIslandIndex=-2;let qualityGrassLodAccumulator=0,qualityGrassVisibleBatchCount=0;"
    if html.count(grass_visibility_cache_marker) != 1:
        raise SystemExit("No se encontró el registro único de lotes de hierba para agrupar por isla.")
    html = html.replace(grass_visibility_cache_marker, grass_visibility_cache_replacement, 1)

    grass_batch_publish_marker = "qualityGrassLodBatches.push(...buildGrassBatches);"
    grass_batch_publish_replacement = """qualityGrassLodBatches.push(...buildGrassBatches);
  for(const batch of buildGrassBatches){
   let islandBatches=qualityGrassBatchesByIsland.get(batch.islandIndex);
   if(!islandBatches){islandBatches=[];qualityGrassBatchesByIsland.set(batch.islandIndex,islandBatches);}
   islandBatches.push(batch);
  }"""
    if html.count(grass_batch_publish_marker) != 1:
        raise SystemExit("No se encontró la publicación única de lotes de hierba para agrupar por isla.")
    html = html.replace(grass_batch_publish_marker, grass_batch_publish_replacement, 1)

    stream_grass_batch_marker = "qualityGrassLodBatches.push(...stagedGrass.batches);"
    stream_grass_batch_replacement = "qualityGrassLodBatches.push(...stagedGrass.batches);qualityGrassBatchesByIsland.clear();if(stagedGrass.batches.length)qualityGrassBatchesByIsland.set(index,stagedGrass.batches);"
    if html.count(stream_grass_batch_marker) != 1:
        raise SystemExit("No se encontró el intercambio único de lotes de hierba transmitidos.")
    html = html.replace(stream_grass_batch_marker,stream_grass_batch_replacement,1)

    grass_recenter_marker = """  const sameIsland=currentIsland===grassStreamActiveIslandIndex;
  if(!sameIsland&&!grassStreamPromise){
   grassStreamPromise=streamActiveIslandGrass(currentIsland,focus.x,focus.z).catch(error=>{console.error('No se pudo cargar la hierba cercana de la isla activa:',error);}).finally(()=>{grassStreamPromise=null;});
  }
  let visible=0;
  const visibleGrassIslandIndex=grassStreamPromise?grassStreamActiveIslandIndex:currentIsland;"""
    grass_recenter_replacement = """  const sameIsland=currentIsland===grassStreamActiveIslandIndex;
  if(!sameIsland&&!grassStreamPromise){
   grassStreamPromise=streamActiveIslandGrass(currentIsland,focus.x,focus.z).catch(error=>{console.error('No se pudo cambiar la cobertura de hierba de la isla activa:',error);}).finally(()=>{grassStreamPromise=null;});
  }
  let visible=0;
  const visibleGrassIslandIndex=grassStreamPromise?grassStreamActiveIslandIndex:currentIsland;"""
    if html.count(grass_recenter_marker) != 1:
        raise SystemExit("No se encontró el único punto de streaming de hierba que debía quedar libre de cargas durante la partida.")
    html = html.replace(grass_recenter_marker, grass_recenter_replacement, 1)

    grass_lod_runtime_marker = """  for(const batch of qualityGrassLodBatches){
   const show=batch.islandIndex===visibleGrassIslandIndex;
   if(batch.mesh.isVisible!==show)batch.mesh.isVisible=show;
   if(show)visible++;
  }"""
    grass_lod_runtime_replacement = """  const viewFocus=scene.activeCamera&&scene.activeCamera.position?scene.activeCamera.position:focus;
  for(const batch of (qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)||[])){
   const show=batch.islandIndex===visibleGrassIslandIndex;
   if(show){
    const nextLod=batch.selectLod(batch.x,batch.z,viewFocus.x,viewFocus.z,batch.lod);
    if(nextLod!==batch.lod){
     batch.lodVertexData[nextLod].applyToMesh(batch.mesh);
     batch.mesh.thinInstanceRefreshBoundingInfo(true);
     batch.lod=nextLod;
     window.__ELSN_GRASS_LOD_TRANSITIONS__=(window.__ELSN_GRASS_LOD_TRANSITIONS__||0)+1;
    }
   }
   if(batch.mesh.isVisible!==show)batch.mesh.isVisible=show;
   if(show)visible++;
  }"""
    if html.count(grass_lod_runtime_marker) != 1:
        raise SystemExit("No se encontró el bucle de visibilidad de lotes para LOD por distancia.")
    html = html.replace(grass_lod_runtime_marker, grass_lod_runtime_replacement, 1)


    # The built page replaces the legacy source loop with the native Babylon flight controller below.
    # Do not patch wing speed in the source loop: its body is removed as one block and the
    # advanced controller owns trajectory, pitch, bank, glide and native wing animation.
    gull_motion_start_marker = """  // Coast gulls circle above the water, with a slow wing beat.
  ambientBirds.forEach(b=>{"""
    gull_motion_end_marker = """
  }
  updateIslandInvasion(dt);"""
    if html.count(gull_motion_start_marker) != 1:
        raise SystemExit("No se encontró el inicio único del bucle original de vuelo de gaviotas.")
    gull_motion_start = html.index(gull_motion_start_marker)
    gull_motion_end = html.index(gull_motion_end_marker, gull_motion_start)
    gull_motion_source = html[gull_motion_start:gull_motion_end]
    if gull_motion_source.count("ambientBirds.forEach(b=>{") != 1 or not gull_motion_source.rstrip().endswith("});"):
        raise SystemExit("El bloque original de vuelo de gaviotas no tiene límites seguros para sustituirlo.")
    gull_motion_replacement = "  // 0.6.366: el controlador Babylon avanzado actualiza vuelo y animaciones nativas de gaviotas."
    html = html[:gull_motion_start] + gull_motion_replacement + html[gull_motion_end:]

    # Move expensive terrestrial-fauna decisions and collision/terrain validation to
    # a distance-aware cadence. Root motion is still integrated on every frame, while
    # the skinned animation groups keep running at the render rate.
    wildlife_update_marker = "function updateWildlife(dt){"
    wildlife_update_end_marker = " // 0.6.195: la cubierta vegetal queda despejada de caminos y campamentos."
    wildlife_update_replacement = """const wildlifeReadinessRecords=[];const wildlifeSteeringOffsets=[0,.22,-.22,.44,-.44,.70,-.70,1.0,-1.0,1.42,-1.42,Math.PI];const wildlifeUpdatePerfSamples=new Float32Array(120);let wildlifeUpdatePerfCursor=0,wildlifeUpdatePerfCount=0,wildlifeUpdatePerfLastMs=0,wildlifeUpdatePerfMaxMs=0,wildlifeUpdatePerfTicks=0,wildlifeAiDecisionTicks=0,wildlifeGroundChecks=0,wildlifeCollisionChecks=0;
function wildlifeUpdatePerfSnapshot(){
 const values=[];for(let i=0;i<wildlifeUpdatePerfCount;i++)values.push(wildlifeUpdatePerfSamples[i]);values.sort((a,b)=>a-b);
 const at=p=>values.length?Number(values[Math.min(values.length-1,Math.floor((values.length-1)*p))].toFixed(3)):null;
 const byKind={deer:0,stag:0,wolf:0};for(const animal of ambientFauna)if(byKind[animal.kind]!==undefined)byKind[animal.kind]++;
 const rigs=ambientFauna.map(animal=>({
  id:String(animal.root&&animal.root.name||''),
  kind:animal.kind,
  skinningMode:animal.skinningMode||'unknown',
  meshCount:animal.meshCount,
  skinnedVertices:animal.skinnedVertexCount,
  bones:animal.skeletonBoneCount,
  activeAnimation:animal.activeMode||'idle',
  playingGroups:(animal.groups||[]).filter(group=>group&&group.isPlaying).length,
  position:animal.root&&animal.root.position?{x:Number(animal.root.position.x.toFixed(3)),y:Number(animal.root.position.y.toFixed(3)),z:Number(animal.root.position.z.toFixed(3))}:null,
  bodyCenterOffset:animal.bodyCenterOffset||null,collisionRadius:animal.collisionRadius,
  velocity:{x:Number((Number(animal._wildlifeVelocityX)||0).toFixed(3)),z:Number((Number(animal._wildlifeVelocityZ)||0).toFixed(3))},
  movementAccepted:animal._wildlifeLastMoveAccepted===true,blockedReason:animal._wildlifeLastMoveBlockedReason||null
 }));
 return {samples:wildlifeUpdatePerfCount,ticks:wildlifeUpdatePerfTicks,lastMs:wildlifeUpdatePerfLastMs,p50Ms:at(.50),p95Ms:at(.95),p99Ms:at(.99),maxMs:Number(wildlifeUpdatePerfMaxMs.toFixed(3)),aiDecisionTicks:wildlifeAiDecisionTicks,groundChecks:wildlifeGroundChecks,collisionChecks:wildlifeCollisionChecks,playerCollisionChecks:wildlifePlayerCollisionChecks,playerCollisionBlocks:wildlifePlayerCollisionBlocks,decisionsPerSecond:Number((wildlifeAiDecisionTicks/Math.max(.001,elapsed/1000)).toFixed(2)),requested:wildlifeSpawnSpecs.length,loaded:ambientFauna.length,byKind,rigs,readiness:wildlifeReadinessRecords.slice(),complete:ambientFauna.length===wildlifeSpawnSpecs.length};
}
window.__ELSN_WILDLIFE_DIAGNOSTICS__=Object.freeze({
 getSnapshot:wildlifeUpdatePerfSnapshot,
 blocksPlayerAt:(x,z,radius=.75)=>wildlifeBlocksPlayerAt(Number(x),Number(z),Number(radius)||.75),
 setNormalWander:(actorId,enabled)=>{
  if(!testModeEnabled)return {ok:false,reason:'test-mode-required'};
  const animal=ambientFauna.find(entry=>entry?.root?.name===actorId&&entry.root&&!entry.root.isDisposed?.());
  if(!animal)return {ok:false,reason:'animal-not-found'};
  if(enabled===true){
   const focus=onShip?ship.position:player.root.position;
   animal.flee=3.2;animal.wandering=true;animal.wanderTimer=120;animal.turnTimer=120;
   animal.heading=Math.atan2(animal.root.position.x-focus.x,animal.root.position.z-focus.z);
   animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
   animal._wildlifeNextDecisionAt=0;animal._wildlifeLastDecisionAt=elapsed;
   animal._wildlifeLastMoveAccepted=false;animal._wildlifeLastMoveBlockedReason='awaiting-normal-ai-decision';
  }else{
   animal.flee=0;animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
   animal._wildlifeLastMoveAccepted=false;animal._wildlifeNextDecisionAt=elapsed+1;
   playWildlifeAnimation(animal,'idle');
  }
  return {ok:true,kind:animal.kind,mode:enabled?'normal-ai-flee':'idle',heading:animal.heading};
 }
});
function updateWildlife(dt){
   const wildlifeStarted=performance.now();
   if(!ambientFauna.length){
    const cost=performance.now()-wildlifeStarted;wildlifeUpdatePerfSamples[wildlifeUpdatePerfCursor]=cost;wildlifeUpdatePerfCursor=(wildlifeUpdatePerfCursor+1)%wildlifeUpdatePerfSamples.length;wildlifeUpdatePerfCount=Math.min(wildlifeUpdatePerfSamples.length,wildlifeUpdatePerfCount+1);wildlifeUpdatePerfLastMs=Number(cost.toFixed(3));wildlifeUpdatePerfMaxMs=Math.max(wildlifeUpdatePerfMaxMs,cost);wildlifeUpdatePerfTicks++;return;
   }
   const focus=onShip?ship.position:player.root.position,now=elapsed;
   const frameDt=Math.max(0,Math.min(.08,Number(dt)||0));
   for(const animal of ambientFauna){
    const homeIsland=land[animal.homeIslandIndex],root=animal.root;
    if(!homeIsland||!root)continue;
    const nextDecision=Number(animal._wildlifeNextDecisionAt)||0;
    if(animal.captureWalkTest===true){
     // Deterministic, collision-checked walk corridor used only by the read-only ?test=1 capture.
     // It uses the same world update, per-frame root integration and real Walk AnimationGroup as gameplay.
     let heading=Number(animal.heading)||0;const speed=WILDLIFE_MODEL_DEFS[animal.kind].walkSpeed;
     const step=Math.max(.0005,speed*frameDt);
     let selectedHeading=null;
     for(const offset of wildlifeSteeringOffsets){
      const candidateHeading=heading+offset,nx=root.position.x+Math.sin(candidateHeading)*step,nz=root.position.z+Math.cos(candidateHeading)*step;
      wildlifeGroundChecks++;
      if(!isSafeIslandGroundPoint(homeIsland,nx,nz,Infinity,1.05,.52))continue;
      wildlifeCollisionChecks++;
      if(!canWildlifeMoveForAnimal(animal,nx,nz))continue;
      selectedHeading=candidateHeading;break;
     }
     if(selectedHeading!==null){
      heading=selectedHeading;animal.heading=heading;
      animal._wildlifeVelocityX=Math.sin(heading)*speed;animal._wildlifeVelocityZ=Math.cos(heading)*speed;
      animal._wildlifeLastMoveAccepted=true;animal._wildlifeLastMoveBlockedReason=null;
      playWildlifeAnimation(animal,'walk');
     }else{
      animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
      animal._wildlifeLastMoveAccepted=false;animal._wildlifeLastMoveBlockedReason='no-safe-neighbor';
      playWildlifeAnimation(animal,'idle');
     }
     root.rotation.y=heading;
     root.position.y=terrainHeightOnIsland(homeIsland,root.position.x,root.position.z)+animal.groundOffset;
    }else if(now>=nextDecision){
     wildlifeAiDecisionTicks++;
     const lastDecision=Number(animal._wildlifeLastDecisionAt);
     const decisionDt=Number.isFinite(lastDecision)?Math.max(.016,Math.min(.25,now-lastDecision)):.05;
     const dx=focus.x-root.position.x,dz=focus.z-root.position.z,distanceSquared=dx*dx+dz*dz;
     const near=distanceSquared<4900,mid=distanceSquared<22500;
     const decisionInterval=isTouchDevice
      ?(isPerformanceMode?(near?.12:(mid?.22:.40)):(near?.10:(mid?.18:.32)))
      :(near?.075:(mid?.14:.24));
     animal._wildlifeLastDecisionAt=now;
     animal._wildlifeNextDecisionAt=now+decisionInterval;
     animal.flee=distanceSquared<196?Math.max(animal.flee,3.2):Math.max(0,animal.flee-decisionDt);
     if(animal.flee>0&&distanceSquared>.0001)animal.heading=Math.atan2(-dx,-dz);
     else{
      animal.turnTimer-=decisionDt;animal.wanderTimer-=decisionDt;
      if(animal.turnTimer<=0){animal.turnTimer=rand(2.5,6.5);animal.heading+=rand(-.72,.72);}
      if(animal.wanderTimer<=0){animal.wanderTimer=rand(2,5.5);animal.wandering=Math.random()<.58;}
     }
     if(distanceSquared>(isTouchDevice?13225:27225)){
      animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
      animal._wildlifeLastMoveAccepted=false;animal._wildlifeLastMoveBlockedReason='outside-active-simulation-range';
      if(animal.activeAnimation){(animal.groups||[]).forEach(group=>{try{group.stop();}catch(_){}});animal.activeAnimation=null;animal.activeMode='distance-idle';}
     }else{
      const moving=animal.flee>0||animal.wandering;
      const speed=animal.flee>0?WILDLIFE_MODEL_DEFS[animal.kind].runSpeed:WILDLIFE_MODEL_DEFS[animal.kind].walkSpeed;
      if(!moving){
       animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
       animal._wildlifeLastMoveAccepted=false;animal._wildlifeLastMoveBlockedReason=null;
       playWildlifeAnimation(animal,'idle');
      }else{
       const moveWindow=Math.max(.075,Math.min(.24,Math.max(decisionInterval,decisionDt)));
       const step=speed*moveWindow;
       let selectedHeading=null,blockedBy='terrain-or-collider';
       for(const offset of wildlifeSteeringOffsets){
        const candidateHeading=animal.heading+offset,nx=root.position.x+Math.sin(candidateHeading)*step,nz=root.position.z+Math.cos(candidateHeading)*step;
        wildlifeGroundChecks++;
        if(!isSafeIslandGroundPoint(homeIsland,nx,nz,Infinity,1.05,.52)){blockedBy='unsafe-ground';continue;}
        wildlifeCollisionChecks++;
        if(!canWildlifeMoveForAnimal(animal,nx,nz)){blockedBy='occupied-by-world-or-animal';continue;}
        const frameProbeX=root.position.x+Math.sin(candidateHeading)*speed*frameDt;
        const frameProbeZ=root.position.z+Math.cos(candidateHeading)*speed*frameDt;
        if(!tryLandSegment(root.position.x,root.position.z,frameProbeX,frameProbeZ,animal.collisionRadius,animal)){blockedBy='blocked-by-collision-resolver';continue;}
        selectedHeading=candidateHeading;break;
       }
       if(selectedHeading!==null){
        animal.heading=selectedHeading;
        animal._wildlifeVelocityX=Math.sin(selectedHeading)*speed;
        animal._wildlifeVelocityZ=Math.cos(selectedHeading)*speed;
        animal._wildlifeLastMoveAccepted=true;animal._wildlifeLastMoveBlockedReason=null;
        playWildlifeAnimation(animal,animal.flee>0?'run':'walk');
       }else{
        // Stop the gait when no collision-free displacement exists; never animate walking in place.
        animal.heading+=Math.PI*rand(.55,1.45);animal.turnTimer=.35;animal.wanderTimer=.45;
        animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
        animal._wildlifeLastMoveAccepted=false;animal._wildlifeLastMoveBlockedReason=blockedBy;
        playWildlifeAnimation(animal,'idle');
       }
      }
     }
     root.rotation.y=animal.heading;
     root.position.y=terrainHeightOnIsland(homeIsland,root.position.x,root.position.z)+animal.groundOffset;
    }
    const vx=Number(animal._wildlifeVelocityX)||0,vz=Number(animal._wildlifeVelocityZ)||0;
    if(vx||vz){
     const nextX=root.position.x+vx*frameDt,nextZ=root.position.z+vz*frameDt;
     const groundSafe=isSafeIslandGroundPoint(homeIsland,nextX,nextZ,Infinity,1.05,.52);
     const segmentClear=groundSafe&&tryLandSegment(root.position.x,root.position.z,nextX,nextZ,animal.collisionRadius,animal);
     if(segmentClear){
      root.position.x=nextX;root.position.z=nextZ;
     }else{
      // The coarse steering probe can miss a tree/building or terrain edge that
      // the full movement resolver catches. Re-route immediately instead of
      // leaving a healthy animal stopped until a later AI decision.
      let recoveredHeading=null;
      const recoverySpeed=animal.flee>0?WILDLIFE_MODEL_DEFS[animal.kind].runSpeed:WILDLIFE_MODEL_DEFS[animal.kind].walkSpeed;
      for(const offset of wildlifeSteeringOffsets.slice(1)){
       const candidateHeading=animal.heading+offset;
       const candidateX=root.position.x+Math.sin(candidateHeading)*recoverySpeed*frameDt;
       const candidateZ=root.position.z+Math.cos(candidateHeading)*recoverySpeed*frameDt;
       if(!isSafeIslandGroundPoint(homeIsland,candidateX,candidateZ,Infinity,1.05,.52))continue;
       if(!canWildlifeMoveForAnimal(animal,root.position.x+Math.sin(candidateHeading)*recoverySpeed*.12,root.position.z+Math.cos(candidateHeading)*recoverySpeed*.12))continue;
       if(!tryLandSegment(root.position.x,root.position.z,candidateX,candidateZ,animal.collisionRadius,animal))continue;
       recoveredHeading=candidateHeading;break;
      }
      if(recoveredHeading!==null){
       animal.heading=recoveredHeading;
       animal._wildlifeVelocityX=Math.sin(recoveredHeading)*recoverySpeed;
       animal._wildlifeVelocityZ=Math.cos(recoveredHeading)*recoverySpeed;
       animal._wildlifeLastMoveAccepted=true;
       animal._wildlifeLastMoveBlockedReason='replanned-after-integration-block';
       root.rotation.y=recoveredHeading;
       playWildlifeAnimation(animal,animal.flee>0?'run':'walk');
      }else{
       animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;
       animal._wildlifeLastMoveAccepted=false;
       animal._wildlifeLastMoveBlockedReason=groundSafe?'blocked-during-integration':'unsafe-ground-during-integration';
       playWildlifeAnimation(animal,'idle');
      }
     }
    }
    // Heading rotation is written only when an AI decision changes it above.
    // Reassigning the same rotation every render frame dirties the transform needlessly.
   }
   const wildlifeCost=performance.now()-wildlifeStarted;
   wildlifeUpdatePerfSamples[wildlifeUpdatePerfCursor]=wildlifeCost;
   wildlifeUpdatePerfCursor=(wildlifeUpdatePerfCursor+1)%wildlifeUpdatePerfSamples.length;
   wildlifeUpdatePerfCount=Math.min(wildlifeUpdatePerfSamples.length,wildlifeUpdatePerfCount+1);
   wildlifeUpdatePerfLastMs=Number(wildlifeCost.toFixed(3));
   wildlifeUpdatePerfMaxMs=Math.max(wildlifeUpdatePerfMaxMs,wildlifeCost);
   wildlifeUpdatePerfTicks++;
  }"""
    if html.count(wildlife_update_marker) != 1 or html.count(wildlife_update_end_marker) != 1:
        raise SystemExit("No se encontró un bloque único de actualización de fauna para limitar sus decisiones.")
    wildlife_start = html.index(wildlife_update_marker)
    wildlife_end = html.index(wildlife_update_end_marker, wildlife_start)
    if not html[wildlife_start:wildlife_end].rstrip().endswith("}"):
        raise SystemExit("El bloque original de fauna no termina con una llave de cierre válida.")
    html = html[:wildlife_start] + wildlife_update_replacement + "\n " + html[wildlife_end:]

    gull_failure_marker = "console.warn('Fauna obligatoria: las gaviotas GLB no se pudieron completar antes de entrar:',err);"
    gull_loader_start = html.find("async function loadRiggedCoastalGulls(")
    gull_loader_end = html.find(chr(10) + " // Partículas reutilizables", gull_loader_start)
    gull_loader_body = html[gull_loader_start:gull_loader_end] if gull_loader_start >= 0 and gull_loader_end > gull_loader_start else ""
    if html.count(gull_failure_marker) != 1 or "throw err;" not in gull_loader_body:
        raise SystemExit("La bandada de cinco gaviotas es obligatoria: cualquier fallo debe propagarse y bloquear la entrada hasta completar la carga.")

    # Make loader percentages reflect the actual ordered stages rather than jumping backwards.
    for old, new, label in (
        ("setLoadingProgress(94,'Cargando fauna salvaje 3D…');", "setLoadingProgress(88,'Cargando fauna salvaje 3D…');", "inicio de fauna"),
        ("setLoadingProgress(96,loaded?'Fauna nórdica preparada.':'Se conserva la reserva de fauna; no se importó ningún cuerpo animal completo.');", "setLoadingProgress(90,'Fauna terrestre preparada.');", "fin de fauna terrestre"),
        ("responseBlobWithProgress(response,'Cargando modelo animal · '+kind.toUpperCase(),68,70)", "responseBlobWithProgress(response,'Cargando modelo animal · '+kind.toUpperCase(),88,90)", "progreso de fauna terrestre"),
        ("responseBlobWithProgress(response,'Cargando fauna alada · gaviotas',68,70)", "responseBlobWithProgress(response,'Cargando fauna alada · gaviotas',90,92)", "progreso de gaviotas"),
    ):
        if html.count(old) != 1:
            raise SystemExit("No se encontró exactamente una actualización de progreso: "+label)
        html = html.replace(old, new, 1)

    startup_coast_warmup_code = """ if(!coastalReferenceMode){
  const startupCoastWarmupStartedAt=performance.now();
  const coastParams=new URLSearchParams(window.location.search);
  const coastDiagnosticsEnabled=coastParams.get('debug')==='1'||coastParams.get('test')==='1'||coastParams.get('profile')==='1';
  const coastBudgetMs=8000;
  let coastDeadlineExceeded=false;
  let coastAborted=false;
  let coastCompilePromise=null;
  let coastCompileGeneration=0;
  let coastOriginalRenderList=null;
  const coastReport={
   schema:2,status:'pending',budgetMs:coastBudgetMs,islandIndex:null,
   stages:[],waits:[],checks:null,errors:[],deadlineExceeded:false,
   shaderCompile:{status:'not-started',parallelExtensionSupported:false,materialCount:0,compiledCount:0,failedMaterials:[],durationMs:null,attempts:0,maxAttempts:2,timeoutMs:4000},
   startedAt:startupCoastWarmupStartedAt,updatedAt:startupCoastWarmupStartedAt
  };
  window.__ELSN_INITIAL_COAST_WARMUP__=coastReport;
  const coastMark=(name,phase)=>{try{performance.mark('elsn:coast:'+name+':'+phase);}catch(_){}};
  const coastMeasure=(name,startedAt,status,error)=>{
   const endedAt=performance.now(),durationMs=Number((endedAt-startedAt).toFixed(2));
   coastReport.stages.push({name,status,durationMs,error:error||null});
   coastReport.updatedAt=endedAt;
   coastMark(name,'end');
   try{performance.measure('elsn:coast:'+name,'elsn:coast:'+name+':start','elsn:coast:'+name+':end');performance.clearMarks('elsn:coast:'+name+':start');performance.clearMarks('elsn:coast:'+name+':end');performance.clearMeasures('elsn:coast:'+name);}catch(_){}
   return durationMs;
  };
  const runCoastStage=async(name,work)=>{
   const startedAt=performance.now();coastMark(name,'start');
   try{
    const value=work();
    const resolved=value&&typeof value.then==='function'?await value:value;
    coastMeasure(name,startedAt,'complete',null);
    return resolved;
   }catch(error){
    const message=String(error&&error.message||error).slice(0,240);
    coastReport.errors.push({stage:name,message});
    coastMeasure(name,startedAt,'error',message);
    return null;
   }
  };
  const yieldStartupCoastFrame=(label)=>new Promise(resolve=>{
   const startedAt=performance.now();let settled=false;
   const finish=reason=>{if(settled)return;settled=true;const durationMs=Number((performance.now()-startedAt).toFixed(2));coastReport.waits.push({label,durationMs,reason});coastReport.updatedAt=performance.now();resolve({durationMs,reason});};
   try{requestAnimationFrame(()=>finish('animation-frame'));}catch(_){finish('raf-unavailable');}
   setTimeout(()=>finish('90ms-fallback'),90);
  });
  const resourceState=(resource,label)=>{
   if(!resource)return {ready:false,reason:'no creado: '+label};
   try{if(typeof resource.isDisposed==='function'&&resource.isDisposed())return {ready:false,reason:'objeto eliminado: '+label};}catch(_){}
   let enabled=null;try{if(typeof resource.isEnabled==='function')enabled=!!resource.isEnabled();}catch(_){}
   return {ready:true,reason:null,type:resource.constructor&&resource.constructor.name||typeof resource,enabled};
  };
  const updateCoastChecks=()=>{
   const index=Number.isInteger(coastReport.islandIndex)?coastReport.islandIndex:activeBeachIslandIndex;
   const seabed=resourceState(index>=0?coastalSeabedMeshes[index]:null,'fondo marino de isla '+index);
   const beach=resourceState(index>=0?livingBeachLayers[index]:null,'capa de playa de isla '+index);
   const foamItem=Array.isArray(tidalFoamMeshes)?tidalFoamMeshes.find(item=>item&&item.index===index):null;
   const foam=foamItem?resourceState(foamItem.mesh||foamItem.root||foamItem,'espuma de isla '+index):{ready:false,reason:'no existe entrada de espuma para la isla '+index};
   let reflection;
   if(isPerformanceMode){reflection={ready:true,reason:'no aplica: perfil Rendimiento no crea espejo de agua'};}
   else if(!nordicWaterMirror){reflection={ready:false,reason:'nordicWaterMirror no está creado'};}
   else if(activeWaterReflectionIslandIndex!==index){reflection={ready:false,reason:'isla del reflejo '+activeWaterReflectionIslandIndex+' distinta de la isla activa '+index};}
   else if(coastReport.shaderCompile.status==='deferred'&&!coastReport.reflectionTemporarilyDisabled&&Array.isArray(nordicWaterMirror.renderList)&&nordicWaterMirror.renderList.length){reflection={ready:true,reason:null,meshCount:nordicWaterMirror.renderList.length,shaderCompile:'deferred',shaderWarmupComplete:false,runtimeFallback:'Babylon native compilation'};}
   else if(!['ready','not-required'].includes(coastReport.shaderCompile.status)){reflection={ready:false,reason:'compilación de materiales del reflejo '+coastReport.shaderCompile.status};}
   else if(!nordicWaterMirror.renderList||!nordicWaterMirror.renderList.length){reflection={ready:false,reason:'lista de geometrías del espejo vacía'};}
   else{reflection={ready:true,reason:null,meshCount:nordicWaterMirror.renderList.length,shaderCompile:coastReport.shaderCompile.status};}
   coastReport.checks={seabed:{label:'Fondo marino',...seabed},beach:{label:'Playa',...beach},foam:{label:'Espuma',...foam},reflection:{label:'Reflejo',...reflection}};
   coastReport.checks.allReady=Object.values(coastReport.checks).filter(item=>item&&typeof item==='object'&&'ready'in item).every(item=>item.ready);
   coastReport.updatedAt=performance.now();
   return coastReport.checks;
  };
  const setCoastReflectionEnabled=enabled=>{
   if(!nordicWaterMirror)return;
   if(!Object.prototype.hasOwnProperty.call(coastReport,'reflectionOriginalLevel'))coastReport.reflectionOriginalLevel=Number.isFinite(Number(nordicWaterMirror.level))?Number(nordicWaterMirror.level):1;
   if(!Object.prototype.hasOwnProperty.call(coastReport,'reflectionOriginalRefreshRate'))coastReport.reflectionOriginalRefreshRate=Number.isFinite(Number(nordicWaterMirror.refreshRate))?Number(nordicWaterMirror.refreshRate):(isTouchDevice?12:8);
   if(!enabled&&Array.isArray(nordicWaterMirror.renderList)&&nordicWaterMirror.renderList.length)coastOriginalRenderList=nordicWaterMirror.renderList.slice();
   nordicWaterMirror.level=enabled?coastReport.reflectionOriginalLevel:0;
   if(enabled&&Array.isArray(coastOriginalRenderList))nordicWaterMirror.renderList=coastOriginalRenderList.slice();
   else if(!enabled)nordicWaterMirror.renderList=[];
   if(enabled)coastOriginalRenderList=null;
   nordicWaterMirror.refreshRate=enabled?coastReport.reflectionOriginalRefreshRate:0;
   coastReport.reflectionTemporarilyDisabled=!enabled;
  };
  const startReflectionShaderWarmup=()=>{
   const compileState=coastReport.shaderCompile;
   if(compileState.status==='ready'||compileState.status==='not-required')return Promise.resolve(true);
   if(compileState.status==='pending'&&coastCompilePromise)return coastCompilePromise;
   if(isPerformanceMode||!nordicWaterMirror){compileState.status='not-required';return Promise.resolve(true);}
   const list=Array.isArray(nordicWaterMirror.renderList)?nordicWaterMirror.renderList:[];
   const targets=new Map();
   for(const mesh of list){const material=mesh&&mesh.material;if(material&&typeof material.forceCompilationAsync==='function'&&!targets.has(material))targets.set(material,mesh);}
   let parallelExtension=null;
   try{parallelExtension=graphicsContext&&graphicsContext.getExtension?graphicsContext.getExtension('KHR_parallel_shader_compile'):null;}catch(_){}
   compileState.parallelExtensionSupported=!!parallelExtension;
   compileState.materialCount=targets.size;
   if(!targets.size){compileState.status='not-required';compileState.durationMs=0;return Promise.resolve(true);}
   const maxAttempts=Math.max(1,Number(compileState.maxAttempts)||2);
   if((Number(compileState.attempts)||0)>=maxAttempts){
    compileState.status='deferred';
    compileState.exhausted=true;
    setCoastReflectionEnabled(true);
    updateCoastChecks();
    return Promise.resolve(false);
   }
   const attempt=++coastCompileGeneration;
   compileState.attempts=attempt;
   setCoastReflectionEnabled(false);
   compileState.status='pending';
   const startedAt=performance.now();
   const entries=Array.from(targets.entries());
   const compileWork=(async()=>{
    let compiledCount=0;
    const failedMaterials=[];
    try{
     for(let offset=0;offset<entries.length;offset+=4){
      const batch=entries.slice(offset,offset+4);
      const outcomes=await Promise.all(batch.map(async([material,mesh])=>{
       try{await material.forceCompilationAsync(mesh);return {ok:true};}
       catch(error){
        const name=String(material.name||material.id||'material-'+(offset+1)).slice(0,100);
        return {ok:false,name,error:String(error&&error.message||error).slice(0,180)};
       }
      }));
      compiledCount+=outcomes.filter(result=>result.ok).length;
      failedMaterials.push(...outcomes.filter(result=>!result.ok).map(result=>({name:result.name,error:result.error})));
      if(outcomes.some(result=>!result.ok))throw new Error('Uno o más materiales no completaron forceCompilationAsync.');
     }
     if(attempt!==coastCompileGeneration)return false;
     compileState.compiledCount=compiledCount;
     compileState.failedMaterials=failedMaterials;
     compileState.status='ready';
     compileState.durationMs=Number((performance.now()-startedAt).toFixed(2));
     setCoastReflectionEnabled(true);
     updateCoastChecks();
     if(coastReport.checks&&coastReport.checks.allReady)coastReport.status='ready';
     coastReport.updatedAt=performance.now();
     return true;
    }catch(error){
     if(attempt!==coastCompileGeneration)return false;
     compileState.compiledCount=compiledCount;
     compileState.failedMaterials=failedMaterials;
     const message=String(error&&error.message||error).slice(0,240);
     compileState.error=message;
     compileState.durationMs=Number((performance.now()-startedAt).toFixed(2));
     coastReport.errors.push({stage:'forceCompilationAsync',message});
     if(attempt>=maxAttempts){
      compileState.status='deferred';
      compileState.exhausted=true;
      setCoastReflectionEnabled(true);
     }else{
      compileState.status='failed';
      setCoastReflectionEnabled(false);
     }
     updateCoastChecks();
     coastReport.updatedAt=performance.now();
     return false;
    }
   })();
   let timeoutId=null;
   let attemptPromise=null;
   const timeoutWork=new Promise(resolve=>{
    timeoutId=setTimeout(()=>resolve('timeout'),Math.max(1000,Number(compileState.timeoutMs)||4000));
   });
   attemptPromise=Promise.race([compileWork,timeoutWork]).then(result=>{
    if(result==='timeout'&&attempt===coastCompileGeneration){
     compileState.status='deferred';
     compileState.timeoutCount=(Number(compileState.timeoutCount)||0)+1;
     compileState.durationMs=Number((performance.now()-startedAt).toFixed(2));
     compileState.warning='La compilación asíncrona superó su plazo; se reactiva el espejo y se permite la compilación normal en segundo plano.';
     if(attempt>=maxAttempts)compileState.exhausted=true;
     setCoastReflectionEnabled(true);
     updateCoastChecks();
     coastReport.updatedAt=performance.now();
     return false;
    }
    return result===true;
   }).finally(()=>{
    if(timeoutId!==null)clearTimeout(timeoutId);
    if(coastCompilePromise===attemptPromise)coastCompilePromise=null;
   });
   coastCompilePromise=attemptPromise;
   return attemptPromise;
  };
  if(coastDiagnosticsEnabled&&!window.__ELSN_FRAME_DIAGNOSTICS__){
   const frameState={enabled:true,supportedTypes:[],unsupportedTypes:[],entries:[],maxDurationMs:0,observers:[]};
   const supported=typeof PerformanceObserver!=='undefined'?Array.from(PerformanceObserver.supportedEntryTypes||[]):[];
   for(const type of ['long-animation-frame','longtask']){
    if(!supported.includes(type)){frameState.unsupportedTypes.push(type);continue;}
    try{
     const observer=new PerformanceObserver(list=>{
      for(const entry of list.getEntries()){
       const scripts=Array.isArray(entry.scripts)?entry.scripts.slice(0,8).map(script=>({sourceURL:String(script.sourceURL||'').slice(0,180),sourceFunctionName:String(script.sourceFunctionName||'').slice(0,120),invoker:String(script.invoker||'').slice(0,120),invokerType:String(script.invokerType||'').slice(0,80),durationMs:Number(Number(script.duration||0).toFixed(2)),forcedStyleAndLayoutDurationMs:Number(Number(script.forcedStyleAndLayoutDuration||0).toFixed(2))})):[];
       const attribution=Array.isArray(entry.attribution)?entry.attribution.slice(0,6).map(item=>({name:String(item.name||'').slice(0,80),containerType:String(item.containerType||'').slice(0,80),containerName:String(item.containerName||'').slice(0,80),containerId:String(item.containerId||'').slice(0,80),containerSrc:String(item.containerSrc||'').slice(0,180)})):[];
       const record={type,startTimeMs:Number(Number(entry.startTime||0).toFixed(2)),durationMs:Number(Number(entry.duration||0).toFixed(2)),blockingDurationMs:Number(Number(entry.blockingDuration||0).toFixed(2)),renderStartMs:Number(Number(entry.renderStart||0).toFixed(2)),styleAndLayoutStartMs:Number(Number(entry.styleAndLayoutStart||0).toFixed(2)),scripts,attribution};
       frameState.entries.push(record);
       frameState.maxDurationMs=Math.max(frameState.maxDurationMs,record.durationMs);
       if(frameState.entries.length>40)frameState.entries.shift();
      }
     });
     observer.observe({type,buffered:true});frameState.observers.push(observer);frameState.supportedTypes.push(type);
    }catch(error){frameState.unsupportedTypes.push(type+': '+String(error&&error.message||error).slice(0,120));}
   }
   frameState.snapshot=()=>({enabled:frameState.enabled,supportedTypes:frameState.supportedTypes,unsupportedTypes:frameState.unsupportedTypes,maxDurationMs:frameState.maxDurationMs,entries:frameState.entries.slice()});
   window.__ELSN_FRAME_DIAGNOSTICS__=frameState;
  }
  const runCoastPreparation=async()=>{
   setLoadingProgress(94,'Preparando la costa y los reflejos de la isla inicial…');
   await runCoastStage('syncActiveBeachIsland',()=>syncActiveBeachIsland());
   await yieldStartupCoastFrame('después de syncActiveBeachIsland');
   if(coastAborted)return;
   coastReport.islandIndex=activeBeachIslandIndex;
   if(coastReport.islandIndex<0){coastReport.errors.push({stage:'isla inicial',message:'activeBeachIslandIndex es '+coastReport.islandIndex});return;}
   await runCoastStage('syncActiveTidalFoamIsland',()=>syncActiveTidalFoamIsland());
   await yieldStartupCoastFrame('después de syncActiveTidalFoamIsland');
   if(coastAborted)return;
   await runCoastStage('syncNordicWaterReflectionIsland',()=>syncNordicWaterReflectionIsland());
   const compilePromise=startReflectionShaderWarmup();
   await yieldStartupCoastFrame('después de syncNordicWaterReflectionIsland');
   if(coastAborted)return;
   if(compilePromise)await compilePromise.catch(()=>false);
  };
  let coastDeadlineTimer=null;
  const deadlinePromise=new Promise(resolve=>{coastDeadlineTimer=setTimeout(()=>{coastDeadlineExceeded=true;coastAborted=true;coastReport.deadlineExceeded=true;resolve('deadline');},coastBudgetMs);});
  const workPromise=runCoastPreparation().catch(error=>{coastReport.errors.push({stage:'preparación de costa',message:String(error&&error.message||error).slice(0,240)});});
  await Promise.race([workPromise,deadlinePromise]);
  if(coastDeadlineTimer!==null)clearTimeout(coastDeadlineTimer);
  coastReport.deadlineExceeded=coastDeadlineExceeded;
  coastReport.elapsedMs=Number((performance.now()-startupCoastWarmupStartedAt).toFixed(2));
  coastReport.islandIndex=Number.isInteger(coastReport.islandIndex)?coastReport.islandIndex:activeBeachIslandIndex;
  const coastChecks=updateCoastChecks();
  coastReport.status=coastChecks.allReady?'ready':(coastDeadlineExceeded?'degraded-timeout':'degraded');
  coastReport.timeoutReason=coastDeadlineExceeded?'La fase de costa superó el límite de 8000 ms; el arranque continúa sin esperar a la costa completa.':null;
  if(!coastChecks.reflection.ready&&coastReport.shaderCompile.status!=='deferred')setCoastReflectionEnabled(false);
  coastReport.diagnosticSummary=Object.values(coastChecks).filter(item=>item&&typeof item==='object'&&'ready'in item&&!item.ready).map(item=>item.label+': '+item.reason);
  recordStartupTask('Costa, rompiente y reflejos de la isla inicial',startupCoastWarmupStartedAt,performance.now(),coastReport.status,coastReport);
  if(coastReport.status!=='ready')console.warn('EL SIN NOMBRE: costa inicial degradada, se continúa el arranque:',coastReport.diagnosticSummary,coastReport);
  if(!coastChecks.reflection.ready&&!isPerformanceMode){
   coastReport.recovery={scheduled:true,attempts:0};
   setTimeout(()=>{
    if(!scene||scene.isDisposed&&scene.isDisposed())return;
    coastReport.recovery.attempts++;
    runCoastStage('recovery.syncNordicWaterReflectionIsland',()=>syncNordicWaterReflectionIsland());
    const recoveryCompile=startReflectionShaderWarmup();
    if(recoveryCompile)recoveryCompile.then(()=>{updateCoastChecks();coastReport.updatedAt=performance.now();}).catch(()=>{});
   },1800);
  }
 }"""
    # The source page also schedules fauna after worldReady; the release coordinator adds
    # a separate serial pre-entry readiness gate below. Keep the loader idempotent so
    # the post-entry scheduler reuses the already-prepared assets instead of loading twice.
    fauna_scene_marker = " let sceneWarmupStatus='unavailable';"
    if html.count(fauna_scene_marker) != 1:
        raise SystemExit("No se encontró exactamente una barrera de compilación de escena para precalentar la costa.")
    html = html.replace(fauna_scene_marker, startup_coast_warmup_code + "\n" + fauna_scene_marker, 1)

    # Soundtracks remain native HTMLAudio streams; audio readiness is measured asynchronously.
    # The first playable scene does not wait for media preload or decoding.
    audio_helper_anchor = " const MenuMusic=(()=>{"
    audio_helper = """ function waitForPlayableAudio(track,label,timeoutMs=45000){
  if(!track||typeof track.load!=='function')return Promise.reject(new Error('No existe el reproductor de '+label+'.'));
  track.preload='auto';
  if(track.readyState>=2&&!track.error)return Promise.resolve({label,ready:true,readyState:track.readyState});
  return new Promise((resolve,reject)=>{
   let settled=false,timer=null;
   const cleanup=()=>{if(timer!==null)clearTimeout(timer);track.removeEventListener('loadeddata',onReady);track.removeEventListener('canplay',onReady);track.removeEventListener('error',onError);};
   const finish=error=>{if(settled)return;settled=true;cleanup();if(error)reject(error);else resolve({label,ready:true,readyState:track.readyState});};
   const onReady=()=>{if(track.readyState>=2&&!track.error)finish(null);};
   const onError=()=>finish(new Error('No se pudo preparar '+label+' desde el paquete local.'));
   track.addEventListener('loadeddata',onReady);track.addEventListener('canplay',onReady);track.addEventListener('error',onError);
   timer=setTimeout(()=>finish(new Error(label+' no alcanzó estado reproducible en '+timeoutMs+' ms.')),timeoutMs);
   try{track.load();onReady();}catch(error){finish(error);}
  });
 }
"""
    if html.count(audio_helper_anchor) != 1:
        raise SystemExit("No se encontró la inicialización única de la música de menú.")
    html = html.replace(audio_helper_anchor, audio_helper + audio_helper_anchor, 1)

    if html.count("preflightMenuMusic.preload='none';") != 1:
        raise SystemExit("No se encontró la precarga de música de preflight.")
    html = html.replace("preflightMenuMusic.preload='none';", "preflightMenuMusic.preload='auto';", 1)
    music_audio_marker = "audio=new Audio();audio.preload='none';audio.src=SOURCE;"
    if html.count(music_audio_marker) != 2:
        raise SystemExit("No se encontraron exactamente los dos reproductores de música.")
    html = html.replace(music_audio_marker, "audio=new Audio();audio.preload='auto';audio.src=SOURCE;", 2)

    menu_music_return = "  return {start,stop,setMuted};\n })();\n // Solicita la música desde el arranque, mientras carga el mundo;"
    menu_music_required = "  return {start,stop,setMuted,preload:()=>waitForPlayableAudio(ensure(),'música del menú')};\n })();\n // Solicita la música desde el arranque, mientras carga el mundo;"
    if html.count(menu_music_return) != 1:
        raise SystemExit("No se encontró el cierre de MenuMusic.")
    html = html.replace(menu_music_return, menu_music_required, 1)

    gameplay_music_return = "  return {start,stop,setMuted};\n })();\n let startupAudioPreload=NorseAudio.preloadAll("
    gameplay_music_required = "  return {start,stop,setMuted,preload:()=>waitForPlayableAudio(ensure(),'música de partida')};\n })();\n let startupAudioPreload=NorseAudio.preloadAll("
    if html.count(gameplay_music_return) != 1:
        raise SystemExit("No se encontró el cierre de GameplayMusic.")
    html = html.replace(gameplay_music_return, gameplay_music_required, 1)

    audio_startup_marker = " let startupAudioPreload=NorseAudio.preloadAll(new URLSearchParams(window.location.search).get('test')==='1'?30000:6500);"
    if html.count(audio_startup_marker) != 1:
        raise SystemExit("No se encontró la precarga inicial de efectos de sonido.")
    html = html.replace(audio_startup_marker, audio_startup_marker+"\n const startupMusicPreload=Promise.all([MenuMusic.preload(),GameplayMusic.preload()]).then(results=>({results}),error=>({error}));", 1)

    # Final gate is based on observed readiness, not on the animated percentage.
    # The special coastal reference test deliberately skips game-only character/fauna assets.
    audio_result_declaration = " let audioPreloadResult={total:0,ready:0,failed:0,pending:0,status:'pending'};"
    if html.count(audio_result_declaration) != 1:
        raise SystemExit("No se encontró el estado de la precarga de efectos de sonido.")
    html = html.replace(audio_result_declaration, audio_result_declaration+"""let startupMusicPreloadResult=null;
 function publishStartupAudioReadiness(){
  const effects=audioPreloadResult&&typeof audioPreloadResult==='object'?audioPreloadResult:{total:0,ready:0,failed:0,pending:0};
  const effectsReady=Number(effects.total)>0&&Number(effects.pending)===0&&Number(effects.failed)===0&&Number(effects.ready)===Number(effects.total);
  const soundEffects={...effects,status:effectsReady?'ready':(effects.status==='pending'||effects.status==='loading'?'loading':'incomplete'),requiredForEntry:false};
  const musicResults=Array.isArray(startupMusicPreloadResult)?startupMusicPreloadResult:[];
  const menuReady=!!(musicResults[0]&&musicResults[0].ready&&musicResults[0].readyState>=2);
  const gameplayReady=!!(musicResults[1]&&musicResults[1].ready&&musicResults[1].readyState>=2);
  const music={results:musicResults,menuReady,gameplayReady,status:menuReady&&gameplayReady?'ready':musicResults.length?'incomplete':'loading',streaming:true,decodedToAudioBuffer:false,requiredForEntry:false};
  const readiness={soundEffects,music,updatedAt:new Date().toISOString()};
  window.__ELSN_AUDIO_READINESS__=readiness;
  const gate=window.__ELSN_STARTUP_RESOURCE_GATE__;
  if(gate&&gate.resources){gate.resources.soundEffects=soundEffects;gate.resources.music=music;gate.startupTimeline=getStartupTimelineSnapshot();}
  return readiness;
 }""", 1)

    effects_ready_marker = "recordStartupTask('Efectos de sonido',audioLoadStarted,performance.now(),'ready',audioPreloadResult);"
    music_ready_code = """recordStartupTask('Efectos de sonido',audioLoadStarted,performance.now(),'ready',audioPreloadResult);
  const musicPreloadOutcome=await startupMusicPreload;
  if(musicPreloadOutcome.error)throw musicPreloadOutcome.error;
  startupMusicPreloadResult=musicPreloadOutcome.results;
  if(!Array.isArray(startupMusicPreloadResult)||startupMusicPreloadResult.length!==2||startupMusicPreloadResult.some(item=>!item.ready||item.readyState<2))throw new Error('Las dos bandas sonoras no están en estado reproducible.');
  recordStartupTask('Bandas sonoras streaming',audioLoadStarted,performance.now(),'ready',{menu:startupMusicPreloadResult[0],gameplay:startupMusicPreloadResult[1],decodedToAudioBuffer:false});"""
    if html.count(effects_ready_marker) != 1:
        raise SystemExit("No se encontró el registro de efectos de sonido listos.")
    html = html.replace(effects_ready_marker, music_ready_code, 1)
    old_audio_error = "throw new Error('RECURSO OBLIGATORIO: efectos de sonido · '+String(audioRequiredError&&audioRequiredError.message||audioRequiredError));"
    new_audio_error = "console.warn('Audio no disponible al inicio; se mantendrá la carga en segundo plano:',audioRequiredError);"
    if html.count(old_audio_error) != 1:
        raise SystemExit("No se encontró el error de audio obligatorio.")
    html = html.replace(old_audio_error, new_audio_error, 1)

    # Audio is prepared in parallel with the world, but it must never hold the first playable scene.
    audio_gate_start = " startupAudioPreload.then(result=>{"
    audio_gate_end = " // Protagonista y NPC obligatorios ya han sido validados."
    audio_gate_start_at = html.find(audio_gate_start)
    audio_gate_end_at = html.find(audio_gate_end, audio_gate_start_at)
    if audio_gate_start_at < 0 or audio_gate_end_at <= audio_gate_start_at:
        raise SystemExit("No se encontró el bloque único de audio que debe pasar a segundo plano.")
    audio_gate_replacement = """ setLoadingProgress(85,'Preparando el audio en segundo plano…');
 startupAudioPreload.then(async result=>{
  if(result&&result.pending&&!result.failed){
   console.info('La precarga inicial de sonido continúa; se reintenta sin bloquear la entrada.',result);
   result=await NorseAudio.preloadAll(30000);
  }
  audioPreloadResult={...(result||{}),status:result&&result.pending>0?'incomplete':(result&&result.failed>0?'incomplete':'ready')};
  recordStartupTask('Efectos de sonido',audioLoadStarted,performance.now(),audioPreloadResult.status==='ready'?'ready':'partial',audioPreloadResult);
  publishStartupAudioReadiness();
  console.info('Estado de efectos de sonido:',audioPreloadResult);
 }).catch(audioError=>{
  audioPreloadResult={total:0,ready:0,failed:1,pending:0,status:'incomplete',message:String(audioError&&audioError.message||audioError)};
  recordStartupTask('Efectos de sonido',audioLoadStarted,performance.now(),'partial',{message:audioPreloadResult.message});
  publishStartupAudioReadiness();
  console.warn('La precarga de audio continúa no disponible; la escena seguirá operativa:',audioError);
 });
 const startupMusicStartedAt=performance.now();
 startupMusicPreload.then(outcome=>{
  if(outcome&&outcome.error){
   const message=String(outcome.error&&outcome.error.message||outcome.error);
   startupMusicPreloadResult=[
    {label:'música del menú',ready:false,readyState:0,error:message},
    {label:'música de partida',ready:false,readyState:0,error:message}
   ];
  }else startupMusicPreloadResult=Array.isArray(outcome&&outcome.results)?outcome.results:[];
  const musicReady=startupMusicPreloadResult.length===2&&startupMusicPreloadResult.every(item=>item&&item.ready&&item.readyState>=2);
  recordStartupTask('Bandas sonoras streaming',startupMusicStartedAt,performance.now(),musicReady?'ready':'partial',{results:startupMusicPreloadResult,decodedToAudioBuffer:false});
  publishStartupAudioReadiness();
 });
 publishStartupAudioReadiness();
"""
    html = html[:audio_gate_start_at] + audio_gate_replacement + html[audio_gate_end_at:]
    # The audio-gate transform above replaces the complete source block through the
    # protagonist/NPC boundary, including the former blocking await. Do not search for
    # or replace that removed fragment a second time: the generated background handler
    # already owns retries, readiness telemetry and fallback without gating entry.
    if "audioPreloadResult=await startupAudioPreload" in html or "RECURSO OBLIGATORIO: efectos de sonido" in html:
        raise SystemExit("La precarga de audio sigue bloqueando el arranque después de su transformación.")
    if "await startupMusicPreload" in html:
        raise SystemExit("La precarga de música sigue bloqueando el arranque después de su transformación.")
    startup_gate_marker = " setLoadingProgress(98,'Comprobando que todo está listo…');"
    startup_gate_code = """ const worldPreparationCoordinator=window.ELSNWorldStartupCoordinator;
 if(!worldPreparationCoordinator||typeof worldPreparationCoordinator.run!=='function')throw new Error('Falta el coordinador de carga inicial.');
 const initialCoast=window.__ELSN_INITIAL_COAST_WARMUP__||null;
 const worldPreparation=await worldPreparationCoordinator.run([
  {
   id:'initial-coast',label:'Costa y rompiente de la isla inicial',enabled:!coastalReferenceMode,timeoutMs:12000,
   run:async()=>{
    if(land.length!==13)throw new Error('El mundo contiene '+land.length+'/13 islas.');
    const coast=window.__ELSN_INITIAL_COAST_WARMUP__||null;
    if(!coast||!['ready','degraded','degraded-timeout'].includes(coast.status))throw new Error('La costa inicial no terminó su preparación: '+JSON.stringify(coast));
    const checks=coast.checks||{};
    const missing=['seabed','beach','foam'].filter(key=>checks[key]?.ready!==true);
    if(missing.length)throw new Error('Faltan elementos esenciales de costa en la isla inicial: '+missing.join(', ')+'. '+JSON.stringify(checks));
    return {ready:true,status:coast.status,islandIndex:activeBeachIslandIndex,essentialCoastReady:true,reflectionReady:checks.reflection?.ready===true};
   },
   validate:result=>!!result&&result.ready===true
  },
  {
   id:'active-island-coast',label:'Costa de la isla inicial preparada',enabled:!coastalReferenceMode,timeoutMs:12000,
   run:async()=>{
    const prepared=window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__||null;
    if(!prepared||prepared.ready!==true||prepared.activeIslandIndex!==activeBeachIslandIndex||prepared.preparedIslandCount!==1)throw new Error('La costa de la isla inicial no está preparada: '+JSON.stringify(prepared));
    return prepared;
   },
   validate:result=>!!result&&result.ready===true&&result.preparedIslandCount===1
  },
  {
   id:'initial-view',label:'Primera vista jugable',enabled:!coastalReferenceMode,timeoutMs:12000,
   run:async()=>{
    await yieldStartupFrame();
    let waitingItems=null;
    try{waitingItems=typeof scene.getWaitingItemsCount==='function'?scene.getWaitingItemsCount():0;}catch(_){waitingItems=null;}
    const meshCount=scene&&Array.isArray(scene.meshes)?scene.meshes.length:0;
    const criticalReadiness=window.__ELSN_STARTUP_SCENE_READINESS__||null;
    const criticalMeshesReady=!!(criticalReadiness&&criticalReadiness.status==='ready'&&criticalReadiness.firstFrameRendered===true&&Number(criticalReadiness.checkedStartupMeshes)>0&&Number(criticalReadiness.notReadyMeshCount)===0&&Number(criticalReadiness.stableReadySamples)>=3);
    const ready=!!(scene&&sceneWarmupStatus==='ready'&&firstFrameRendered&&meshCount>0&&criticalMeshesReady);
    if(!ready)throw new Error('La primera vista aún no está lista: '+JSON.stringify({sceneWarmupStatus,firstFrameRendered,meshCount,waitingItems,criticalReadiness}));
    return {ready:true,initialViewReady:true,meshCount,waitingItems,criticalReadiness};
   },
   validate:result=>!!result&&result.initialViewReady===true
  }
 ],{
  stepTimeoutMs:15000,
  onProgress:state=>{
   const labels={'initial-coast':'Terminando la costa inicial…','active-island-coast':'Comprobando la costa de la isla actual…','initial-view':'Preparando la primera vista…'};
   const label=labels[state.currentStep];
   if(label)setLoadingProgress(97,label);
   window.__ELSN_WORLD_PREPARATION_PROGRESS__=state;
  }
 });
 window.__ELSN_WORLD_PREPARATION__=worldPreparation;
 const preparationResult=id=>worldPreparation.steps.find(item=>item.id===id)||null;
 const coastPreparation=preparationResult('initial-coast'),activeCoastPreparation=preparationResult('active-island-coast'),viewPreparation=preparationResult('initial-view');
 const viewResult=viewPreparation&&viewPreparation.result||{ready:false};
 const audioReadiness=publishStartupAudioReadiness();
 const spatialIndexStartedAt=performance.now();
 const spatialIndexState=window.__ELSN_SPATIAL_INDEX_BACKGROUND__={state:'building-before-entry',startedAt:new Date().toISOString(),finishedAt:null,error:null};
 let spatialIndexBuilt=false;
 try{
  spatialIndexBuilt=await buildSpatialSelectionOctree();
  if(!spatialIndexBuilt||!spatialSelectionStats.enabled||spatialOctreeExclusionComplete!==true||spatialSelectionStats.dynamicOctreeExclusionComplete!==true||!spatialSelectionStats.dynamicFilterEnabled)throw new Error('El índice espacial no superó la validación dinámica.');
  spatialIndexState.state='ready';
  spatialIndexState.finishedAt=new Date().toISOString();
  spatialIndexState.metrics={meshCount:scene.meshes.length,dynamicMeshCount:spatialSelectionStats.dynamicMeshCount,staticIndexedMeshCount:spatialSelectionStats.staticIndexedMeshCount,buildMs:spatialSelectionStats.buildMs};
  recordStartupTask('Índice espacial del mundo antes de entrar',spatialIndexStartedAt,performance.now(),'ready',spatialIndexState.metrics);
 }catch(error){
  spatialIndexState.state='failed-before-entry';
  spatialIndexState.error=String(error&&error.message||error).slice(0,220);
  spatialIndexState.finishedAt=new Date().toISOString();
  recordStartupTask('Índice espacial del mundo antes de entrar',spatialIndexStartedAt,performance.now(),'degraded',spatialIndexState);
  console.warn('El índice espacial no pudo prepararse durante la carga; Babylon conserva su selección original.',error);
 }
 const spatialResult={ready:spatialIndexState.state==='ready',deferred:false,state:spatialIndexState.state,exclusionComplete:spatialOctreeExclusionComplete===true};
 const startupResourceSnapshot={
  engineReady:!!(window.BABYLON&&window.BABYLON.Engine),
  gltfImporterReady:!!(window.BABYLON&&window.BABYLON.SceneLoader&&window.BABYLON.GLTFFileLoader),
  protagonistReady:!!realPlayerReady,
  npcRoster:window.__elSinNombreStartupNpcRoster?{...window.__elSinNombreStartupNpcRoster}:null,
  npcVisuals:window.__ELSN_PREENTRY_NPC_VISUALS__?{...window.__ELSN_PREENTRY_NPC_VISUALS__}:null,
  fauna:{required:!coastalReferenceMode,state:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.fauna||'loading-before-entry',requested:wildlifeSpawnSpecs.length,loaded:ambientFauna.length,loadedGulls:ambientBirds.filter(b=>b.real).length,gullsRequired:true,complete:coastalReferenceMode===true||(window.__elSinNombreBackgroundModelTasks?.fauna==='ready-before-entry'&&ambientFauna.length===wildlifeSpawnSpecs.length&&ambientBirds.filter(b=>b.real).length===5)},
  soundEffects:audioReadiness.soundEffects,
  music:audioReadiness.music,
  scene:{status:viewResult.initialViewReady&&sceneWarmupStatus==='ready'?'ready':'incomplete',initialViewReady:viewResult.initialViewReady===true,initialViewStatus:sceneWarmupStatus,waitingItemsAfter:viewResult.waitingItems??null,meshes:viewResult.meshCount??(scene&&scene.meshes?scene.meshes.length:0),checkedMeshes:Number(viewResult.criticalReadiness&&viewResult.criticalReadiness.checkedStartupMeshes)||0,notReadyCriticalMeshes:Number(viewResult.criticalReadiness&&viewResult.criticalReadiness.notReadyMeshCount)||0,stableReadySamples:Number(viewResult.criticalReadiness&&viewResult.criticalReadiness.stableReadySamples)||0,criticalMeshesReady:!!(viewResult.criticalReadiness&&viewResult.criticalReadiness.status==='ready'&&viewResult.criticalReadiness.firstFrameRendered===true&&Number(viewResult.criticalReadiness.checkedStartupMeshes)>0&&Number(viewResult.criticalReadiness.notReadyMeshCount)===0&&Number(viewResult.criticalReadiness.stableReadySamples)>=3),allMeshesReady:false,firstFrameRendered:!!firstFrameRendered},
  coast:window.__ELSN_INITIAL_COAST_WARMUP__||null,
  frameDiagnostics:window.__ELSN_FRAME_DIAGNOSTICS__&&window.__ELSN_FRAME_DIAGNOSTICS__.snapshot?window.__ELSN_FRAME_DIAGNOSTICS__.snapshot():null,
  preEntryRenderWarmup:window.__ELSN_PREENTRY_RENDER_WARMUP__||null,
  world:{islands:land.length,terrainPreparedIslandCount:islandTerrainPrepared.size,terrainReadyForInitialIsland:!!islandTerrainMeshes[initialTerrainIslandIndex],terrainFarLodIslandCount:islandFarTerrainMeshes.filter(Boolean).length,terrainFarLodsReady:islandFarTerrainMeshes.filter(Boolean).length+islandTerrainPrepared.size>=land.length,terrainStreamingMode:'active-island-plus-nearby-streaming',grassClumps:grassInstanceCount,grassBatches:grassBatchCount,grassIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length,grassCoverageIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length,grassPreloadedIslands:qualityGrassBatchesByIsland.size,grassInitialIslandComplete:grassDebugIslandStats.some(stat=>Number(stat.islandIndex)===initialTerrainIslandIndex&&Number(stat.placed)>=Number(stat.target)&&Number(stat.fillPct)>=100),grassCoverageMode:'full-usable-island',grassActiveIslandIndex:grassStreamActiveIslandIndex,grassStreamingReady:grassInstanceCount>0&&grassBatchCount>0&&grassStreamActiveIslandIndex>=0&&qualityGrassBatchesByIsland.has(grassStreamActiveIslandIndex)&&typeof streamActiveIslandGrass==='function',grassDistribution:grassDebugIslandStats.map(stat=>({islandIndex:Number(stat.islandIndex),target:Number(stat.target)||0,placed:Number(stat.placed)||0,fillPct:Number(stat.fillPct)||0,occupiedCells:Number(stat.occupiedCells)||0,totalGridCells:Number(stat.totalGridCells)||0})),coastalIslandCount:coastalSeabedMeshes.filter(Boolean).length,coastalReadyForActiveIsland:!!(window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__&&window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__.ready===true&&window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__.activeIslandIndex===activeBeachIslandIndex),coastalLoadMode:'active-island-plus-nearby-streaming',profile:activeGraphicsProfile,fullSceneReady:false},
  spatialIndex:spatialResult,
  worldPreparation,
  shaderWarmup:window.__ELSN_STARTUP_SHADER_READINESS__||null,
  audioRequiredForEntry:false
 };
 const startupCampaignPreparation={ready:false,status:'pending',startedAt:new Date().toISOString(),completedAt:null};
 if(!coastalReferenceMode){
  setLoadingProgress(96,'Preparando la nueva partida antes de mostrar el menú…');
  const campaignResetStartedAt=performance.now();
  await resetCampaignForNewGame();
  window.__ELSN_NEW_CAMPAIGN_READY__=true;
  startupCampaignPreparation.ready=true;
  startupCampaignPreparation.status='ready-before-menu';
  startupCampaignPreparation.completedAt=new Date().toISOString();
  recordStartupTask('Estado inicial de nueva partida',campaignResetStartedAt,performance.now(),'ready',{preparedBeforeMenu:true});
 }else{
  // Test/reference modes deliberately skip save reset, but still pass the guarded new-game handoff.
  window.__ELSN_NEW_CAMPAIGN_READY__=true;
  startupCampaignPreparation.ready=true;
  startupCampaignPreparation.status='skipped-test-reference';
  startupCampaignPreparation.completedAt=new Date().toISOString();
 }
 startupResourceSnapshot.campaignReset=startupCampaignPreparation;
 const verifyStartupFramePacing=async()=>{
  if(playerStartupTestEnabled||testModeEnabled||coastalReferenceMode){
   const bypass={ready:true,entryAllowed:true,performanceWithinTarget:null,targetReached:null,status:'bypassed-test-renderer',scope:'test-renderer-not-a-device-measurement',testOnly:true,targetFps:60,samples:0,measured:false,reason:'CI/test mode does not certify physical GPU frame pacing'};
   window.__ELSN_STARTUP_FPS_GATE__=bypass;
   return bypass;
  }
  if(!engine||!scene||!firstFrameRendered)throw new Error('No se puede medir el rendimiento antes de que exista la primera escena renderizada.');
  window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__=true;
  fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;
  try{
   engine.resize();scene.activeCamera=camera;updateCamera(1/60);
   const probeStartedAt=performance.now();
   const probeDurationMs=2000;
   const targetFps=60;
   const frameBudgetMs=1000/targetFps;
   while(performance.now()-probeStartedAt<probeDurationMs)await yieldStartupFrame();
   const samples=Array.from(fpsFrameSamples.subarray(0,fpsFrameSampleCount)).filter(value=>Number.isFinite(value)&&value>0);
   const sorted=samples.slice().sort((a,b)=>a-b);
   const sum=samples.reduce((total,value)=>total+value,0);
   const averageFps=sum>0?samples.length*1000/sum:0;
   const percentile=p=>sorted.length?sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*p))]:Infinity;
   const p95=percentile(.95),p99=percentile(.99),maximum=sorted.length?sorted[sorted.length-1]:Infinity;
   const minimumPlayableFps=50;
   const sampleFloor=Math.max(100,Math.floor(minimumPlayableFps*probeDurationMs/1000*.9));
   const p95LimitMs=frameBudgetMs,p99LimitMs=frameBudgetMs*1.10,maximumLimitMs=frameBudgetMs*2;
   const withinBudgetPct=samples.length?Number((samples.filter(value=>value<=frameBudgetMs+.15).length/samples.length*100).toFixed(1)):0;
   const performanceWithinTarget=samples.length>=sampleFloor&&averageFps>=targetFps*.995&&p95<=p95LimitMs&&p99<=p99LimitMs&&maximum<=maximumLimitMs&&withinBudgetPct>=95;
   const playableFrameBudgetMs=1000/minimumPlayableFps;
   const withinPlayableBudgetPct=samples.length?Number((samples.filter(value=>value<=playableFrameBudgetMs+.15).length/samples.length*100).toFixed(1)):0;
   const performanceWithinPlayableFloor=samples.length>=sampleFloor&&averageFps>=minimumPlayableFps*.995&&p95<=playableFrameBudgetMs&&p99<=playableFrameBudgetMs*1.10&&maximum<=playableFrameBudgetMs*2&&withinPlayableBudgetPct>=95;
    const performanceStable=performanceWithinPlayableFloor;
   const ready=firstFrameRendered===true&&!!scene&&Array.isArray(scene.meshes)&&scene.meshes.length>0;
   const entryAllowed=ready&&performanceWithinPlayableFloor;
   const result={ready,entryAllowed,performanceWithinTarget,performanceWithinPlayableFloor,performanceStable,targetReached:performanceWithinTarget,withinPlayableBudgetPct,status:!ready?'initial-render-unavailable':(performanceWithinTarget?'passed-60fps':(performanceWithinPlayableFloor?'passed-50fps-playable-floor':'below-50fps-playable-floor')),scope:'pre-entry-render-only-world-simulation-paused',testOnly:false,targetFps,minimumPlayableFps,samples:samples.length,requiredSamples:sampleFloor,measured:true,durationMs:Number((performance.now()-probeStartedAt).toFixed(1)),averageFps:Number(averageFps.toFixed(2)),p95FrameMs:Number.isFinite(p95)?Number(p95.toFixed(2)):null,p99FrameMs:Number.isFinite(p99)?Number(p99.toFixed(2)):null,maxFrameMs:Number.isFinite(maximum)?Number(maximum.toFixed(2)):null,frameBudgetMs:Number(frameBudgetMs.toFixed(2)),playableFrameBudgetMs:Number(playableFrameBudgetMs.toFixed(2)),framesWithinTargetBudgetPct:withinBudgetPct,framesWithinPlayableBudgetPct:withinPlayableBudgetPct,graphicsProfile:activeGraphicsProfile,renderDpr:Number(qualityDprCurrent.toFixed(2)),worldUpdateMs:Number(lastWorldUpdateMs.toFixed(2)),renderCpuMs:Number(lastRenderCpuMs.toFixed(2))};
   window.__ELSN_STARTUP_FPS_GATE__=result;
   return result;
  }finally{
   window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__=false;
   fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;
  }
 };
 setLoadingProgress(97,'Comprobando que el render inicial responde…');
 const startupFpsGateStartedAt=performance.now();
 const startupFpsGateProbeHistory=[];
 let startupFpsGate=await verifyStartupFramePacing();
 startupFpsGateProbeHistory.push({...startupFpsGate});
 let startupFpsGateAttempts=1;
 const startupFpsGateMaxAttempts=4;
 if(!startupFpsGate.ready)throw new Error('No se pudo medir la primera vista antes de abrir el menú: '+JSON.stringify(startupFpsGate));
 while(startupFpsGate.entryAllowed!==true&&startupFpsGateAttempts<startupFpsGateMaxAttempts){
  setLoadingProgress(97,'Esperando un render estable de al menos 50 FPS (objetivo 60) antes de continuar…');
  await new Promise(resolve=>setTimeout(resolve,1000));
  startupFpsGate=await verifyStartupFramePacing();
  startupFpsGateProbeHistory.push({...startupFpsGate});
  startupFpsGateAttempts++;
 }
 if(startupFpsGate.entryAllowed!==true){
  startupFpsGate={
   ...startupFpsGate,
   entryAllowed:true,
   performanceStable:false,
    targetReached:false,
   degradedEntry:true,
   status:'bounded-entry-below-50fps',
   fallbackReason:'El render inicial no alcanzó 50 FPS estables tras cuatro comprobaciones. Se permite acceder sin reducir los gráficos.'
  };
  window.__ELSN_STARTUP_FPS_GATE__=startupFpsGate;
  console.warn('EL SIN NOMBRE: se agotaron las comprobaciones limitadas de FPS; se mantiene la calidad gráfica y se permite la entrada.',startupFpsGate);
 }
 startupFpsGate.probeAttempts=startupFpsGateAttempts;
 startupFpsGate.maxProbeAttempts=startupFpsGateMaxAttempts;
 startupFpsGate.totalElapsedMs=Number((performance.now()-startupFpsGateStartedAt).toFixed(1));
 startupFpsGate.probeHistory=startupFpsGateProbeHistory;
  recordStartupTask('Comprobación de FPS de entrada',startupFpsGateStartedAt,performance.now(),startupFpsGate.status==='bypassed-test-renderer'?'test-only':startupFpsGate.performanceWithinTarget===true?'ready':'degraded',startupFpsGate);
 startupResourceSnapshot.fpsGate=startupFpsGate;
 const startupResourceFailures=[];
 if(!coastalReferenceMode){
  if(!startupResourceSnapshot.engineReady)startupResourceFailures.push('motor Babylon');
  if(!startupResourceSnapshot.gltfImporterReady)startupResourceFailures.push('importador GLB');
  if(!startupResourceSnapshot.protagonistReady)startupResourceFailures.push('vikingo protagonista');
  if(!startupResourceSnapshot.npcRoster||startupResourceSnapshot.npcRoster.gameplayReady!==true||!startupResourceSnapshot.npcVisuals||startupResourceSnapshot.npcVisuals.gameplayActorsReady!==true)startupResourceFailures.push('actores NPC iniciales sin cuerpos de juego listos');
  if(startupResourceSnapshot.fauna.required&&startupResourceSnapshot.fauna.complete!==true)startupResourceFailures.push('fauna y gaviotas sin completar antes de entrar');
  if(!startupResourceSnapshot.coast||!['ready','degraded','degraded-timeout'].includes(startupResourceSnapshot.coast.status))startupResourceFailures.push('costa inicial');
  if(!startupResourceSnapshot.scene.initialViewReady||startupResourceSnapshot.scene.meshes<=0||!startupResourceSnapshot.scene.firstFrameRendered)startupResourceFailures.push('primera vista jugable');
  if(startupResourceSnapshot.world.islands!==13)startupResourceFailures.push('mundo de 13 islas');
  if(startupResourceSnapshot.world.grassClumps<=0||startupResourceSnapshot.world.grassBatches<=0)startupResourceFailures.push('vegetación 3D inicial');
  if(startupResourceSnapshot.world.terrainPreparedIslandCount<1||startupResourceSnapshot.world.terrainReadyForInitialIsland!==true||startupResourceSnapshot.world.terrainStreamingMode!=='active-island-plus-nearby-streaming')startupResourceFailures.push('terreno de la isla inicial pendiente');
 if(startupResourceSnapshot.world.grassCoverageIslandCount<1||startupResourceSnapshot.world.grassPreloadedIslands<1||startupResourceSnapshot.world.grassStreamingReady!==true||startupResourceSnapshot.world.grassInitialIslandComplete!==true||startupResourceSnapshot.world.grassCoverageMode!=='full-usable-island')startupResourceFailures.push('cobertura completa de hierba de la isla inicial pendiente');
  if(startupResourceSnapshot.world.coastalIslandCount<1||startupResourceSnapshot.world.coastalReadyForActiveIsland!==true)startupResourceFailures.push('playa, fondo marino o espuma pendientes en la isla inicial');
  if(!startupResourceSnapshot.shaderWarmup||startupResourceSnapshot.shaderWarmup.completeBeforeMenu!==true||startupResourceSnapshot.shaderWarmup.pendingMaterialVariants!==0||startupResourceSnapshot.shaderWarmup.failedMaterialVariants!==0)startupResourceFailures.push('shaders de la isla inicial pendientes antes del menú');
  if(!startupResourceSnapshot.campaignReset||startupResourceSnapshot.campaignReset.ready!==true||window.__ELSN_NEW_CAMPAIGN_READY__!==true)startupResourceFailures.push('estado de nueva partida no preparado antes del menú');
  if(!startupResourceSnapshot.fpsGate||startupResourceSnapshot.fpsGate.entryAllowed!==true)startupResourceFailures.push('el render inicial no ha respondido antes del menú: '+JSON.stringify(startupResourceSnapshot.fpsGate));
 }
 window.__ELSN_STARTUP_RESOURCE_GATE__={ready:startupResourceFailures.length===0,checkedAt:new Date().toISOString(),resources:startupResourceSnapshot,failures:startupResourceFailures,coastalReferenceMode:!!coastalReferenceMode,startupTimeline:getStartupTimelineSnapshot()};
 if(startupResourceFailures.length)throw new Error('RECURSO OBLIGATORIO: barrera inicial de recursos · '+startupResourceFailures.join(' · '));
 recordStartupTask('Barrera inicial de recursos',performance.now(),performance.now(),'ready',startupResourceSnapshot);
"""
    if "id:'initial-coast'" not in startup_gate_code or "id:'active-island-coast'" not in startup_gate_code or "id:'initial-view'" not in startup_gate_code or "coastalLoadMode:'active-island-plus-nearby-streaming'" not in startup_gate_code:
        raise SystemExit("La barrera inicial debe comprobar la costa de la isla activa y la primera vista antes de entrar.")
    if "function setCoastalIslandSystemsVisible(index,visible)" not in html or "if(foam.index!==activeTidalFoamIslandIndex)continue;" not in html or "while(tidalFoamMeshes.length)" in html:
        raise SystemExit("La caché costera debe preservar las 13 islas y actualizar solo la rompiente activa.")
    if "await Promise.all(kinds.map(async kind=>" in html or "for(let kindIndex=0;kindIndex<kinds.length;kindIndex++)" not in html:
        raise SystemExit("La descarga de modelos de fauna debe ejecutarse en serie.")
    # The complete NPC/fauna roster is awaited earlier behind the loading screen.
    # This gate's injected post-entry scheduler is reserved for the spatial index and
    # optional maintenance; it must not become a second source of actor GLB imports.
    startup_gate_barrier_code = startup_gate_code.split("window.__ELSN_STARTUP_RESOURCE_GATE__=", 1)[0]
    if "audioRequiredForEntry:false" not in startup_gate_code or "await buildSpatialSelectionOctree()" not in startup_gate_barrier_code or "await scene.whenReadyAsync()" in startup_gate_barrier_code or "await loadWildlifeModels()" in startup_gate_barrier_code or "await loadRiggedCoastalGulls()" in startup_gate_barrier_code or "await startupAudioPreload" in startup_gate_barrier_code or "await startupMusicPreload" in startup_gate_barrier_code or "grassStreamingReady!==true" not in startup_gate_code or "terrainPreparedIslandCount<1" not in startup_gate_code or "terrainReadyForInitialIsland!==true" not in startup_gate_code or "terrainStreamingMode!=='active-island-plus-nearby-streaming'" not in startup_gate_code or "grassCoverageIslandCount<1" not in startup_gate_code or "grassPreloadedIslands<1" not in startup_gate_code or "coastalIslandCount<1" not in startup_gate_code or "coastalReadyForActiveIsland!==true" not in startup_gate_code or "coastalLoadMode:'active-island-plus-nearby-streaming'" not in startup_gate_code or "id:'active-island-coast'" not in startup_gate_code or "startupResourceSnapshot.fauna.complete!==true" not in startup_gate_code or "startupResourceSnapshot.npcVisuals.gameplayActorsReady!==true" not in startup_gate_code or "await resetCampaignForNewGame()" not in startup_gate_code or "verifyStartupFramePacing" not in startup_gate_code or "startupResourceSnapshot.shaderWarmup.completeBeforeMenu!==true" not in startup_gate_code or "startupResourceSnapshot.shaderWarmup.pendingMaterialVariants!==0" not in startup_gate_code or "startupResourceSnapshot.shaderWarmup.pendingMaterialVariants!==0" not in startup_gate_code:
        raise SystemExit("La barrera inicial debe preparar campaña, modelos, shaders y estabilidad mínima de 50 FPS (objetivo 60) antes del menú.")
    if "await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);" not in html or "const radius=safeLandRadius;" not in html or "const areaFraction=1;" not in html or "coverage:'full-usable-island'" not in html or "qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)" not in html:
        raise SystemExit("La hierba debe cubrir toda la superficie interior útil de la isla activa y conservar el streaming progresivo por proximidad.")
    if html.count(startup_gate_marker) != 1:
        raise SystemExit("No se encontró el punto único para la barrera final de recursos.")
    html = html.replace(startup_gate_marker, startup_gate_code+startup_gate_marker, 1)
    version_token_count = html.count(VERSION_TOKEN)
    if version_token_count < 3:
        raise SystemExit(
            f"index.html debe contener los marcadores de versión centralizados; encontrados: {version_token_count}."
        )
    html = html.replace(VERSION_TOKEN, GAME_VERSION)
    screen_flow_style = """<style id="elsn-screen-flow-style">
@keyframes elsn-screen-enter{from{opacity:0;transform:translate3d(0,12px,0) scale(.99)}to{opacity:1;transform:translate3d(0,0,0) scale(1)}}
#audioGate .audioGateCard,#modeSelect .preflightCard,#identitySetup .preflightCard,#intro.open .introCard,#loading .loadCard{animation:elsn-screen-enter 420ms cubic-bezier(.2,.72,.24,1) both;transform-origin:50% 54%}
#audioGate .audioGateCard,#modeSelect .preflightCard,#identitySetup .preflightCard,#intro.open .introCard,#loading .loadCard{backface-visibility:hidden}
@media(prefers-reduced-motion:reduce){#audioGate .audioGateCard,#modeSelect .preflightCard,#identitySetup .preflightCard,#intro.open .introCard,#loading .loadCard{animation:none!important;transform:none!important}}
</style>"""
    if html.count("</head>") != 1:
        raise SystemExit("No se encontró exactamente el cierre del head para instalar las transiciones de pantalla.")
    html = html.replace("</head>", screen_flow_style + "\n</head>", 1)
    if VERSION_TOKEN in html:
        raise SystemExit("Quedaron marcadores de versión sin sustituir en index.html.")
    version_match = re.search(
        r'<meta\s+name=["\']el-sin-nombre-build["\']\s+content=["\']([^"\']+)["\']',
        html,
        flags=re.IGNORECASE,
    )
    if not version_match:
        raise SystemExit("index.html no declara el número de versión el-sin-nombre-build.")
    game_version = version_match.group(1).strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", game_version):
        raise SystemExit(f"Versión del juego no válida en index.html: {game_version!r}")
    if game_version != GAME_VERSION:
        raise SystemExit(
            f"Versión incoherente: VERSION={GAME_VERSION}, index.html={game_version}."
        )

    # The user explicitly prefers a longer loading screen over entering an incomplete world.
    # Babylon 9 exposes shader compilation on each Material, not Scene.compileMaterialsAsync().
    # Compile one representative mesh for each material + vertex-feature variant required by the active island and first camera view.
    full_scene_compile_marker = "if(typeof scene.compileMaterialsAsync==='function')sceneReadyTasks.push(scene.compileMaterialsAsync());"
    full_scene_compile_replacement = "sceneReadyTasks.push(compileStartupViewMaterialVariants().then(result=>{recordStartupTask('Compilación de shaders de la vista inicial',startupShaderWarmupStartedAt,performance.now(),'ready',result);return result;}));"
    if html.count(full_scene_compile_marker) != 1:
        raise SystemExit("Falta la marca de plantilla que el generador sustituye por la compilación acotada de shaders de la isla inicial.")

    # Compile the active island and initial view under the startup screen. Distant-island
    # terrain and NPC variants are prewarmed as those islands enter the streaming radius.
    initial_view_marker = "const sceneReadyTasks=[scene.whenReadyAsync()];"
    initial_view_replacement = r"""const startupCriticalMeshes=[];
   const compileStartupViewMaterialVariants=async()=>{
    const started=performance.now(),meshes=Array.isArray(scene.meshes)?scene.meshes:[];
    const progress=window.__ELSN_STARTUP_SHADER_COMPILATION_PROGRESS__={status:'collecting',startedAt:new Date().toISOString(),startedAtPerformance:started,totalSceneMeshes:meshes.length,processedSceneMeshes:0,startupMeshes:0,materialVariants:0,compiledVariants:0,skippedVariants:0,currentMaterial:null,currentMesh:null,lastProgressAt:new Date().toISOString()};
    const variants=[],seen=new Map(),deferredVariants=new Set();
    const activeIslandIndex=Number.isInteger(activeBeachIslandIndex)&&activeBeachIslandIndex>=0&&activeBeachIslandIndex<land.length?activeBeachIslandIndex:landIslandIndex(player.root.position.x,player.root.position.z);
    const activeIsland=land[activeIslandIndex]||null,activeCamera=scene.activeCamera||camera;
    let frustumPlanes=null;
    try{activeCamera.getViewMatrix(true);activeCamera.getProjectionMatrix(true);if(B.Frustum?.GetPlanes)frustumPlanes=B.Frustum.GetPlanes(activeCamera.getTransformationMatrix());}catch(_){}
    let enabledMeshes=0,unmaterialedMeshes=0,meshesWithoutGeometry=0,deferredMeshes=0;
    const knownMeshIslandIndex=mesh=>{
     const metadataIndex=Number(mesh?.metadata?.islandIndex);
     if(Number.isInteger(metadataIndex)&&metadataIndex>=0&&metadataIndex<land.length)return metadataIndex;
     const name=String(mesh?.name||'');
     const match=/^(?:NordicGroundCover|IslandHeightfield|LivingCoastalSand|NordicSubmergedSand|ContinuousOrganicShoreFoam|VolumetricShoreBreaker|ShoreBreakerWash|VillageGuardIsland)_(\d+)/.exec(name);
     if(match)return Number(match[1]);
     const guardMatch=/^VillageGuard(\d+)_/.exec(name);
     return guardMatch?Number(guardMatch[1]):null;
    };
    const meshVariantSignature=mesh=>{
     let kinds=[];try{if(typeof mesh.getVerticesDataKinds==='function')kinds=mesh.getVerticesDataKinds()||[];}catch(_){}
     const useInstances=!!(mesh.hasInstances||(Array.isArray(mesh.instances)&&mesh.instances.length)||mesh.hasThinInstances);
     const bones=mesh.skeleton&&Array.isArray(mesh.skeleton.bones)?mesh.skeleton.bones.length:0,morph=mesh.morphTargetManager&&Number(mesh.morphTargetManager.numTargets)||0;
     return JSON.stringify({className:typeof mesh.getClassName==='function'?mesh.getClassName():'mesh',vertexKinds:kinds.slice().sort(),bones,numBoneInfluencers:Number(mesh.numBoneInfluencers)||0,computeBonesUsingShaders:mesh.computeBonesUsingShaders!==false,morph,useVertexColors:mesh.useVertexColors===true,hasVertexAlpha:mesh.hasVertexAlpha===true,useInstances,thinInstances:!!mesh.hasThinInstances});
    };
    const deferMeshFromStartup=mesh=>{
     deferredMeshes++;
     const deferredRootMaterial=mesh.material;
     const deferredMaterials=deferredRootMaterial?(Array.isArray(deferredRootMaterial.subMaterials)?deferredRootMaterial.subMaterials.filter(Boolean):[deferredRootMaterial]):[];
     for(const material of deferredMaterials){if(material&&!material.isDisposed?.())deferredVariants.add(String(material.name||material.id||'material'));}
    };
    const belongsToInitialView=(mesh,islandIndexHint=knownMeshIslandIndex(mesh))=>{
     // Island-tagged meshes are classified by island before any expensive Babylon
     // ancestor/frustum calculation. The active island keeps its full-detail geometry;
     // distant islands are deferred until streaming brings them into view.
     if(islandIndexHint!==null)return islandIndexHint===activeIslandIndex;
     let inFrustum=false;
     try{
      if(frustumPlanes&&typeof mesh.isInFrustum==='function')inFrustum=!!mesh.isInFrustum(frustumPlanes);
     }catch(_){}
     if(inFrustum)return true;
     let center=null;
     try{center=mesh.getBoundingInfo?.().boundingBox?.centerWorld||mesh.getAbsolutePosition?.()||mesh.position;}catch(_){}
     return !!(activeIsland&&center&&Number.isFinite(center.x)&&Number.isFinite(center.z)&&
      Math.hypot(center.x-activeIsland.x,center.z-activeIsland.z)<=activeIsland.r*1.12);
    };
    // Compile the current island and the initial camera frustum only. Other island
    // variants remain deferred until their meshes enter the active streaming region.
    for(let index=0;index<meshes.length;index++){
     const mesh=meshes[index];
     progress.processedSceneMeshes=index+1;
     progress.currentMesh=String(mesh?.name||mesh?.id||'mesh').slice(0,100);
     if((index&31)===0){
      progress.lastProgressAt=new Date().toISOString();
      // Use a task-queue yield here rather than waiting on another render frame:
      // shader collection must still progress when a heavy first frame is delayed.
      await new Promise(resolve=>setTimeout(resolve,0));
     }
     if(!mesh||mesh.isDisposed&&mesh.isDisposed())continue;
     const islandIndexHint=knownMeshIslandIndex(mesh);
     // Skip tagged remote-island geometry before touching recursive enabled state,
     // world matrices or frustum bounds. This prevents a distant NPC part from
     // blocking the first-island shader warm-up.
     if(islandIndexHint!==null&&islandIndexHint!==activeIslandIndex){deferMeshFromStartup(mesh);continue;}
     let enabled=true;try{if(typeof mesh.isEnabled==='function')enabled=mesh.isEnabled(false)!==false;}catch(_){}
     if(!enabled)continue;
     if(!belongsToInitialView(mesh,islandIndexHint)){deferMeshFromStartup(mesh);continue;}
     const totalVertices=typeof mesh.getTotalVertices==='function'?Number(mesh.getTotalVertices()):NaN;
     if(Number.isFinite(totalVertices)&&totalVertices<=0){meshesWithoutGeometry++;continue;}
     const rootMaterial=mesh.material,materials=rootMaterial?(Array.isArray(rootMaterial.subMaterials)?rootMaterial.subMaterials.filter(Boolean):[rootMaterial]):[];
     const signature=meshVariantSignature(mesh);
     enabledMeshes++;startupCriticalMeshes.push(mesh);progress.startupMeshes=startupCriticalMeshes.length;progress.materialVariants=variants.length;progress.lastProgressAt=new Date().toISOString();
     if(!rootMaterial){unmaterialedMeshes++;continue;}
     if(!materials.length)continue;
     const useInstances=!!(mesh.hasInstances||(Array.isArray(mesh.instances)&&mesh.instances.length)||mesh.hasThinInstances);
     for(const material of materials){
      if(!material||material.isDisposed&&material.isDisposed())continue;
      let used=seen.get(material);if(!used){used=new Set();seen.set(material,used);}
      if(used.has(signature))continue;used.add(signature);variants.push({material,mesh,useInstances,signature});
     }
    }
    if(!startupCriticalMeshes.length)throw new Error('No hay mallas habilitadas en la isla inicial ni en la primera vista para validar la preparación gráfica.');
    if(!variants.length)throw new Error('No se encontraron variantes de materiales para preparar la isla inicial.');
    const batchSize=1;let compiled=0,skipped=0;const failures=[];
    progress.status='compiling';progress.materialVariants=variants.length;
    for(let offset=0;offset<variants.length;offset+=batchSize){
     const item=variants[offset],materialName=String(item.material.name||item.material.id||item.material.getClassName?.()||'material').slice(0,100);progress.currentMaterial=materialName;progress.currentMesh=String(item.mesh.name||item.mesh.id||'mesh').slice(0,100);progress.compiledVariants=compiled;progress.skippedVariants=skipped;progress.lastProgressAt=new Date().toISOString();
     if(item.material.isDisposed&&item.material.isDisposed()||item.mesh.isDisposed&&item.mesh.isDisposed()){skipped++;continue;}
     try{
      let alreadyReady=false;try{alreadyReady=typeof item.material.isReady==='function'&&item.material.isReady(item.mesh,item.useInstances);}catch(_){}
      if(alreadyReady){skipped++;continue;}
      if(typeof item.material.forceCompilationAsync!=='function'){
       throw new Error('El material no ofrece forceCompilationAsync y tampoco está listo.');
      }
      await item.material.forceCompilationAsync(item.mesh,{useInstances:item.useInstances});
      if(typeof item.material.isReady==='function'&&!item.material.isReady(item.mesh,item.useInstances))throw new Error('El material sigue sin estar listo después de compilar su variante.');
      compiled++;
     }catch(error){failures.push({name:materialName,mesh:String(item.mesh.name||item.mesh.id||'mesh').slice(0,100),error:String(error&&error.message||error).slice(0,220)});if(failures.length>=8)break;}
     await yieldStartupFrame();
    }
    if(failures.length)throw new Error('Falló la compilación de shaders de la isla inicial: '+JSON.stringify(failures));
    const readiness={startupViewComplete:true,completeBeforeMenu:true,status:'initial-island-and-view-ready',scope:'active island and initial camera frustum material vertex-feature variants',activeIslandIndex,activeIslandName:activeIsland?.name||null,sceneMeshes:meshes.length,enabledMeshes,startupMeshes:startupCriticalMeshes.length,deferredMeshes,uniqueMaterials:seen.size,materialVariants:variants.length,compiledMaterialVariants:compiled,skippedMaterialVariants:skipped,deferredMaterialVariants:deferredVariants.size,pendingMaterialVariants:0,failedMaterialVariants:0,unmaterialedMeshes,meshesWithoutGeometry,batchSize,elapsedMs:Number((performance.now()-started).toFixed(1))};
    if(compiled+skipped!==variants.length)throw new Error('La compilación de shaders no cubrió todas las variantes de la isla inicial: '+JSON.stringify(readiness));
    window.__ELSN_STARTUP_SHADER_READINESS__=readiness;Object.assign(progress,{status:'ready',compiledVariants:compiled,skippedVariants:skipped,currentMaterial:null,currentMesh:null,finishedAt:new Date().toISOString(),readiness});return readiness;
   };
   const startupShaderWarmupStartedAt=performance.now();
   const waitForInitialViewReadiness=async()=>{
    let readySamples=0,lastDiagnostic=null;
    const started=performance.now();
    window.__ELSN_STARTUP_SCENE_READINESS__={status:'running',startedAt:new Date(started).toISOString()};
    let lastSampleAt=started;
    while(performance.now()-started<600000){
     await yieldStartupFrame();
     const sampleAt=performance.now();
     if(sampleAt-lastSampleAt<500)continue;
     lastSampleAt=sampleAt;
     let checkedMeshes=0,notReadyCount=0,expectedMeshes=0;
     const notReadySamples=[];
     for(let index=0;index<startupCriticalMeshes.length;index++){
      const mesh=startupCriticalMeshes[index];
      if(!mesh||mesh.isDisposed&&mesh.isDisposed())continue;
      let enabled=true;
      try{if(typeof mesh.isEnabled==='function')enabled=mesh.isEnabled(true)!==false;}catch(_){}
      if(!enabled)continue;
      expectedMeshes++;checkedMeshes++;
      try{
       if(typeof mesh.isReady==='function'&&!mesh.isReady(true)){
        notReadyCount++;
        if(notReadySamples.length<24)notReadySamples.push(String(mesh.name||mesh.id||'mesh').slice(0,100));
       }
      }catch(error){
       notReadyCount++;
       if(notReadySamples.length<24)notReadySamples.push(String(mesh.name||mesh.id||'mesh').slice(0,80)+': '+String(error&&error.message||error).slice(0,100));
      }
     }
     const firstFrame=firstFrameRendered===true;
     const ready=firstFrame&&expectedMeshes>0&&checkedMeshes===expectedMeshes&&notReadyCount===0;
     readySamples=ready?readySamples+1:0;
     lastDiagnostic={firstFrameRendered:firstFrame,startupMeshCount:expectedMeshes,checkedStartupMeshes:checkedMeshes,notReadyMeshCount:notReadyCount,notReadyMeshes:notReadySamples,stableReadySamples:readySamples,readinessSampleIntervalMs:500,elapsedMs:Number((sampleAt-started).toFixed(1)),scope:'active island and initial camera view'};
     if(readySamples>=3){
      window.__ELSN_STARTUP_SCENE_READINESS__={...lastDiagnostic,status:'ready',validatedAt:new Date().toISOString()};
      return lastDiagnostic;
     }
    }
    window.__ELSN_STARTUP_SCENE_READINESS__={...(lastDiagnostic||{}),status:'failed',failedAt:new Date().toISOString()};
    throw new Error('La isla activa y la primera vista no terminaron de preparar mallas, texturas y shaders en 10 minutos: '+JSON.stringify(lastDiagnostic));
   };
   const sceneReadyTasks=[waitForInitialViewReadiness()];"""
    if html.count(initial_view_marker) != 1:
        raise SystemExit("No se encontró la única barrera de disponibilidad de escena para sustituirla por la comprobación de mundo completo.")
    html = html.replace(initial_view_marker, initial_view_replacement, 1)
    if html.count(full_scene_compile_marker) != 1:
        raise SystemExit("No se encontró la marca de plantilla de shaders de la isla inicial para sustituirla.")
    html = html.replace(full_scene_compile_marker, full_scene_compile_replacement, 1)

    # On touch devices, keep the full NPC GLB upgrade out of the fauna import window.
    # The complete fauna roster gets first access to the post-entry loading budget;
    # NPC models begin only after fauna reaches a terminal state and spatial work settles.
    optional_npc_scheduler_marker = "function beginSaga(){"
    optional_npc_scheduler_code = r"""function scheduleOptionalNpcModels(){
  const state=window.__ELSN_OPTIONAL_NPC_MODELS__||null;
  if(!state||state.state!=='queued-after-entry'||state.scheduleStarted)return;
  state.scheduleStarted=true;
  const poll=()=>{
   if(!gameStarted||document.hidden){setTimeout(poll,1200);return;}
   const enteredAt=Number(state.enteredAt)||Number(startupTimeline.gameStartedAt)||0;
   // A restored/test session can already have gameStarted=true while the public timestamp is still zero.
   // Fall through to the bounded grace deadline instead of polling forever at elapsed=0.
   const elapsedSinceEntry=enteredAt>0?Math.max(0,performance.now()-enteredAt):6500;
   const samples=Array.from(fpsFrameSamples.subarray(0,fpsFrameSampleCount)).filter(value=>Number.isFinite(value)&&value>0);
   const sorted=samples.slice().sort((a,b)=>a-b);
   const averageFps=samples.length?samples.length*1000/samples.reduce((sum,value)=>sum+value,0):0;
   const p95=sorted.length?sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*.95))]:Infinity;
   const spatial=window.__ELSN_SPATIAL_INDEX_BACKGROUND__||null;
   const spatialState=spatial&&spatial.state||'unavailable';
   const spatialReady=['ready','failed','failed-before-entry','already-ready','unavailable'].includes(spatialState);
   // The mobile loader imports one authentic warrior and one civilian first.
   // Match the readiness contract to that exact budget; nearby actors are upgraded later.
   const initialNpcBudget=typeof getInitialNpcVisualBudget==='function'?getInitialNpcVisualBudget():1;
   const lowMemoryNpcBudget=!!(isUltraLowEndMobile||isGalaxyA12LowEndMobile||isGalaxyA12NachoPerformance);
   const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);
   const requiredCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);
   const startupStable=samples.length>=12&&averageFps>=48&&Number.isFinite(p95)&&p95<=22;
   const startupGraceMs=2500,spatialWaitMs=4500,startupFallbackMs=6500;
   if(elapsedSinceEntry<startupGraceMs||(!spatialReady&&elapsedSinceEntry<spatialWaitMs)||(!startupStable&&elapsedSinceEntry<startupFallbackMs)){
    state.lastDeferredAt=new Date().toISOString();
    state.readiness={sampleCount:samples.length,averageFps:Number(averageFps.toFixed(1)),p95Ms:Number.isFinite(p95)?Number(p95.toFixed(2)):null,spatialState,elapsedSinceEntryMs:Number(elapsedSinceEntry.toFixed(1)),initialNpcBudget,startupStable,startupGraceMs,startupFallbackMs,policy:'2.5s grace; prefer 48 FPS and p95 <=22ms; spatial index gets 4.5s maximum; 6.5s hard fallback'};
    setTimeout(poll,350);
    return;
   }
   const run=()=>{
    if(state.state!=='queued-after-entry')return;
    if(document.hidden||!gameStarted){setTimeout(poll,1200);return;}
    state.state='loading-after-entry';
    state.startedAt=new Date().toISOString();
    state.requestedWarriors=requiredWarriors.length;
    state.requestedCivilians=requiredCivilians.length;
    state.initialNpcBudget=initialNpcBudget;
    if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='loading-after-entry';
    const npcLoadStarted=performance.now();
    let npcStartupPromise;
    try{npcStartupPromise=startNpcHumanModels();}
    catch(error){
     const message=String(error&&error.message||error);
     state.state='optional-failed';state.error=message;state.finishedAt=new Date().toISOString();
     if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='optional-failed';
     const roster=window.__elSinNombreStartupNpcRoster||{};
     roster.ready=false;roster.deferred=true;roster.state='optional-failed';roster.error=message;
     console.warn('Los NPC mantienen sus cuerpos procedurales; falló la mejora GLB diferida:',error);
     return;
    }
    Promise.resolve(npcStartupPromise).then(()=>{
     const roster=window.__elSinNombreStartupNpcRoster||{};
     roster.gameplayReady=true;roster.modelsReady=roster.ready===true;roster.deferred=false;roster.state=roster.modelsReady?'ready-after-entry':'optional-failed';roster.finishedAt=new Date().toISOString();
     state.state=roster.modelsReady?'ready-after-entry':'optional-failed';state.finishedAt=roster.finishedAt;
     if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='ready-after-entry';
     recordStartupTask('Mejora GLB inicial de NPC cercanos',npcLoadStarted,performance.now(),'ready-after-entry',roster);
     if(typeof scheduleNearbyNpcVisualUpgrades==='function')scheduleNearbyNpcVisualUpgrades();
    }).catch(error=>{
     const message=String(error&&error.message||error);
     const roster=window.__elSinNombreStartupNpcRoster||{};
     roster.ready=false;roster.deferred=true;roster.state='optional-failed';roster.error=message;
     state.state='optional-failed';state.error=message;state.finishedAt=new Date().toISOString();
     if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='optional-failed';
     recordStartupTask('Mejora GLB de guardianes y aldeanos',npcLoadStarted,performance.now(),'optional-failed',{message,initialNpcBudget});
     console.warn('Los NPC mantienen sus cuerpos de juego; se programará otro intento de mejora GLB:',error);
     if(typeof scheduleMissingEnemyVikingsRetry==='function')scheduleMissingEnemyVikingsRetry(12000);
    });
   };
   let idleDispatchStarted=false,idleFallbackTimer=0;
   const dispatchRun=()=>{
    if(idleDispatchStarted)return;
    idleDispatchStarted=true;
    if(idleFallbackTimer)clearTimeout(idleFallbackTimer);
    run();
   };
   if(typeof window.requestIdleCallback==='function'){
    window.requestIdleCallback(dispatchRun,{timeout:800});
    // A real timer backs up idle callbacks that are present but never delivered.
    idleFallbackTimer=setTimeout(dispatchRun,1500);
   }else setTimeout(dispatchRun,500);
  };
  setTimeout(poll,300);
}
"""
    if html.count(optional_npc_scheduler_marker) != 1:
        raise SystemExit("No se encontró el punto único de entrada a la campaña para el scheduler de NPC.")
    html = html.replace(optional_npc_scheduler_marker, optional_npc_scheduler_code+optional_npc_scheduler_marker, 1)

    # Start fauna soon after the initial NPC upgrade, not after a fixed 15–26 second delay.
    # This is a one-way queue: NPC GLBs first, then the five gulls and terrestrial wildlife.
    fauna_schedule_marker = "if(elapsedSinceEntry<15000||(!spatialResolved&&elapsedSinceEntry<26000)){"
    fauna_schedule_replacement = """const npcModels=window.__ELSN_OPTIONAL_NPC_MODELS__||null;
   const npcState=npcModels&&npcModels.state||'not-required';
   const npcResolved=!npcModels||['ready-after-entry','optional-failed'].includes(npcState);
   if(elapsedSinceEntry<1800||!npcResolved||(!spatialResolved&&elapsedSinceEntry<9000)){"""
    if html.count(fauna_schedule_marker) != 1:
        raise SystemExit("No se encontró el scheduler único de fauna para serializarlo después de los NPC iniciales.")
    html = html.replace(fauna_schedule_marker, fauna_schedule_replacement, 1)
    fauna_idle_marker = "window.requestIdleCallback(dispatchStart,{timeout:5000});"
    if html.count(fauna_idle_marker) != 1:
        raise SystemExit("No se encontró el plazo único de prioridad idle para la fauna.")
    html = html.replace(fauna_idle_marker, "window.requestIdleCallback(dispatchStart,{timeout:2200});", 1)
    fauna_fallback_marker = "idleFallbackTimer=setTimeout(dispatchStart,6000);"
    if html.count(fauna_fallback_marker) != 1:
        raise SystemExit("No se encontró el respaldo temporal único del scheduler de fauna.")
    html = html.replace(fauna_fallback_marker, "idleFallbackTimer=setTimeout(dispatchStart,2800);", 1)

    # Startup memory accounting must not overlap the deferred NPC GLB upgrade.
    npc_memory_task_marker = "const heavyTasksFinished=['ready-after-entry','optional-failed'].includes(faunaState)&&['ready','failed'].includes(spatialState);"
    npc_memory_task_replacement = "const npcState=window.__ELSN_OPTIONAL_NPC_MODELS__&&window.__ELSN_OPTIONAL_NPC_MODELS__.state||'not-required';\n  const npcFinished=!window.__ELSN_OPTIONAL_NPC_MODELS__||['ready-before-entry','ready-after-entry','optional-failed'].includes(npcState);\n  const heavyTasksFinished=['ready-before-entry','ready-after-entry','optional-failed'].includes(faunaState)&&['ready','failed'].includes(spatialState)&&npcFinished;"
    if html.count(npc_memory_task_marker) != 1:
        raise SystemExit("No se encontró el punto único de sincronización del cálculo de memoria móvil.")
    html = html.replace(npc_memory_task_marker,npc_memory_task_replacement,1)


    global USER_AGENT
    USER_AGENT = (
        f"EL-SIN-NOMBRE-WebBuild/{game_version} "
        "(+https://github.com/bonillamarquezpablo-lab/Minimo-android)"
    )
    print(f"Preparando EL SIN NOMBRE {game_version}.")

    # Fail the deployment if an inline JavaScript edit is syntactically invalid.
    # The GitHub-hosted runner provides Node.js; this catches startup regressions
    # before the new web build replaces the previous playable release.
    script_blocks = re.findall(r"<script\b[^>]*>(.*?)</script\s*>", html, flags=re.IGNORECASE | re.DOTALL)
    inline_scripts = [block for block in script_blocks if block.strip()]
    if not inline_scripts:
        raise SystemExit("No inline JavaScript blocks were found to validate.")
    node = shutil.which("node")
    if not node:
        raise SystemExit("Node.js is required to validate the inline game JavaScript.")
    with tempfile.TemporaryDirectory(prefix="norse-js-check-") as temp_dir:
        check_file = Path(temp_dir) / "game-inline.js"
        check_file.write_text("\n".join(inline_scripts), encoding="utf-8")
        check = subprocess.run([node, "--check", str(check_file)], capture_output=True, text=True)
        if check.returncode != 0:
            raise SystemExit("JavaScript syntax validation failed:\n" + check.stderr)
    print(f"JavaScript syntax validation passed ({len(inline_scripts)} inline script block(s)).")
    navigation_check = subprocess.run(
        [node, "--check", str(ROOT / "scripts" / "nordic" / "navigation-suite.js")],
        capture_output=True, text=True,
    )
    if navigation_check.returncode != 0:
        raise SystemExit("Navigation runtime JavaScript syntax validation failed:\n" + navigation_check.stderr)
    print("Navigation runtime JavaScript syntax validation passed.")
    # Anchor decorative terrain objects to the actual rendered GroundMesh. The
    # analytical heightfield can differ from the rendered triangle interpolation,
    # leaving rocks, tree trunks and shrubs visibly detached from the island.
    ground_anchor_replacements = (
        (
            "function createRock(x,z){\n  const gy=terrainSurfaceAt(x,z),sx=",
            "function createRock(x,z){\n  const gy=renderedTerrainSurfaceAt(x,z),sx=",
            "rock",
        ),
        (
            "const groundY=terrainHeightOnIsland(island,x,z),normal=terrainNormalAt(x,z,.42);\n  const root=newGroup('NaturalBroadleafShrub',null)",
            "const groundY=renderedTerrainSurfaceAt(x,z),normal=terrainNormalAt(x,z,.42);\n  const root=newGroup('NaturalBroadleafShrub',null)",
            "shrub",
        ),
    )
    for detached_anchor, rendered_anchor, label in ground_anchor_replacements:
        if html.count(detached_anchor) != 1:
            raise SystemExit(f"No se encontró exactamente un anclaje de terreno para {label}.")
        html = html.replace(detached_anchor, rendered_anchor, 1)

    # Bedrolls are mats placed flat on the ground: rotate them around the vertical Y axis,
    # not around Z (which tilted one edge into the soil by more than 7 cm).
    bedroll_rotation_marker = "box('OutpostBedroll_'+vl.index+'_'+tent,camp,[ox,.13,oz+.85],[.72,.16,.95],M.fur,[0,0,rot]);"
    bedroll_rotation_code = "box('OutpostBedroll_'+vl.index+'_'+tent,camp,[ox,.13,oz+.85],[.72,.16,.95],M.fur,[0,rot,0]);"
    if html.count(bedroll_rotation_marker) != 1:
        raise SystemExit("No se encontró exactamente la orientación original de los catres del puesto avanzado.")
    html = html.replace(bedroll_rotation_marker, bedroll_rotation_code, 1)
    bedroll_grounding_marker = "for(const bedroll of camp.__groundingBedrolls||[])placeBoxBase(bedroll,.08);"
    bedroll_grounding_code = """const bedrollLowerLocalCorners=mesh=>{
    const corners=mesh.getBoundingInfo?.()?.boundingBox?.vectors;
    if(!Array.isArray(corners)||corners.length!==8)throw new Error('Outpost bedroll has no complete local bounds: '+mesh.name);
    const lowerY=Math.min(...corners.map(point=>point.y));
    return corners.filter(point=>point.y<=lowerY+1e-5);
   };
   const bedrollWorldLowerCorners=mesh=>{
    mesh.computeWorldMatrix(true);
    return bedrollLowerLocalCorners(mesh).map(point=>BABYLON.Vector3.TransformCoordinates(point,mesh.getWorldMatrix()));
   };
   const fitBedrollGroundPlane=samples=>{
    const count=samples.length,cx=samples.reduce((sum,p)=>sum+p.x,0)/count,cz=samples.reduce((sum,p)=>sum+p.z,0)/count;
    const local=samples.map(p=>({x:p.x-cx,z:p.z-cz,y:p.terrainY}));
    const sx=local.reduce((sum,p)=>sum+p.x,0),sz=local.reduce((sum,p)=>sum+p.z,0);
    const sxx=local.reduce((sum,p)=>sum+p.x*p.x,0),szz=local.reduce((sum,p)=>sum+p.z*p.z,0),sxz=local.reduce((sum,p)=>sum+p.x*p.z,0);
    const sxy=local.reduce((sum,p)=>sum+p.x*p.y,0),szy=local.reduce((sum,p)=>sum+p.z*p.y,0),sy=local.reduce((sum,p)=>sum+p.y,0);
    const matrix=[[sxx,sxz,sx,sxy],[sxz,szz,sz,szy],[sx,sz,count,sy]];
    for(let column=0;column<3;column++){
     let pivot=column;for(let row=column+1;row<3;row++)if(Math.abs(matrix[row][column])>Math.abs(matrix[pivot][column]))pivot=row;
     if(Math.abs(matrix[pivot][column])<1e-10)throw new Error('Outpost bedroll terrain plane is singular.');
     [matrix[column],matrix[pivot]]=[matrix[pivot],matrix[column]];
     const divisor=matrix[column][column];for(let k=column;k<4;k++)matrix[column][k]/=divisor;
     for(let row=0;row<3;row++)if(row!==column){const factor=matrix[row][column];for(let k=column;k<4;k++)matrix[row][k]-=factor*matrix[column][k];}
    }
    return {slopeX:matrix[0][3],slopeZ:matrix[1][3]};
   };
   const alignBedrollToRenderedGround=mesh=>{
    placeBoxBase(mesh,.08);
    const initialCorners=bedrollWorldLowerCorners(mesh);
    const initialSamples=initialCorners.map(point=>({x:point.x,z:point.z,terrainY:renderedTerrainSurfaceAt(point.x,point.z)}));
    if(initialSamples.length!==4||initialSamples.some(point=>!Number.isFinite(point.terrainY)))throw new Error('Outpost bedroll must have four valid ground samples: '+mesh.name);
    const slope=fitBedrollGroundPlane(initialSamples);
    const normal=new BABYLON.Vector3(-slope.slopeX,1,-slope.slopeZ).normalize();
    const yaw=Number(mesh.rotation?.y)||0;
    const yawX=new BABYLON.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const tangentX=yawX.subtract(normal.scale(BABYLON.Vector3.Dot(yawX,normal))).normalize();
    const tangentZ=BABYLON.Vector3.Cross(tangentX,normal).normalize();
    if(!Number.isFinite(tangentX.x)||!Number.isFinite(tangentZ.z))throw new Error('Outpost bedroll terrain orientation is invalid: '+mesh.name);
    mesh.rotation.copyFromFloats(0,0,0);
    mesh.rotationQuaternion=BABYLON.Quaternion.RotationQuaternionFromAxis(tangentX,normal,tangentZ);
    mesh.computeWorldMatrix(true);
    const alignedCorners=bedrollWorldLowerCorners(mesh);
    const alignedSamples=alignedCorners.map(point=>({point,terrainY:renderedTerrainSurfaceAt(point.x,point.z)}));
    if(alignedSamples.some(sample=>!Number.isFinite(sample.terrainY)))throw new Error('Outpost bedroll aligned corners have invalid terrain: '+mesh.name);
    const alignedGaps=alignedSamples.map(sample=>sample.point.y-sample.terrainY);
    const minimumGap=Math.min(...alignedGaps),maximumGap=Math.max(...alignedGaps);
    // Center the residual range: this minimizes the worst absolute gap across all four corners.
    // A very small amount of terrain overlap is preferable to leaving one edge visibly floating.
    const lift=-(minimumGap+maximumGap)*.5;
    if(!Number.isFinite(lift)||Math.abs(lift)>.30)throw new Error('Outpost bedroll slope correction is outside the safe range: '+mesh.name+' ('+lift+')');
    mesh.position.y+=lift;
    mesh.computeWorldMatrix(true);
    const finalCorners=bedrollWorldLowerCorners(mesh);
    const finalSamples=finalCorners.map(point=>({point,terrainY:renderedTerrainSurfaceAt(point.x,point.z)}));
    const gaps=finalSamples.map(sample=>sample.point.y-sample.terrainY);
    const maximumAbsoluteGap=Math.max(...gaps.map(Math.abs));
    if(finalSamples.some(sample=>!Number.isFinite(sample.terrainY))||maximumAbsoluteGap>.02)
     throw new Error('Outpost bedroll lower-corner contact exceeds 2 cm: '+mesh.name+' ('+maximumAbsoluteGap+')');
    for(const sample of finalSamples)recordContact(mesh.name,sample.point.x,sample.point.z,sample.terrainY);
   };
   for(const bedroll of camp.__groundingBedrolls||[])alignBedrollToRenderedGround(bedroll);""";
    if html.count(bedroll_grounding_marker) != 1:
        raise SystemExit("No se encontró exactamente el asiento horizontal de los catres del puesto avanzado.")
    html = html.replace(bedroll_grounding_marker, bedroll_grounding_code, 1)
    bedroll_support_marker = "camp.__groundingSupportMeshes.push({mesh:bedroll,kind:'box',halfHeight:.08});"
    bedroll_support_code = "camp.__groundingSupportMeshes.push({mesh:bedroll,kind:'oriented-box',halfHeight:.08});"
    if html.count(bedroll_support_marker) != 1:
        raise SystemExit("No se encontró exactamente el registro de apoyo geométrico de los catres.")
    html = html.replace(bedroll_support_marker, bedroll_support_code, 1)
    support_points_marker = """     const supportPoints=(group?.__groundingSupportMeshes||[]).map(entry=>{
      const mesh=entry.mesh;if(!mesh)return null;
      try{mesh.computeWorldMatrix(true);}catch(_){}
      const angle=entry.kind==='tilted-cylinder'?(Number(mesh.rotation?.z)||0):0,halfHeight=Number(entry.halfHeight)||0;
      const localX=mesh.position.x+(entry.kind==='tilted-cylinder'?Math.sin(angle)*halfHeight:0),localY=mesh.position.y-(entry.kind==='tilted-cylinder'?Math.cos(angle)*halfHeight:halfHeight),worldX=p.x+localX,worldZ=p.z+mesh.position.z,baseY=p.y+localY,terrainY=renderedTerrainSurfaceAt(worldX,worldZ);
      return {dx:worldX-p.x,dz:worldZ-p.z,baseY,name:mesh.name,terrainY:Number(terrainY.toFixed(4)),baseGapMeters:Number((baseY-terrainY).toFixed(4)),kind:entry.kind};
     }).filter(Boolean);"""
    support_points_code = """     const supportPoints=(group?.__groundingSupportMeshes||[]).flatMap(entry=>{
      const mesh=entry.mesh;if(!mesh)return [];
      try{mesh.computeWorldMatrix(true);}catch(_){}
      if(entry.kind==='oriented-box'){
       const localCorners=mesh.getBoundingInfo?.()?.boundingBox?.vectors;
       if(!Array.isArray(localCorners)||localCorners.length!==8)return [];
       const lowestLocalY=Math.min(...localCorners.map(point=>point.y));
       return localCorners.filter(point=>point.y<=lowestLocalY+1e-5).map(corner=>{
        const point=BABYLON.Vector3.TransformCoordinates(corner,mesh.getWorldMatrix());
        const terrainY=renderedTerrainSurfaceAt(point.x,point.z);
        return {dx:point.x-p.x,dz:point.z-p.z,baseY:point.y,name:mesh.name,terrainY:Number(terrainY.toFixed(4)),baseGapMeters:Number((point.y-terrainY).toFixed(4)),kind:entry.kind};
       });
      }
      const angle=entry.kind==='tilted-cylinder'?(Number(mesh.rotation?.z)||0):0,halfHeight=Number(entry.halfHeight)||0;
      const localX=mesh.position.x+(entry.kind==='tilted-cylinder'?Math.sin(angle)*halfHeight:0),localY=mesh.position.y-(entry.kind==='tilted-cylinder'?Math.cos(angle)*halfHeight:halfHeight),worldX=p.x+localX,worldZ=p.z+mesh.position.z,baseY=p.y+localY,terrainY=renderedTerrainSurfaceAt(worldX,worldZ);
      return [{dx:worldX-p.x,dz:worldZ-p.z,baseY,name:mesh.name,terrainY:Number(terrainY.toFixed(4)),baseGapMeters:Number((baseY-terrainY).toFixed(4)),kind:entry.kind}];
     });"""
    if html.count(support_points_marker) != 1:
        raise SystemExit("No se encontró exactamente el diagnóstico de apoyos de los campamentos.")
    html = html.replace(support_points_marker, support_points_code, 1)
    print("OK bedroll orientation and all four lower-corner support measurements are grounded on the rendered terrain.")

    # Add a runtime check for every boulder using its actual world-space bounding box.
    rock_audit_marker = "window.__ELSN_TEST__={"
    rock_audit_code = """window.__ELSN_TEST__={
    outerLandmarkGrounding:()=>[
     {name:'NorseThingstead_10',islandIndex:10,offsetY:0},
     {name:'NorseCoastalPier_11',islandIndex:11,offsetY:.10,minimumY:.10},
     {name:'NorseCoastalBeacon_12',islandIndex:12,offsetY:0}
    ].map(spec=>{
     const root=scene.getTransformNodeByName?.(spec.name)||scene.getMeshByName?.(spec.name)||null;
     if(!root)return {name:spec.name,found:false,islandIndex:spec.islandIndex};
     root.computeWorldMatrix?.(true);
     const position=root.getAbsolutePosition?.()||root.position;
     const terrainY=renderedTerrainSurfaceAt(position.x,position.z);
     const expectedY=spec.minimumY===undefined?terrainY:Math.max(spec.minimumY,terrainY+spec.offsetY);
     return {name:spec.name,found:true,islandIndex:spec.islandIndex,x:Number(position.x.toFixed(3)),y:Number(position.y.toFixed(4)),z:Number(position.z.toFixed(3)),terrainY:Number(terrainY.toFixed(4)),expectedY:Number(expectedY.toFixed(4)),anchorErrorMeters:Number((position.y-expectedY).toFixed(4))};
    }),
    rockGroundingAudit:()=>rocks.map((rock,index)=>{
     const mesh=rock?.meshes?.[0];if(!mesh)return {index,valid:false};
     mesh.computeWorldMatrix?.(true);
     const bounds=mesh.getBoundingInfo?.()?.boundingBox;
     const bottomY=Number(bounds?.minimumWorld?.y??(mesh.position.y-mesh.scaling.y*.5));
     const topY=Number(bounds?.maximumWorld?.y??(mesh.position.y+mesh.scaling.y*.5));
     const terrainY=renderedTerrainSurfaceAt(rock.x,rock.z);
     const heightMeters=topY-bottomY;
     const burialFraction=Number.isFinite(heightMeters)&&heightMeters>0?Math.max(0,(terrainY-bottomY)/heightMeters):null;
     return {index,x:Number(rock.x.toFixed(3)),z:Number(rock.z.toFixed(3)),bottomY:Number(bottomY.toFixed(4)),topY:Number(topY.toFixed(4)),heightMeters:Number(heightMeters.toFixed(4)),burialFraction:burialFraction===null?null:Number(burialFraction.toFixed(4)),renderedTerrainY:Number(terrainY.toFixed(4)),gapMeters:Number((bottomY-terrainY).toFixed(4)),valid:Number.isFinite(bottomY)&&Number.isFinite(topY)&&heightMeters>0&&Number.isFinite(terrainY)};
    }),"""
    if html.count(rock_audit_marker) != 1:
        raise SystemExit("No se encontró la API de auditoría para anclar rocas.")
    html = html.replace(rock_audit_marker, rock_audit_code, 1)

    # Keep every island garrison prop attached to its registered root.
    # Previously the flagpole, standard and three stakes were free scene roots,
    # so distance culling of IslandGarrisonOutpost_N left them visible over the sea.
    detached_flagpole = """  const flagPole=cyl('IslandGarrisonFlagpole_'+islandIndex,null,[flagX,flagY+2.15,flagZ],4.3,.075,.075,M.woodLight);
  const flagGroup=newGroup('IslandGarrisonStandard_'+islandIndex,null);flagGroup.position=v(flagX,flagY+3.55,flagZ);"""
    attached_flagpole = """  const garrisonWorldToLocal=(x,y,z)=>{outpostRoot.computeWorldMatrix(true);const inverse=outpostRoot.getWorldMatrix().clone();inverse.invert();return BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(x,y,z),inverse);};
  const flagPoleLocal=garrisonWorldToLocal(flagX,flagY+2.15,flagZ);
  const flagPole=cyl('IslandGarrisonFlagpole_'+islandIndex,outpostRoot,[flagPoleLocal.x,flagPoleLocal.y,flagPoleLocal.z],4.3,.075,.075,M.woodLight);flagPole.parent=outpostRoot;
  const flagGroup=newGroup('IslandGarrisonStandard_'+islandIndex,outpostRoot);flagGroup.parent=outpostRoot;const flagGroupLocal=garrisonWorldToLocal(flagX,flagY+3.55,flagZ);flagGroup.position.copyFrom(flagGroupLocal);"""
    flagpole_occurrences = html.count(detached_flagpole)
    if flagpole_occurrences < 1:
        raise SystemExit("No se encontró ninguna pareja de raíces independientes de bandera de guarnición.")
    html = html.replace(detached_flagpole, attached_flagpole)
    if html.count(detached_flagpole) or html.count(attached_flagpole) != flagpole_occurrences:
        raise SystemExit("No se pudieron anclar todas las banderas de las guarniciones.")

    detached_stake = """   cyl('IslandGarrisonStake_'+islandIndex+'_'+stake,null,[px,py+.42,pz],.84,.10,.14,M.woodDark,[Math.sin(a)*.07,0,Math.cos(a)*-.07]);"""
    attached_stake = """   const stakeLocal=garrisonWorldToLocal(px,py+.42,pz);const stakeMesh=cyl('IslandGarrisonStake_'+islandIndex+'_'+stake,outpostRoot,[stakeLocal.x,stakeLocal.y,stakeLocal.z],.84,.10,.14,M.woodDark,[Math.sin(a)*.07,0,Math.cos(a)*-.07]);if(stakeMesh)stakeMesh.parent=outpostRoot;"""
    stake_occurrences = html.count(detached_stake)
    if stake_occurrences < 1:
        raise SystemExit("No se encontró ninguna raíz independiente de estacas de guarnición.")
    html = html.replace(detached_stake, attached_stake)
    if html.count(detached_stake) or html.count(attached_stake) != stake_occurrences:
        raise SystemExit("No se pudieron anclar todas las estacas de las guarniciones.")

    # Keep the short offshore view only on explicitly detected ultra-low-end Android devices in Performance mode.
    # Other devices retain each structure's existing normal visibility distance while aboard the ship.
    boat_visibility_marker = "boatVisibleDistance:Math.max(30,Number(options.boatVisibleDistance)||55),"
    boat_visibility_code = "boatVisibleDistance:isUltraLowEndMobile?Math.max(30,Number(options.boatVisibleDistance)||55):Math.max(60,Number(options.maxVisibleDistance)||205),"
    if html.count(boat_visibility_marker) != 1:
        raise SystemExit("No se encontró exactamente el límite de visibilidad en barco de las estructuras habitables.")
    html = html.replace(boat_visibility_marker, boat_visibility_code, 1)

    # Garrison flags now live in outpost-local coordinates. The invasion and
    # capture controllers historically wrote world-space Y values because the
    # flag group used to be a scene root. Convert those writes as well, or a
    # captured/lost garrison can push its banner several metres into the sea.
    detached_flag_base_y = "flagBaseY:flagY+3.55"
    local_flag_base_y = "flagBaseY:flagY+3.55-outpostGroundY"
    if html.count(detached_flag_base_y) != 1:
        raise SystemExit("No se encontró exactamente la altura base de las banderas de guarnición.")
    html = html.replace(detached_flag_base_y, local_flag_base_y, 1)

    detached_flag_reset = "if(vl.flagGroup){vl.flagGroup.position.y=vl.flagBaseY||terrainSurfaceAt(vl.x,vl.z)+4.65;vl.flagGroup.scaling.set(1,1,1);}"
    local_flag_reset = "if(vl.flagGroup){vl.flagGroup.position.y=vl.flagBaseY??(terrainSurfaceAt(vl.x,vl.z)+4.65);vl.flagGroup.scaling.set(1,1,1);}"
    flag_reset_occurrences = html.count(detached_flag_reset)
    if flag_reset_occurrences != 2:
        raise SystemExit(f"Se esperaban dos reinicios de bandera y se encontraron {flag_reset_occurrences}.")
    html = html.replace(detached_flag_reset, local_flag_reset)
    if html.count(detached_flag_reset) or html.count(local_flag_reset) != flag_reset_occurrences:
        raise SystemExit("No se pudieron adaptar los reinicios de bandera al espacio local.")

    detached_capture_raise = "village.flagGroup.position.y=2.15+2.5*ease;"
    local_capture_raise = "village.flagGroup.position.y=(village.islandGarrison?2.15-(village.outpostRoot?.position?.y||0):2.15)+2.5*ease;"
    if html.count(detached_capture_raise) != 1:
        raise SystemExit("No se encontró exactamente la animación de izado de bandera.")
    html = html.replace(detached_capture_raise, local_capture_raise, 1)

    # The garrison grounding probe must measure the flag group's world transform,
    # not its local Y after the group becomes a child of IslandGarrisonOutpost_N.
    detached_flag_measure = """    const flagPosition=village.flagGroup?.getAbsolutePosition?village.flagGroup.getAbsolutePosition():village.flagGroup?.position;"""
    world_flag_measure = """    village.flagGroup?.computeWorldMatrix?.(true);
    const flagPosition=village.flagGroup?.getAbsolutePosition?.()||village.flagGroup?.position;"""
    if html.count(detached_flag_measure) != 1:
        raise SystemExit("No se encontró exactamente una medición de altura de bandera de guarnición.")
    html = html.replace(detached_flag_measure, world_flag_measure, 1)

    # Audit the actual ground contact of the flagpole and verify every garrison
    # prop is parented to the outpost. The flag cloth's origin is intentionally
    # 3.55m above ground and must never be compared directly with the terrain.
    detached_flag_error = """    const flagErrorMeters=flagPosition?Math.abs((flagPosition.y-3.55)-flagGroundY):Infinity;"""
    pole_ground_error = """    const outpostRoot=village.outpostRoot||null;
    const flagPoleMesh=scene.getMeshByName('IslandGarrisonFlagpole_'+village.landIndex);
    flagPoleMesh?.computeWorldMatrix?.(true);
    const flagPoleWorld=flagPoleMesh?.getAbsolutePosition?.()||null;
    const flagPoleGroundY=flagPoleWorld?renderedTerrainSurfaceAt(flagPoleWorld.x,flagPoleWorld.z):NaN;
    const flagErrorMeters=flagPoleWorld?Math.abs((flagPoleWorld.y-2.15)-flagPoleGroundY):Infinity;
    const stakeMeshes=[0,1,2].map(stake=>scene.getMeshByName('IslandGarrisonStake_'+village.landIndex+'_'+stake));
    const flagGroupMesh=village.flagGroup||scene.getTransformNodeByName?.('IslandGarrisonStandard_'+village.landIndex)||scene.getMeshByName('IslandGarrisonStandard_'+village.landIndex);
    const detachedPropCount=[flagPoleMesh,flagGroupMesh,...stakeMeshes].filter(prop=>!prop||prop.parent!==outpostRoot).length;"""
    if html.count(detached_flag_error) != 1:
        raise SystemExit("No se encontró exactamente una medición de contacto de la bandera de guarnición.")
    html = html.replace(detached_flag_error, pole_ground_error, 1)
    detached_garrison_return = """    return {island:village.name,islandIndex:village.landIndex,outpostX:root?Number(root.x.toFixed(2)):null,outpostZ:root?Number(root.z.toFixed(2)):null,outpostErrorMeters:Number(outpostErrorMeters.toFixed(4)),guardErrorMeters:Number(guardErrorMeters.toFixed(4)),flagErrorMeters:Number(flagErrorMeters.toFixed(4)),maximumAnchorErrorMeters:Number(Math.max(outpostErrorMeters,guardErrorMeters,flagErrorMeters).toFixed(4))};"""
    verified_garrison_return = """    return {island:village.name,islandIndex:village.landIndex,outpostX:root?Number(root.x.toFixed(2)):null,outpostZ:root?Number(root.z.toFixed(2)):null,outpostErrorMeters:Number(outpostErrorMeters.toFixed(4)),guardErrorMeters:Number(guardErrorMeters.toFixed(4)),flagErrorMeters:Number(flagErrorMeters.toFixed(4)),detachedPropCount,flagPoleParent:flagPoleMesh?.parent?.name||null,flagGroupParent:flagGroupMesh?.parent?.name||null,maximumAnchorErrorMeters:Number(Math.max(outpostErrorMeters,guardErrorMeters,flagErrorMeters).toFixed(4))};"""
    if html.count(detached_garrison_return) != 1:
        raise SystemExit("No se encontró exactamente un informe de anclaje de guarnición.")
    html = html.replace(detached_garrison_return, verified_garrison_return, 1)

    # After moving a garrison root, re-sample each child prop at its new world X/Z.
    # This prevents the flagpole, standard and stakes from hovering over the shoreline.
    detached_relocation = """      else root.position.copyFrom?root.position.copyFrom(targetPosition):root.position.set(candidate.x,candidate.centerY-entry.baseOffset,candidate.z);"""
    reanchored_relocation = """      else root.position.copyFrom?root.position.copyFrom(targetPosition):root.position.set(candidate.x,candidate.centerY-entry.baseOffset,candidate.z);
      if(String(root.name||'').startsWith('IslandGarrisonOutpost_')){
       const garrison=villages.find(item=>item.outpostRoot===root);
       const toLocal=(x,y,z)=>{root.computeWorldMatrix(true);const inverse=root.getWorldMatrix().clone();inverse.invert();return BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(x,y,z),inverse);};
       const reanchorPart=(node,height)=>{if(!node?.position)return;node.computeWorldMatrix?.(true);const world=node.getAbsolutePosition?.();if(!world)return;const groundY=renderedTerrainSurfaceAt(world.x,world.z);node.position.copyFrom(toLocal(world.x,groundY+height,world.z));};
       reanchorPart(scene.getMeshByName('IslandGarrisonFlagpole_'+(garrison?.landIndex??-1)),2.15);
       const garrisonFlagGroup=garrison?.flagGroup||scene.getTransformNodeByName?.('IslandGarrisonStandard_'+(garrison?.landIndex??-1));
       reanchorPart(garrisonFlagGroup,3.55);
       if(garrison&&garrisonFlagGroup?.position)garrison.flagBaseY=garrisonFlagGroup.position.y;
       for(let stake=0;stake<3;stake++)reanchorPart(scene.getMeshByName('IslandGarrisonStake_'+(garrison?.landIndex??-1)+'_'+stake),.42);
      }"""
    if html.count(detached_relocation) < 1:
        raise SystemExit("No se encontró el movimiento de anclaje usado por el reparador de estructuras.")
    html = html.replace(detached_relocation, reanchored_relocation)


    # Align outer-island landmarks to the rendered terrain heightfield.
    outer_landmark_anchor_replacements = (
        (
            "const x=island.x,z=island.z,y=terrainSurfaceAt(x,z),circle=newGroup('NorseThingstead_'+index,null),ringRadius=5.2;",
            "const x=island.x,z=island.z,y=renderedTerrainSurfaceAt(x,z),circle=newGroup('NorseThingstead_'+index,null),ringRadius=5.2;",
            "NorseThingstead",
        ),
        (
            "pier.position=v(startX,Math.max(.10,terrainSurfaceAt(startX,startZ)+.10),startZ);pier.rotation.y=-angle;",
            "pier.position=v(startX,Math.max(.10,renderedTerrainSurfaceAt(startX,startZ)+.10),startZ);pier.rotation.y=-angle;",
            "NorseCoastalPier",
        ),
        (
            "const x=island.x,z=island.z,y=terrainSurfaceAt(x,z),tower=newGroup('NorseCoastalBeacon_'+index,null);",
            "const x=island.x,z=island.z,y=renderedTerrainSurfaceAt(x,z),tower=newGroup('NorseCoastalBeacon_'+index,null);",
            "NorseCoastalBeacon",
        ),
    )
    for detached_anchor, rendered_anchor, label in outer_landmark_anchor_replacements:
        if html.count(detached_anchor) != 1:
            raise SystemExit(f"No se encontró exactamente un anclaje original para {label}.")
        html = html.replace(detached_anchor, rendered_anchor, 1)

    # Include outer-island landmarks in the offshore structural inventory.
    old_structure_pattern = "const structureNamePattern=/(?:weatherednorsehut|"
    new_structure_pattern = "const structureNamePattern=/(?:norsethingstead|norsecoastalpier|norsecoastalbeacon|weatherednorsehut|"
    if html.count(old_structure_pattern) != 1:
        raise SystemExit("No se encontró exactamente el patrón principal del inventario estructural.")
    html = html.replace(old_structure_pattern, new_structure_pattern, 1)

    # Resolve the mandatory protagonist exclusively from the versioned same-origin package.
    # Do not let a stale source revision re-enable the remote Grab3D metadata API: its
    # endpoint does not provide CORS headers and turns a recoverable fallback into console
    # errors during the blocking startup smoke on mobile browsers.
    viking_resolver_pattern = r"(?ms)^ async function resolveVikingAssetUrls\(\)\{\s*\n.*?^ \}"
    viking_resolver_replacement = """ async function resolveVikingAssetUrls(){
  lastVikingStage='paquete local';
  return [VIKING_GLB_URL];
 }"""
    html, viking_resolver_count = re.subn(
        viking_resolver_pattern, lambda _match: viking_resolver_replacement, html, count=1
    )
    if viking_resolver_count != 1:
        raise SystemExit("No se pudo fijar el cargador obligatorio del vikingo al GLB local.")
    if re.search(r"https?://(?:www\.)?grab3d\.com/api/v1/models/viking\.json", html, re.IGNORECASE):
        raise SystemExit("El runtime del vikingo no puede consultar la API remota de Grab3D durante el arranque.")
    html = html.replace(
        " async function resolveCivilianHumanAssetUrls(){\n  const urls=[CIVILIAN_HUMAN_GLB_URL];",
        " async function resolveCivilianHumanAssetUrls(){\n  return [CIVILIAN_HUMAN_GLB_URL];\n  const urls=[CIVILIAN_HUMAN_GLB_URL];"
    )
    # Load the atmosphere runtime synchronously before the monolithic game script.
    # A deferred script at </body> executes only after parsing, which is too late:
    # the game constructs AtmosphereSystem while its inline runtime is evaluated.
    atmosphere_tag = '<script src="./scripts/nordic/atmosphere-system.js"></script>'
    world_inspection_tag = '<script src="./scripts/nordic/world-inspection.js"></script>'
    startup_coordinator_tag = '<script src="./scripts/world-startup-coordinator.js"></script>'
    game_runtime_marker = '<script>\n(function(){\n"use strict";\nwindow.addEventListener(\'error\''
    if html.count(game_runtime_marker) != 1:
        raise SystemExit("No se encontró exactamente el inicio del runtime principal para instalar la atmósfera.")
    if html.count(atmosphere_tag) > 1:
        raise SystemExit("La etiqueta del sistema atmosférico aparece duplicada.")
    if atmosphere_tag not in html:
        html = html.replace(game_runtime_marker, atmosphere_tag + "\n" + game_runtime_marker, 1)
    if html.index(atmosphere_tag) > html.index(game_runtime_marker):
        raise SystemExit("El sistema atmosférico debe cargarse antes del runtime principal.")
    if html.count(world_inspection_tag) > 1:
        raise SystemExit("La etiqueta del inspector del mundo aparece duplicada.")
    if world_inspection_tag not in html:
        html = html.replace(game_runtime_marker, world_inspection_tag + "\n" + game_runtime_marker, 1)
    if html.index(world_inspection_tag) > html.index(game_runtime_marker):
        raise SystemExit("El inspector del mundo debe cargarse antes del runtime principal.")
    if html.count(startup_coordinator_tag) > 1:
        raise SystemExit("La etiqueta del coordinador de arranque aparece duplicada.")
    if startup_coordinator_tag not in html:
        html = html.replace(game_runtime_marker, startup_coordinator_tag + "\\n" + game_runtime_marker, 1)
    if html.index(startup_coordinator_tag) > html.index(game_runtime_marker):
        raise SystemExit("El coordinador de arranque debe cargarse antes del runtime principal.")

    required = [
        "assets/vendor/babylon.js",
        "assets/vendor/meshopt_decoder.js",
        "BABYLON.MeshoptCompression.Configuration",
        "assets/models/viking-rigged.glb",
        "assets/models/armored-knight-rigged.glb",
        "assets/models/man-base-character-rigged.glb",
        "./assets/models/wildlife/",
        "const OGA_FOLEY_BASE='./assets/audio/cc0-game-sfx/';",
        "navigator.serviceWorker.register",
        "./scripts/nordic/beach-state.js",
        "./scripts/nordic/coastal-interaction.js",
        "./scripts/nordic/atmosphere-system.js",
        "window.NorseBeachState",
    ]
    for item in required:
        if item not in html:
            raise SystemExit(f"El HTML no apunta al recurso local requerido: {item}")


    # The coastal-state runtime is shared by main and generated guest entry pages.
    beach_state_source = ROOT / "scripts" / "nordic" / "beach-state.js"
    if not beach_state_source.is_file():
        raise SystemExit("Falta scripts/nordic/beach-state.js.")
    beach_state_target = DIST / "scripts" / "nordic" / "beach-state.js"
    beach_state_target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(beach_state_source, beach_state_target)

    coastal_source = ROOT / "scripts" / "nordic" / "coastal-interaction.js"
    if not coastal_source.is_file():
        raise SystemExit("Falta scripts/nordic/coastal-interaction.js.")
    coastal_target = DIST / "scripts" / "nordic" / "coastal-interaction.js"
    shutil.copy2(coastal_source, coastal_target)

    # Shared camera and cartography runtime for every game entry point.
    navigation_source = ROOT / "scripts" / "nordic" / "navigation-suite.js"
    if not navigation_source.is_file():
        raise SystemExit("Falta scripts/nordic/navigation-suite.js.")
    navigation_target = DIST / "scripts" / "nordic" / "navigation-suite.js"
    shutil.copy2(navigation_source, navigation_target)

    atmosphere_source = ROOT / "scripts" / "nordic" / "atmosphere-system.js"
    if not atmosphere_source.is_file():
        raise SystemExit("Falta scripts/nordic/atmosphere-system.js.")
    atmosphere_target = DIST / "scripts" / "nordic" / "atmosphere-system.js"
    shutil.copy2(atmosphere_source, atmosphere_target)

    world_inspection_source = ROOT / "scripts" / "nordic" / "world-inspection.js"
    if not world_inspection_source.is_file():
        raise SystemExit("Falta scripts/nordic/world-inspection.js.")
    world_inspection_target = DIST / "scripts" / "nordic" / "world-inspection.js"
    shutil.copy2(world_inspection_source, world_inspection_target)
    world_inspection_check = subprocess.run(
        [node, "--check", str(world_inspection_source)], capture_output=True, text=True,
    )
    if world_inspection_check.returncode != 0:
        raise SystemExit("World inspection runtime JavaScript syntax validation failed:\n" + world_inspection_check.stderr)
 
    # The civilian NPC specialist runtime is part of the existing game shell.
    for script_name in ("npc-agent-core.js", "npc-agent-runtime.js"):
        script_source = ROOT / "scripts" / script_name
        if not script_source.is_file():
            raise SystemExit(f"Falta el módulo de especialistas NPC: {script_name}")
        npc_check = subprocess.run([node, "--check", str(script_source)], capture_output=True, text=True)
        if npc_check.returncode != 0:
            raise SystemExit(f"NPC specialist runtime syntax validation failed ({script_name}):\n" + npc_check.stderr)
        script_target = DIST / "scripts" / script_name
        script_target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(script_source, script_target)
        print(f"OK scripts/{script_name}: módulo NPC validado y empaquetado.")

    # Lightweight local session recorder: no scene objects or render assets are created.
    session_recorder_source = ROOT / "scripts" / "game-session-recorder.js"
    if not session_recorder_source.is_file():
        raise SystemExit("Falta scripts/game-session-recorder.js.")
    session_recorder_check = subprocess.run([node, "--check", str(session_recorder_source)], capture_output=True, text=True)
    if session_recorder_check.returncode != 0:
        raise SystemExit("Game session recorder syntax validation failed:\n" + session_recorder_check.stderr)
    inspector_agent_ui_source = ROOT / "inspector" / "npc-agents.js"
    if not inspector_agent_ui_source.is_file():
        raise SystemExit("Falta inspector/npc-agents.js.")
    inspector_agent_ui_check = subprocess.run([node, "--check", str(inspector_agent_ui_source)], capture_output=True, text=True)
    if inspector_agent_ui_check.returncode != 0:
        raise SystemExit("Inspector NPC agent UI syntax validation failed:\n" + inspector_agent_ui_check.stderr)
    session_recorder_target = DIST / "scripts" / "game-session-recorder.js"
    session_recorder_target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(session_recorder_source, session_recorder_target)

    # Player-facing ambient dialogue is isolated from Inspector specialist identities.
    for script_name in ("npc-village-brain-core.js", "npc-dialogue-core.js", "npc-dialogue-runtime.js"):
        script_source = ROOT / "scripts" / script_name
        if not script_source.is_file():
            raise SystemExit(f"Falta el módulo de diálogos NPC: {script_name}")
        dialogue_check = subprocess.run([node, "--check", str(script_source)], capture_output=True, text=True)
        if dialogue_check.returncode != 0:
            raise SystemExit(f"NPC dialogue syntax validation failed ({script_name}):\n" + dialogue_check.stderr)
        script_target = DIST / "scripts" / script_name
        script_target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(script_source, script_target)
    dialogue_style_source = ROOT / "scripts" / "npc-dialogue.css"
    if not dialogue_style_source.is_file():
        raise SystemExit("Falta scripts/npc-dialogue.css.")
    dialogue_style_target = DIST / "scripts" / "npc-dialogue.css"
    shutil.copy2(dialogue_style_source, dialogue_style_target)

    # The Inspector's Phase 1 ES module imports these helpers from ../scripts/.
    # They are not part of the player shell, so copy them explicitly into dist.
    for script_name in ("diagnostic-triage-core.js", "phase1-diagnostics-core.mjs", "phase2-world-inspection-core.mjs"):
        script_source = ROOT / "scripts" / script_name
        if not script_source.is_file():
            raise SystemExit(f"Falta el módulo de diagnóstico del Inspector: {script_name}")
        module_check = subprocess.run(
            [node, "--check", str(script_source)], capture_output=True, text=True,
        )
        if module_check.returncode != 0:
            raise SystemExit(
                f"Inspector diagnostic module syntax validation failed ({script_name}):\n"
                + module_check.stderr
            )
        script_target = DIST / "scripts" / script_name
        script_target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(script_source, script_target)
        print(f"OK scripts/{script_name}: módulo del Inspector validado y empaquetado.")

    startup_coordinator_source = ROOT / "scripts" / "world-startup-coordinator.js"
    if not startup_coordinator_source.is_file():
        raise SystemExit("Falta scripts/world-startup-coordinator.js.")
    startup_coordinator_check = subprocess.run(
        [node, "--check", str(startup_coordinator_source)], capture_output=True, text=True,
    )
    if startup_coordinator_check.returncode != 0:
        raise SystemExit("World startup coordinator JavaScript syntax validation failed:\\n" + startup_coordinator_check.stderr)
    startup_coordinator_target = DIST / "scripts" / "world-startup-coordinator.js"
    startup_coordinator_target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(startup_coordinator_source, startup_coordinator_target)

    navigation_tag = '<script src="./scripts/nordic/navigation-suite.js" defer></script>'
    if navigation_tag not in html:
        if "</body>" not in html:
            raise SystemExit("No se encontró </body> para instalar la navegación.")
        html = html.replace("</body>", navigation_tag + "\n</body>", 1)

    session_recorder_tag = f'<script src="./scripts/game-session-recorder.js?v={game_version}-session-audit1" defer></script>'
    if html.count(session_recorder_tag) > 1:
        raise SystemExit("La etiqueta del registrador de sesiones aparece duplicada.")
    if session_recorder_tag not in html:
        if "</body>" not in html:
            raise SystemExit("No se encontró </body> para instalar el registrador de sesiones.")
        html = html.replace("</body>", session_recorder_tag + "\n</body>", 1)


    shrub_occlusion_marker = "return {root,x,z,radius:.9*size,homeIslandIndex,groundY};"
    shrub_occlusion_replacement = "return {root,x,z,radius:.9*size,homeIslandIndex,groundY,height:.95*size};"
    if html.count(shrub_occlusion_marker) != 1:
        raise SystemExit("No se encontró el único registro de arbustos para oclusión.")
    html = html.replace(shrub_occlusion_marker, shrub_occlusion_replacement, 1)

    # Read-only player dialogue bridge: reuses existing villagers and creates no actors.
    dialogue_bridge_marker = " window.copyGameHealthDebug=()=>{"
    dialogue_bridge_code = r"""
 // Player-facing dialogue bridge. Inspector specialist identities remain in their own runtime.
 window.__ELSN_GAME_DIALOGUE_BRIDGE__=Object.freeze({
  maxVisibleBubbles:4,
  getSnapshot:(()=>{let dialoguePeopleCache=null,dialogueAmbientByRoot=null,dialoguePeopleSceneNodeCount=-1;return ()=>{
   let focus=null;
   try{if(typeof playerPos==='function')focus=playerPos();}catch(_){}
   if(!focus||!Number.isFinite(Number(focus.x))||!Number.isFinite(Number(focus.z))){
    try{focus=player&&player.root&&player.root.position||null;}catch(_){}
   }
   if(!focus||!Number.isFinite(Number(focus.x))||!Number.isFinite(Number(focus.z)))focus={x:0,y:0,z:0};
   const atmosphere=window.__ELSN_ATMOSPHERE&&typeof window.__ELSN_ATMOSPHERE.getState==='function'?window.__ELSN_ATMOSPHERE.getState():null;
   let islandIndex=-1;
   try{if(typeof landIslandIndex==='function')islandIndex=landIslandIndex(focus.x,focus.z);}catch(_){};
   const active=!!(document.body&&document.body.classList.contains('game-running'));
   return {
    active,
    playerPosition:{x:Number(focus&&focus.x)||0,y:Number(focus&&focus.y)||0,z:Number(focus&&focus.z)||0},
    people:(()=>{
     if(!active)return [];
     const sceneNodeCount=(Array.isArray(scene.transformNodes)?scene.transformNodes.length:0)+(Array.isArray(scene.meshes)?scene.meshes.length:0);
     if(!dialoguePeopleCache||sceneNodeCount!==dialoguePeopleSceneNodeCount){
      dialogueAmbientByRoot=new Map();
      if(Array.isArray(ambientPeople))for(const actor of ambientPeople){if(actor&&actor.parts&&actor.parts.root)dialogueAmbientByRoot.set(actor.parts.root,actor);}
      const candidates=[].concat(Array.isArray(scene.transformNodes)?scene.transformNodes:[],Array.isArray(scene.meshes)?scene.meshes:[]);
      const seen=new Set(),found=[];
      for(const node of candidates){
       if(!node||seen.has(node))continue;
       seen.add(node);
       const name=String(node.name||'');
       const match=/^Villager_(\d+)_(\d+)$/.exec(name);
       if(!match)continue;
       const villageIndex=Number(match[1]);
       const slot=Number(match[2]);
       const descendants=[];
       try{if(typeof node.getChildTransformNodes==='function')descendants.push(...node.getChildTransformNodes(false));}catch(_){}
       try{if(typeof node.getChildMeshes==='function')descendants.push(...node.getChildMeshes(false));}catch(_){}
       let head=descendants.find(child=>child&&/head/i.test(String(child.name||''))&&typeof child.getAbsolutePosition==='function')||null;
       if(!head){
        for(const child of descendants){
         const bones=child&&child.skeleton&&Array.isArray(child.skeleton.bones)?child.skeleton.bones:[];
         for(const bone of bones){
          if(!bone||!/head/i.test(String(bone.name||''))||typeof bone.getTransformNode!=='function')continue;
          const boneNode=bone.getTransformNode();if(boneNode&&typeof boneNode.getAbsolutePosition==='function'){head=boneNode;break;}
         }
         if(head)break;
        }
       }
       const ambientActor=dialogueAmbientByRoot&&dialogueAmbientByRoot.get(node)||null;
       const actualParts=ambientActor&&ambientActor.parts?ambientActor.parts:{name,root:node,head,variant:villageIndex*2+slot,civilian:true,role:'civilian'};
       if(actualParts&&!actualParts.head&&head)actualParts.head=head;
       found.push({name,root:node,villageIndex,parts:actualParts,actor:ambientActor,recruited:ambientActor?ambientActor.recruited===true:false});
      }
      dialoguePeopleCache=found;
      dialoguePeopleSceneNodeCount=sceneNodeCount;
     }
     return dialoguePeopleCache;
    })(),
    world:{night:!!(atmosphere&&atmosphere.night>=0.55),daylight:atmosphere&&Number.isFinite(Number(atmosphere.daylight))?Number(atmosphere.daylight):null,weather:atmosphere&&atmosphere.weather?String(atmosphere.weather):'',timeOfDay:atmosphere&&Number.isFinite(Number(atmosphere.timeOfDay))?Number(atmosphere.timeOfDay):null,onShip:typeof onShip!=='undefined'&&!!onShip,enemyNearby:typeof nearEnemies==='function'&&nearEnemies(),health:typeof health!=='undefined'?Number(health):null,healthLow:typeof health!=='undefined'&&Number(health)<=35,wood:typeof woodCount!=='undefined'?Number(woodCount):null,stone:typeof stoneCount!=='undefined'?Number(stoneCount):null,captured:typeof captured!=='undefined'?Number(captured)||0:0,islandName:typeof land!=='undefined'&&islandIndex>=0&&land[islandIndex]?String(land[islandIndex].name||''):''},
    occluders:trees,naturalOccluders:naturalShrubs,
    scene,engine,camera:scene.activeCamera||camera,
    canvas:engine.getRenderingCanvas(),BABYLON:B
   };
  };})()
 });
"""
    if html.count(dialogue_bridge_marker) != 1:
        raise SystemExit("No se encontró exactamente una salida del runtime para conectar los diálogos NPC.")
    html = html.replace(dialogue_bridge_marker, dialogue_bridge_code + chr(10) + dialogue_bridge_marker, 1)

    performance_snapshot_marker = " window.copyGameHealthDebug=()=>{"
    performance_snapshot_code = r"""
 // Lightweight performance telemetry: skips the expensive world/NPC/animation health scan.
 window.getGamePerformanceSnapshot=(options={})=>{
  if(options&&options.resetFrameSamples===true){fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;}
  const values=Array.from(fpsFrameSamples.subarray(0,Math.min(fpsFrameSampleCount,fpsFrameSamples.length))).filter(Number.isFinite).sort((a,b)=>a-b);
  const at=p=>values.length?Number(values[Math.min(values.length-1,Math.floor((values.length-1)*p))].toFixed(2)):null;
  const average=values.length?Number((values.reduce((sum,value)=>sum+value,0)/values.length).toFixed(2)):null;
  const activeMeshes=scene&&scene._activeMeshes?Number(scene._activeMeshes.length)||0:null;
  const gpuFrame=typeof gpuTimerQueryAutoEnabled!=='undefined'&&gpuTimerQueryAutoEnabled&&typeof safePerfCounterValue==='function'
   ?safePerfCounterValue(engineInstrumentation&&engineInstrumentation.gpuFrameTimeCounter,1e6):null;
  const gpuStatus=typeof profileDiagnosticsEnabled==='undefined'?'unavailable':
   (!profileDiagnosticsEnabled?'disabled':(!gpuTimerQueryExtensionName?'unsupported':
    (engineInstrumentation&&engineInstrumentation.gpuFrameTimeCounter?'supported':'extension-present-counter-unavailable')));
  const playerPosition=player&&player.root&&player.root.position;
  const runtime={
   fps:Math.round(engine&&typeof engine.getFps==='function'?engine.getFps():0),
   performanceAssessment:{targetFps:Number(targetFrameRate)||60,gameplayAgeSeconds:startupTimeline.gameStartedAt?Number(((performance.now()-startupTimeline.gameStartedAt)/1000).toFixed(1)):null,gameplaySamples:fpsFrameSampleCount,gameplaySampleWarmup:fpsFrameSampleCount<90},
   frameTimingMs:{samples:values.length,average,p50:at(.50),p95:at(.95),p99:at(.99),max:values.length?Number(values[values.length-1].toFixed(2)):null},
   preWorldMaintenanceMs:typeof lastPreWorldMaintenanceMs==='number'?Number(lastPreWorldMaintenanceMs.toFixed(3)):null,
   preWorldMaintenanceTimings:typeof getFrameMaintenanceTimingSnapshot==='function'?getFrameMaintenanceTimingSnapshot():null,
   worldPhaseTimings:typeof getWorldPhaseTimingSnapshot==='function'?getWorldPhaseTimingSnapshot():null,
   worldUpdateMs:typeof lastWorldUpdateMs==='number'?Number(lastWorldUpdateMs.toFixed(2)):null,
   renderCpuMs:typeof lastRenderCpuMs==='number'?Number(lastRenderCpuMs.toFixed(2)):null,
   engineGpuFrameMs:gpuFrame,gpuTimerQueryStatus:gpuStatus,
   gpuTimerQueryExtension:typeof gpuTimerQueryExtensionName!=='undefined'?gpuTimerQueryExtensionName:null,
   profileDiagnosticsEnabled:typeof profileDiagnosticsEnabled!=='undefined'&&profileDiagnosticsEnabled===true,
   gpuDeviceTelemetry:typeof gpuDeviceTelemetry!=='undefined'?gpuDeviceTelemetry:null,
   gpuContextLifecycle:typeof gpuContextLifecycle!=='undefined'?gpuContextLifecycle:null,
   sceneFrameMs:typeof sceneInstrumentation!=='undefined'?safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.frameTimeCounter):null,
   sceneRenderMs:typeof sceneInstrumentation!=='undefined'?safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.renderTimeCounter):null,
   activeMeshesEvaluationMs:typeof sceneInstrumentation!=='undefined'?safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.activeMeshesEvaluationTimeCounter):null,
   renderTargetsMs:typeof sceneInstrumentation!=='undefined'?safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.renderTargetsRenderTimeCounter):null,
   cameraRenderMs:typeof sceneInstrumentation!=='undefined'?safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.cameraRenderTimeCounter):null,
   shaderCompilationMs:typeof engineInstrumentation!=='undefined'?safePerfCounterValue(engineInstrumentation&&engineInstrumentation.shaderCompilationTimeCounter):null,
   drawCalls:Number(engine&&engine._drawCalls&&engine._drawCalls.current)||0,
   activeMeshes,meshCount:scene&&Array.isArray(scene.meshes)?scene.meshes.length:null,
   totalVertices:null,activeIndices:null,activeBones:null,
   renderWidth:engine&&typeof engine.getRenderWidth==='function'?engine.getRenderWidth():null,
   renderHeight:engine&&typeof engine.getRenderHeight==='function'?engine.getRenderHeight():null,
   renderDpr:typeof qualityDprCurrent==='number'?Number(qualityDprCurrent.toFixed(2)):null,
   graphicsProfile:typeof activeGraphicsProfile==='string'?activeGraphicsProfile:null,
   engineBackend:typeof graphicsVersion==='string'&&graphicsVersion.includes('WebGL 2')?'WebGL2':'WebGL',
   gpuRenderer:typeof graphicsRenderer==='string'?graphicsRenderer:null,
   gpuVendor:typeof graphicsVendor==='string'?graphicsVendor:null,
   waterUpdateMs:typeof waterLastUpdateMs==='number'?Number(waterLastUpdateMs.toFixed(2)):null,
   waterNormalMs:typeof waterLastNormalMs==='number'?Number(waterLastNormalMs.toFixed(2)):null,
   waterReflectionMeshes:typeof nordicWaterMirror!=='undefined'&&nordicWaterMirror&&Array.isArray(nordicWaterMirror.renderList)?nordicWaterMirror.renderList.length:null,
   waterReflectionRefreshRate:typeof nordicWaterMirror!=='undefined'&&nordicWaterMirror?Number(nordicWaterMirror.refreshRate)||null:null,
   grassInstances:typeof grassInstanceCount==='number'?grassInstanceCount:null,
   grassBatches:typeof grassBatchCount==='number'?grassBatchCount:null,
   activeWorldShadowCasters:typeof managedActiveWorldShadowCount==='number'?managedActiveWorldShadowCount:null,
   mapDrawMs:typeof lastMapDrawMs==='number'?Number(lastMapDrawMs.toFixed(3)):null,
   mapDrawMaxMs:typeof mapDrawMaxMs==='number'?Number(mapDrawMaxMs.toFixed(3)):null,
   mapDrawSampleCount:typeof mapDrawSampleCount==='number'?mapDrawSampleCount:null,
   habitableAuditMs:typeof habitableAuditLastMs==='number'?Number(habitableAuditLastMs.toFixed(3)):null,
   habitableAuditMaxMs:typeof habitableAuditMaxMs==='number'?Number(habitableAuditMaxMs.toFixed(3)):null,
   habitableAuditCount:typeof habitableAuditCount==='number'?habitableAuditCount:null
  };
  return {
   gameStarted:!!gameStarted,
   worldUpdatePhase:typeof worldUpdatePhase==='string'?worldUpdatePhase:null,
   worldUpdateCount:Number(worldUpdateCount)||0,
   lastWorldUpdateFailure:typeof lastWorldUpdateFailure==='string'?lastWorldUpdateFailure:null,
   player:playerPosition?{position:{x:playerPosition.x,y:playerPosition.y,z:playerPosition.z}}:null,
   fps:runtime.fps,runtime
  };
 };
"""
    if html.count(performance_snapshot_marker) != 1:
        raise SystemExit("No se encontró exactamente una salida para instalar la telemetría ligera de rendimiento.")
    if "window.getGamePerformanceSnapshot=()=>" in html:
        raise SystemExit("La API ligera de rendimiento ya está instalada en el HTML fuente.")
    html = html.replace(performance_snapshot_marker, performance_snapshot_code + chr(10) + performance_snapshot_marker, 1)

    dialogue_style_tag = '<link rel="stylesheet" href="./scripts/npc-dialogue.css">'
    if dialogue_style_tag not in html:
        if "</head>" not in html:
            raise SystemExit("No se encontró </head> para instalar los estilos de diálogos NPC.")
        html = html.replace("</head>", dialogue_style_tag + chr(10) + "</head>", 1)
    for dialogue_tag in (
        f'<script src="./scripts/npc-village-brain-core.js?v={game_version}" defer></script>',
        '<script src="./scripts/npc-dialogue-core.js" defer></script>',
        '<script src="./scripts/npc-dialogue-runtime.js" defer></script>',
    ):
        # The game source may load the village brain synchronously before its
        # inline world bootstrap. Reuse that script instead of appending a second copy.
        if ("npc-village-brain-core.js" in dialogue_tag
                and ('<script src="./scripts/npc-village-brain-core.js"' in html
                     or '<script src="./scripts/npc-village-brain-core.js?' in html)):
            continue
        if html.count(dialogue_tag) > 1:
            raise SystemExit("Una etiqueta del runtime de diálogos NPC aparece duplicada.")
        if dialogue_tag not in html:
            if "</body>" not in html:
                raise SystemExit("No se encontró </body> para instalar los diálogos NPC.")
            html = html.replace("</body>", dialogue_tag + chr(10) + "</body>", 1)

    # All public version markers come from VERSION. Keep the diagnostic schema
    # number independent from the game release number.
    if game_version != GAME_VERSION:
        raise SystemExit(f"Versión de compilación incoherente: {game_version} != {GAME_VERSION}.")
    diagnostic_build_pattern = r"reportVersion:'\d+',build:'[^']+'"
    diagnostic_build_replacement = f"reportVersion:'79',build:'{game_version}'"
    html, diagnostic_build_count = re.subn(
        diagnostic_build_pattern, diagnostic_build_replacement, html, count=1
    )
    if diagnostic_build_count != 1:
        raise SystemExit(f"No se pudo sincronizar la versión {game_version} en el diagnóstico del juego.")
    USER_AGENT = f"EL-SIN-NOMBRE-WebBuild/{game_version} (+https://github.com/bonillamarquezpablo-lab/Minimo-android)"

    # 0.6.300 unified graphics: native Babylon adaptive scaling, high-detail flagship assets and a stable Performance profile.
    quality_profile_marker = r"""const qualityDpr=isPerformanceMode?Math.min(deviceDpr,isUltraLowEndMobile?.52:(isGalaxyA12NachoPerformance?.54:(isGalaxyA12LowEndMobile?.58:(isConstrainedMobile ? .62 : (constrainedHardware ? .78 : (isTouchDevice ? 1.0 : 1.35)))))):Math.min(deviceDpr,isTouchDevice?1.80:1.85);"""
    quality_profile_code = r"""const highTierGpuMatch=/Adreno.*(?:7[5-9]\d|8\d\d)|Mali[- ]?G7\d{2}|Xclipse.*(?:9\d{2}|1\d{3})/i.test(graphicsRenderer);
 const highHeadroomQualityMobile=!!(!isPerformanceMode&&isTouchDevice&&!constrainedHardware&&((reportedMemory>=8&&(Number(navigator.hardwareConcurrency)||0)>=8)||highTierGpuMatch));
 const qualityLabParams=new URLSearchParams(window.location.search);
 const qualityLabEnabled=qualityLabParams.get('debug')==='1';
 const qualityLabDprOptions=[1.8,2.1,2.5,3.0,3.75];
 const qualityLabRequestedDpr=Number(qualityLabParams.get('renderDpr'));
 const qualityLabRequestedMsaaRaw=Number(qualityLabParams.get('msaa'));
 const qualityLabRequestedMsaa=qualityLabRequestedMsaaRaw===2||qualityLabRequestedMsaaRaw===4?qualityLabRequestedMsaaRaw:2;
 let qualityLabSharpenActive=qualityLabParams.has('sharpen')?qualityLabParams.get('sharpen')==='1':true;
 let qualityLabAdaptiveActive=false;
 const qualityDprDefault=isPerformanceMode?Math.min(deviceDpr,isUltraLowEndMobile?.52:(isGalaxyA12NachoPerformance?.54:(isGalaxyA12LowEndMobile?.58:(isConstrainedMobile?.62:(constrainedHardware?.78:(isTouchDevice?1.0:1.35)))))):Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65);
 const qualityDpr=(!isPerformanceMode&&qualityLabEnabled&&qualityLabDprOptions.some(value=>Math.abs(value-qualityLabRequestedDpr)<.001))?Math.min(deviceDpr,qualityLabRequestedDpr):qualityDprDefault;
 const legacyQualityDpr=qualityDpr;
 const fsr1InputScale=.87;
 let fsr1Active=false;
 let qualityLabFsrRcasSharpness=qualityLabSharpenActive?.42:2.0;
 const qualityLabFsr1Requested=!!(qualityLabEnabled&&qualityLabParams.get('fsr1')==='1');
 const fsr1Candidate=!!(qualityLabFsr1Requested&&engine._gl&&typeof engine._gl.texStorage2D==='function'&&B.PostProcess&&B.PassPostProcess&&B.Effect&&B.Effect.ShadersStore);"""
    if html.count(quality_profile_marker) != 1:
        raise SystemExit("No se encontró exactamente una política original de resolución.")
    html = html.replace(quality_profile_marker, quality_profile_code, 1)

    # Report the actual drawing buffer separately from the selected DPR.
    # This prevents a configured scale from being misreported as native resolution.
    render_scale_marker = "engine.setHardwareScalingLevel(renderScale);"
    render_resolution_code = """engine.setHardwareScalingLevel(renderScale);
 window.__ELSN_RENDER_RESOLUTION=()=>{
  const physicalDpr=Math.max(1,Number(window.devicePixelRatio)||deviceDpr);
  const cssWidth=Math.max(1,Math.round(canvas.clientWidth||canvas.width/physicalDpr));
  const cssHeight=Math.max(1,Math.round(canvas.clientHeight||canvas.height/physicalDpr));
  // Read the actual WebGL drawing buffer: Babylon may expose a 1x1 framebuffer
  // override while internal render targets are active. Zero stays visible as
  // unavailable instead of being clamped into a plausible-looking 1x1 result.
  const rawDrawingBufferWidth=Number(engine._gl?.drawingBufferWidth);
  const rawDrawingBufferHeight=Number(engine._gl?.drawingBufferHeight);
  const renderWidth=Number.isFinite(rawDrawingBufferWidth)?Math.round(rawDrawingBufferWidth):0;
  const renderHeight=Number.isFinite(rawDrawingBufferHeight)?Math.round(rawDrawingBufferHeight):0;
  const drawingBufferAvailable=renderWidth>0&&renderHeight>0;
  const physicalPixelWidth=Math.max(1,Math.round(cssWidth*physicalDpr));
  const physicalPixelHeight=Math.max(1,Math.round(cssHeight*physicalDpr));
  const renderPixels=renderWidth*renderHeight,physicalPixels=physicalPixelWidth*physicalPixelHeight;
  const physicalPixelCoveragePct=drawingBufferAvailable?Number((renderPixels/Math.max(1,physicalPixels)*100).toFixed(2)):null;
  return {profile:activeGraphicsProfile,devicePixelRatio:physicalDpr,engineDeviceDpr:deviceDpr,renderDpr:qualityDprCurrent,qualityDprDefault,highHeadroomQualityMobile,constrainedHardware,reportedMemory,hardwareConcurrency:Number(navigator.hardwareConcurrency)||null,gpuRenderer:graphicsRenderer,gpuVendor:graphicsVendor,webglVersion:graphicsVersion,drawingBufferAvailable,contextLost:!!engine._gl?.isContextLost?.(),cssWidth,cssHeight,renderWidth,renderHeight,physicalPixelWidth,physicalPixelHeight,renderPixels,physicalPixels,physicalPixelCoveragePct,fullNativeResolution:drawingBufferAvailable&&renderWidth===physicalPixelWidth&&renderHeight===physicalPixelHeight,qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive),qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive),minimumRenderDpr:qualityDprAdaptiveFloor,adaptiveResolution:typeof window.__ELSN_ADAPTIVE_RESOLUTION__==='function'?window.__ELSN_ADAPTIVE_RESOLUTION__():null};
 };"""
    if html.count(render_scale_marker) != 1:
        raise SystemExit("No se encontró el punto único de inicialización de resolución del motor.")
    html = html.replace(render_scale_marker, render_resolution_code, 1)

    # Make the identity gate reliable for both pointer and keyboard activation.
    identity_start_guard_marker = "function beginLoadingWithIdentity(name){\n selectedPlayerName=String(name||'').trim().slice(0,20);playerIdentityChosen=true;"
    identity_start_guard_replacement = "let identityStartupTriggered=false;\nfunction beginLoadingWithIdentity(name){\n if(identityStartupTriggered)return;\n identityStartupTriggered=true;window.__ELSN_IDENTITY_START_COUNT=(window.__ELSN_IDENTITY_START_COUNT||0)+1;window.__ELSN_IDENTITY_START_AT=Date.now();document.getElementById('loading')?.setAttribute('aria-busy','true');\n selectedPlayerName=String(name||'').trim().slice(0,20);playerIdentityChosen=true;"
    if html.count(identity_start_guard_marker) != 1:
        raise SystemExit("No se encontró el inicio único del selector de identidad para blindar su activación.")
    html = html.replace(identity_start_guard_marker, identity_start_guard_replacement, 1)
    identity_buttons_marker = """document.getElementById('continueWithName').addEventListener('click',()=>beginLoadingWithIdentity(document.getElementById('playerNameInput').value));
document.getElementById('continueUnnamed').addEventListener('click',()=>beginLoadingWithIdentity(''));"""
    identity_buttons_replacement = """const startNamedIdentity=()=>beginLoadingWithIdentity(document.getElementById('playerNameInput').value);
const startUnnamedIdentity=()=>beginLoadingWithIdentity('');
const continueWithNameButton=document.getElementById('continueWithName'),continueUnnamedButton=document.getElementById('continueUnnamed');
continueWithNameButton.addEventListener('click',startNamedIdentity);
continueWithNameButton.addEventListener('pointerup',startNamedIdentity,{once:true});
continueUnnamedButton.addEventListener('click',startUnnamedIdentity);
continueUnnamedButton.addEventListener('pointerup',startUnnamedIdentity,{once:true});"""
    if html.count(identity_buttons_marker) != 1:
        raise SystemExit("No se encontraron los dos botones únicos de inicio de identidad.")
    html = html.replace(identity_buttons_marker, identity_buttons_replacement, 1)

    # Platform-aware memory scheduling: preserve the full Quality scene and roster,
    # but serialize large GLB parser/decoder work on every mobile device, regardless of GPU tier.
    # Import large GLBs only after the static world geometry has been built.
    player_import_start_marker = "const playerHumanLoadPromise=coastalReferenceMode?Promise.resolve(null):loadHumanViking();"
    if html.count(player_import_start_marker) != 1:
        raise SystemExit("No se encontró la importación automática única del protagonista para aplazarla hasta terminar la geometría del mundo.")
    html = html.replace(player_import_start_marker, "let playerHumanLoadPromise=Promise.resolve(null);", 1)

    mobile_memory_policy_marker = "const isConstrainedMobile=!!(isPerformanceMode&&(iosMemoryBlindMobile||(isTouchDevice&&(constrainedHardware||reportedMemory<=3))));"
    mobile_memory_policy_replacement = mobile_memory_policy_marker + "\n // Peak-memory scheduling is independent from the selected graphics profile. It changes task concurrency only; render scale, textures, shadows, density and gameplay systems remain untouched.\n const isMobilePeakMemorySensitive=!!(isIOSDevice||isTouchDevice);\n let startupWildlifeCompressedBytes=0;"
    if html.count(mobile_memory_policy_marker) != 1:
        raise SystemExit("No se encontró la clasificación única para la política de memoria multiplataforma.")
    html = html.replace(mobile_memory_policy_marker, mobile_memory_policy_replacement, 1)

    blob_compare_marker = """ async function sameBlobBytes(a,b){
  if(!a||!b||a.size!==b.size)return false;
  if(a===b)return true;
  try{
   const [ab,bb]=await Promise.all([a.arrayBuffer(),b.arrayBuffer()]);
   if(ab.byteLength!==bb.byteLength)return false;
   const x=new Uint8Array(ab),y=new Uint8Array(bb);
   for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
   return true;
  }catch(err){console.warn('No se pudo comparar la identidad de los GLB:',err);return false;}
 }"""
    blob_compare_replacement = """ const GLB_IDENTITY_COMPARE_CHUNK_BYTES=256*1024;
 async function sameBlobBytes(a,b){
  if(!a||!b||a.size!==b.size)return false;
  if(a===b)return true;
  try{
   let sinceYield=0;
   for(let offset=0;offset<a.size;offset+=GLB_IDENTITY_COMPARE_CHUNK_BYTES){
    const end=Math.min(a.size,offset+GLB_IDENTITY_COMPARE_CHUNK_BYTES);
    const [ab,bb]=await Promise.all([a.slice(offset,end).arrayBuffer(),b.slice(offset,end).arrayBuffer()]);
    if(ab.byteLength!==bb.byteLength)return false;
    const x=new Uint8Array(ab),y=new Uint8Array(bb);
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
    sinceYield+=end-offset;
    if(sinceYield>=1024*1024){await new Promise(resolve=>setTimeout(resolve,0));sinceYield=0;}
   }
   return true;
  }catch(err){console.warn('No se pudo comparar la identidad de los GLB:',err);return false;}
 }"""
    if html.count(blob_compare_marker) != 1:
        raise SystemExit("No se encontró la comparación única de GLB que podía duplicar archivos completos en RAM.")
    html = html.replace(blob_compare_marker, blob_compare_replacement, 1)

    civilian_warmup_marker = "const civilianWarmupPromise=civilianTotal?(async()=>{"
    civilian_warmup_replacement = "const civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive?(async()=>{"
    if html.count(civilian_warmup_marker) != 1:
        raise SystemExit("No se encontró la precarga paralela única del GLB civil.")
    html = html.replace(civilian_warmup_marker, civilian_warmup_replacement, 1)

    wildlife_batch_marker = """  const kinds=[...new Set(wildlifeSpawnSpecs.map(spec=>spec.kind))];
  for(let kindIndex=0;kindIndex<kinds.length;kindIndex++){
   const kind=kinds[kindIndex];
   try{wildlifeBlobs.set(kind,await downloadWildlifeBlob(kind));}
   catch(err){console.warn('Modelo animal no disponible ('+kind+'):',err);}
   if(kindIndex+1<kinds.length)await yieldSpatialWorkFrame();
  }
  let loaded=0;
  for(let index=0;index<wildlifeSpawnSpecs.length;index++){
   const spec=wildlifeSpawnSpecs[index],modelStarted=performance.now(),animal=await instantiateWildlifeAnimal(spec.kind,spec.x,spec.z,spec.size,index,spec.homeIslandIndex);
   if(!animal)throw new Error('RECURSO OBLIGATORIO: no se pudo montar '+spec.kind+' en la isla '+spec.homeIslandIndex+'.');\n   wildlifeReadinessRecords.push({kind:spec.kind,state:'ready',island:spec.homeIslandIndex,meshes:animal.meshCount,skinnedVertices:animal.skinnedVertexCount,skinningMode:animal.skinningMode||'unknown',skinRoots:animal.skinRoots||[],bones:animal.skeletonBoneCount,textures:animal.textureReadiness.count,textureWaitMs:animal.textureReadiness.waitedMs});
   ambientFauna.push(animal);loaded++;
   recordStartupTask('Fauna GLB '+spec.kind+' #'+index,modelStarted,performance.now(),'ready',{island:spec.homeIslandIndex});
   if(index+1<wildlifeSpawnSpecs.length)await yieldStartupFrame();
  }
  if(loaded!==wildlifeSpawnSpecs.length)throw new Error('RECURSO OBLIGATORIO: fauna incompleta '+loaded+'/'+wildlifeSpawnSpecs.length+'.');
  recordStartupTask('Fauna GLB · cola completa',wildlifeLoadStarted,performance.now(),'complete',{loaded,requested:wildlifeSpawnSpecs.length});"""
    wildlife_batch_replacement = """  const spawnPreparation=prepareWildlifeSpawnSpecsNearPlayer();
  const trace=window.__ELSN_WILDLIFE_STARTUP_TRACE__||{state:'spawn-points-ready'};
  trace.state='loading-models';trace.startedAt=new Date().toISOString();
  trace.species=[];trace.downloadedBytes=0;trace.loaded=0;
  window.__ELSN_WILDLIFE_STARTUP_TRACE__=trace;
  if(wildlifeSpawnSpecs.length!==3||!['deer','stag','wolf'].every(kind=>wildlifeSpawnSpecs.some(spec=>spec.kind===kind)))throw new Error('La preparación no conservó las tres especies terrestres; se esperaban ciervo, venado y lobo: '+JSON.stringify(spawnPreparation));
  const kinds=[...new Set(wildlifeSpawnSpecs.map(spec=>spec.kind))];
  let loaded=0,completedSpecs=0;
  const instantiateKind=async kind=>{
   const kindTrace={kind,state:'downloading',requested:wildlifeSpawnSpecs.filter(spec=>spec.kind===kind).length};
   trace.species.push(kindTrace);
   try{
    const blob=await downloadWildlifeBlob(kind);
    wildlifeBlobs.set(kind,blob);
    startupWildlifeCompressedBytes+=blob.size;
    trace.downloadedBytes=startupWildlifeCompressedBytes;
    kindTrace.state='downloaded';kindTrace.bytes=blob.size;
    kindTrace.state='importing';
    const specs=wildlifeSpawnSpecs.map((spec,sourceIndex)=>({spec,sourceIndex})).filter(item=>item.spec.kind===kind);
    for(const item of specs){
     const spec=item.spec,modelStarted=performance.now(),animal=await instantiateWildlifeAnimal(spec.kind,spec.x,spec.z,spec.size,item.sourceIndex,spec.homeIslandIndex);
     if(!animal)throw new Error('RECURSO OBLIGATORIO: no se pudo montar '+spec.kind+' en la isla '+spec.homeIslandIndex+'.');
     wildlifeReadinessRecords.push({kind:spec.kind,state:'ready',island:spec.homeIslandIndex,meshes:animal.meshCount,skinnedVertices:animal.skinnedVertexCount,skinningMode:animal.skinningMode||'unknown',skinRoots:animal.skinRoots||[],bones:animal.skeletonBoneCount,textures:animal.textureReadiness.count,textureWaitMs:animal.textureReadiness.waitedMs});
     ambientFauna.push(animal);loaded++;completedSpecs++;trace.loaded=loaded;
     kindTrace.meshes=animal.meshCount;kindTrace.skinnedVertices=animal.skinnedVertexCount;kindTrace.bones=animal.skeletonBoneCount;kindTrace.textures=animal.textureReadiness.count;
     recordStartupTask('Fauna GLB '+spec.kind+' #'+item.sourceIndex,modelStarted,performance.now(),'ready',{island:spec.homeIslandIndex});
     if(completedSpecs<wildlifeSpawnSpecs.length)await yieldStartupFrame();
    }
    kindTrace.state='ready';
   }catch(error){
    kindTrace.state='failed';kindTrace.error=String(error&&error.message||error).slice(0,180);
    throw error;
   }finally{
    // One species' compressed source is released before the next species is consumed.
    wildlifeBlobs.delete(kind);
   }
  };

  try{
   // Startup prefetch overlaps network requests while loading; consume and import one species at a time.
   for(const kind of kinds)await instantiateKind(kind);
   if(loaded!==wildlifeSpawnSpecs.length)throw new Error('RECURSO OBLIGATORIO: fauna incompleta '+loaded+'/'+wildlifeSpawnSpecs.length+'.');
   trace.state='ready';trace.finishedAt=new Date().toISOString();trace.loaded=loaded;
   recordStartupTask('Fauna GLB · cola completa',wildlifeLoadStarted,performance.now(),'complete',{loaded,requested:wildlifeSpawnSpecs.length,compressedBytes:startupWildlifeCompressedBytes,islandIndex:spawnPreparation.islandIndex});
  }catch(error){
   for(const kind of kinds)wildlifeBlobs.delete(kind);
   trace.state='failed';trace.finishedAt=new Date().toISOString();trace.error=String(error&&error.message||error).slice(0,240);
   throw error;
  }"""
    if html.count(wildlife_batch_marker) != 1:
        raise SystemExit("No se encontró la cola única de descarga/importación de fauna.")
    html = html.replace(wildlife_batch_marker, wildlife_batch_replacement, 1)

    npc_promise_marker = "const npcStartupPromise=coastalReferenceMode?Promise.resolve(0):startNpcHumanModels();"
    npc_promise_replacement = """const initialCoastStartedAt=performance.now();
 await yieldStartupFrame();
 const islandContentStreamingPromises=new Map();
 function scheduleIslandContentStreaming(index){
  if(!Number.isInteger(index)||index<0||index>=land.length)return null;
  if(islandTerrainPrepared.has(index)&&plantedForestIslands.has(index)&&vegetationPreparedIslands.has(index))return Promise.resolve(true);
  if(islandContentStreamingPromises.has(index))return islandContentStreamingPromises.get(index);
  const promise=(async()=>{
   await ensureIslandTerrain(index);
   await plantForestForIsland(index,false);
   await spawnNaturalVegetationAndFauna(index);
   return true;
  })().catch(error=>{console.error('No se pudo completar la precarga de la isla cercana '+index+':',error);return false;}).finally(()=>{islandContentStreamingPromises.delete(index);});
  islandContentStreamingPromises.set(index,promise);
  return promise;
 }
 function releaseDistantIslandTerrain(focus){
  if(!focus||!Number.isFinite(focus.x)||!Number.isFinite(focus.z))return 0;
  let released=0;
  for(let index=0;index<land.length;index++){
   if(!islandTerrainPrepared.has(index)||islandTerrainPromises.has(index)||islandContentStreamingPromises.has(index)||index===activeBeachIslandNearestIndex)continue;
   const island=land[index],ratio=Math.hypot(focus.x-island.x,focus.z-island.z)/island.r;
   if(ratio<=2.8)continue;
   const terrain=islandTerrainMeshes[index],shore=shoreFoundationMeshes[index],terrainMaterial=terrain?.material;
   try{if(terrainMaterial&&terrainMaterial!==islandFarTerrainMaterial){const materialIndex=groundPhaseAMaterials.indexOf(terrainMaterial);if(materialIndex>=0)groundPhaseAMaterials.splice(materialIndex,1);terrainMaterial.dispose(false,false);}}catch(_){}
   try{if(terrain&&!(terrain.isDisposed&&terrain.isDisposed()))terrain.dispose(false,false);}catch(_){}
   try{if(shore&&!(shore.isDisposed&&shore.isDisposed()))shore.dispose(false,false);}catch(_){}
   islandTerrainMeshes[index]=null;terrainDeformationFields[index]=null;shoreFoundationMeshes[index]=null;islandTerrainPrepared.delete(index);ensureIslandFarTerrain(index).catch(error=>console.warn('No se pudo restaurar la silueta lejana de la isla '+index,error));released++;
  }
  if(released&&window.__ELSN_TERRAIN_STREAMING__)window.__ELSN_TERRAIN_STREAMING__={...window.__ELSN_TERRAIN_STREAMING__,preparedIslandCount:islandTerrainPrepared.size,preparedIslandIndices:[...islandTerrainPrepared],lastReleasedCount:released};
  return released;
 }
 syncActiveBeachIsland();
 syncActiveTidalFoamIsland();
 const activeCoastReady=coastalReferenceMode?null:await prepareActiveCoastalIslandSystemsBeforeEntry();
 recordStartupTask('Geometría de costa de isla activa',initialCoastStartedAt,performance.now(),coastalReferenceMode?'skipped-test-reference':(activeCoastReady?.ready?'ready':'failed'),{activeIsland:activeBeachIslandIndex,preparedIslands:activeCoastReady?.preparedIslandCount||0,totalIslands:land.length,mode:'active-island-only'});
 if(!coastalReferenceMode)playerHumanLoadPromise=loadHumanViking();
 let npcStartupPromise=Promise.resolve(0);"""
    if html.count(npc_promise_marker) != 1:
        raise SystemExit("No se encontró la promesa única de preparación de NPC.")
    html = html.replace(npc_promise_marker, npc_promise_replacement, 1)

    npc_parallel_wait_marker = "   await Promise.all([playerHumanLoadPromise,npcStartupPromise]);"
    npc_serial_wait_replacement = """   // El GLB del protagonista sí es obligatorio; los GLB secundarios no bloquean la entrada.
   // Los cuerpos procedurales siguen activos con IA, navegación y colisiones hasta la mejora 3D.
   await playerHumanLoadPromise;
   const initialNpcBudget=getInitialNpcVisualBudget();
   const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);
   const requiredCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);
   const gameplayReady=requiredWarriors.length>0&&requiredCivilians.length>0&&requiredWarriors.every(p=>!!p.root)&&requiredCivilians.every(p=>!!p.root);
   if(!gameplayReady)throw new Error('El roster de juego inicial no tiene cuerpos, IA y colisiones disponibles: '+JSON.stringify({warriors:requiredWarriors.length,civilians:requiredCivilians.length}));
   window.__elSinNombreStartupNpcRoster={state:'queued-after-entry',gameplayReady:true,modelsReady:false,requiredWarriors:requiredWarriors.length,readyWarriors:requiredWarriors.filter(p=>p.realHuman&&p.realHuman.role==='knight').length,requiredCivilians:requiredCivilians.length,readyCivilians:requiredCivilians.filter(p=>p.realHuman&&p.realHuman.role==='civilian').length,deferred:true};
   window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry',requestedWarriors:requiredWarriors.length,requestedCivilians:requiredCivilians.length,queuedAt:new Date().toISOString(),deferred:true};
   if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='queued-after-entry';"""
    if html.count(npc_parallel_wait_marker) != 1:
        raise SystemExit("No se encontró la espera única del protagonista y el roster NPC.")
    html = html.replace(npc_parallel_wait_marker, npc_serial_wait_replacement, 1)
    npc_ready_status_marker = "if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='ready-before-entry';"
    npc_ready_status_replacement = "if(window.__elSinNombreBackgroundModelTasks)window.__elSinNombreBackgroundModelTasks.npc='queued-after-entry';"
    if html.count(npc_ready_status_marker) != 1:
        raise SystemExit("No se encontró el estado único de finalización NPC previo a la entrada.")
    html = html.replace(npc_ready_status_marker,npc_ready_status_replacement,1)
    npc_background_status_marker = "npcBackgroundLoad:'blocking-before-entry'"
    npc_background_status_replacement = "npcBackgroundLoad:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.npc||'blocking-before-entry'"
    if html.count(npc_background_status_marker) != 1:
        raise SystemExit("No se encontró el campo único del estado de carga de NPC para sincronizar la telemetría móvil.")
    html = html.replace(npc_background_status_marker,npc_background_status_replacement,1)

    # Drain every NPC that can appear around the initial player view before the selector is
    # unlocked. Reuse the loaded GLB containers and mount one actor per bounded idle window.
    nearby_declaration_marker = " window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot;\n function scheduleNearbyNpcVisualUpgrades(delayMs=0){"
    nearby_declaration_replacement = " let nearbyNpcPreEntryActive=false,nearbyNpcPreEntryPromise=null,nearbyNpcPreEntryResolve=null,nearbyNpcPreEntryReject=null,nearbyNpcPreEntryTimer=null;\n window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot;\n function scheduleNearbyNpcVisualUpgrades(delayMs=0){"
    if html.count(nearby_declaration_marker) != 1:
        raise SystemExit("No se encontró el punto único de declaración del precargador de NPC.")
    html = html.replace(nearby_declaration_marker,nearby_declaration_replacement,1)
    nearby_start = html.find(" function scheduleNearbyNpcVisualUpgrades(delayMs=0){")
    nearby_end = html.find("\n async function importEnemyHumanFile", nearby_start)
    if nearby_start < 0 or nearby_end <= nearby_start:
        raise SystemExit("No se pudo aislar el scheduler de mejora visual de NPC.")
    nearby_code = html[nearby_start:nearby_end]
    nearby_replacements = [
        ("   if(!gameStarted||document.hidden){scheduleNearbyNpcVisualUpgrades(2200);return;}", "   if((!gameStarted&&!nearbyNpcPreEntryActive)||document.hidden){scheduleNearbyNpcVisualUpgrades(2200);return;}", "espera de entrada"),
        ("    if(!gameStarted||document.hidden){scheduleNearbyNpcVisualUpgrades(1800);return;}", "    if((!gameStarted&&!nearbyNpcPreEntryActive)||document.hidden){scheduleNearbyNpcVisualUpgrades(1800);return;}", "despacho de entrada"),
        ("   if(['queued-after-entry','loading-after-entry'].includes(faunaState)){scheduleNearbyNpcVisualUpgrades(1800);return;}", "   if(!nearbyNpcPreEntryActive&&['queued-after-entry','loading-after-entry','loading-before-entry'].includes(faunaState)){scheduleNearbyNpcVisualUpgrades(1800);return;}", "orden NPC/fauna"),
        ("     if(distance>92)return;", "     if(distance>115)return;", "radio NPC inicial"),
        ("     scheduleNearbyNpcVisualUpgrades(2600);", "     scheduleNearbyNpcVisualUpgrades(nearbyNpcPreEntryActive?150:2600);", "cadencia NPC inicial"),
        ("    window.requestIdleCallback(dispatchRun,{timeout:8000});", "    window.requestIdleCallback(dispatchRun,{timeout:nearbyNpcPreEntryActive?900:8000});", "idle NPC"),
        ("    idleFallbackTimer=setTimeout(()=>dispatchRun({didTimeout:true,timeRemaining:()=>0}),9000);", "    idleFallbackTimer=setTimeout(()=>dispatchRun({didTimeout:true,timeRemaining:()=>0}),nearbyNpcPreEntryActive?1400:9000);", "fallback NPC"),
        ("   }else setTimeout(()=>dispatchRun({didTimeout:true,timeRemaining:()=>0}),900);", "   }else setTimeout(()=>dispatchRun({didTimeout:true,timeRemaining:()=>0}),nearbyNpcPreEntryActive?500:900);", "fallback sin idle")
    ]
    for old_text,new_text,label in nearby_replacements:
        if nearby_code.count(old_text) != 1:
            raise SystemExit("Contrato de scheduler NPC no único: " + label)
        nearby_code = nearby_code.replace(old_text,new_text,1)
    no_candidate_marker = """   if(!candidates.length){
    const warriorFallbacks=humanEnemyParts.some(item=>item&&(!item.realHuman||item.realHuman.role!=='knight'));
    const civilianFallbacks=humanCivilianParts.some(item=>item&&(!item.realHuman||item.realHuman.role!=='civilian'));
    const futureUpgradeAvailable=(warriorFallbacks&&!!enemyHumanContainer)||(civilianFallbacks&&!!civilianHumanContainer);
    nearbyNpcVisualUpgradeStats.state=futureUpgradeAvailable?'waiting-for-nearby-fallbacks':'no-upgradeable-fallbacks';
    nearbyNpcVisualUpgradeStats.updatedAt=new Date().toISOString();
    if(futureUpgradeAvailable)scheduleNearbyNpcVisualUpgrades(4200);
    return;
   }"""
    no_candidate_replacement = """   if(!candidates.length){
    const warriorFallbacks=humanEnemyParts.some(item=>item&&(!item.realHuman||item.realHuman.role!=='knight'));
    const civilianFallbacks=humanCivilianParts.some(item=>item&&(!item.realHuman||item.realHuman.role!=='civilian'));
    const futureUpgradeAvailable=(warriorFallbacks&&!!enemyHumanContainer)||(civilianFallbacks&&!!civilianHumanContainer);
    nearbyNpcVisualUpgradeStats.state=futureUpgradeAvailable?'waiting-for-nearby-fallbacks':'no-upgradeable-fallbacks';
    nearbyNpcVisualUpgradeStats.updatedAt=new Date().toISOString();
    if(nearbyNpcPreEntryActive){
     const snapshot=nearbyNpcVisualSnapshot();
     const result=Object.assign({state:'ready-before-entry',ready:snapshot.nearbyFallbackCount===0,finishedAt:new Date().toISOString()},snapshot);
     window.__ELSN_PREENTRY_NPC_VISUALS__=result;
     nearbyNpcVisualUpgradeStats.state=result.ready?'ready-before-entry':'pre-entry-incomplete';
     if(nearbyNpcPreEntryResolve)nearbyNpcPreEntryResolve(result);
     return;
    }
    if(futureUpgradeAvailable)scheduleNearbyNpcVisualUpgrades(4200);
    return;
   }"""
    if nearby_code.count(no_candidate_marker) != 1:
        raise SystemExit("No se encontró el final del lote de NPC cercanos.")
    nearby_code = nearby_code.replace(no_candidate_marker,no_candidate_replacement,1)
    html = html[:nearby_start] + nearby_code + html[nearby_end:]
    nearby_helper_marker = """  nearbyNpcVisualUpgradeStarted=true;
  nearbyNpcVisualUpgradeStats.state='scheduled';
 }
 async function importEnemyHumanFile(file){"""
    nearby_helper_replacement = """  nearbyNpcVisualUpgradeStarted=true;
  nearbyNpcVisualUpgradeStats.state='scheduled';
 }
 function preloadNearbyNpcVisualUpgradesBeforeEntry(timeoutMs=120000){
  if(nearbyNpcPreEntryPromise)return nearbyNpcPreEntryPromise;
  nearbyNpcPreEntryActive=true;
  nearbyNpcPreEntryPromise=new Promise((resolve,reject)=>{
   nearbyNpcPreEntryResolve=value=>{
    if(nearbyNpcPreEntryTimer)clearTimeout(nearbyNpcPreEntryTimer);
    nearbyNpcPreEntryTimer=null;nearbyNpcPreEntryActive=false;resolve(value);
   };
   nearbyNpcPreEntryReject=error=>{
    if(nearbyNpcPreEntryTimer)clearTimeout(nearbyNpcPreEntryTimer);
    nearbyNpcPreEntryTimer=null;nearbyNpcPreEntryActive=false;reject(error);
   };
   nearbyNpcPreEntryTimer=setTimeout(()=>{
    const snapshot=nearbyNpcVisualSnapshot();
    nearbyNpcPreEntryReject(new Error('Se agotó el plazo para montar los NPC visibles antes de entrar: '+JSON.stringify(snapshot)));
   },timeoutMs);
   nearbyNpcVisualUpgradeStats.state='queued-before-entry';
   scheduleNearbyNpcVisualUpgrades(0);
  });
  return nearbyNpcPreEntryPromise;
 }
 async function importEnemyHumanFile(file){"""
    if html.count(nearby_helper_marker) != 1:
        raise SystemExit("No se encontró el punto único para añadir el precargador de NPC cercanos.")
    html = html.replace(nearby_helper_marker,nearby_helper_replacement,1)

    # The fauna pipeline is moved into the pre-selector loading barrier below.
    # Complete the selected fauna roster before exposing the campaign selector.
    fauna_status_marker = """ setLoadingProgress(87,'Preparando escena y recursos principales…');
 if(coastalReferenceMode){
  window.__elSinNombreBackgroundModelTasks={startedAt:new Date().toISOString(),completedAt:new Date().toISOString(),npc:'skipped-coastal-reference',fauna:'skipped-coastal-reference',order:'aislamiento de referencia; no representa el arranque normal'};
 }else{
  window.__elSinNombreBackgroundModelTasks={startedAt:new Date().toISOString(),npc:'blocking-required',fauna:'queued-after-entry',order:'Vikingo protagonista obligatorio; GLB de NPC y fauna ambiental diferidos hasta después de worldReady'};
 }
 setLoadingProgress(97,coastalReferenceMode?'Preparando shaders y texturas de costa…':'Preparando shaders y texturas principales…');"""
    fauna_status_replacement = """ setLoadingProgress(87,'Terminando la escena y preparando la fauna…');
 if(coastalReferenceMode){
  window.__elSinNombreBackgroundModelTasks={startedAt:new Date().toISOString(),completedAt:new Date().toISOString(),npc:'skipped-coastal-reference',fauna:'skipped-coastal-reference',order:'aislamiento de referencia; no representa el arranque normal'};
 }else{
  const preEntryContentStartedAt=performance.now();
  const initialNpcBudget=getInitialNpcVisualBudget();
  const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);
  const requiredCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);
  const gameplayActorsReady=requiredWarriors.length>0&&requiredCivilians.length>0&&requiredWarriors.every(p=>!!p.root)&&requiredCivilians.every(p=>!!p.root);
  if(!gameplayActorsReady)throw new Error('Los actores iniciales no tienen cuerpos de juego disponibles: '+JSON.stringify({warriors:requiredWarriors.length,civilians:requiredCivilians.length}));
  const npcSnapshot=nearbyNpcVisualSnapshot();
  window.__elSinNombreStartupNpcRoster={state:'queued-after-entry',gameplayReady:true,modelsReady:false,requiredWarriors:requiredWarriors.length,readyWarriors:npcSnapshot.realWarriors,requiredCivilians:requiredCivilians.length,readyCivilians:npcSnapshot.realCivilians,deferred:true};
  window.__ELSN_OPTIONAL_NPC_MODELS__=Object.assign({},window.__ELSN_OPTIONAL_NPC_MODELS__||{},{state:'queued-after-entry',requestedWarriors:requiredWarriors.length,requestedCivilians:requiredCivilians.length,deferred:true});
  window.__ELSN_PREENTRY_NPC_VISUALS__=Object.assign({state:'queued-after-entry',gameplayActorsReady,modelsReady:false},npcSnapshot);
  window.__elSinNombreBackgroundModelTasks=Object.assign({},window.__elSinNombreBackgroundModelTasks||{},{startedAt:new Date().toISOString(),npc:'queued-after-entry',fauna:'loading-before-entry',order:'vikingo → escena jugable → gaviotas → fauna terrestre → shaders y selector'});
  setLoadingProgress(90,'Preparando gaviotas y animales 3D…');
  await loadRiggedCoastalGulls();
  const realGulls=ambientBirds.filter(b=>b.real).length;
  if(realGulls!==5)throw new Error('La bandada GLB no está completa: '+realGulls+'/5 gaviotas.');
  const spawnTrace=prepareWildlifeSpawnSpecsNearPlayer();
  const requestedWildlife=wildlifeSpawnSpecs.length;
  const loadedWildlife=await loadWildlifeModels();
  if(requestedWildlife!==3||loadedWildlife!==requestedWildlife||ambientFauna.length!==requestedWildlife)throw new Error('La fauna terrestre no está completa: '+ambientFauna.length+'/'+requestedWildlife+'. '+JSON.stringify(spawnTrace));
  const gullCount=ambientBirds.filter(b=>b.real).length;
  const task=window.__elSinNombreBackgroundModelTasks;
  task.npc='queued-after-entry';task.fauna='ready-before-entry';task.completedAt=new Date().toISOString();
  if(window.__ELSN_WILDLIFE_STARTUP_TRACE__){
   window.__ELSN_WILDLIFE_STARTUP_TRACE__.state='ready-before-entry';
   window.__ELSN_WILDLIFE_STARTUP_TRACE__.finishedAt=new Date().toISOString();
   window.__ELSN_WILDLIFE_STARTUP_TRACE__.loaded=ambientFauna.length;
   window.__ELSN_WILDLIFE_STARTUP_TRACE__.gulls=gullCount;
  }
  recordStartupTask('Fauna inicial antes de entrar',preEntryContentStartedAt,performance.now(),'ready',{animals:ambientFauna.length,gulls:gullCount,npcVisuals:'queued-after-entry'});
 }
 setLoadingProgress(97,coastalReferenceMode?'Preparando shaders y texturas de costa…':'Preparando shaders y texturas principales…');"""
    if html.count(fauna_status_marker) != 1:
        raise SystemExit("No se encontró el bloque único de estado para fauna antes de la entrada.")
    html = html.replace(fauna_status_marker,fauna_status_replacement,1)

    # Avoid a second post-entry fauna import after the pre-entry asset barrier succeeded.
    post_entry_fauna_marker = """ if(!coastalReferenceMode){
  const startOptionalFauna=async()=>{"""
    post_entry_fauna_replacement = """ if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry'){
  const startOptionalFauna=async()=>{"""
    if html.count(post_entry_fauna_marker) != 1:
        raise SystemExit("No se encontró el único inicio de la ruta de recuperación de fauna posterior a la entrada.")
    html = html.replace(post_entry_fauna_marker,post_entry_fauna_replacement,1)

    # Do not let the legacy post-entry scheduler erase a fauna roster that has
    # already been downloaded, imported and mounted behind the loading screen.
    fauna_ready_guard_marker = """ if(!coastalReferenceMode&&window.__elSinNombreBackgroundModelTasks){
  window.__elSinNombreBackgroundModelTasks.fauna='queued-after-entry';
 }"""
    fauna_ready_guard_replacement = """ if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry'){
  window.__elSinNombreBackgroundModelTasks.fauna='queued-after-entry';
 }"""
    if html.count(fauna_ready_guard_marker) != 1:
        raise SystemExit("No se encontró el reinicio único que podía borrar el estado de fauna ya preparada.")
    html = html.replace(fauna_ready_guard_marker,fauna_ready_guard_replacement,1)

    fauna_diagnostic_marker = "faunaBackgroundLoad:'deferred-after-entry'"
    fauna_diagnostic_replacement = "faunaBackgroundLoad:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.fauna||'not-started'"
    if html.count(fauna_diagnostic_marker) != 1:
        raise SystemExit("No se encontró el indicador único de carga diferida de fauna para sincronizarlo con el estado real.")
    html = html.replace(fauna_diagnostic_marker,fauna_diagnostic_replacement,1)

    # Validate the completed pre-entry pipeline only after all of its HTML transforms ran.
    if "await playerHumanLoadPromise;" not in html or "state:'queued-after-entry'" not in html or "gameplayActorsReady" not in html or "fauna:'loading-before-entry'" not in html or "await loadRiggedCoastalGulls();" not in html or "await loadWildlifeModels();" not in html:
        raise SystemExit("La barrera de carga debe completar protagonista, NPC visibles, cinco gaviotas y fauna terrestre antes de mostrar el selector.")
    if "scheduleOptionalNpcModels();" not in html:
        raise SystemExit("La mejora GLB NPC debe programarse desde el inicio de la partida.")

    retry_roster_marker = """ function hasMissingEnemyVikings(){
  // Los NPC procedurales son la representación provisional mientras se importan los GLB.
  const initialIslandWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,getInitialNpcVisualBudget());
  const initialIslandCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,getInitialNpcVisualBudget());
  return initialIslandWarriors.some(p=>!p.realHuman||p.realHuman.role!=='knight')||initialIslandCivilians.some(p=>!p.realHuman||p.realHuman.role!=='civilian');
 }"""
    retry_roster_replacement = """ function hasMissingEnemyVikings(){
  // Retry only the initial-island roster; other islands load when approached.
  const initialIslandWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,getInitialNpcVisualBudget());
  const initialIslandCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,getInitialNpcVisualBudget());
  return initialIslandWarriors.some(p=>!p.realHuman||p.realHuman.role!=='knight')||initialIslandCivilians.some(p=>!p.realHuman||p.realHuman.role!=='civilian');
 }"""
    if html.count(retry_roster_marker) != 1:
        raise SystemExit("No se encontró la regla única de reintentos del roster de NPC.")
    html = html.replace(retry_roster_marker, retry_roster_replacement, 1)

    # La estimación GPU/RAM es diferida hasta después de la entrada para no bloquear el primer fotograma.
    # Actualizar el total de GLB en su punto de salida, independiente de la expresión local del acumulador.
    startup_glb_report_marker = "knownCompressedGlbBytes:knownGlbBytes,"
    if html.count(startup_glb_report_marker) != 1:
        raise SystemExit("No se encontró un único punto de actualización para los bytes GLB de la estimación diferida.")
    html = html.replace(startup_glb_report_marker, "knownCompressedGlbBytes:knownGlbBytes+startupWildlifeCompressedBytes,", 1)

    startup_memory_marker = "window.__elSinNombreStartupMemoryEstimate={"
    startup_memory_replacement = "const startupHeapMemory=performance.memory&&typeof performance.memory==='object'?{usedJSHeapSizeBytes:Number(performance.memory.usedJSHeapSize)||null,totalJSHeapSizeBytes:Number(performance.memory.totalJSHeapSize)||null,jsHeapLimitBytes:Number(performance.memory.jsHeapSizeLimit)||null}:null;\n window.__elSinNombreStartupMemoryEstimate={"
    if html.count(startup_memory_marker) != 1:
        raise SystemExit("No se encontró el objeto único de estimación de memoria de arranque.")
    html = html.replace(startup_memory_marker, startup_memory_replacement, 1)
    startup_memory_fields_marker = "estimatedWorkingSetBytes:null,textureCount:null,geometryCount:null,"
    if html.count(startup_memory_fields_marker) != 1:
        raise SystemExit("No se encontró el objeto único de memoria de arranque diferida.")
    html = html.replace(startup_memory_fields_marker, "estimatedWorkingSetBytes:null,textureCount:null,geometryCount:null,wildlifeCompressedBytesReleased:startupWildlifeCompressedBytes,browserHeap:startupHeapMemory,mobilePeakMemorySensitive:isMobilePeakMemorySensitive,", 1)

    health_memory_marker = "runtime:{performanceAudit:window.__elSinNombrePerformanceAudit?"
    health_memory_replacement = "runtime:{renderResolution:(()=>{try{return window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION():null;}catch(_){return null;}})(),qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive),qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive),physicalPixelCoveragePct:window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION().physicalPixelCoveragePct:null,renderDpr:window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION().renderDpr:null,renderWidth:window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION().renderWidth:null,renderHeight:window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION().renderHeight:null,startupMemoryEstimate:window.__elSinNombreStartupMemoryEstimate||null,memoryPolicy:{mobilePeakMemorySensitive:isMobilePeakMemorySensitive,ios:isIOSDevice,deviceMemory:Number(navigator.deviceMemory)||null,retainedWildlifeSources:wildlifeBlobs.size,retainedPlayerSourceBlob:!!playerHumanBlob},performanceAudit:window.__elSinNombrePerformanceAudit?"
    if html.count(health_memory_marker) != 1:
        raise SystemExit("No se encontró el objeto runtime del informe para adjuntar memoria de arranque.")
    html = html.replace(health_memory_marker, health_memory_replacement, 1)


    # La página fuente conserva un bloque FSR1 antiguo. El único camino activo es
    # el escalado adaptativo nativo de Babylon; protegemos el bloque heredado.
    legacy_fsr_guard = "if(" + "fsr1" + "Candidate){"
    if html.count(legacy_fsr_guard) != 1:
        raise SystemExit("No se encontró exactamente un bloque FSR heredado para proteger.")
    html = html.replace(legacy_fsr_guard, "if(!fsr1Candidate)window.__ELSN_FSR1={enabled:false,method:'native',reason:qualityLabFsr1Requested?'FSR1 no compatible con este contexto WebGL':'apagado por defecto'};\n  if(fsr1Candidate){", 1)

    fsr_msaa_marker = "fsr1SourcePostProcess.samples=Math.max(1,Math.min(2,maxFsrSamples));"
    if html.count(fsr_msaa_marker) != 1:
        raise SystemExit("No se encontró el MSAA original del bloque FSR1.")
    html = html.replace(fsr_msaa_marker, "fsr1SourcePostProcess.samples=Math.max(1,Math.min(qualityLabRequestedMsaa,maxFsrSamples));", 1)

    fsr_sharpness_marker = "effect.setFloat('sharpness',.42);"
    if html.count(fsr_sharpness_marker) != 1:
        raise SystemExit("No se encontró el RCAS sharpness original.")
    html = html.replace(fsr_sharpness_marker, "effect.setFloat('sharpness',qualityLabFsrRcasSharpness);", 1)

    fsr_status_marker = "window.__ELSN_FSR1={enabled:true,method:'EASU + RCAS',outputDpr:qualityDpr,inputScale:()=>fsr1InputScale,effectiveSourceDpr:()=>Number((qualityDpr*fsr1InputScale).toFixed(3)),source:()=>({width:fsr1SourcePostProcess.width,height:fsr1SourcePostProcess.height}),output:()=>({width:fsr1RcasPostProcess.width,height:fsr1RcasPostProcess.height})};"
    fsr_status_code = "window.__ELSN_FSR1={enabled:true,method:'EASU + RCAS',outputDpr:qualityDpr,currentOutputDpr:()=>qualityDprCurrent,inputScale:()=>fsr1InputScale,effectiveSourceDpr:()=>Number((qualityDprCurrent*fsr1InputScale).toFixed(3)),source:()=>({width:fsr1SourcePostProcess.width,height:fsr1SourcePostProcess.height}),output:()=>({width:fsr1RcasPostProcess.width,height:fsr1RcasPostProcess.height}),samples:()=>fsr1SourcePostProcess.samples,setMsaa:value=>{fsr1SourcePostProcess.samples=Math.max(1,Math.min(Number(value)||2,maxFsrSamples));},setSharpen:enabled=>{qualityLabFsrRcasSharpness=enabled?.42:2.0;}};"
    if html.count(fsr_status_marker) != 1:
        raise SystemExit("No se encontró el estado FSR1 original.")
    html = html.replace(fsr_status_marker, fsr_status_code, 1)

    capture_buffer_marker = "preserveDrawingBuffer:testModeEnabled"
    if html.count(capture_buffer_marker) != 1:
        raise SystemExit("No se encontró la configuración única de captura del motor.")
    html = html.replace(capture_buffer_marker, "preserveDrawingBuffer:(testModeEnabled||new URLSearchParams(window.location.search).get('debug')==='1')&&new URLSearchParams(window.location.search).get('preserveDrawingBuffer')!=='0'", 1)

    quality_lab_marker = " const skyTexture=new B.DynamicTexture('NordicCloudSky'"
    quality_lab_path = ROOT / "scripts" / "quality-render-lab.js"
    if not quality_lab_path.is_file():
        raise SystemExit("Falta scripts/quality-render-lab.js.")
    quality_lab_source = quality_lab_path.read_text(encoding="utf-8")
    if "root.__ELSN_QUALITY_LAB_INSTALL=install;" not in quality_lab_source:
        raise SystemExit("El laboratorio gráfico no expone su instalador.")
    if html.count(quality_lab_marker) != 1:
        raise SystemExit("No se encontró el punto único de inserción del laboratorio gráfico.")
    quality_lab_bridge = quality_lab_source + "\n;window.__ELSN_QUALITY_LAB_INSTALL({enabled:qualityLabEnabled,options:qualityLabDprOptions,deviceDpr,canvas,engine,scene,camera,renderPipeline,getDpr:()=>qualityDprCurrent,setDpr:value=>{const next=Math.max(1.8,Math.min(deviceDpr,Number(value)||1.8));engine.setHardwareScalingLevel(1/next);qualityDprCurrent=next;return next;},getResolution:()=>window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION():null,getMsaa:()=>window.__ELSN_FSR1&&window.__ELSN_FSR1.enabled?window.__ELSN_FSR1.samples():Number(renderPipeline&&renderPipeline.samples)||1,setMsaa:value=>{const cap=Math.max(1,Number(engine.getCaps&&engine.getCaps().maxMSAASamples)||1),actual=Math.max(1,Math.min(Number(value)||2,cap));if(renderPipeline)renderPipeline.samples=actual;if(window.__ELSN_FSR1&&window.__ELSN_FSR1.enabled)window.__ELSN_FSR1.setMsaa(actual);return actual;},getSharpen:()=>qualityLabSharpenActive,setSharpen:enabled=>{qualityLabSharpenActive=!!enabled;if(window.__ELSN_FSR1&&window.__ELSN_FSR1.enabled)window.__ELSN_FSR1.setSharpen(qualityLabSharpenActive);return qualityLabSharpenActive;},getAdaptive:()=>qualityLabAdaptiveActive,setAdaptive:enabled=>{qualityLabAdaptiveActive=!!enabled&&!isPerformanceMode;if(qualityLabAdaptiveActive&&qualityDprCurrent<1.8){qualityDprCurrent=1.8;engine.setHardwareScalingLevel(1/qualityDprCurrent);}return qualityLabAdaptiveActive;},getFsr:()=>!!(window.__ELSN_FSR1&&window.__ELSN_FSR1.enabled),gpuInfo:()=>({renderer:graphicsRenderer,vendor:graphicsVendor,webglVersion:graphicsVersion})});\n"
    html = html.replace(quality_lab_marker, quality_lab_bridge + quality_lab_marker, 1)

    # Instrumentación nativa de Babylon disponible solo para inspector/perfil.
    scene_marker = "const scene=new B.Scene(engine);"
    scene_profile_code = r"""
 // Preserve opaque-scene depth for transparent footprints and ground effects.
 scene.setRenderingAutoClearDepthStencil(1,false,false,false);
 // Optional Babylon-native profiler. Normal gameplay keeps instrumentation disabled.
 const profileDiagnosticsEnabled=(()=>{const params=new URLSearchParams(window.location.search);return params.get('profile')==='1'||params.get('phase1-diagnostics')==='1';})();
 const gpuTimerQueryExtensionName=profileDiagnosticsEnabled?(()=>{try{if(!graphicsContext)return null;if(typeof WebGL2RenderingContext!=='undefined'&&graphicsContext instanceof WebGL2RenderingContext)return graphicsContext.getExtension('EXT_disjoint_timer_query_webgl2')?'EXT_disjoint_timer_query_webgl2':null;return graphicsContext.getExtension('EXT_disjoint_timer_query')?'EXT_disjoint_timer_query':null;}catch(_){return null;}})():null;
 const gpuTimerQueryAutoEnabled=profileDiagnosticsEnabled&&!!gpuTimerQueryExtensionName;
 const gpuDebugRendererInfo=profileDiagnosticsEnabled?(()=>{try{return graphicsContext&&graphicsContext.getExtension('WEBGL_debug_renderer_info')||null;}catch(_){return null;}})():null;
 const readGpuLimit=(parameter)=>{try{const value=graphicsContext&&graphicsContext.getParameter(parameter);return value&&typeof value.length==='number'?Array.from(value):Number.isFinite(value)?value:null;}catch(_){return null;}};
 const gpuDeviceTelemetry=profileDiagnosticsEnabled?(()=>{try{return {profilingEnabled:true,vendor:gpuDebugRendererInfo?String(graphicsContext.getParameter(gpuDebugRendererInfo.UNMASKED_VENDOR_WEBGL)||'').slice(0,120):null,renderer:gpuDebugRendererInfo?String(graphicsContext.getParameter(gpuDebugRendererInfo.UNMASKED_RENDERER_WEBGL)||'').slice(0,180):null,webglVendor:graphicsContext?String(graphicsContext.getParameter(graphicsContext.VENDOR)||'').slice(0,120):null,webglRenderer:graphicsContext?String(graphicsContext.getParameter(graphicsContext.RENDERER)||'').slice(0,180):null,maxTextureSize:readGpuLimit(graphicsContext.MAX_TEXTURE_SIZE),maxCubeMapSize:readGpuLimit(graphicsContext.MAX_CUBE_MAP_TEXTURE_SIZE),maxRenderbufferSize:readGpuLimit(graphicsContext.MAX_RENDERBUFFER_SIZE),maxViewportDims:readGpuLimit(graphicsContext.MAX_VIEWPORT_DIMS),maxSamples:graphicsContext&&graphicsContext.MAX_SAMPLES!==undefined?readGpuLimit(graphicsContext.MAX_SAMPLES):null,maxVertexAttributes:readGpuLimit(graphicsContext.MAX_VERTEX_ATTRIBS),maxVertexUniformVectors:readGpuLimit(graphicsContext.MAX_VERTEX_UNIFORM_VECTORS),maxFragmentUniformVectors:readGpuLimit(graphicsContext.MAX_FRAGMENT_UNIFORM_VECTORS),maxVaryingVectors:readGpuLimit(graphicsContext.MAX_VARYING_VECTORS),webglVersion:graphicsContext?String(graphicsContext.getParameter(graphicsContext.VERSION)||'').slice(0,120):null,shadingLanguageVersion:graphicsContext?String(graphicsContext.getParameter(graphicsContext.SHADING_LANGUAGE_VERSION)||'').slice(0,120):null,maxTextureImageUnits:readGpuLimit(graphicsContext.MAX_TEXTURE_IMAGE_UNITS),maxVertexTextureImageUnits:readGpuLimit(graphicsContext.MAX_VERTEX_TEXTURE_IMAGE_UNITS),maxCombinedTextureImageUnits:readGpuLimit(graphicsContext.MAX_COMBINED_TEXTURE_IMAGE_UNITS),timerQueryExtension:gpuTimerQueryExtensionName,timerQuerySupported:!!gpuTimerQueryExtensionName,debugRendererInfoAvailable:!!gpuDebugRendererInfo};}catch(_){return {profilingEnabled:true,timerQueryExtension:gpuTimerQueryExtensionName,timerQuerySupported:!!gpuTimerQueryExtensionName,debugRendererInfoAvailable:!!gpuDebugRendererInfo};}})():{profilingEnabled:false,timerQueryExtension:null,timerQuerySupported:null,debugRendererInfoAvailable:false};
 const gpuContextLifecycle={state:graphicsContext?'ready':'unavailable',lossCount:0,restoreCount:0,creationErrorCount:0,lastEvent:null,lastLossAt:null,lastRestoreAt:null,lastCreationErrorAt:null,restorePending:false};
 const gpuContextCanvas=engine&&typeof engine.getRenderingCanvas==='function'?engine.getRenderingCanvas():null;
 if(gpuContextCanvas&&typeof gpuContextCanvas.addEventListener==='function'&&!gpuContextCanvas.__elsnGpuContextLifecycleObserved){
  try{
   gpuContextCanvas.addEventListener('webglcontextlost',event=>{gpuContextLifecycle.state='lost';gpuContextLifecycle.lossCount++;gpuContextLifecycle.lastEvent='webglcontextlost';gpuContextLifecycle.lastLossAt=Date.now();gpuContextLifecycle.restorePending=true;gpuContextLifecycle.lastStatusMessage=String(event&&event.statusMessage||'').slice(0,160);perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;},false);
   gpuContextCanvas.addEventListener('webglcontextrestored',()=>{perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;gpuContextLifecycle.state='restored';gpuContextLifecycle.restoreCount++;gpuContextLifecycle.lastEvent='webglcontextrestored';gpuContextLifecycle.lastRestoreAt=Date.now();gpuContextLifecycle.restorePending=false;},false);
   gpuContextCanvas.addEventListener('webglcontextcreationerror',event=>{gpuContextLifecycle.state='creation-error';gpuContextLifecycle.creationErrorCount++;gpuContextLifecycle.lastEvent='webglcontextcreationerror';gpuContextLifecycle.lastCreationErrorAt=Date.now();gpuContextLifecycle.lastStatusMessage=String(event&&event.statusMessage||'').slice(0,160);},false);
   Object.defineProperty(gpuContextCanvas,'__elsnGpuContextLifecycleObserved',{value:true,configurable:true});
  }catch(contextObserverError){gpuContextLifecycle.observerError=String(contextObserverError&&contextObserverError.message||contextObserverError).slice(0,180);}
 }
 window.__ELSN_GPU_CONTEXT_LIFECYCLE=gpuContextLifecycle;
 let engineInstrumentation=null,sceneInstrumentation=null;
 const safePerfCounterValue=(counter,scale=1)=>{
  // A missing profiler counter is unavailable evidence, never a measured 0 ms.
  if(!counter||counter.current===null||counter.current===undefined)return null;
  const value=Number(counter.current);
  return Number.isFinite(value)&&value>=0?Number((value/scale).toFixed(3)):null;
 };
 if(profileDiagnosticsEnabled||gpuTimerQueryAutoEnabled){
  try{
   if(B.EngineInstrumentation&&(gpuTimerQueryAutoEnabled||profileDiagnosticsEnabled)){
    engineInstrumentation=new B.EngineInstrumentation(engine);
    engineInstrumentation.captureGPUFrameTime=gpuTimerQueryAutoEnabled;
    engineInstrumentation.captureShaderCompilationTime=profileDiagnosticsEnabled;
   }
   if(profileDiagnosticsEnabled&&B.SceneInstrumentation){
    sceneInstrumentation=new B.SceneInstrumentation(scene);
    sceneInstrumentation.captureActiveMeshesEvaluationTime=true;
    sceneInstrumentation.captureRenderTargetsRenderTime=true;
    sceneInstrumentation.captureFrameTime=true;
    sceneInstrumentation.captureRenderTime=true;
    sceneInstrumentation.captureCameraRenderTime=true;
   }
   console.info('Babylon native profiling enabled',{
    engineInstrumentation:!!engineInstrumentation,
    sceneInstrumentation:!!sceneInstrumentation,
    gpuTimerSupported:!!(engineInstrumentation&&engineInstrumentation.gpuFrameTimeCounter)
   });
  }catch(profileError){console.warn('Babylon native profiling unavailable; gameplay rendering is unchanged.',profileError);}
 }

 // High-mesh-count spatial selection for Babylon.js.
 // Static scene meshes stay indexed; moving actors/effects and every later-created mesh
 // are registered as dynamic content so movement, animation and gameplay remain intact.
 // Only known moving roots, animated rigs and live water/effect meshes stay dynamic; static foliage, rocks and structures remain in the octree.
 const spatialActorRootPattern=/^(?:PabloTheNameless|RealHumanVikingRoot|EnemyHumanFallPivot_\d+|VillageGuard\d+_\d+|Villager_\d+_\d+|RaiderLongship_\d+|Drakkar|Wildlife(?:Root)?_?\d*|Deer(?:Root)?_?\d*|Wolf(?:Root)?_?\d*|Stag(?:Root)?_?\d*|AmbientPerson_?\d*|AmbientBird_?\d*)$/i;
 const spatialVegetationRootPattern=/^mixedForestTree$/i;
 const spatialVegetationMotionPattern=/^(?:mixedForestTree|treeCanopyWindPivot|fallingTree|fallingForestTree)/i;
 const spatialWaterMotionPattern=/^(?:ocean|water|nordicWater|coastalWater|coastalWave|waterFilm|tidalFoam|shoreBreakerWash|beachState|activeBeach|activeShore)/i;
 const spatialEffectMotionPattern=/^(?:GroundSplashParticleBatch|NorseMovingFootprints|SunHalo|SunDisc|NordicSkyDome|WindborneLeaf|HearthFlame|HearthSpark|flame|ember|smoke|particle|vesselWaterSpray|drakkarWake|spray|foam|wake|splash|wreck)/i;
 const spatialDynamicStatsPattern=/^(?:vesselWaterSpray|drakkarWake|tidalFoam|particle|projectile|arrow)/i;
 const spatialActorIndependentMotionNodePattern=/(?:weapon|club|axe|sword|shield|bow|quiver|socket|grip|hand)/i;
 let spatialSelectionOctree=null;
 const spatialSelectionStats={enabled:false,sceneMeshCount:0,dynamicMeshCount:0,staticIndexedMeshCount:0,dynamicContentRatio:null,babylonInitialDynamicCount:0,dynamicReasons:{},dynamicSampleNames:[],dynamicSampleNamesByReason:{},dynamicFilterEnabled:false,dynamicFilterPasses:0,dynamicFilterLastCandidates:0,dynamicFilterLastSelected:0,dynamicFilterLastCulled:0,dynamicFilterCulledPeak:0,dynamicFilterTotalCandidates:0,dynamicFilterTotalCulled:0,dynamicFilterTotalMs:0,dynamicFilterLastMs:0,dynamicFilterMaxMs:0,dynamicFilterErrors:0,babylonOctreeBuildMs:null,dynamicClassificationMs:null,staticWorldMatricesFrozen:0,staticWorldMatrixFreezeMs:0,staticWorldMatrixFreezeErrors:0,staticWorldMatrixFreezeSkipped:0,actorBoundsGroupCount:0,actorBoundsGroupedMeshCount:0,actorBoundsGroupBuildMs:0,actorBoundsGroupBuildErrors:0,actorBoundsGroupsChecked:0,actorBoundsGroupsCulled:0,actorBoundsGroupCheckErrors:0,vegetationBoundsGroupCount:0,vegetationBoundsGroupedMeshCount:0,vegetationBoundsGroupsChecked:0,vegetationBoundsGroupsCulled:0,dynamicRootBoundsGroupCount:0,dynamicRootBoundsGroupedMeshCount:0,buildMs:null,error:null};
 const spatialDynamicMeshSet=new Set();
 const spatialDynamicUngroupedMeshSet=new Set();
 const spatialActorBoundsGroups=[];
 const spatialEmptyDynamicContent=[];
 const spatialPreclassifiedDynamicMeshes=new Map();
 const spatialPreclassifiedDynamicSet=new Set();
 const spatialPreclassificationNewMeshSet=new Set();
 const spatialOctreeBlockedOverrides=[];
 let spatialOctreePreclassificationActive=false;
 let spatialOctreeExclusionComplete=true;
 let spatialOctreeBlockedOverrideErrors=0;
 const publishSpatialSelectionStats=()=>{
  try{
   // Expose an on-demand live snapshot. The getter copies only when the Inspector
   // or a test reads it, never from the per-frame render path.
   const descriptor=Object.getOwnPropertyDescriptor(window,'__ELSN_SPATIAL_SELECTION__');
   if(!descriptor||typeof descriptor.get!=='function'){
    Object.defineProperty(window,'__ELSN_SPATIAL_SELECTION__',{
     configurable:true,enumerable:true,
     get:()=>({...spatialSelectionStats})
    });
   }
  }catch(_){}
 };
 const spatialDynamicReasonForMesh=mesh=>{
  for(let node=mesh;node&&node!==scene;node=node.parent){
   const name=String(node.name||'');
   if(node.__elsnSpatialDynamicReason==='skinned-rig-ancestor')return 'skinned-rig-ancestor';
   if(/^GroundSplashParticleBatch(?:$|[_-])/i.test(name)){if(mesh)mesh.alwaysSelectAsActiveMesh=true;return 'particle-or-effect';}
   if(node.skeleton||node.morphTargetManager||(Array.isArray(node.animations)&&node.animations.length))return 'animated-rig';
   if(spatialActorRootPattern.test(name))return 'actor-or-vehicle';
   if(spatialVegetationMotionPattern.test(name))return 'vegetation-motion';
   if(spatialWaterMotionPattern.test(name))return 'water-or-coast';
   if(spatialEffectMotionPattern.test(name))return 'particle-or-effect';
   if(Number(node.thinInstanceCount)>0&&spatialDynamicStatsPattern.test(name))return 'moving-thin-instances';
   if(Number(node.billboardMode)>0)return 'billboard';
  }
  return null;
 };
 const stageSpatialDynamicMeshForOctree=(mesh,reason=null)=>{
  if(!mesh||spatialPreclassifiedDynamicSet.has(mesh))return false;
  const classification=reason||spatialDynamicReasonForMesh(mesh);
  if(!classification)return false;
  spatialPreclassifiedDynamicSet.add(mesh);
  spatialPreclassifiedDynamicMeshes.set(mesh,classification);
  // Babylon 9.35's Octree.CreationFuncForMeshes skips entries whose isBlocked getter is true.
  // Shadow the inherited getter only during the synchronous static-octree build.
  if(mesh.isBlocked===true)return true;
  const previous=Object.getOwnPropertyDescriptor(mesh,'isBlocked');
  try{
   Object.defineProperty(mesh,'isBlocked',{configurable:true,enumerable:false,writable:false,value:true});
   spatialOctreeBlockedOverrides.push({mesh,previous});
  }catch(_){spatialOctreeExclusionComplete=false;spatialOctreeBlockedOverrideErrors++;}
  return true;
 };
 const restoreSpatialOctreeBlockedOverrides=()=>{
  let restored=0,errors=0;
  for(const entry of spatialOctreeBlockedOverrides){
   if(!entry||!entry.mesh)continue;
   try{
    if(entry.previous)Object.defineProperty(entry.mesh,'isBlocked',entry.previous);
    else delete entry.mesh.isBlocked;
    restored++;
   }catch(_){errors++;spatialOctreeExclusionComplete=false;}
  }
  spatialOctreeBlockedOverrides.length=0;
  spatialOctreeBlockedOverrideErrors+=errors;
  return {restored,errors};
 };
 const buildSpatialActorBoundsGroups=async()=>{
  const startedAt=performance.now(),groups=new Map(),animatedTransformTargets=new Set();
  let groupedMeshes=0,groupCount=0,actorGroupedMeshes=0,actorGroupCount=0,
      vegetationGroupedMeshes=0,vegetationGroupCount=0,groupErrors=0,
      groupingExcludedUnsafe=0,actorDirectGroupedMeshes=0,actorNestedGroupedMeshes=0,
      vegetationDirectGroupedMeshes=0,vegetationNestedGroupedMeshes=0,sliceStartedAt=startedAt;
  // AnimationGroup targets are not guaranteed to appear in node.animations.
  // Snapshot transform targets once, outside the render path.
  for(const animationGroup of scene.animationGroups||[]){
   for(const targeted of animationGroup&&animationGroup.targetedAnimations||[]){
    const target=targeted&&targeted.target;
    if(target&&typeof target.getWorldMatrix==='function')animatedTransformTargets.add(target);
   }
  }
  // One conservative root-bound check per rigid actor or individually swaying tree.
  // Each mixedForestTree root owns the trunk, roots and the animated canopy.
  for(const mesh of spatialDynamicMeshSet){
   const reason=mesh&&mesh.__elsnSpatialDynamicReason;
   const isActor=reason==='actor-or-vehicle',isVegetation=reason==='vegetation-motion';
   if(!mesh||(!isActor&&!isVegetation)||mesh.skeleton||mesh.morphTargetManager||
      Number(mesh.billboardMode)>0||mesh.alwaysSelectAsActiveMesh)continue;
   const rootPattern=isActor?spatialActorRootPattern:spatialVegetationRootPattern;
   let dynamicRoot=null;
   for(let node=mesh;node&&node!==scene;node=node.parent){
    if(rootPattern.test(String(node.name||''))){dynamicRoot=node;break;}
   }
   if(!dynamicRoot||dynamicRoot===scene||typeof dynamicRoot.computeWorldMatrix!=='function'||
      typeof dynamicRoot.getWorldMatrix!=='function')continue;
   let unsafeTransform=false;
   for(let node=mesh;node&&node!==dynamicRoot;node=node.parent){
    if(node.skeleton||node.morphTargetManager||Number(node.billboardMode)>0||
       (isActor&&spatialActorIndependentMotionNodePattern.test(String(node.name||'')))||
       (Array.isArray(node.animations)&&node.animations.length)||animatedTransformTargets.has(node)){
     unsafeTransform=true;break;
    }
   }
   if(unsafeTransform){groupingExcludedUnsafe++;continue;}
   let group=groups.get(dynamicRoot);
   if(!group){
    group={root:dynamicRoot,kind:isVegetation?'vegetation':'actor',members:[],
      worldCenter:B.Vector3.Zero(),minX:Infinity,minY:Infinity,minZ:Infinity,
      maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity,valid:true};
    groups.set(dynamicRoot,group);
   }
   group.members.push(mesh);
   if(mesh.parent===dynamicRoot){
    if(isVegetation)vegetationDirectGroupedMeshes++;else actorDirectGroupedMeshes++;
   }else{
    if(isVegetation)vegetationNestedGroupedMeshes++;else actorNestedGroupedMeshes++;
   }
   if(performance.now()-sliceStartedAt>=spatialWorkSliceBudgetMs){
    await yieldSpatialWorkFrame();sliceStartedAt=performance.now();
   }
  }
  for(const group of groups.values()){
   if(!group.valid||group.members.length<2)continue;
   try{
    group.root.computeWorldMatrix(true);
    const inverseRoot=group.root.getWorldMatrix().clone();inverseRoot.invert();
    for(const mesh of group.members){
     if(!mesh||typeof mesh.computeWorldMatrix!=='function'||
        typeof mesh.getWorldMatrix!=='function'||typeof mesh.getBoundingInfo!=='function'){
      group.valid=false;break;
     }
     mesh.computeWorldMatrix(true);
     const info=mesh.getBoundingInfo(),box=info&&info.boundingBox;
     if(!box||!box.minimum||!box.maximum){group.valid=false;break;}
     const min=box.minimum,max=box.maximum,world=mesh.getWorldMatrix();
     for(let corner=0;corner<8;corner++){
      const point=new B.Vector3((corner&1)?max.x:min.x,(corner&2)?max.y:min.y,(corner&4)?max.z:min.z);
      const worldPoint=B.Vector3.TransformCoordinates(point,world);
      const rootPoint=B.Vector3.TransformCoordinates(worldPoint,inverseRoot);
      if(!Number.isFinite(rootPoint.x)||!Number.isFinite(rootPoint.y)||!Number.isFinite(rootPoint.z)){
       group.valid=false;break;
      }
      group.minX=Math.min(group.minX,rootPoint.x);group.minY=Math.min(group.minY,rootPoint.y);group.minZ=Math.min(group.minZ,rootPoint.z);
      group.maxX=Math.max(group.maxX,rootPoint.x);group.maxY=Math.max(group.maxY,rootPoint.y);group.maxZ=Math.max(group.maxZ,rootPoint.z);
     }
     if(!group.valid)break;
     if(performance.now()-sliceStartedAt>=spatialWorkSliceBudgetMs){
      await yieldSpatialWorkFrame();sliceStartedAt=performance.now();
     }
    }
    if(!group.valid||!Number.isFinite(group.minX)||!Number.isFinite(group.maxX)){
     groupErrors++;continue;
    }
    group.center=new B.Vector3((group.minX+group.maxX)*.5,(group.minY+group.maxY)*.5,(group.minZ+group.maxZ)*.5);
    // The inflated root-local sphere stays conservative through small canopy-wind
    // rotations and full root rotations when a tree is felled.
    group.radius=Math.max(.2,Math.sqrt((group.maxX-group.center.x)**2+
      (group.maxY-group.center.y)**2+(group.maxZ-group.center.z)**2)*1.18+.18);
    group.lastRenderId=-1;group.lastCamera=null;group.visible=true;group.meshCount=group.members.length;
    for(const mesh of group.members){
     mesh.__elsnSpatialActorBoundsGroup=group;
     mesh.__elsnPreviousAlwaysSelectAsActiveMesh=!!mesh.alwaysSelectAsActiveMesh;
     mesh.alwaysSelectAsActiveMesh=true;
     spatialDynamicUngroupedMeshSet.delete(mesh);
     groupedMeshes++;
    }
    spatialActorBoundsGroups.push(group);
    if(group.kind==='vegetation'){
     vegetationGroupCount++;vegetationGroupedMeshes+=group.members.length;
    }else{
     actorGroupCount++;actorGroupedMeshes+=group.members.length;
    }
    groupCount++;
   }catch(_){groupErrors++;}
  }
  groups.clear();
  spatialSelectionStats.actorBoundsGroupCount=actorGroupCount;
  spatialSelectionStats.actorBoundsGroupedMeshCount=actorGroupedMeshes;
  spatialSelectionStats.actorBoundsGroupingExcludedUnsafe=groupingExcludedUnsafe;
  spatialSelectionStats.actorBoundsDirectGroupedMeshes=actorDirectGroupedMeshes;
  spatialSelectionStats.actorBoundsNestedGroupedMeshes=actorNestedGroupedMeshes;
  spatialSelectionStats.vegetationBoundsGroupCount=vegetationGroupCount;
  spatialSelectionStats.vegetationBoundsGroupedMeshCount=vegetationGroupedMeshes;
  spatialSelectionStats.vegetationBoundsDirectGroupedMeshes=vegetationDirectGroupedMeshes;
  spatialSelectionStats.vegetationBoundsNestedGroupedMeshes=vegetationNestedGroupedMeshes;
  spatialSelectionStats.dynamicRootBoundsGroupCount=groupCount;
  spatialSelectionStats.dynamicRootBoundsGroupedMeshCount=groupedMeshes;
  spatialSelectionStats.actorBoundsGroupBuildMs=Number((performance.now()-startedAt).toFixed(2));
  spatialSelectionStats.actorBoundsGroupBuildErrors=groupErrors;
  spatialSelectionStats.dynamicUngroupedMeshCount=spatialDynamicUngroupedMeshSet.size;
  return groupedMeshes;
 };
 const isSpatialDynamicMesh=mesh=>!!spatialDynamicReasonForMesh(mesh);
 const spatialBuildProgress=window.__ELSN_SPATIAL_BUILD_PROGRESS__={
  phase:'idle',startedAt:null,updatedAt:performance.now(),meshCount:0,
  initialDynamicCount:0,initialDynamicProcessed:0,classificationProcessed:0,
  freezeProcessed:0,freezeTotal:0,yieldCount:0,lastYieldMs:null,
  nativeOctreeBuildMs:null,buildMs:null,error:null
 };
 const spatialWorkSliceBudgetMs=isTouchDevice?3.25:5.25;
 const yieldSpatialWorkFrame=()=>new Promise(resolve=>{
  let settled=false,timer=0,requestedAt=performance.now();
  const finish=()=>{
   if(settled)return;settled=true;
   if(timer)clearTimeout(timer);
   spatialBuildProgress.yieldCount++;
   spatialBuildProgress.lastYieldMs=Number((performance.now()-requestedAt).toFixed(2));
   spatialBuildProgress.updatedAt=performance.now();
   resolve();
  };
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(finish);
  // A capped timer prevents a throttled render loop (CI software renderer or
  // background tab) from stretching each tiny 3 ms work slice to several seconds.
  // At normal refresh rates requestAnimationFrame still wins this race.
  timer=setTimeout(finish,20);
 });
 const freezeSpatialStaticWorldMatrices=async()=>{
  let frozen=0,errors=0,skippedDynamic=0;
  const startedAt=performance.now(),meshCount=scene.meshes.length;
  spatialBuildProgress.phase='freezing-static-matrices';
  spatialBuildProgress.freezeTotal=meshCount;
  spatialBuildProgress.freezeProcessed=0;
  spatialBuildProgress.updatedAt=startedAt;
  let sliceStartedAt=startedAt;
  // Freeze only meshes that are static after the complete scene has been assembled.
  // Moving roots, animated rigs, vegetation pivots, effects and all their descendants
  // are excluded; their matrix updates and animations remain live.
  for(let index=0;index<meshCount;index++){
   const mesh=scene.meshes[index];
   if(!mesh||mesh.__elsnSpatialDynamic||isSpatialDynamicMesh(mesh)||
      mesh.skeleton||mesh.morphTargetManager||Number(mesh.billboardMode)>0||
      (Array.isArray(mesh.animations)&&mesh.animations.length)||
      typeof mesh.computeWorldMatrix!=='function'||typeof mesh.freezeWorldMatrix!=='function'){
    skippedDynamic++;
   }else{
    try{
     if(mesh.isWorldMatrixFrozen===true)skippedDynamic++;
     else{
      // Pass the freshly computed matrix into freezeWorldMatrix so Babylon does not
      // recompute it a second time. This preserves the complete parent/world transform.
      const worldMatrix=mesh.computeWorldMatrix(true);
      mesh.freezeWorldMatrix(worldMatrix);
      frozen++;
     }
    }catch(_){errors++;}
   }
   spatialBuildProgress.freezeProcessed=index+1;
   if((index&127)===0)spatialBuildProgress.updatedAt=performance.now();
   // Test the time budget for every visited mesh, including dynamic/skipped meshes.
   if(performance.now()-sliceStartedAt>=spatialWorkSliceBudgetMs){
    await yieldSpatialWorkFrame();
    sliceStartedAt=performance.now();
   }
  }
  spatialBuildProgress.phase='static-matrices-frozen';
  spatialBuildProgress.updatedAt=performance.now();
  spatialSelectionStats.staticWorldMatricesFrozen=frozen;
  spatialSelectionStats.staticWorldMatrixFreezeMs=Number((performance.now()-startedAt).toFixed(2));
  spatialSelectionStats.staticWorldMatrixFreezeErrors=errors;
  spatialSelectionStats.staticWorldMatrixFreezeSkipped=skippedDynamic;
  return frozen;
 };
 const updateSpatialSelectionCounts=()=>{
  const dynamic=spatialSelectionOctree&&spatialSelectionOctree.dynamicContent;
  const dynamicCount=dynamic&&Number.isFinite(dynamic.length)?dynamic.length:0;
  const sceneCount=scene.meshes.length;
  spatialSelectionStats.sceneMeshCount=sceneCount;
  spatialSelectionStats.dynamicMeshCount=dynamicCount;
  spatialSelectionStats.staticIndexedMeshCount=Math.max(0,sceneCount-dynamicCount);
  spatialSelectionStats.dynamicContentRatio=sceneCount?Number((dynamicCount/sceneCount).toFixed(4)):null;
  publishSpatialSelectionStats();
 };
 const addSpatialDynamicMesh=(mesh,reason=null,force=false,deferStats=false,alreadyExcludedFromOctree=false)=>{
  const dynamic=spatialSelectionOctree&&spatialSelectionOctree.dynamicContent;
  if(!mesh||!dynamic||typeof dynamic.push!=='function'||mesh.__elsnSpatialDynamic)return;
  const classification=reason||spatialDynamicReasonForMesh(mesh);
  if(!classification&&!force)return;
  // A formerly static object may become interactive (for example, a felled tree).
  // Remove it from static cells once before registering it as dynamic.
  if(!alreadyExcludedFromOctree&&spatialSelectionOctree&&typeof spatialSelectionOctree.removeMesh==='function'){
   try{spatialSelectionOctree.removeMesh(mesh);}
   catch(_){spatialOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeRemovalErrors=(spatialSelectionStats.dynamicOctreeRemovalErrors||0)+1;}
  }
  try{if(typeof mesh.unfreezeWorldMatrix==='function')mesh.unfreezeWorldMatrix();}catch(_){}
  mesh.__elsnSpatialDynamic=true;
  mesh.__elsnSpatialDynamicReason=classification;
  mesh.__elsnSpatialFreshUntilRenderId=(typeof scene.getRenderId==='function'?scene.getRenderId():0)+2;
  // The mesh flag above is the O(1) duplicate guard: existing Babylon dynamic
  // entries are marked during octree creation before this registration path runs.
  dynamic.push(mesh);
  spatialDynamicMeshSet.add(mesh);
  spatialDynamicUngroupedMeshSet.add(mesh);
  spatialSelectionStats.dynamicReasons[classification]=(spatialSelectionStats.dynamicReasons[classification]||0)+1;
  if(spatialSelectionStats.dynamicSampleNames.length<32)spatialSelectionStats.dynamicSampleNames.push({name:String(mesh.name||''),reason:classification});
  const reasonSamples=spatialSelectionStats.dynamicSampleNamesByReason[classification]||(spatialSelectionStats.dynamicSampleNamesByReason[classification]=[]);
  if(reasonSamples.length<16){
   const parentChain=[];
   for(let node=mesh;node&&node!==scene&&parentChain.length<10;node=node.parent)parentChain.push(String(node.name||''));
   reasonSamples.push({name:String(mesh.name||''),parentChain});
  }
  if(!deferStats)updateSpatialSelectionCounts();
 };
 const removeSpatialDynamicMesh=mesh=>{
  const dynamic=spatialSelectionOctree&&spatialSelectionOctree.dynamicContent;
  if(!mesh||!mesh.__elsnSpatialDynamic)return;
  if(dynamic&&typeof dynamic.indexOf==='function'){
   const index=dynamic.indexOf(mesh);if(index>=0)dynamic.splice(index,1);
  }
  spatialDynamicMeshSet.delete(mesh);
  spatialDynamicUngroupedMeshSet.delete(mesh);
  const group=mesh.__elsnSpatialActorBoundsGroup;
  if(group&&Array.isArray(group.members)){
   const memberIndex=group.members.indexOf(mesh);
   if(memberIndex>=0){group.members.splice(memberIndex,1);group.meshCount=Math.max(0,group.meshCount-1);}
  }
  if(Object.prototype.hasOwnProperty.call(mesh,'__elsnPreviousAlwaysSelectAsActiveMesh')){
   mesh.alwaysSelectAsActiveMesh=!!mesh.__elsnPreviousAlwaysSelectAsActiveMesh;
  }
  const reason=String(mesh.__elsnSpatialDynamicReason||'unknown');
  if(spatialSelectionStats.dynamicReasons[reason]>0)spatialSelectionStats.dynamicReasons[reason]--;
  try{delete mesh.__elsnSpatialDynamic;delete mesh.__elsnSpatialDynamicReason;delete mesh.__elsnSpatialActorBoundsGroup;delete mesh.__elsnPreviousAlwaysSelectAsActiveMesh;}catch(_){mesh.__elsnSpatialDynamic=false;}
  spatialSelectionStats.dynamicUngroupedMeshCount=spatialDynamicUngroupedMeshSet.size;
  updateSpatialSelectionCounts();
 };
 if(scene.onNewMeshAddedObservable&&typeof scene.onNewMeshAddedObservable.add==='function'){
  // Stage objects created during frame-sliced preparation; after the tree exists,
  // new objects are dynamic-only and bypass static-block removal.
  scene.onNewMeshAddedObservable.add(mesh=>{
   const reason=spatialDynamicReasonForMesh(mesh);
   if(spatialSelectionOctree)addSpatialDynamicMesh(mesh,reason||'created-after-octree',true,false,true);
   else if(spatialOctreePreclassificationActive)spatialPreclassificationNewMeshSet.add(mesh);
  });
 }
 if(scene.onMeshImportedObservable&&typeof scene.onMeshImportedObservable.add==='function'){
  // Babylon inserts imported meshes into the octree after onNewMeshAdded; remove
  // staged dynamics again after its native import handler has run.
  scene.onMeshImportedObservable.add(mesh=>{
   if(!mesh)return;
   if(!spatialSelectionOctree){
    if(spatialOctreePreclassificationActive){const reason=spatialDynamicReasonForMesh(mesh);if(reason)stageSpatialDynamicMeshForOctree(mesh,reason);}
    return;
   }
   // This observer is registered before Babylon creates its octree component.
   // Defer one microtask so the native onMeshImported listener can add the mesh
   // first; then remove any dynamic mesh from the static blocks deterministically.
   Promise.resolve().then(()=>{
    if(!mesh||mesh.isDisposed?.()||!spatialSelectionOctree)return;
    if(!mesh.__elsnSpatialDynamic){
     const reason=spatialDynamicReasonForMesh(mesh);
     if(reason)addSpatialDynamicMesh(mesh,reason,true,false,false);
    }
    if(mesh.__elsnSpatialDynamic){
     try{spatialSelectionOctree.removeMesh(mesh);}
     catch(_){spatialOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeRemovalErrors=(spatialSelectionStats.dynamicOctreeRemovalErrors||0)+1;}
    }
   });
  });
 }
 if(scene.onMeshRemovedObservable&&typeof scene.onMeshRemovedObservable.add==='function'){
  scene.onMeshRemovedObservable.add(removeSpatialDynamicMesh);
 }
 async function buildSpatialSelectionOctree(){
  if(spatialSelectionOctree)return true;
  if(scene.meshes.length<512||typeof scene.createOrUpdateSelectionOctree!=='function')return false;
  if(!scene.onNewMeshAddedObservable||typeof scene.onNewMeshAddedObservable.add!=='function')return false;
  const startedAt=performance.now(),meshCount=scene.meshes.length;
  spatialOctreePreclassificationActive=true;
  spatialBuildProgress.phase='preclassifying-dynamic-meshes';
  spatialBuildProgress.startedAt=startedAt;
  spatialBuildProgress.updatedAt=startedAt;
  spatialBuildProgress.meshCount=meshCount;
  spatialBuildProgress.error=null;
  try{
   // Yield once so the scene can paint, then classify moving objects before
   // Babylon's own synchronous octree builder indexes the static block entries.
   await yieldSpatialWorkFrame();
   let workSliceStartedAt=performance.now();
   for(let index=0;index<meshCount;index++){
    const mesh=scene.meshes[index];
    if(mesh){const reason=spatialDynamicReasonForMesh(mesh);if(reason)stageSpatialDynamicMeshForOctree(mesh,reason);}
    spatialBuildProgress.classificationProcessed=index+1;
    if((index&127)===0)spatialBuildProgress.updatedAt=performance.now();
    if(performance.now()-workSliceStartedAt>=spatialWorkSliceBudgetMs){await yieldSpatialWorkFrame();workSliceStartedAt=performance.now();}
   }
   // Meshes created during a yield may only receive their actor parent afterwards.
   // Reclassify those few additions now, once their final hierarchy is available.
   let newMeshIndex=0;
   for(const mesh of spatialPreclassificationNewMeshSet){
    const reason=spatialDynamicReasonForMesh(mesh);
    if(reason)stageSpatialDynamicMeshForOctree(mesh,reason);
    newMeshIndex++;
    if((newMeshIndex&63)===0&&performance.now()-workSliceStartedAt>=spatialWorkSliceBudgetMs){await yieldSpatialWorkFrame();workSliceStartedAt=performance.now();}
   }
   spatialPreclassificationNewMeshSet.clear();
   spatialSelectionStats.dynamicOctreeExcludedMeshCount=spatialPreclassifiedDynamicMeshes.size;
   spatialBuildProgress.phase='native-octree-build';
   spatialBuildProgress.updatedAt=performance.now();
   const octreeBuildStartedAt=performance.now();
   let octree=null;
   try{octree=scene.createOrUpdateSelectionOctree(64,3);}
   finally{
    const restored=restoreSpatialOctreeBlockedOverrides();
    spatialOctreePreclassificationActive=false;
    spatialSelectionStats.dynamicOctreeBlockedOverridesRestored=restored.restored;
    spatialSelectionStats.dynamicOctreeBlockedOverrideErrors=spatialOctreeBlockedOverrideErrors;
    spatialSelectionStats.dynamicOctreeExclusionComplete=spatialOctreeExclusionComplete&&restored.errors===0;
   }
   // Babylon 9.35's candidate provider selects Scene._selectionOctree and
   // Octree.select appends dynamicContent. Install our grouped path only when
   // the created octree is exactly the one used by the live scene provider.
   if(!octree||scene.selectionOctree!==octree||typeof octree.select!=='function'){
    throw new Error('El octree creado no coincide con el proveedor de selección activo de Babylon.');
   }
   spatialBuildProgress.nativeOctreeBuildMs=Number((performance.now()-octreeBuildStartedAt).toFixed(2));
   spatialBuildProgress.updatedAt=performance.now();
   spatialSelectionStats.babylonOctreeBuildMs=spatialBuildProgress.nativeOctreeBuildMs;
   if(!octree||!octree.dynamicContent||typeof octree.dynamicContent.push!=='function'){
    throw new Error('Babylon no devolvió la lista dinámica de la selección espacial.');
   }
   spatialSelectionOctree=octree;
   // Keep Babylon's own overflow/out-of-bounds dynamic entries tracked for safe removal.
   // Iterate the live collections directly: no full-size temporary arrays on memory-sensitive phones.
   workSliceStartedAt=performance.now();
   const initialDynamicCount=octree.dynamicContent.length;
   spatialBuildProgress.phase='tracking-initial-dynamic';
   spatialBuildProgress.initialDynamicCount=initialDynamicCount;
   spatialBuildProgress.initialDynamicProcessed=0;
   for(let index=0;index<initialDynamicCount;index++){
    spatialBuildProgress.initialDynamicProcessed=index+1;
    if((index&127)===0)spatialBuildProgress.updatedAt=performance.now();
    const mesh=octree.dynamicContent[index];
    if(mesh&&!mesh.__elsnSpatialDynamic){
     try{if(typeof octree.removeMesh==='function')octree.removeMesh(mesh);}
     catch(_){spatialOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeExclusionComplete=false;spatialSelectionStats.dynamicOctreeRemovalErrors=(spatialSelectionStats.dynamicOctreeRemovalErrors||0)+1;}
     spatialDynamicMeshSet.add(mesh);
     spatialDynamicUngroupedMeshSet.add(mesh);
     mesh.__elsnSpatialDynamic=true;mesh.__elsnSpatialDynamicReason=spatialDynamicReasonForMesh(mesh)||'octree-initial-dynamic';
     mesh.__elsnSpatialFreshUntilRenderId=(typeof scene.getRenderId==='function'?scene.getRenderId():0)+2;
     spatialSelectionStats.dynamicReasons['octree-initial-dynamic']=(spatialSelectionStats.dynamicReasons['octree-initial-dynamic']||0)+1;
    }
    if(performance.now()-workSliceStartedAt>=spatialWorkSliceBudgetMs){await yieldSpatialWorkFrame();workSliceStartedAt=performance.now();}
   }
   const classificationStartedAt=performance.now();
   spatialBuildProgress.phase='classifying-dynamic-meshes';
   spatialBuildProgress.classificationProcessed=0;
   let classifiedIndex=0;
   for(const [mesh,reason] of spatialPreclassifiedDynamicMeshes){
    if(mesh&&!mesh.isDisposed?.())addSpatialDynamicMesh(mesh,reason,false,true,true);
    spatialBuildProgress.classificationProcessed=++classifiedIndex;
    if((classifiedIndex&127)===0)spatialBuildProgress.updatedAt=performance.now();
    if(performance.now()-workSliceStartedAt>=spatialWorkSliceBudgetMs){await yieldSpatialWorkFrame();workSliceStartedAt=performance.now();}
   }
   // The dynamic Set/array now own all live references; release the temporary
   // preclassification map so it does not retain an extra scene-sized graph.
   spatialPreclassifiedDynamicMeshes.clear();spatialPreclassifiedDynamicSet.clear();
   spatialSelectionStats.dynamicClassificationMs=Number((performance.now()-classificationStartedAt).toFixed(2));
   const actorBoundsGroupedMeshes=await buildSpatialActorBoundsGroups();
   spatialBuildProgress.phase='freezing-static-matrices';
   spatialBuildProgress.updatedAt=performance.now();
   const staticWorldMatricesFrozen=await freezeSpatialStaticWorldMatrices();
   updateSpatialSelectionCounts();
   // Leave Babylon's native SelectionOctree.select() intact. The scene component
   // uses it to gather static octree blocks plus every dynamicContent mesh. Filter
   // only safe non-skinned actor meshes through the supported scene provider hook.
   const installSpatialDynamicCandidateFilter=()=>{
    const baseGetActiveMeshCandidates=scene.getActiveMeshCandidates;
    if(typeof baseGetActiveMeshCandidates!=='function')return false;
    scene.getActiveMeshCandidates=()=>{
     const octree=spatialSelectionOctree,fullDynamicContent=octree&&octree.dynamicContent;
     // Keep Babylon's native path for uncommon states where every object must be
     // returned (no camera, skipped clipping, or incomplete frustum planes).
     if(!octree||!Array.isArray(fullDynamicContent)||scene.skipFrustumClipping||
        !scene.activeCamera||!Array.isArray(scene.frustumPlanes)||scene.frustumPlanes.length<6){
      return baseGetActiveMeshCandidates.call(scene);
     }
     const startedAt=performance.now(),currentRenderId=scene.getRenderId(),activeCamera=scene.activeCamera,frustumPlanes=scene.frustumPlanes;
     let base=null,providerError=false,dynamicProviderSuppressed=false;
     // SelectionOctree.select appends the whole dynamicContent list. Temporarily
     // point it at a shared empty array so only the static octree blocks are returned.
     // The original list is restored synchronously before any entity update can run.
     try{
      octree.dynamicContent=spatialEmptyDynamicContent;
      dynamicProviderSuppressed=octree.dynamicContent===spatialEmptyDynamicContent;
      base=baseGetActiveMeshCandidates.call(scene);
     }catch(_){providerError=true;}
     finally{octree.dynamicContent=fullDynamicContent;}
     if(providerError||!base||!Array.isArray(base.data)||!Number.isFinite(base.length)){
      spatialSelectionStats.dynamicFilterFallbacks=(spatialSelectionStats.dynamicFilterFallbacks||0)+1;
      return baseGetActiveMeshCandidates.call(scene);
     }
     let staticCandidates=0,dynamicCandidates=spatialDynamicMeshSet.size,selected=0,culled=0,errors=0,writeIndex=0,deduplicatedStaticDynamic=0;
     let actorGroupsChecked=0,actorGroupsCulled=0,vegetationGroupsChecked=0,vegetationGroupsCulled=0,actorGroupErrors=0,ungroupedChecked=0;
     // The normal path indexes only static objects. Avoid a full candidate-buffer
     // duplicate scan on every frame; keep it only as a fail-safe compatibility path.
     if(dynamicProviderSuppressed&&spatialOctreeExclusionComplete){
      staticCandidates=base.length;writeIndex=base.length;
     }else{
      for(let index=0;index<base.length;index++){
       const mesh=base.data[index];
       if(!mesh)continue;
       if(spatialDynamicMeshSet.has(mesh)){deduplicatedStaticDynamic++;continue;}
       base.data[writeIndex++]=mesh;staticCandidates++;
      }
      base.length=writeIndex;
     }
     let appendIndex=writeIndex;
     const appendCandidate=mesh=>{base.data[appendIndex++]=mesh;};
     // One conservative root sphere test replaces N per-mesh frustum tests.
     for(const group of spatialActorBoundsGroups){
      if(!group||!group.members||!group.members.length)continue;
      let visible=group.visible!==false;
      if(group.lastRenderId!==currentRenderId||group.lastCamera!==activeCamera){
       group.lastRenderId=currentRenderId;group.lastCamera=activeCamera;if(group.kind==='vegetation')vegetationGroupsChecked++;else actorGroupsChecked++;
       try{
        if(!group.root||group.root.isDisposed?.()){visible=true;actorGroupErrors++;}
        else{
         group.root.computeWorldMatrix();
         const matrix=group.root.getWorldMatrix(),m=matrix.m;
         const center=group.worldCenter;center.x=group.center.x*m[0]+group.center.y*m[4]+group.center.z*m[8]+m[12];center.y=group.center.x*m[1]+group.center.y*m[5]+group.center.z*m[9]+m[13];center.z=group.center.x*m[2]+group.center.y*m[6]+group.center.z*m[10]+m[14];
         const scale=Math.max(Math.hypot(m[0],m[1],m[2]),Math.hypot(m[4],m[5],m[6]),Math.hypot(m[8],m[9],m[10]));
         const radius=group.radius*Math.max(.001,scale);
         visible=true;
         for(let planeIndex=0;planeIndex<6;planeIndex++){
          const plane=frustumPlanes[planeIndex];
          const distance=plane.normal.x*center.x+plane.normal.y*center.y+plane.normal.z*center.z+plane.d;
          if(distance < -radius){visible=false;break;}
         }
        }
       }catch(_){visible=true;actorGroupErrors++;errors++;}
       group.visible=visible;
       if(!visible){if(group.kind==='vegetation')vegetationGroupsCulled++;else actorGroupsCulled++;}
      }
      if(!visible)continue;
      for(const mesh of group.members){
       if(!mesh||mesh.isDisposed?.())continue;
       appendCandidate(mesh);selected++;
      }
     }
     // Special rigs, billboards, particles, effects and post-build meshes retain
     // individual Babylon frustum tests. This set is intentionally much smaller.
     for(const mesh of spatialDynamicUngroupedMeshSet){
      if(!mesh||mesh.isDisposed?.())continue;
      ungroupedChecked++;
      let keep=true;
      if(!mesh.alwaysSelectAsActiveMesh&&!(mesh.__elsnSpatialFreshUntilRenderId>=currentRenderId)&&
         typeof mesh.computeWorldMatrix==='function'&&typeof mesh.isInFrustum==='function'){
       try{mesh.computeWorldMatrix();if(!mesh.isInFrustum(frustumPlanes))keep=false;}
       catch(_){errors++;}
      }
      if(keep){appendCandidate(mesh);selected++;}else culled++;
     }
     base.length=appendIndex;
     culled=Math.max(0,dynamicCandidates-selected);
     const duration=Math.max(0,performance.now()-startedAt);
     spatialSelectionStats.dynamicProviderSuppressed=dynamicProviderSuppressed;
     spatialSelectionStats.dynamicFilterLastStaticDynamicDuplicates=deduplicatedStaticDynamic;
     spatialSelectionStats.dynamicFilterEnabled=true;
     spatialSelectionStats.dynamicFilterMode=dynamicProviderSuppressed?(spatialOctreeExclusionComplete?'static-octree-excluded-dynamics-plus-root-groups':'compatibility-static-dedup-plus-root-groups'):'compatibility-static-dedup-plus-root-groups';
     spatialSelectionStats.dynamicFilterPasses++;
     spatialSelectionStats.dynamicFilterLastCandidates=dynamicCandidates;
     spatialSelectionStats.dynamicFilterLastStaticCandidates=staticCandidates;
     spatialSelectionStats.dynamicFilterLastSelected=selected;
     spatialSelectionStats.dynamicFilterLastCulled=culled;
     spatialSelectionStats.dynamicFilterLastGroupChecks=actorGroupsChecked+vegetationGroupsChecked;
     spatialSelectionStats.dynamicFilterLastUngroupedChecks=ungroupedChecked;
     spatialSelectionStats.dynamicFilterCulledPeak=Math.max(spatialSelectionStats.dynamicFilterCulledPeak,culled);
     spatialSelectionStats.dynamicFilterTotalCandidates+=dynamicCandidates;
     spatialSelectionStats.dynamicFilterTotalCulled+=culled;
     spatialSelectionStats.dynamicFilterTotalMs+=duration;
     spatialSelectionStats.dynamicFilterLastMs=Number(duration.toFixed(3));
     spatialSelectionStats.dynamicFilterMaxMs=Math.max(spatialSelectionStats.dynamicFilterMaxMs,duration);
     spatialSelectionStats.dynamicFilterErrors+=errors;
     spatialSelectionStats.dynamicFilterLastStaticCandidates=staticCandidates;
     spatialSelectionStats.dynamicFilterLastGroupChecks=actorGroupsChecked+vegetationGroupsChecked;
     spatialSelectionStats.dynamicFilterLastUngroupedChecks=ungroupedChecked;
     spatialSelectionStats.actorBoundsGroupsChecked=actorGroupsChecked;spatialSelectionStats.vegetationBoundsGroupsChecked=vegetationGroupsChecked;
     spatialSelectionStats.actorBoundsGroupsCulled=actorGroupsCulled;spatialSelectionStats.vegetationBoundsGroupsCulled=vegetationGroupsCulled;
     spatialSelectionStats.actorBoundsGroupCheckErrors+=actorGroupErrors;
     spatialSelectionStats.dynamicUngroupedMeshCount=spatialDynamicUngroupedMeshSet.size;
     return base;
    };
    spatialSelectionStats.dynamicFilterEnabled=true;
    return true;
   };
   spatialSelectionStats.dynamicFilterEnabled=installSpatialDynamicCandidateFilter();
   spatialSelectionStats.dynamicFilterPasses=0;
   spatialSelectionStats.enabled=true;
   spatialSelectionStats.sceneMeshCount=meshCount;
   spatialSelectionStats.dynamicMeshCount=octree.dynamicContent.length;
   spatialSelectionStats.buildMs=Number((performance.now()-startedAt).toFixed(2));
   spatialBuildProgress.phase='complete';
   spatialBuildProgress.buildMs=spatialSelectionStats.buildMs;
   spatialBuildProgress.updatedAt=performance.now();
   spatialSelectionStats.error=null;
   publishSpatialSelectionStats();
   console.info('Babylon spatial selection ready',{
    sceneMeshes:meshCount,
    dynamicMeshes:spatialSelectionStats.dynamicMeshCount,
    staticIndexedMeshes:Math.max(0,meshCount-spatialSelectionStats.dynamicMeshCount),
    maxDepth:3,
    maxCapacity:64,
    buildMs:spatialSelectionStats.buildMs,
    staticWorldMatricesFrozen,
    staticWorldMatrixFreezeErrors:spatialSelectionStats.staticWorldMatrixFreezeErrors
   });
   return true;
  }catch(error){
   // A failure in any sliced preparation phase must never leave temporary
   // isBlocked overrides or the preclassification observer active.
   restoreSpatialOctreeBlockedOverrides();
   spatialOctreePreclassificationActive=false;
   spatialPreclassifiedDynamicMeshes.clear();spatialPreclassifiedDynamicSet.clear();spatialPreclassificationNewMeshSet.clear();
   spatialSelectionStats.dynamicOctreeExclusionComplete=false;
   spatialSelectionOctree=null;
   spatialBuildProgress.phase='failed';
   spatialBuildProgress.error=String(error&&error.message||error).slice(0,220);
   spatialBuildProgress.buildMs=Number((performance.now()-startedAt).toFixed(2));
   spatialBuildProgress.updatedAt=performance.now();
   spatialSelectionStats.enabled=false;
   spatialSelectionStats.sceneMeshCount=meshCount;
   spatialSelectionStats.dynamicMeshCount=0;
   spatialSelectionStats.buildMs=Number((performance.now()-startedAt).toFixed(2));
   spatialSelectionStats.error=String(error&&error.message||error).slice(0,220);
   publishSpatialSelectionStats();
   console.warn('Babylon spatial selection unavailable; original scene selection remains active.',error);
   return false;
  }
 }

"""
    npc_overlay_anchor_marker = " // High-mesh-count spatial selection for Babylon.js."
    npc_overlay_anchor_code = r""" const npcOverlayAnchorActors=new Set();
 const npcOverlayAnchorStats={created:0,repaired:0,measurements:0,measurementFallbacks:0,invalid:0,healthReattachments:0,badgeReattachments:0,lastSweepCount:0,lastMeasuredHeight:null,lastError:"",zeroVisibleActors:0,recoveredActors:0,recoveredMeshes:0,visualAuditRuns:0,visualAuditCacheHits:0};
 function ensureNpcOverlayAnchor(parts,force=false){
  const root=parts&&parts.root;if(!root||root.isDisposed?.()){npcOverlayAnchorStats.invalid++;return null;}
  try{
   if(typeof root.getScene==="function"&&root.getScene()!==scene){npcOverlayAnchorStats.invalid++;return null;}
   let anchor=parts.overlayAnchor;
   if(!anchor||anchor.isDisposed?.()){anchor=new B.TransformNode("NPCOverlayAnchor_"+String(parts.name||root.name||npcOverlayAnchorActors.size),scene);anchor.parent=root;anchor.position.set(0,1.92,0);parts.overlayAnchor=anchor;npcOverlayAnchorStats.created++;}
   else if(anchor.parent!==root){anchor.parent=root;npcOverlayAnchorStats.repaired++;}
   const real=parts.realHuman||null,visual=real&&(real.visualBody||real.modelRoot)||parts.body||null;
   if(force||anchor.__elsnVisualRef!==visual||!anchor.__elsnMeasuredAt){
    let localTopY=-Infinity,meshes=real&&Array.isArray(real.meshes)?real.meshes:[];
    if(!meshes.length&&visual&&typeof visual.getChildMeshes==="function")meshes=visual.getChildMeshes(false);
    try{
     root.computeWorldMatrix?.(true);
     const inverse=root.getWorldMatrix().clone();inverse.invert();
     for(let i=0;i<meshes.length;i++){
      const m=meshes[i];if(!m||m.isDisposed?.())continue;
      try{
       m.computeWorldMatrix?.(true);
       const bounds=m.getBoundingInfo?.()?.boundingBox;
       const min=bounds&&bounds.minimum,max=bounds&&bounds.maximum;
       if(!min||!max)continue;
       const meshWorld=m.getWorldMatrix();
       for(let corner=0;corner<8;corner++){
        const point=new B.Vector3(corner&1?max.x:min.x,corner&2?max.y:min.y,corner&4?max.z:min.z);
        const worldPoint=B.Vector3.TransformCoordinates(point,meshWorld);
        const rootPoint=B.Vector3.TransformCoordinates(worldPoint,inverse);
        if(Number.isFinite(rootPoint.y))localTopY=Math.max(localTopY,rootPoint.y);
       }
      }catch(_){}
     }
    }catch(_){npcOverlayAnchorStats.transformFallbacks=(npcOverlayAnchorStats.transformFallbacks||0)+1;}
    let h=Number.isFinite(localTopY)?localTopY:1.92;
    if(!Number.isFinite(h)||h<1.35||h>2.8){h=1.92;npcOverlayAnchorStats.measurementFallbacks++;}
    h=Math.max(1.55,Math.min(2.5,h));anchor.position.set(0,h,0);anchor.__elsnVisualRef=visual;anchor.__elsnMeasuredAt=performance.now();npcOverlayAnchorStats.measurements++;npcOverlayAnchorStats.lastMeasuredHeight=Number(h.toFixed(3));npcOverlayAnchorStats.lastAnchorLocalHeight=Number(h.toFixed(3));npcOverlayAnchorStats.lastBoundsLocalHeight=Number.isFinite(localTopY)?Number(localTopY.toFixed(3)):null;
   }
   if(parts.factionBadge&&!parts.factionBadge.isDisposed?.()){if(parts.factionBadge.parent!==anchor){parts.factionBadge.parent=anchor;npcOverlayAnchorStats.badgeReattachments++;}parts.factionBadge.position.set(0,.34,0);}
   const overlays=Array.isArray(parts.overlayHealthMeshes)?parts.overlayHealthMeshes:[];
   for(let i=0;i<overlays.length;i++){const e=overlays[i],m=e&&e.mesh;if(!m||m.isDisposed?.())continue;if(typeof m.getScene==="function"&&m.getScene()!==scene){npcOverlayAnchorStats.invalid++;continue;}if(m.parent!==anchor){m.parent=anchor;npcOverlayAnchorStats.healthReattachments++;}m.position.set(0,Number.isFinite(Number(e.y))?Number(e.y):0,Number.isFinite(Number(e.z))?Number(e.z):0);}
   parts.overlayAnchor=anchor;npcOverlayAnchorActors.add(parts);return anchor;
  }catch(e){npcOverlayAnchorStats.lastError=String(e&&e.message||e).slice(0,180);return null;}
 }
 function recoverNpcActorVisuals(parts,nowMs){
  const real=parts&&parts.realHuman;if(!real)return{visible:0,repaired:0};
  const now=Number.isFinite(nowMs)?nowMs:performance.now();
  if(Number.isFinite(parts.__elsnVisualAuditAt)&&now-parts.__elsnVisualAuditAt<1200&&Number.isFinite(parts.__elsnVisualAuditVisibleCount)){
   npcOverlayAnchorStats.visualAuditCacheHits++;return{visible:parts.__elsnVisualAuditVisibleCount,repaired:0,cached:true};
  }
  parts.__elsnVisualAuditAt=now;npcOverlayAnchorStats.visualAuditRuns++;
  const auditStarted=performance.now();
  let meshes=Array.isArray(real.meshes)?real.meshes:[],visual=real.visualBody||real.modelRoot||parts.body||null;
  if(!meshes.length&&visual&&typeof visual.getChildMeshes==="function")try{meshes=visual.getChildMeshes(false);}catch(_){}
  const isVisible=mesh=>!!mesh&&!mesh.isDisposed?.()&&(typeof mesh.isEnabled!=="function"||mesh.isEnabled())&&mesh.isVisible!==false&&Number(mesh.visibility??1)>.001;
  let visible=0;for(const mesh of meshes)if(isVisible(mesh))visible++;
  if(visible>0){parts.__elsnVisualAuditVisibleCount=visible;const fallback=parts.proceduralFallbackBody;if(fallback&&!fallback.isDisposed?.()&&typeof fallback.setEnabled==="function"&&fallback.isEnabled())fallback.setEnabled(false);recordFrameMaintenanceTiming('npcVisualRecoveryAudit',auditStarted);return{visible,repaired:0};}
  npcOverlayAnchorStats.zeroVisibleActors++;
  let repaired=0;
  for(const node of [real.visualBody,real.modelRoot,...(Array.isArray(real.roots)?real.roots:[])]){
   if(!node||node.isDisposed?.())continue;
   try{if(typeof node.setEnabled==="function"&&!node.isEnabled()){node.setEnabled(true);repaired++;}}catch(_){}
  }
  for(const mesh of meshes){
   if(!mesh||mesh.isDisposed?.())continue;
   try{if(typeof mesh.setEnabled==="function"&&!mesh.isEnabled()){mesh.setEnabled(true);repaired++;}if(mesh.isVisible===false||Number(mesh.visibility??1)<=.001){mesh.isVisible=true;mesh.visibility=1;repaired++;}}catch(_){}
  }
  visible=0;for(const mesh of meshes)if(isVisible(mesh))visible++;
  const fallback=parts.proceduralFallbackBody;
  if(visible===0&&fallback&&!fallback.isDisposed?.()){
   try{if(typeof fallback.setEnabled==="function"&&!fallback.isEnabled()){fallback.setEnabled(true);repaired++;}}catch(_){}
  }else if(visible>0&&fallback&&!fallback.isDisposed?.()){
   try{if(typeof fallback.setEnabled==="function"&&fallback.isEnabled())fallback.setEnabled(false);}catch(_){}
  }
  parts.__elsnVisualAuditVisibleCount=visible;
  if(repaired>0)npcOverlayAnchorStats.recoveredActors++;
  npcOverlayAnchorStats.recoveredMeshes+=repaired;
  recordFrameMaintenanceTiming('npcVisualRecoveryAudit',auditStarted);
  return{visible,repaired};
 }
 function maintainNpcOverlayAnchors(nowMs){
  if(!gameStarted)return;const now=performance.now();if(now-(npcOverlayAnchorStats.lastSweepAt||0)<500)return;npcOverlayAnchorStats.lastSweepAt=now;
  let count=0,recoveredActors=0,recoveredMeshes=0,zeroVisible=0;
  const focus=player&&player.root&&player.root.position?player.root.position:null;
  for(const p of npcOverlayAnchorActors){
   const r=p&&p.root;if(!r||r.isDisposed?.()){npcOverlayAnchorActors.delete(p);continue;}
   if(p.alive===false||p.recruited===true||p.surrendered===true)continue;
   if(focus){
    let position=null;try{position=r.getAbsolutePosition?.()||r.position||null;}catch(_){}
    if(position){const dx=position.x-focus.x,dz=position.z-focus.z;if(dx*dx+dz*dz<=5184){
     try{if(typeof r.setEnabled==="function"&&!r.isEnabled())r.setEnabled(true);}catch(_){}
     const repair=recoverNpcActorVisuals(p,now);if(repair.visible===0)zeroVisible++;if(repair.repaired>0){recoveredActors++;recoveredMeshes+=repair.repaired;}
    }}
   }
   ensureNpcOverlayAnchor(p);count++;
  }
  npcOverlayAnchorStats.lastSweepCount=count;npcOverlayAnchorStats.lastVisualRecoveryActors=recoveredActors;npcOverlayAnchorStats.lastVisualRecoveryMeshes=recoveredMeshes;npcOverlayAnchorStats.lastZeroVisibleActors=zeroVisible;
 }
 window.__ELSN_ENSURE_NPC_OVERLAY_ANCHOR__=p=>ensureNpcOverlayAnchor(p);
 window.__ELSN_NPC_OVERLAY_ANCHOR_DIAGNOSTICS__=()=>({...npcOverlayAnchorStats,registeredActors:npcOverlayAnchorActors.size});
"""
    if scene_profile_code.count(npc_overlay_anchor_marker) != 1: raise SystemExit("NPC anchor insertion point not unique")
    scene_profile_code = scene_profile_code.replace(npc_overlay_anchor_marker, "\n" + npc_overlay_anchor_code + "\n" + npc_overlay_anchor_marker, 1)

    if html.count(scene_marker) != 1:
        raise SystemExit("No se encontró exactamente una construcción de escena Babylon.")
    html = html.replace(scene_marker, scene_marker + "\n" + scene_profile_code, 1)

    # The performance audit must be explicitly selected before it starts issuing
    # GPU timer queries or writing per-frame samples. Normal gameplay stays lean.
    perf_gpu_query_marker = " function beginPerfGpuQuery(){\n  if(perfGpuMode==='unavailable')initPerfGpuTimer();"
    perf_gpu_query_replacement = " function beginPerfGpuQuery(){\n  if(perfAuditScenario==='sin seleccionar')return null;\n  if(perfGpuMode==='unavailable')initPerfGpuTimer();"
    if html.count(perf_gpu_query_marker) != 1:
        raise SystemExit("No se encontró exactamente una función de consulta GPU de la auditoría.")
    html = html.replace(perf_gpu_query_marker, perf_gpu_query_replacement, 1)
    perf_audit_record_marker = " function recordPerformanceAuditFrame(frameMs){\n  pollPerfGpuQueries();"
    perf_audit_record_replacement = " function recordPerformanceAuditFrame(frameMs){\n  if(perfAuditScenario==='sin seleccionar')return;\n  pollPerfGpuQueries();"
    if html.count(perf_audit_record_marker) != 1:
        raise SystemExit("No se encontró exactamente una función de captura de fotogramas de auditoría.")
    html = html.replace(perf_audit_record_marker, perf_audit_record_replacement, 1)

    # Keep the regular render loop free of audit function calls until a scenario
    # is explicitly selected in the diagnostic drawer.
    perf_render_loop_marker = "const perfGpuQuery=beginPerfGpuQuery();const renderStarted=performance.now();scene.render();lastRenderCpuMs=performance.now()-renderStarted;endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);"
    perf_render_loop_replacement = "const performanceAuditActive=perfAuditScenario!=='sin seleccionar',perfGpuQuery=performanceAuditActive?beginPerfGpuQuery():null,renderStarted=performance.now();scene.render();lastRenderCpuMs=performance.now()-renderStarted;if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}"
    if html.count(perf_render_loop_marker) != 1:
        raise SystemExit("No se encontró exactamente una llamada al perfilador GPU dentro del bucle de renderizado.")
    html = html.replace(perf_render_loop_marker, perf_render_loop_replacement, 1)

    runtime_diagnostics_marker = "webglVersion:graphicsVersion,constrainedMobileProfile:isConstrainedMobile,"
    runtime_diagnostics_replacement = "webglVersion:graphicsVersion,babylonEngineVersion:String(B.Engine.Version||'unknown'),forestInstancing:typeof window.__ELSN_FOREST_INSTANCING_STATS__==='function'?window.__ELSN_FOREST_INSTANCING_STATS__():null,rockInstancing:typeof window.__ELSN_ROCK_INSTANCING__==='function'?window.__ELSN_ROCK_INSTANCING__():null,engineBackend:graphicsContext&&(typeof WebGL2RenderingContext!=='undefined'&&graphicsContext instanceof WebGL2RenderingContext)?'WebGL2':'WebGL',webGpuApiAvailable:typeof navigator.gpu!=='undefined',profileDiagnosticsEnabled,meshSelectionOctreeEnabled:spatialSelectionStats.enabled,meshSelectionDynamicOctreeExcludedMeshCount:spatialSelectionStats.dynamicOctreeExcludedMeshCount||0,meshSelectionDynamicOctreeExclusionComplete:spatialSelectionStats.dynamicOctreeExclusionComplete===true,meshSelectionDynamicOctreeBlockedOverrideErrors:spatialSelectionStats.dynamicOctreeBlockedOverrideErrors||0,meshSelectionDynamicOctreeRemovalErrors:spatialSelectionStats.dynamicOctreeRemovalErrors||0,meshSelectionBabylonOctreeBuildMs:spatialSelectionStats.babylonOctreeBuildMs,meshSelectionDynamicClassificationMs:spatialSelectionStats.dynamicClassificationMs,meshSelectionSceneMeshCount:spatialSelectionStats.sceneMeshCount,meshSelectionDynamicMeshCount:spatialSelectionStats.dynamicMeshCount,meshSelectionStaticIndexedMeshCount:spatialSelectionStats.staticIndexedMeshCount,meshSelectionStaticWorldMatricesFrozen:spatialSelectionStats.staticWorldMatricesFrozen,meshSelectionStaticWorldMatrixFreezeMs:spatialSelectionStats.staticWorldMatrixFreezeMs,meshSelectionStaticWorldMatrixFreezeErrors:spatialSelectionStats.staticWorldMatrixFreezeErrors,meshSelectionStaticWorldMatrixFreezeSkipped:spatialSelectionStats.staticWorldMatrixFreezeSkipped,meshSelectionDynamicContentRatio:spatialSelectionStats.dynamicContentRatio,meshSelectionInitialDynamicCount:spatialSelectionStats.babylonInitialDynamicCount,meshSelectionDynamicReasons:spatialSelectionStats.dynamicReasons,meshSelectionDynamicSamplesByReason:spatialSelectionStats.dynamicSampleNamesByReason,meshSelectionDynamicFrustumEnabled:spatialSelectionStats.dynamicFilterEnabled,meshSelectionDynamicFilterPasses:spatialSelectionStats.dynamicFilterPasses,meshSelectionDynamicFilterCandidates:spatialSelectionStats.dynamicFilterLastCandidates,meshSelectionDynamicFilterSelected:spatialSelectionStats.dynamicFilterLastSelected,meshSelectionDynamicFilterCulled:spatialSelectionStats.dynamicFilterLastCulled,meshSelectionDynamicFilterCulledPeak:spatialSelectionStats.dynamicFilterCulledPeak,meshSelectionDynamicFilterTotalCandidates:spatialSelectionStats.dynamicFilterTotalCandidates,meshSelectionDynamicFilterTotalCulled:spatialSelectionStats.dynamicFilterTotalCulled,meshSelectionDynamicFilterTotalMs:spatialSelectionStats.dynamicFilterTotalMs,meshSelectionDynamicFilterAverageMs:spatialSelectionStats.dynamicFilterPasses?Number((spatialSelectionStats.dynamicFilterTotalMs/spatialSelectionStats.dynamicFilterPasses).toFixed(3)):null,meshSelectionDynamicFilterCullRatio:spatialSelectionStats.dynamicFilterTotalCandidates?Number((spatialSelectionStats.dynamicFilterTotalCulled/spatialSelectionStats.dynamicFilterTotalCandidates).toFixed(4)):null,meshSelectionDynamicFilterLastMs:spatialSelectionStats.dynamicFilterLastMs,meshSelectionDynamicFilterMaxMs:spatialSelectionStats.dynamicFilterMaxMs,meshSelectionDynamicFilterErrors:spatialSelectionStats.dynamicFilterErrors,meshSelectionActorBoundsGroupCount:spatialSelectionStats.actorBoundsGroupCount,meshSelectionActorBoundsGroupedMeshCount:spatialSelectionStats.actorBoundsGroupedMeshCount,meshSelectionVegetationBoundsGroupCount:spatialSelectionStats.vegetationBoundsGroupCount,meshSelectionVegetationBoundsGroupedMeshCount:spatialSelectionStats.vegetationBoundsGroupedMeshCount,meshSelectionVegetationBoundsGroupsChecked:spatialSelectionStats.vegetationBoundsGroupsChecked,meshSelectionVegetationBoundsGroupsCulled:spatialSelectionStats.vegetationBoundsGroupsCulled,meshSelectionDynamicRootBoundsGroupCount:spatialSelectionStats.dynamicRootBoundsGroupCount,meshSelectionDynamicRootBoundsGroupedMeshCount:spatialSelectionStats.dynamicRootBoundsGroupedMeshCount,meshSelectionActorBoundsGroupBuildMs:spatialSelectionStats.actorBoundsGroupBuildMs,meshSelectionActorBoundsGroupBuildErrors:spatialSelectionStats.actorBoundsGroupBuildErrors,meshSelectionActorBoundsGroupsChecked:spatialSelectionStats.actorBoundsGroupsChecked,meshSelectionActorBoundsGroupsCulled:spatialSelectionStats.actorBoundsGroupsCulled,meshSelectionActorBoundsGroupCheckErrors:spatialSelectionStats.actorBoundsGroupCheckErrors,meshSelectionActorBoundsGroupingExcludedUnsafe:spatialSelectionStats.actorBoundsGroupingExcludedUnsafe||0,meshSelectionActorBoundsDirectGroupedMeshes:spatialSelectionStats.actorBoundsDirectGroupedMeshes||0,meshSelectionActorBoundsNestedGroupedMeshes:spatialSelectionStats.actorBoundsNestedGroupedMeshes||0,meshSelectionDynamicFilterMode:spatialSelectionStats.dynamicFilterMode||null,meshSelectionDynamicProviderSuppressed:!!spatialSelectionStats.dynamicProviderSuppressed,meshSelectionDynamicFilterStaticCandidates:spatialSelectionStats.dynamicFilterLastStaticCandidates||0,meshSelectionDynamicFilterStaticDynamicDuplicates:spatialSelectionStats.dynamicFilterLastStaticDynamicDuplicates||0,meshSelectionDynamicFilterGroupChecks:spatialSelectionStats.dynamicFilterLastGroupChecks||0,meshSelectionDynamicFilterUngroupedChecks:spatialSelectionStats.dynamicFilterLastUngroupedChecks||0,meshSelectionDynamicUngroupedMeshCount:spatialSelectionStats.dynamicUngroupedMeshCount||0,meshSelectionBuildMs:spatialSelectionStats.buildMs,meshSelectionStaticWorldMatricesFrozen:spatialSelectionStats.staticWorldMatricesFrozen,meshSelectionStaticWorldMatrixFreezeErrors:spatialSelectionStats.staticWorldMatrixFreezeErrors,meshSelectionStaticWorldMatrixFreezeSkipped:spatialSelectionStats.staticWorldMatrixFreezeSkipped,engineGpuFrameMs:gpuTimerQueryAutoEnabled?safePerfCounterValue(engineInstrumentation&&engineInstrumentation.gpuFrameTimeCounter,1e6):null,gpuTimerQueryStatus:!profileDiagnosticsEnabled?'disabled':(!gpuTimerQueryExtensionName?'unsupported':(engineInstrumentation&&engineInstrumentation.gpuFrameTimeCounter?'supported':'extension-present-counter-unavailable')),gpuTimerQueryExtension:gpuTimerQueryExtensionName,gpuDeviceTelemetry,gpuContextLifecycle,renderPipelineDiagnostics:(()=>{try{const pipeline=renderPipeline||null;const map=shadowGen&&typeof shadowGen.getShadowMap==='function'?shadowGen.getShadowMap():null;const size=map&&typeof map.getSize==='function'?map.getSize():null;const image=scene&&scene.imageProcessingConfiguration||null;const resolution=window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION():null;return {backend:graphicsContext&&(typeof WebGL2RenderingContext!=='undefined'&&graphicsContext instanceof WebGL2RenderingContext)?'WebGL2':'WebGL',resolution,msaaSamples:pipeline&&Number.isFinite(Number(pipeline.samples))?Number(pipeline.samples):null,fxaaEnabled:pipeline?!!pipeline.fxaaEnabled:null,bloomEnabled:pipeline?!!pipeline.bloomEnabled:null,bloomWeight:pipeline&&Number.isFinite(Number(pipeline.bloomWeight))?Number(pipeline.bloomWeight):null,bloomKernel:pipeline&&Number.isFinite(Number(pipeline.bloomKernel))?Number(pipeline.bloomKernel):null,sharpenEnabled:pipeline?!!pipeline.sharpenEnabled:null,sharpenEdgeAmount:pipeline&&pipeline.sharpen&&Number.isFinite(Number(pipeline.sharpen.edgeAmount))?Number(pipeline.sharpen.edgeAmount):null,imageProcessingEnabled:pipeline?!!pipeline.imageProcessingEnabled:null,toneMappingEnabled:image?!!image.toneMappingEnabled:null,toneMappingType:image&&Number.isFinite(Number(image.toneMappingType))?Number(image.toneMappingType):null,exposure:image&&Number.isFinite(Number(image.exposure))?Number(image.exposure):null,contrast:image&&Number.isFinite(Number(image.contrast))?Number(image.contrast):null,shadowGeneratorEnabled:!!shadowGen,shadowMapWidth:size&&Number.isFinite(Number(size.width))?Number(size.width):null,shadowMapHeight:size&&Number.isFinite(Number(size.height))?Number(size.height):null,shadowMapRefreshRate:map&&Number.isFinite(Number(map.refreshRate))?Number(map.refreshRate):null,shadowCasterCount:map&&Array.isArray(map.renderList)?map.renderList.length:null,managedShadowCasterCount:Number.isFinite(Number(managedActiveWorldShadowCount))?managedActiveWorldShadowCount:null,meshCount:scene&&Array.isArray(scene.meshes)?scene.meshes.length:null,materialCount:scene&&Array.isArray(scene.materials)?scene.materials.length:null,lightCount:scene&&Array.isArray(scene.lights)?scene.lights.length:null,textureCount:scene&&Array.isArray(scene.textures)?scene.textures.length:null,customRenderTargetCount:scene&&Array.isArray(scene.customRenderTargets)?scene.customRenderTargets.length:null};}catch(error){return {error:String(error&&error.message||error).slice(0,180)};}})(),shaderCompilationMs:safePerfCounterValue(engineInstrumentation&&engineInstrumentation.shaderCompilationTimeCounter),sceneFrameMs:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.frameTimeCounter),sceneRenderMs:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.renderTimeCounter),activeMeshesEvaluationMs:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.activeMeshesEvaluationTimeCounter),renderTargetsMs:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.renderTargetsRenderTimeCounter),cameraRenderMs:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.cameraRenderTimeCounter),sceneDrawCalls:safePerfCounterValue(sceneInstrumentation&&sceneInstrumentation.drawCallsCounter),constrainedMobileProfile:isConstrainedMobile,"
    if html.count(runtime_diagnostics_marker) != 1:
        raise SystemExit("No se encontró exactamente un bloque runtime para el diagnóstico.")
    html = html.replace(runtime_diagnostics_marker,runtime_diagnostics_replacement,1)

    # Build a spatial index only after the complete world is ready, before the campaign selector.
    spatial_startup_marker = "if(firstFrameRendered&&startupAssetsReady&&!startScreenShown){"
    if html.count(spatial_startup_marker) != 1:
        raise SystemExit("No se encontró el punto único para preparar la selección espacial antes de la campaña.")
    html = html.replace(
        spatial_startup_marker,
        spatial_startup_marker + "\n    // Spatial indexing is awaited by the asynchronous startup handoff below.",
        1,
    )

    # The resource gate can finish while Babylon's render-loop callback is throttled
    # (notably after a Service Worker offline navigation). Do not report worldReady
    # while the loading overlay is still stuck: force one real scene frame if needed,
    # then reveal the campaign selector from the startup task itself. The render-loop
    # path remains the normal path; this idempotent hand-off is only its safety net.
    startup_handoff_marker = " startupAssetsReady=true;\n window.__ELSN_PREENTRY_RENDER_WARMUP__={state:'complete-before-menu',intervalMs:startupWarmupIntervalMs,completedFrames:startupWarmupRenderCount,completedAt:new Date().toISOString()};\n window.__elSinNombreStartupSmoke.worldReady=true;"
    startup_handoff_replacement = """ window.__ELSN_STARTUP_HANDOFF__={phase:'entered',startedAt:performance.now(),updatedAt:performance.now(),error:null,worldPreparation:window.__ELSN_WORLD_PREPARATION__||null};
 if(!startScreenShown){
  try{
   window.__ELSN_STARTUP_HANDOFF__.phase='first-frame-check';
   window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
   if(!firstFrameRendered){
    if(!engine||engine.isDisposed&&engine.isDisposed())throw new Error('El motor Babylon ya no está disponible para el primer fotograma.');
    if(!scene.activeCamera)scene.activeCamera=camera;
    engine.resize();
    scene.render();
    renderedFrames++;
    firstFrameRendered=true;
    startupTimeline.firstFrameAt=performance.now();
    startupTimeline.firstFrameElapsedMs=Number((startupTimeline.firstFrameAt-startupTimelineBootAt).toFixed(1));
    console.info('EL SIN NOMBRE: primer fotograma confirmado después de la barrera integral del mundo.');
   }
   if(!window.__ELSN_STARTUP_RESOURCE_GATE__||window.__ELSN_STARTUP_RESOURCE_GATE__.ready!==true)throw new Error('La barrera integral del mundo no confirmó todos los recursos.');
   if(!window.__ELSN_WORLD_PREPARATION__||window.__ELSN_WORLD_PREPARATION__.status!=='ready')throw new Error('La preparación del mundo no terminó correctamente.');
   window.__ELSN_STARTUP_HANDOFF__.phase='reveal-selector';
   window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
   startupAssetsReady=true;
   window.__ELSN_PREENTRY_RENDER_WARMUP__={state:'complete-before-menu',intervalMs:startupWarmupIntervalMs,completedFrames:startupWarmupRenderCount,completedAt:new Date().toISOString()};
   const startupLoading=document.getElementById('loading');
   if(startupLoading)startupLoading.style.display='none';
   showStartScreen();
   window.__ELSN_STARTUP_HANDOFF__.phase='selector-shown';
   window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
   trackStartupPerfStage(100,'Mundo completo listo');
   finishStartupPerfStage();
   startScreenShown=true;
   window.__ELSN_STARTUP_HANDOFF__.phase='complete';
   window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
  }catch(startupHandoffError){
   window.__ELSN_STARTUP_HANDOFF__.phase='failed';
   window.__ELSN_STARTUP_HANDOFF__.error=String(startupHandoffError&&startupHandoffError.message||startupHandoffError).slice(0,240);
   window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
   reportFrameError('presentación del selector tras la barrera integral del mundo',startupHandoffError);
   throw new Error('RECURSO OBLIGATORIO: mundo completo antes del selector de campaña · '+String(startupHandoffError&&startupHandoffError.message||startupHandoffError));
  }
 }
 window.__ELSN_STARTUP_HANDOFF__.phase='world-ready';
 window.__ELSN_STARTUP_HANDOFF__.updatedAt=performance.now();
 window.__elSinNombreStartupSmoke.worldReady=true;
 // Background pools may still be finishing, but they never hold the world-ready handoff.
 const deferredMaintenance=window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__;
 if(deferredMaintenance){deferredMaintenance.state='world-ready';deferredMaintenance.worldReadyAt=performance.now();}"""
    if html.count(startup_handoff_marker) != 1:
        raise SystemExit("No se encontró el punto único de cierre de la barrera de recursos para asegurar la presentación del selector.")
    html = html.replace(startup_handoff_marker,startup_handoff_replacement,1)


    # Mobile runtime stability without visual downgrades.
    # Guard DynamicTexture uploads against stale/disposed scene owners.
    live_texture_guard_marker = " let engineInstrumentation=null,sceneInstrumentation=null;"
    live_texture_guard = r""" const dynamicTexturePrototype=B.DynamicTexture&&B.DynamicTexture.prototype;
 if(dynamicTexturePrototype&&typeof dynamicTexturePrototype._getEngine==='function'&&!dynamicTexturePrototype._getEngine.__elsnSafeOwnerEngine){
  const originalDynamicTextureGetEngine=dynamicTexturePrototype._getEngine;
  const safeDynamicTextureGetEngine=function(...args){
   let resolved=null;
   try{resolved=originalDynamicTextureGetEngine.apply(this,args);}catch(_){}
   if(resolved)return resolved;
   try{
    const disposed=typeof this.isDisposed==='function'?this.isDisposed():this.isDisposed===true;
    if(disposed)return null;
    const ownerScene=typeof this.getScene==='function'?this.getScene():null;
    if(ownerScene!==scene||typeof ownerScene.getEngine!=='function')return null;
    const ownerEngine=ownerScene.getEngine();
    const engineDisposed=typeof ownerEngine.isDisposed==='function'?ownerEngine.isDisposed():ownerEngine.isDisposed===true;
    if(ownerEngine!==engine||engineDisposed)return null;
    window.__ELSN_DYNAMIC_TEXTURE_ENGINE_RECOVERIES=(window.__ELSN_DYNAMIC_TEXTURE_ENGINE_RECOVERIES||0)+1;
    return ownerEngine;
   }catch(_){return null;}
  };
  Object.defineProperty(safeDynamicTextureGetEngine,'__elsnSafeOwnerEngine',{value:true});
  dynamicTexturePrototype._getEngine=safeDynamicTextureGetEngine;
 }
 const isLiveDynamicTexture=texture=>{
  try{
   if(!texture||typeof texture.update!=='function')return false;
   const disposed=typeof texture.isDisposed==='function'?texture.isDisposed():texture.isDisposed===true;
   if(disposed)return false;
   const ownerScene=typeof texture.getScene==='function'?texture.getScene():null;
   if(!ownerScene||ownerScene!==scene||typeof ownerScene.getEngine!=='function')return false;
   const ownerEngine=ownerScene.getEngine();
   const textureEngine=typeof texture._getEngine==='function'?texture._getEngine():null;
   const engineDisposed=typeof ownerEngine.isDisposed==='function'?ownerEngine.isDisposed():ownerEngine.isDisposed===true;
   return ownerEngine===engine&&textureEngine===engine&&!engineDisposed;
  }catch(_){return false;}
 };
 if(dynamicTexturePrototype&&typeof dynamicTexturePrototype.update==='function'&&!dynamicTexturePrototype.update.__elsnSafeUpdate){
  const originalDynamicTextureUpdate=dynamicTexturePrototype.update;
  const safeDynamicTextureUpdate=function(...args){
   if(!isLiveDynamicTexture(this)){
    window.__ELSN_DYNAMIC_TEXTURE_UPDATE_SKIPS=(window.__ELSN_DYNAMIC_TEXTURE_UPDATE_SKIPS||0)+1;
    return false;
   }
   return originalDynamicTextureUpdate.apply(this,args);
  };
  Object.defineProperty(safeDynamicTextureUpdate,'__elsnSafeUpdate',{value:true});
  dynamicTexturePrototype.update=safeDynamicTextureUpdate;
 }
 const updateDynamicTextureSafely=(texture,...args)=>{
  if(!isLiveDynamicTexture(texture))return false;
  return texture.update(...args)!==false;
 };
"""
    if html.count(live_texture_guard_marker) != 1:
        raise SystemExit("No se encontró el punto único para proteger DynamicTexture.")
    html = html.replace(live_texture_guard_marker, live_texture_guard + "\n" + live_texture_guard_marker, 1)

    # A coastal job belongs to one island. Cancel it before disposing that island's
    # DynamicTexture; otherwise a stale final upload can call Babylon with a null engine.
    beach_chunk_marker = "beachWorkScheduled=false;const layer=beachWorkLayer;if(!layer)return;\n   const sliceStarted=performance.now()"
    beach_chunk_replacement = "beachWorkScheduled=false;const layer=beachWorkLayer;if(!layer)return;\n   if(layer.index!==activeBeachIslandIndex||!layer.mesh||(typeof layer.mesh.isDisposed==='function'&&layer.mesh.isDisposed())||!isLiveDynamicTexture(layer.coastalStateTexture)){beachWorkLayer=null;beachWorkCellCursor=0;beachWorkVertexCursor=0;beachWorkCellsProcessed=0;return;}\n   const sliceStarted=performance.now()"
    if html.count(beach_chunk_marker) != 1:
        raise SystemExit("No se encontró el inicio único del trabajo costero.")
    html = html.replace(beach_chunk_marker, beach_chunk_replacement, 1)

    # Expose cancellation through the subsystem that owns its private coastal job state.
    # The caller must never reach into GroundDynamics' IIFE-local cursors directly.
    beach_cancel_api_marker = "return {update,reset,setFootprintStrength:value=>footprintMaterial.setFloat('footprintStrength',Math.max(0,Number(value)||0)),counts:()=>({"
    beach_cancel_api_replacement = "const coastalWorkState=()=>({pending:!!beachWorkLayer,islandIndex:beachWorkLayer?.index??null,cellsProcessed:beachWorkCellsProcessed});function resetCoastalWorkForInspection(islandIndex){if(!Number.isInteger(islandIndex)||!livingBeachLayers[islandIndex])throw new RangeError('Índice de isla costera no válido para inspección: '+islandIndex);if(beachWorkLayer){beachWorkLayer=null;beachWorkCellCursor=0;beachWorkVertexCursor=0;beachWorkCellsProcessed=0;beachWorkScheduled=false;}beachClock=0;const layer=livingBeachLayers[islandIndex];layer.inspectionStatePrepared=false;layer.inspectionStateKey=null;return coastalWorkState();}function processCoastalWorkChunkForInspection(){if(beachWorkLayer)processBeachWorkChunk();return coastalWorkState();}return {update,reset,cancelBeachWorkForIsland:index=>{if(beachWorkLayer&&beachWorkLayer.index===index){beachWorkLayer=null;beachWorkCellCursor=0;beachWorkVertexCursor=0;beachWorkCellsProcessed=0;beachWorkScheduled=false;}return coastalWorkState();},coastalWorkState,resetCoastalWorkForInspection,processCoastalWorkChunkForInspection,setFootprintStrength:value=>footprintMaterial.setFloat('footprintStrength',Math.max(0,Number(value)||0)),counts:()=>({"
    beach_cancel_api_count = html.count("cancelBeachWorkForIsland:index=>")
    if beach_cancel_api_count == 0:
        if html.count(beach_cancel_api_marker) != 1:
            raise SystemExit("No se encontró la API de GroundDynamics ni su punto de inserción único.")
        html = html.replace(beach_cancel_api_marker, beach_cancel_api_replacement, 1)
    elif beach_cancel_api_count != 1:
        raise SystemExit("La API de cancelación de trabajo costero está duplicada.")
    # Current runtime disposes coastal work through its owning GroundDynamics API.
    # Older source revisions need the call inserted at the island switch instead.
    disposal_cancel_marker = "GroundDynamics.cancelBeachWorkForIsland(previousIndex);"
    if disposal_cancel_marker not in html:
        beach_switch_marker = "if(previousIndex>=0&&previousIndex!==nextIndex)disposeActiveCoastalIslandSystems(previousIndex);"
        beach_switch_replacement = """if(previousIndex>=0&&previousIndex!==nextIndex){
   GroundDynamics.cancelBeachWorkForIsland(previousIndex);
   disposeActiveCoastalIslandSystems(previousIndex);
  }"""
        if html.count(beach_switch_marker) != 1:
            raise SystemExit("No se encontró el cambio único de isla costera.")
        html = html.replace(beach_switch_marker, beach_switch_replacement, 1)

    # Use the same live-owner guard for the three runtime DynamicTexture upload paths.
    for old, new, expected in (
        ("footprintTexture.update(footprintAtlas.textureData());", "updateDynamicTextureSafely(footprintTexture,footprintAtlas.textureData());", 1),
        ("layer.coastalStateTexture.update(state.rgba);beachStateTextureUploads++;", "if(updateDynamicTextureSafely(layer.coastalStateTexture,state.rgba))beachStateTextureUploads++;", 1),
        ("skyTexture.update(false);", "updateDynamicTextureSafely(skyTexture,false);", 2),
    ):
        if html.count(old) != expected:
            raise SystemExit("Número inesperado de actualizaciones DynamicTexture: " + old)
        html = html.replace(old, new)

    # Beach diagnostics: distinguish wall-clock completion from actual sliced CPU work.
    beach_diagnostic_replacements = (
        (
            "let groundDynamicsLastUpdateMs=0,beachUpdateLastMs=0;",
            "let groundDynamicsLastUpdateMs=0,beachUpdateLastMs=0,beachUpdateCpuMs=0;",
        ),
        (
            "const beachUpdateSamples=new Float32Array(120);let beachUpdateSampleCount=0,beachUpdateSampleCursor=0;",
            "const beachUpdateSamples=new Float32Array(120),beachUpdateCpuSamples=new Float32Array(120);let beachUpdateSampleCount=0,beachUpdateSampleCursor=0;",
        ),
        (
            "let beachWorkStartedAt=0,beachWorkLastSliceMs=0,beachWorkMaxSliceMs=0,beachWorkCellsProcessed=0;",
            "let beachWorkStartedAt=0,beachWorkLastSliceMs=0,beachWorkMaxSliceMs=0,beachWorkCellsProcessed=0,beachWorkCpuTotalMs=0;",
        ),
        (
            "const sliceMs=performance.now()-sliceStarted;beachWorkLastSliceMs=Number(sliceMs.toFixed(3));beachWorkMaxSliceMs=Math.max(beachWorkMaxSliceMs,sliceMs);",
            "const sliceMs=performance.now()-sliceStarted;beachWorkCpuTotalMs+=sliceMs;beachWorkLastSliceMs=Number(sliceMs.toFixed(3));beachWorkMaxSliceMs=Math.max(beachWorkMaxSliceMs,sliceMs);",
        ),
        (
            "beachUpdateLastMs=performance.now()-beachWorkStartedAt;\n    beachUpdateSamples[beachUpdateSampleCursor]=beachUpdateLastMs;beachUpdateSampleCursor=(beachUpdateSampleCursor+1)%beachUpdateSamples.length;beachUpdateSampleCount=Math.min(beachUpdateSampleCount+1,beachUpdateSamples.length);",
            "beachUpdateLastMs=performance.now()-beachWorkStartedAt;beachUpdateCpuMs=beachWorkCpuTotalMs;\n    beachUpdateSamples[beachUpdateSampleCursor]=beachUpdateLastMs;beachUpdateCpuSamples[beachUpdateSampleCursor]=beachUpdateCpuMs;beachUpdateSampleCursor=(beachUpdateSampleCursor+1)%beachUpdateSamples.length;beachUpdateSampleCount=Math.min(beachUpdateSampleCount+1,beachUpdateSamples.length);",
        ),
        (
            "beachWorkStartedAt=performance.now();\n   if(layer.material)",
            "beachWorkStartedAt=performance.now();beachWorkCpuTotalMs=0;\n   if(layer.material)",
        ),
        (
            "beachWorkMaxSliceMs:Number(beachWorkMaxSliceMs.toFixed(3)),beachWorkCellsProcessed})};",
            "beachWorkMaxSliceMs:Number(beachWorkMaxSliceMs.toFixed(3)),beachWorkCellsProcessed,beachWorkProgress:{active:!!beachWorkLayer,islandIndex:beachWorkLayer?beachWorkLayer.index:null,cellCursor:beachWorkCellCursor,cellTotal:beachWorkLayer?beachWorkLayer.coastalState.size:0,vertexCursor:beachWorkVertexCursor,vertexTotal:beachWorkLayer?beachWorkLayer.baseY.length:0,elapsedMs:beachWorkLayer?Number((performance.now()-beachWorkStartedAt).toFixed(2)):0,sliceCpuMs:Number(beachWorkCpuTotalMs.toFixed(2)),totalSliceCpuMs:Number(beachWorkCpuTotalMs.toFixed(2)),lastSliceCpuMs:Number(beachWorkLastSliceMs.toFixed(3)),maxSliceCpuMs:Number(beachWorkMaxSliceMs.toFixed(3)),progressPct:beachWorkLayer?Number(((beachWorkCellCursor/Math.max(1,beachWorkLayer.coastalState.size)*.5+beachWorkVertexCursor/Math.max(1,beachWorkLayer.baseY.length)*.5)*100).toFixed(1)):100}})};",
        ),
        (
            "const beachCpuSamples=Array.from(beachUpdateSamples.subarray(0,beachUpdateSampleCount)).sort((a,b)=>a-b);\n  const beachCpuP95=beachCpuSamples.length?Number(beachCpuSamples[Math.min(beachCpuSamples.length-1,Math.floor((beachCpuSamples.length-1)*.95))].toFixed(3)):null;",
            "const beachElapsedSamples=Array.from(beachUpdateSamples.subarray(0,beachUpdateSampleCount)).sort((a,b)=>a-b);\n  const beachElapsedP95=beachElapsedSamples.length?Number(beachElapsedSamples[Math.min(beachElapsedSamples.length-1,Math.floor((beachElapsedSamples.length-1)*.95))].toFixed(3)):null;\n  const beachCpuSamples=Array.from(beachUpdateCpuSamples.subarray(0,beachUpdateSampleCount)).sort((a,b)=>a-b);\n  const beachCpuP95=beachCpuSamples.length?Number(beachCpuSamples[Math.min(beachCpuSamples.length-1,Math.floor((beachCpuSamples.length-1)*.95))].toFixed(3)):null;",
        ),
        (
            "beachUpdateMs:Number(beachUpdateLastMs.toFixed(2)),",
            "beachUpdateMs:Number(beachUpdateLastMs.toFixed(2)),beachUpdateElapsedMs:Number(beachUpdateLastMs.toFixed(2)),beachUpdateCpuMs:Number(beachUpdateCpuMs.toFixed(2)),",
        ),
        (
            "cpuUpdateLastMs:Number(beachUpdateLastMs.toFixed(3)),cpuUpdateP95Ms:beachCpuP95,samples:beachUpdateSampleCount,",
            "cpuUpdateLastMs:Number(beachUpdateCpuMs.toFixed(3)),elapsedUpdateLastMs:Number(beachUpdateLastMs.toFixed(3)),cpuUpdateP95Ms:beachCpuP95,elapsedUpdateP95Ms:beachElapsedP95,workProgress:GroundDynamics.counts().beachWorkProgress,renderDiagnostics:beachRenderDiagnostics,samples:beachUpdateSampleCount,",
        ),
    )
    for old, new in beach_diagnostic_replacements:
        if html.count(old) != 1:
            raise SystemExit("No se pudo instrumentar de forma única el diagnóstico de la playa: " + old[:100])
        html = html.replace(old, new, 1)

    # Inspect the actual shader/material and its four textures when a session report is requested.
    beach_render_marker = "  const activeBeachLayer=livingBeachLayers[activeBeachIslandIndex]||null;\n"
    beach_render_code = r"""  const activeBeachLayer=livingBeachLayers[activeBeachIslandIndex]||null;
  const beachTextureStatus=texture=>{
   try{
    if(!texture)return null;
    const size=typeof texture.getSize==='function'?texture.getSize():null;
    const internal=typeof texture.getInternalTexture==='function'?texture.getInternalTexture():null;
    const disposed=typeof texture.isDisposed==='function'?texture.isDisposed():texture.isDisposed===true;
    return {name:String(texture.name||''),ready:typeof texture.isReady==='function'?!!texture.isReady():null,disposed,width:size&&Number.isFinite(size.width)?size.width:null,height:size&&Number.isFinite(size.height)?size.height:null,hasInternalTexture:!!internal,internalReady:internal&&typeof internal.isReady==='boolean'?internal.isReady:null};
   }catch(error){return {error:String(error).slice(0,240)};}
  };
  const beachRenderDiagnostics=activeBeachLayer?(()=>{
   const mesh=activeBeachLayer.mesh,material=activeBeachLayer.material;
   let effect=null,materialReady=null,effectReady=null,compilationError=null;
   try{effect=material&&(typeof material.getEffect==='function'?material.getEffect():material._effect)||null;}catch(error){compilationError=String(error).slice(0,500);}
   try{if(material&&typeof material.isReady==='function')materialReady=!!material.isReady(mesh);}catch(error){compilationError=String(error).slice(0,500);}
   try{if(effect&&typeof effect.isReady==='function')effectReady=!!effect.isReady();if(effect&&typeof effect.getCompilationError==='function')compilationError=effect.getCompilationError()||compilationError;}catch(error){compilationError=String(error).slice(0,500);}
   return {
    meshEnabled:!!(mesh&&(typeof mesh.isEnabled==='function'?mesh.isEnabled():true)),
    meshVisible:!!(mesh&&mesh.isVisible),
    vertexCount:mesh&&typeof mesh.getTotalVertices==='function'?mesh.getTotalVertices():0,
    hasVertexAlpha:!!(mesh&&mesh.hasVertexAlpha),
    materialClass:material&&typeof material.getClassName==='function'?material.getClassName():null,
    materialReady,effectReady,compilationError,
    textures:{albedo:beachTextureStatus(texCoastalSand),roughness:beachTextureStatus(texCoastalSandRoughnessPbr),normal:beachTextureStatus(texCoastalSandNormalPbr),state:beachTextureStatus(activeBeachLayer.coastalStateTexture)}
   };
  })():null;
"""
    if html.count(beach_render_marker) != 1:
        raise SystemExit("No se encontró exactamente el punto de captura del material de arena.")
    html = html.replace(beach_render_marker, beach_render_code, 1)

    # Prebuild the existing hearth/chimney smoke pools during the blocking load,
    # yielding between small batches so the first gameplay frames only animate ready puffs.
    smoke_registry_marker = " const smokeEmitters=[],fireLights=[],ambientPeople=[],ambientBirds=[];"
    smoke_registry_replacement = """ const smokeEmitters=[],fireLights=[],ambientPeople=[],ambientBirds=[];
 let ambientSmokeSharedMaterials=null;
 function getAmbientSmokeMaterial(isFire){
  if(!ambientSmokeSharedMaterials){
   const fire=M.smoke.clone('AmbientFireSmokeShared');
   fire.alpha=.13;fire.disableLighting=true;
   const chimney=M.smoke.clone('AmbientChimneySmokeShared');
   chimney.alpha=.10;chimney.disableLighting=true;
   ambientSmokeSharedMaterials={fire,chimney};
  }
  return isFire?ambientSmokeSharedMaterials.fire:ambientSmokeSharedMaterials.chimney;
 }
 function createAmbientSmokePuffs(source,sourceIndex){
  if(!source||source.puffs)return 0;
  const puffCount=source.fire?3:2,puffs=[];
  const material=getAmbientSmokeMaterial(source.fire===true);
  for(let puffIndex=0;puffIndex<puffCount;puffIndex++){
   const puff=sphere('VillageSmokePuff_'+sourceIndex+'_'+puffIndex,null,[source.x,source.y,source.z],[.20,.20,.20],M.smoke,8);
   puff.material=material;puff.setEnabled(false);
   puffs.push({mesh:puff,phase:puffIndex/puffCount,mat:material});
  }
  source.puffs=puffs;return puffs.length;
 }
 async function prepareAmbientSmokePuffs(){
  const started=performance.now();let prepared=0;
  for(let index=0;index<smokeEmitters.length;index++){
   prepared+=createAmbientSmokePuffs(smokeEmitters[index],index);
   if((index+1)%2===0&&index+1<smokeEmitters.length)await yieldStartupFrame();
  }
  recordStartupTask('Piscinas de humo ambiental',started,performance.now(),'ready',{emitters:smokeEmitters.length,puffs:prepared,batchEmitters:2});
  return prepared;
 }"""
    if html.count(smoke_registry_marker) != 1:
        raise SystemExit("No se encontró el registro único de emisores de humo para preparar sus piscinas.")
    html = html.replace(smoke_registry_marker, smoke_registry_replacement, 1)

    smoke_lazy_marker = "if(!source.puffs){source.puffs=[];const puffCount=source.fire?3:2;for(let p=0;p<puffCount;p++){const puff=sphere('VillageSmokePuff_'+si+'_'+p,null,[source.x,source.y,source.z],[.20,.20,.20],M.smoke,8);const pm=M.smoke.clone('SmokeMat_'+si+'_'+p);pm.alpha=source.fire ? 0.13 : 0.10;pm.disableLighting=true;puff.material=pm;source.puffs.push({mesh:puff,phase:p/puffCount,mat:pm});}}"
    smoke_lazy_replacement = "if(!source.puffs)createAmbientSmokePuffs(source,si);"
    if html.count(smoke_lazy_marker) != 1:
        raise SystemExit("No se encontró el único bloque de creación perezosa de puffs de humo.")
    html = html.replace(smoke_lazy_marker, smoke_lazy_replacement, 1)

    legacy_fire_light_marker = "fireLights.forEach(f=>{if(f.hearth&&f.hearth.extinguished){f.light.intensity=0;return;}if(!worldEntityVisualDue(f,f.light.position.x,f.light.position.z))return;f.light.intensity=.66+Math.sin(elapsed*8+f.phase)*.16+Math.sin(elapsed*13+f.phase)*.065;});"
    legacy_fire_light_replacement = "fireLights.forEach(f=>{if(f.light&&typeof f.light.isEnabled==='function'&&!f.light.isEnabled())return;if(f.hearth&&f.hearth.extinguished){f.light.intensity=0;return;}if(!worldEntityVisualDue(f,f.light.position.x,f.light.position.z))return;f.light.intensity=.66+Math.sin(elapsed*8+f.phase)*.16+Math.sin(elapsed*13+f.phase)*.065;});"
    if html.count(legacy_fire_light_marker) != 1:
        raise SystemExit("No se encontró el único bucle de luces de hogar heredadas.")
    html = html.replace(legacy_fire_light_marker,legacy_fire_light_replacement,1)
    fire_spark_marker = "if(s.hearth&&s.hearth.extinguished){s.mesh.setEnabled(false);return;}if(!worldEntityVisualDue(s,s.offsetX,s.offsetZ))return;"
    fire_spark_replacement = "if(s.hearth&&s.hearth.extinguished){s.mesh.setEnabled(false);return;}const sparkX=s.hearth?s.hearth.x:s.offsetX,sparkZ=s.hearth?s.hearth.z:s.offsetZ,sparkDx=sparkX-worldVisualFocusX,sparkDz=sparkZ-worldVisualFocusZ;if(sparkDx*sparkDx+sparkDz*sparkDz>140*140){if(s.mesh.isEnabled())s.mesh.setEnabled(false);return;}if(!worldEntityVisualDue(s,sparkX,sparkZ))return;"
    if html.count(fire_spark_marker) != 1:
        raise SystemExit("No se encontró el único bucle de chispas de hogar.")
    html = html.replace(fire_spark_marker,fire_spark_replacement,1)
    smoke_distance_marker = "if(!source.puffs)createAmbientSmokePuffs(source,si);"
    smoke_distance_replacement = "if(!source.puffs)createAmbientSmokePuffs(source,si);const smokeDx=source.x-worldVisualFocusX,smokeDz=source.z-worldVisualFocusZ;if(smokeDx*smokeDx+smokeDz*smokeDz>180*180){source.puffs.forEach(p=>{if(p.mesh.isEnabled())p.mesh.setEnabled(false);});return;}"
    if html.count(smoke_distance_marker) != 1:
        raise SystemExit("No se encontró el único bucle de creación de humo para aplicar la distancia visual.")
    html = html.replace(smoke_distance_marker,smoke_distance_replacement,1)

    smoke_warmup_marker = " let sceneWarmupStatus='unavailable';"
    smoke_warmup_replacement = " window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__={state:'building-during-loading',smokePuffs:'building',structureAudit:'runtime-cadence',waterReflection:'render-loop'};\n const smokeWarmupStartedAt=performance.now();\n const smokeWarmupPromise=prepareAmbientSmokePuffs();\n recordStartupTask('Piscinas de humo ambiental',smokeWarmupStartedAt,performance.now(),'scheduled',{emitters:smokeEmitters.length});\n Promise.resolve(smokeWarmupPromise).then(puffs=>{window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__.smokePuffs='ready';window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__.puffs=puffs;recordStartupTask('Piscinas de humo ambiental',smokeWarmupStartedAt,performance.now(),'ready',{emitters:smokeEmitters.length,puffs});}).catch(error=>{window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__.smokePuffs='partial';window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__.error=String(error&&error.message||error).slice(0,180);recordStartupTask('Piscinas de humo ambiental',smokeWarmupStartedAt,performance.now(),'partial',{error:window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__.error});});\n const reflectionWarmupStartedAt=performance.now();\n const reflectionWarmupPromise=syncNordicWaterReflectionIsland();\n recordStartupTask('Lista inicial de reflejos nórdicos',reflectionWarmupStartedAt,performance.now(),'scheduled',{islandIndex:activeBeachIslandIndex});\n Promise.resolve(reflectionWarmupPromise).then(reflectionReady=>recordStartupTask('Lista inicial de reflejos nórdicos',reflectionWarmupStartedAt,performance.now(),reflectionReady===true?'ready':'deferred',{islandIndex:activeWaterReflectionIslandIndex,reflectedMeshes:nordicWaterMirror&&nordicWaterMirror.renderList?nordicWaterMirror.renderList.length:0})).catch(error=>recordStartupTask('Lista inicial de reflejos nórdicos',reflectionWarmupStartedAt,performance.now(),'deferred',{error:String(error&&error.message||error).slice(0,180)}));\n let sceneWarmupStatus='unavailable';"
    if html.count(smoke_warmup_marker) != 1:
        raise SystemExit("No se encontró el inicio único de la barrera de shaders para preparar primero los efectos ambientales.")
    html = html.replace(smoke_warmup_marker, smoke_warmup_replacement, 1)

    # Make the existing mineable granite deposits read as angular rock, not smooth black orbs.
    mineable_rock_marker = """function createRock(x,z){
  const gy=renderedTerrainSurfaceAt(x,z),sx=rand(1.0,1.8),sy=rand(1.0,1.6),sz=rand(1,1.7);
  let r=sphere('graniteBoulder',null,[x,gy+sy*.49,z],[sx,sy,sz],M.stone,12);
  let cap=sphere('rockFacet',null,[x-.18,gy+sy*.72,z-.10],[sx*.62,sy*.36,sz*.62],M.stoneLight,10);
  return {meshes:[r,cap],x,z,radius:Math.max(sx,sz)*.48,alive:true,hp:3,hitFlash:0,basePositions:[r.position.clone(),cap.position.clone()],baseScales:[r.scaling.clone(),cap.scaling.clone()]};
 }"""
    mineable_rock_replacement = """// Reuse shared materials and reject placements that intersect a tree trunk or another deposit.
  const mineableGraniteMaterial=M.stone;
  // One pair of immutable source geometries serves every mineable boulder.
  // Per-rock CreateIcoSphere previously allocated duplicate vertex/index buffers.
  const mineableRockGeometryTemplate=B.MeshBuilder.CreateIcoSphere('MineableRockGeometryTemplate',{radius:1,subdivisions:2,flat:true},scene);
  const mineableRockCapGeometryTemplate=B.MeshBuilder.CreateIcoSphere('MineableRockCapGeometryTemplate',{radius:1,subdivisions:1,flat:true},scene);
  mineableRockGeometryTemplate.material=mineableGraniteMaterial;mineableRockCapGeometryTemplate.material=M.stoneLight;
  // Instance visibility follows its source mesh; keep source visibility at 1 and park its geometry outside the world.
  for(const source of [mineableRockGeometryTemplate,mineableRockCapGeometryTemplate]){source.isVisible=true;source.visibility=1;source.position.y=-100000;source.computeWorldMatrix(true);source.isPickable=false;source.receiveShadows=false;source.alwaysSelectAsActiveMesh=false;}
  const mineableRockInstancingStats={instances:0,instanceMeshes:0,sourceGeometryMeshes:2,sharedGeometry:true,sourceVisibilityStrategy:'offscreen-source-geometry'};
  window.__ELSN_ROCK_INSTANCING__=()=>({...mineableRockInstancingStats});
  const mineableRockPlacementStats={placed:0,relocated:0,skipped:0};
  window.__ELSN_ROCK_PLACEMENT__=()=>{let overlaps=0,minClearance=Infinity;for(const rock of rocks){if(!rock||!rock.alive)continue;for(const tree of trees){if(!tree||!tree.alive)continue;const clearance=Math.hypot(rock.x-tree.x,rock.z-tree.z)-(Number(rock.radius)||.5)-(Number(tree.radius)||.7)-.45;minClearance=Math.min(minClearance,clearance);if(clearance<-.05)overlaps++;}}return {...mineableRockPlacementStats,overlapPairs:overlaps,minTreeClearanceMeters:Number.isFinite(minClearance)?Number(minClearance.toFixed(3)):null};};
  function createRock(x,z){
   const sx=rand(1.0,1.8),sy=rand(1.0,1.6),sz=rand(1.0,1.7),radius=Math.max(sx,sz)*.48;
   const islandIndex=landIslandIndex(x,z),island=land[islandIndex];
   const acceptable=(px,pz)=>{
    if(!island||landIslandIndex(px,pz)!==islandIndex)return false;
    if(!isSafeIslandGroundPoint(island,px,pz,1.4,.70,.52))return false;
    for(const tree of trees){if(!tree||!tree.alive)continue;const required=(Number(tree.radius)||.7)+radius+.45;if(Math.hypot(px-tree.x,pz-tree.z)<required)return false;}
    for(const other of rocks){if(!other||!other.alive)continue;const required=(Number(other.radius)||.7)+radius+.35;if(Math.hypot(px-other.x,pz-other.z)<required)return false;}
    return true;
   };
   let placement=acceptable(x,z)?{x,z}:null;
   if(!placement){
    const phase=rand(0,Math.PI*2);
    for(let ring=1;ring<=10&&!placement;ring++){
     const distance=ring*.65;
     for(let step=0;step<24;step++){
      const angle=phase+step*Math.PI*2/24+(ring%2)*.08,px=x+Math.cos(angle)*distance,pz=z+Math.sin(angle)*distance;
      if(acceptable(px,pz)){placement={x:px,z:pz};break;}
     }
    }
   }
   if(!placement){mineableRockPlacementStats.skipped++;return null;}
   if(Math.hypot(placement.x-x,placement.z-z)>.10)mineableRockPlacementStats.relocated++;
   x=placement.x;z=placement.z;mineableRockPlacementStats.placed++;
   const gy=renderedTerrainSurfaceAt(x,z);
   const serial=(mineableRockInstancingStats.instances+1);
   const r=mineableRockGeometryTemplate.createInstance('graniteBoulder_'+serial);
   r.position=v(x,gy+sy*.49,z);r.scaling=v(sx,sy,sz);r.isVisible=true;r.isPickable=true;r.receiveShadows=true;
   r.rotation.set(rand(-.10,.10),rand(0,Math.PI*2),rand(-.12,.12));
   const cap=mineableRockCapGeometryTemplate.createInstance('rockFacet_'+serial);
   cap.position=v(x-.18,gy+sy*.72,z-.10);cap.scaling=v(sx*.62,sy*.36,sz*.62);cap.isVisible=true;cap.isPickable=true;cap.receiveShadows=true;
   cap.rotation.set(rand(-.12,.12),r.rotation.y+.42,rand(-.10,.10));
   mineableRockInstancingStats.instances++;mineableRockInstancingStats.instanceMeshes+=2;
   return {meshes:[r,cap],x,z,radius,alive:true,hp:3,hitFlash:0,basePositions:[r.position.clone(),cap.position.clone()],baseScales:[r.scaling.clone(),cap.scaling.clone()]};
  }"""
    mineable_rock_pattern = r"(?m)^[ \t]*function createRock\(x,z\)\{\n.*?\n[ \t]*\}"
    html, mineable_rock_count = re.subn(mineable_rock_pattern, lambda _match: mineable_rock_replacement, html, count=1, flags=re.DOTALL)
    if mineable_rock_count != 1:
        raise SystemExit(f"No se encontró una única función createRock para transformar: {mineable_rock_count} coincidencias.")

    # Never stamp the ground footprint atlas on top of resource boulders or registered structures.
    footprint_surface_marker = """function makeFootprint(islandIndex,x,z,heading,wet,beach,running,waterCovered=false){
   if(waterCovered)return;
   syncFootprintAtlasFocus(x,z);
   const strength=wet?.90:(beach?.78:.58),currentTick=Math.floor((performance.now()*.001)/.25)%65536;
   if(footprintAtlas.stamp(x,z,heading,strength,currentTick))footprintAtlasDirty=true;
  }"""
    footprint_surface_replacement = """function makeFootprint(islandIndex,x,z,heading,wet,beach,running,waterCovered=false){
   if(waterCovered)return;
   let blocked=false;
   if(collisionGrid&&typeof collisionCellKey==='function'){
    const bucket=collisionGrid.get(collisionCellKey(Math.floor(x/COLLISION_CELL_SIZE),Math.floor(z/COLLISION_CELL_SIZE)));
    if(bucket)for(const entry of bucket){
     const ref=entry&&entry.ref;if(!ref||ref.active===false)continue;
     const dx=x-ref.x,dz=z-ref.z;
     if(entry.kind==='tree'&&ref.alive&&dx*dx+dz*dz<((ref.radius||.48)+.28)**2){blocked=true;break;}
     if(entry.kind==='rock'&&ref.alive&&dx*dx+dz*dz<((ref.radius||.75)+.34)**2){blocked=true;break;}
     if(entry.kind==='world'){
      if(ref.type==='circle'&&dx*dx+dz*dz<(ref.r+.24)*(ref.r+.24)){blocked=true;break;}
      if(ref.type!=='circle'&&Math.abs(dx)<ref.hx+.24&&Math.abs(dz)<ref.hz+.24){blocked=true;break;}
     }
    }
   }else{
    for(const rock of rocks)if(rock.alive&&Math.hypot(x-rock.x,z-rock.z)<(rock.radius||.75)+.34){blocked=true;break;}
    if(!blocked)for(const tree of trees)if(tree.alive&&Math.hypot(x-tree.x,z-tree.z)<(tree.radius||.48)+.28){blocked=true;break;}
    if(!blocked)for(const collider of worldColliders){
     if(collider.active===false)continue;
     const dx=x-collider.x,dz=z-collider.z;
     if(collider.type==='circle'?dx*dx+dz*dz<(collider.r+.24)*(collider.r+.24):Math.abs(dx)<collider.hx+.24&&Math.abs(dz)<collider.hz+.24){blocked=true;break;}
    }
   }
   if(blocked)return;
   syncFootprintAtlasFocus(x,z);
   const strength=wet?.90:(beach?.78:.58),currentTick=Math.floor((performance.now()*.001)/.25)%65536;
   if(footprintAtlas.stamp(x,z,heading,strength,currentTick))footprintAtlasDirty=true;
  }"""
    footprint_surface_pattern = r"(?m)^[ \t]*function makeFootprint\(islandIndex,x,z,heading,wet,beach,running,waterCovered=false\)\{\n.*?\n[ \t]*\}"
    html, footprint_surface_count = re.subn(footprint_surface_pattern, lambda _match: footprint_surface_replacement, html, count=1, flags=re.DOTALL)
    if footprint_surface_count != 1:
        raise SystemExit(f"No se encontró una única función makeFootprint para transformar: {footprint_surface_count} coincidencias.")

    # Incremental discovery: avoid scanning all 5,000+ TransformNodes twice every 1.5 s.
    # Existing roots are indexed once; future habitable roots are queued by Babylon's
    # onNewTransformNodeAddedObservable and consumed on the next integrity audit.
    audit_discovery_marker = "  const trackedBeforeDiscovery=new Set(habitableStructureRegistry.map(entry=>entry.root));\n  for(const node of scene.transformNodes){"
    audit_discovery_replacement = """  if(!auditHabitableStructures.discoveryQueue){
   const initialQueue=new Set(scene.transformNodes.filter(node=>roofedRootPattern.test(node.name||'')));
   auditHabitableStructures.discoveryQueue=initialQueue;
   if(scene.onNewTransformNodeAddedObservable&&typeof scene.onNewTransformNodeAddedObservable.add==='function'){
    scene.onNewTransformNodeAddedObservable.add(node=>{if(node&&roofedRootPattern.test(node.name||''))initialQueue.add(node);});
   }
  }
  const discoveryQueue=auditHabitableStructures.discoveryQueue;
  const pendingDiscovery=Array.from(discoveryQueue);discoveryQueue.clear();
  const trackedBeforeDiscovery=new Set(habitableStructureRegistry.map(entry=>entry.root));
  for(const node of pendingDiscovery){"""
    if html.count(audit_discovery_marker) != 1:
        raise SystemExit("No se encontró el escaneo único de raíces habitables.")
    html = html.replace(audit_discovery_marker, audit_discovery_replacement, 1)

    untracked_marker = "const untrackedRoots=scene.transformNodes.filter(node=>roofedRootPattern.test(node.name||'')&&!registeredRoots.has(node)).map(node=>node.name);"
    untracked_replacement = "const untrackedRoots=Array.from(discoveryQueue).filter(node=>roofedRootPattern.test(node.name||'')&&!registeredRoots.has(node)).map(node=>node.name);"
    if html.count(untracked_marker) != 1:
        raise SystemExit("No se encontró el segundo escaneo completo de raíces habitables.")
    html = html.replace(untracked_marker, untracked_replacement, 1)

    # Preserve full-rate player/rendering while capping expensive touch-device combat
    # and companion decision passes at 30 Hz; constrained mobiles retain their existing caps.
    for old, new in (
        ("const enemyAiInterval=isConstrainedMobile?.05:(1/60);", "const enemyAiInterval=isTouchDevice?(isConstrainedMobile?.05:(1/30)):(1/60);"),
        ("const companionAiInterval=isConstrainedMobile?.0667:(1/60);", "const companionAiInterval=isTouchDevice?(isConstrainedMobile?.0667:(1/30)):(1/60);"),
    ):
        if html.count(old) != 1:
            raise SystemExit("No se encontró la cadencia AI esperada: " + old)
        html = html.replace(old, new, 1)

    # Babylon's raw draw-call counter is cumulative in this runtime. Report the
    # per-rendered-frame delta rather than a growing session total.
    enemy_ai_lod_marker = "if(isConstrainedMobile&&dist>18&&e.state!=='attack'&&e.stun<=0){"
    enemy_ai_lod_replacement = "if(isTouchDevice&&dist>18&&e.state!=='attack'&&e.stun<=0){"
    if html.count(enemy_ai_lod_marker) != 1:
        raise SystemExit("No se encontró el límite de IA de enemigos a distancia.")
    html = html.replace(enemy_ai_lod_marker, enemy_ai_lod_replacement, 1)
    enemy_ai_lod_reset = "}else if(isConstrainedMobile){e.mobileAiNextAt=0;}"
    enemy_ai_lod_reset_replacement = "}else if(isTouchDevice){e.mobileAiNextAt=0;}"
    if html.count(enemy_ai_lod_reset) != 1:
        raise SystemExit("No se encontró el reinicio de cadencia de IA de enemigos.")
    html = html.replace(enemy_ai_lod_reset, enemy_ai_lod_reset_replacement, 1)
    enemy_ai_far_cadence = "const mobileAiInterval=dist>70?.90:(dist>36?.42:.18);"
    if html.count(enemy_ai_far_cadence) != 1:
        raise SystemExit("No se encontró la cadencia escalonada de IA distante.")
    html = html.replace(enemy_ai_far_cadence, "const mobileAiInterval=dist>70?1.0:(dist>36?.45:.20);", 1)

    draw_state_marker = "let perfAuditCount=0,perfAuditCursor=0,perfAuditScenario='sin seleccionar',perfAuditScenarioStartedAt=performance.now(),perfAuditFrameCounter=0;"
    draw_state_replacement = draw_state_marker + "\n let lastObservedDrawCallsTotal=null,lastObservedDrawCallsPerFrame=null;"
    if html.count(draw_state_marker) != 1:
        raise SystemExit("No se encontró el estado único del auditor de rendimiento.")
    html = html.replace(draw_state_marker, draw_state_replacement, 1)

    draw_read_marker = "const c=perfAuditCursor,draw=Number(engine&&engine._drawCalls&&engine._drawCalls.current);"
    draw_read_replacement = """const c=perfAuditCursor,currentDrawTotal=Number(engine&&engine._drawCalls&&engine._drawCalls.current);
  let draw=-1;
  if(Number.isFinite(currentDrawTotal)&&currentDrawTotal>=0){
   if(lastObservedDrawCallsTotal!==null&&currentDrawTotal>=lastObservedDrawCallsTotal)draw=currentDrawTotal-lastObservedDrawCallsTotal;
   lastObservedDrawCallsTotal=currentDrawTotal;
   if(draw>=0)lastObservedDrawCallsPerFrame=draw;
  }"""
    if html.count(draw_read_marker) != 1:
        raise SystemExit("No se encontró el contador acumulativo de draw calls.")
    html = html.replace(draw_read_marker, draw_read_replacement, 1)

    health_draw_marker = "drawCalls:Number(engine._drawCalls&&engine._drawCalls.current)||0,"
    health_draw_replacement = "drawCalls:Number.isFinite(lastObservedDrawCallsPerFrame)?lastObservedDrawCallsPerFrame:null,drawCallsCumulativeRaw:Number(engine._drawCalls&&engine._drawCalls.current)||0,drawCallsMeasurement:'per-rendered-frame delta; cumulative raw counter retained separately',"
    if html.count(health_draw_marker) != 1:
        raise SystemExit("No se encontró el contador drawCalls del informe de salud.")
    html = html.replace(health_draw_marker, health_draw_replacement, 1)

    diagnostic_ai_budget_marker = "enemyAiRateCapHz:isConstrainedMobile?20:60,companionAiRateCapHz:isConstrainedMobile?15:60,"
    diagnostic_ai_budget_replacement = "enemyAiRateCapHz:isConstrainedMobile?20:(isTouchDevice?30:60),companionAiRateCapHz:isConstrainedMobile?15:(isTouchDevice?30:60),"
    if html.count(diagnostic_ai_budget_marker) != 1:
        raise SystemExit("No se encontró el bloque único de telemetría de cadencia AI.")
    html = html.replace(diagnostic_ai_budget_marker, diagnostic_ai_budget_replacement, 1)


    quality_adaptive_marker = r""" let fpsSample=0,qualityDprCurrent=qualityDpr;
 let lastWorldUpdateMs=0,lastRenderCpuMs=0;
 const targetFrameRate=120;
 function adaptRenderQuality(dt){
  // Monitor-only: never lower resolution, DPR, shadow-map size or visual fidelity at runtime.
  fpsSample+=dt;if(fpsSample<(isConstrainedMobile?1.5:2.5))return;fpsSample=0;
  const fps=engine.getFps();
  if(fps<24)console.info('Diagnóstico de rendimiento (calidad bloqueada; sin reducción automática)',{fps:Math.round(fps),targetFrameRate,renderDpr:qualityDprCurrent,shadowMap:currentShadowSize,meshes:scene.meshes.length,vegetationMerge:staticMergeStats});
 }"""
    quality_adaptive_code = r"""let fpsSample=0,qualityDprCurrent=qualityDpr,renderedFps=0;
 let lastWorldUpdateMs=0,lastRenderCpuMs=0;
 const targetFrameRate=isPerformanceMode?30:60;
 const qualityRuntimeAdaptiveActive=!isPerformanceMode;
 const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));
 const qualityFrameWindow=new Float32Array(120),qualityCpuWindow=new Float32Array(120),qualityRenderWindow=new Float32Array(120);
 let qualityWindowCursor=0,qualityWindowCount=0,lastQualityScaleChangeAt=0,lastQualityWarningAt=0;
 const qualityAdaptiveState={enabled:qualityRuntimeAdaptiveActive,reason:'native-quality',gpuBoundInferred:false,frameP95Ms:null,cpuP95Ms:null,renderP95Ms:null,pressureRatio:0,downscaleStep:0,downscaleCooldownMs:1200,minimumRenderDpr:qualityDprAdaptiveFloor,lastChangeAt:0,scaleChanges:0,longFrameCount:0};
 const qualityPercentile=(buffer,count,ratio)=>{
  const values=[];
  for(let i=0;i<count;i++){const value=buffer[i];if(Number.isFinite(value)&&value>0)values.push(value);}
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  return Number(values[Math.min(values.length-1,Math.floor((values.length-1)*ratio))].toFixed(2));
 };
 const setAdaptiveQualityDpr=(next,reason,now)=>{
  const bounded=Math.max(qualityDprAdaptiveFloor,Math.min(qualityDpr,Number(next)||qualityDpr));
  if(Math.abs(bounded-qualityDprCurrent)<.015)return false;
  engine.setHardwareScalingLevel(1/bounded);
  qualityDprCurrent=Number(bounded.toFixed(3));
  lastQualityScaleChangeAt=now;
  qualityAdaptiveState.reason=reason;
  qualityAdaptiveState.lastChangeAt=now;
  qualityAdaptiveState.scaleChanges++;
  return true;
 };
 function adaptRenderQuality(dt,rawFrameMs){
  const frameMs=Number(rawFrameMs)||0;
  const cpuMs=Math.max(0,lastPreWorldMaintenanceMs+lastWorldUpdateMs+lastRenderCpuMs);
  if(document.visibilityState==='visible'&&frameMs>0){
   if(frameMs>160)qualityAdaptiveState.longFrameCount++;
   // Long main-thread stalls are recorded but excluded from resolution decisions:
   // changing DPR cannot repair a blocked CPU task, timer, or asset decode.
   if(frameMs<=160){
    qualityFrameWindow[qualityWindowCursor]=frameMs;
    qualityCpuWindow[qualityWindowCursor]=cpuMs;
    qualityRenderWindow[qualityWindowCursor]=Math.max(0,lastRenderCpuMs);
    qualityWindowCursor=(qualityWindowCursor+1)%qualityFrameWindow.length;
    qualityWindowCount=Math.min(qualityFrameWindow.length,qualityWindowCount+1);
   }
  }
  const startupAgeMs=gameStarted&&Number.isFinite(Number(startupTimeline.gameStartedAt))?Math.max(0,performance.now()-Number(startupTimeline.gameStartedAt)):Infinity;
  const startupAdaptiveWindow=startupAgeMs<20000;
  fpsSample+=Math.max(0,Math.min(.10,dt||0));if(fpsSample<(startupAdaptiveWindow?.35:.9))return;fpsSample=0;
  if(qualityWindowCount<(startupAdaptiveWindow?12:30))return;
  const frameP95=qualityPercentile(qualityFrameWindow,qualityWindowCount,.95);
  const cpuP95=qualityPercentile(qualityCpuWindow,qualityWindowCount,.95);
  const renderP95=qualityPercentile(qualityRenderWindow,qualityWindowCount,.95);
  qualityAdaptiveState.frameP95Ms=frameP95;
  qualityAdaptiveState.cpuP95Ms=cpuP95;
  qualityAdaptiveState.renderP95Ms=renderP95;
  const frameBudgetMs=1000/targetFrameRate;
  const pressureRatio=frameP95!==null?frameP95/frameBudgetMs:0;
  // Escalate the response for severe frame overruns, while retaining a slower
  // step near the 60 FPS budget to avoid oscillation on borderline devices.
  const downscaleStep=pressureRatio>=3?0.24:(pressureRatio>=2?0.18:0.12);
  const downscaleCooldownMs=pressureRatio>=3?(startupAdaptiveWindow?400:650):(pressureRatio>=2?(startupAdaptiveWindow?550:850):1200);
  qualityAdaptiveState.pressureRatio=Number(pressureRatio.toFixed(2));
  qualityAdaptiveState.downscaleStep=downscaleStep;
  qualityAdaptiveState.downscaleCooldownMs=downscaleCooldownMs;
  // GPU pressure is inferred conservatively from frame time vs measured JS/render cost.
  // Real GPU timer queries remain an explicit Inspector feature, not an always-on tax.
  const gpuBound=frameP95!==null&&cpuP95!==null&&frameP95>18.5&&cpuP95<Math.max(12,frameP95*.68);
  const cpuBound=frameP95!==null&&cpuP95!==null&&frameP95>18.5&&cpuP95>=Math.max(12,frameP95*.68);
  const renderBound=frameP95!==null&&renderP95!==null&&frameP95>18.5&&renderP95>Math.max(8,frameP95*.18);
  qualityAdaptiveState.gpuBoundInferred=!!gpuBound;
  const now=performance.now(),adaptiveEnabled=qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive;
  if(!adaptiveEnabled&&gpuBound)qualityAdaptiveState.reason='gpu-pressure-native-resolution-preserved';
  else if(!adaptiveEnabled&&frameP95>18.5&&cpuP95!==null&&cpuP95>=Math.max(12,frameP95*.68))qualityAdaptiveState.reason='cpu-bound-native-resolution-preserved';
  else if(!adaptiveEnabled)qualityAdaptiveState.reason='native-quality';
  if(adaptiveEnabled&&document.visibilityState==='visible'&&!isPerformanceMode){
   if(gpuBound&&qualityDprCurrent>qualityDprAdaptiveFloor+.01&&now-lastQualityScaleChangeAt>=downscaleCooldownMs){
    setAdaptiveQualityDpr(qualityDprCurrent-downscaleStep,'gpu-pressure-inferred',now);
   }else if(renderBound&&qualityDprCurrent>qualityDprAdaptiveFloor+.01&&now-lastQualityScaleChangeAt>=downscaleCooldownMs){
    // CPU-side scene submission can be the limiter even when GPU timer queries are unavailable.
    // Only adapt when measured scene.render submission is materially expensive; pure world-update
    // stalls stay at native DPR because changing resolution cannot fix JavaScript work.
    setAdaptiveQualityDpr(qualityDprCurrent-downscaleStep,'render-submission-pressure-inferred',now);
   }else if(frameP95<14.2&&qualityDprCurrent<qualityDpr-.01&&now-lastQualityScaleChangeAt>=3200){
    setAdaptiveQualityDpr(qualityDprCurrent+.06,'headroom-recovery',now);
   }else if(gpuBound&&qualityDprCurrent<=qualityDprAdaptiveFloor+.01){
    qualityAdaptiveState.reason='gpu-pressure-native-floor';
   }else if(renderBound&&qualityDprCurrent<=qualityDprAdaptiveFloor+.01){
    qualityAdaptiveState.reason='render-submission-native-floor';
   }else if(cpuBound){
    qualityAdaptiveState.reason='cpu-bound-native-resolution-preserved';
   }else if(frameP95<=18.5&&qualityDprCurrent>=qualityDpr-.01){
    qualityAdaptiveState.reason='native-quality';
   }
  }
  const fps=renderedFps||engine.getFps();
  if(fps<45&&now-lastQualityWarningAt>=5000){
   lastQualityWarningAt=now;
   console.warn('EL SIN NOMBRE: estabilidad por debajo del objetivo de 60 FPS.',{fps:Math.round(fps),targetFrameRate,renderDpr:qualityDprCurrent,minimumRenderDpr:qualityDprAdaptiveFloor,reason:qualityAdaptiveState.reason,frameP95Ms:frameP95,cpuP95Ms:cpuP95,gpuBoundInferred:!!gpuBound,renderP95Ms:renderP95,pressureRatio:qualityAdaptiveState.pressureRatio,downscaleStep,downscaleCooldownMs,geometryAndEffectsPreserved:true,shadowMap:currentShadowSize,meshes:scene.meshes.length,vegetationMerge:staticMergeStats,cpu:{preWorldMaintenanceMs:lastPreWorldMaintenanceMs,worldUpdateMs:lastWorldUpdateMs,renderSubmissionMs:lastRenderCpuMs}});
  }
 }
 window.__ELSN_ADAPTIVE_RESOLUTION__=()=>({...qualityAdaptiveState,currentRenderDpr:qualityDprCurrent,baseRenderDpr:qualityDpr,minimumRenderDpr:qualityDprAdaptiveFloor,enabled:qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive,targetFrameRate});
 if(new URLSearchParams(window.location.search).get('test')==='1'){
  window.__ELSN_ADAPTIVE_RESOLUTION_TEST__=()=>{
   if(isPerformanceMode||!qualityRuntimeAdaptiveActive)return {available:false,reason:'quality-adaptive-controller-disabled-for-profile'};
   const saved={
    dpr:qualityDprCurrent,scale:engine.getHardwareScalingLevel(),
    frameWindow:qualityFrameWindow.slice(),cpuWindow:qualityCpuWindow.slice(),renderWindow:qualityRenderWindow.slice(),
    windowCursor:qualityWindowCursor,windowCount:qualityWindowCount,fpsSample,
    lastScaleChangeAt:lastQualityScaleChangeAt,lastWarningAt:lastQualityWarningAt,
    state:{...qualityAdaptiveState},preWorld:lastPreWorldMaintenanceMs,
    world:lastWorldUpdateMs,render:lastRenderCpuMs
   };
   const readState=()=>({
    renderDpr:qualityDprCurrent,hardwareScalingLevel:engine.getHardwareScalingLevel(),
    adaptive:{...qualityAdaptiveState},renderResolution:window.__ELSN_RENDER_RESOLUTION?window.__ELSN_RENDER_RESOLUTION():null,
    shadowMapSize:currentShadowSize,grassInstances:typeof grassInstanceCount==='number'?grassInstanceCount:null,
    grassBatches:typeof grassBatchCount==='number'?grassBatchCount:null
   });
   const feedWindow=(frameMs,cpuMs,renderMs,elapsedMs)=>{
    qualityFrameWindow.fill(frameMs);qualityCpuWindow.fill(cpuMs);qualityRenderWindow.fill(renderMs);
    qualityWindowCursor=0;qualityWindowCount=qualityFrameWindow.length;fpsSample=0;
    lastPreWorldMaintenanceMs=1;lastRenderCpuMs=renderMs;lastWorldUpdateMs=Math.max(0,cpuMs-renderMs-1);
    lastQualityScaleChangeAt=performance.now()-elapsedMs;
    for(let i=0;i<15;i++)adaptRenderQuality(.1,frameMs);
   };
   let cpuBound=null,severeRenderPressure=null,renderPressure=null,gpuPressure=null,headroomRecovery=null,passed=false,error=null,hasAdaptiveHeadroom=false,severeRenderPressureHandled=false,renderPressureHandled=false,gpuPressureHandled=false,recoveryHandled=false;
   try{
    engine.setHardwareScalingLevel(1/qualityDpr);qualityDprCurrent=qualityDpr;
    feedWindow(24,22,2,5000);cpuBound=readState();
    feedWindow(55,45,20,5000);severeRenderPressure=readState();
    feedWindow(24,22,15,5000);renderPressure=readState();
    feedWindow(24,5,15,5000);gpuPressure=readState();
    feedWindow(12,4,4,5000);headroomRecovery=readState();
    // At native 1x CI DPR the physical-pixel floor equals the starting scale, so
    // downscaling would render below the available panel budget. Verify that GPU
    // pressure is detected and the floor is respected; on higher-DPR devices the
    // same test must prove a real reduction and subsequent gradual recovery.
    hasAdaptiveHeadroom=qualityDpr>qualityDprAdaptiveFloor+.01;
    severeRenderPressureHandled=hasAdaptiveHeadroom
      ?severeRenderPressure.renderDpr<cpuBound.renderDpr&&severeRenderPressure.adaptive.reason==='render-submission-pressure-inferred'&&severeRenderPressure.adaptive.downscaleStep===.24&&severeRenderPressure.adaptive.downscaleCooldownMs===650&&severeRenderPressure.renderDpr>=qualityDprAdaptiveFloor
      :severeRenderPressure.renderDpr===cpuBound.renderDpr&&severeRenderPressure.adaptive.reason==='render-submission-native-floor'&&severeRenderPressure.adaptive.downscaleStep===.24;
    renderPressureHandled=hasAdaptiveHeadroom
      ?renderPressure.renderDpr<severeRenderPressure.renderDpr&&renderPressure.adaptive.reason==='render-submission-pressure-inferred'&&renderPressure.adaptive.downscaleStep===.12&&renderPressure.renderDpr>=qualityDprAdaptiveFloor
      :renderPressure.renderDpr===severeRenderPressure.renderDpr&&renderPressure.adaptive.reason==='render-submission-native-floor';
    gpuPressureHandled=hasAdaptiveHeadroom
      ?gpuPressure.renderDpr<renderPressure.renderDpr&&gpuPressure.adaptive.reason==='gpu-pressure-inferred'&&gpuPressure.renderDpr>=qualityDprAdaptiveFloor
      :gpuPressure.renderDpr===renderPressure.renderDpr&&gpuPressure.adaptive.reason==='gpu-pressure-native-floor';
    recoveryHandled=hasAdaptiveHeadroom
      ?headroomRecovery.renderDpr>gpuPressure.renderDpr&&headroomRecovery.adaptive.reason==='headroom-recovery'&&headroomRecovery.renderDpr<=qualityDpr
      :headroomRecovery.renderDpr===gpuPressure.renderDpr&&headroomRecovery.adaptive.reason==='native-quality';
    passed=cpuBound.renderDpr===qualityDpr&&
      cpuBound.adaptive.reason==='cpu-bound-native-resolution-preserved'&&
      severeRenderPressureHandled&&renderPressureHandled&&gpuPressureHandled&&recoveryHandled&&
      cpuBound.shadowMapSize===severeRenderPressure.shadowMapSize&&severeRenderPressure.shadowMapSize===renderPressure.shadowMapSize&&renderPressure.shadowMapSize===gpuPressure.shadowMapSize&&gpuPressure.shadowMapSize===headroomRecovery.shadowMapSize&&
      cpuBound.grassInstances===severeRenderPressure.grassInstances&&severeRenderPressure.grassInstances===renderPressure.grassInstances&&renderPressure.grassInstances===gpuPressure.grassInstances&&gpuPressure.grassInstances===headroomRecovery.grassInstances&&
      cpuBound.grassBatches===severeRenderPressure.grassBatches&&severeRenderPressure.grassBatches===renderPressure.grassBatches&&renderPressure.grassBatches===gpuPressure.grassBatches&&gpuPressure.grassBatches===headroomRecovery.grassBatches;
   }catch(testError){error=String(testError&&testError.stack||testError);}
   finally{
    engine.setHardwareScalingLevel(saved.scale);qualityDprCurrent=saved.dpr;
    qualityFrameWindow.set(saved.frameWindow);qualityCpuWindow.set(saved.cpuWindow);qualityRenderWindow.set(saved.renderWindow);
    qualityWindowCursor=saved.windowCursor;qualityWindowCount=saved.windowCount;fpsSample=saved.fpsSample;
    lastQualityScaleChangeAt=saved.lastScaleChangeAt;lastQualityWarningAt=saved.lastWarningAt;
    Object.assign(qualityAdaptiveState,saved.state);
    lastPreWorldMaintenanceMs=saved.preWorld;lastWorldUpdateMs=saved.world;lastRenderCpuMs=saved.render;
   }
   return {available:true,passed:passed&&!error,restored:true,baseRenderDpr:qualityDpr,minimumRenderDpr:qualityDprAdaptiveFloor,
    headroomAvailable:hasAdaptiveHeadroom,severeRenderPressureHandled,renderPressureHandled,gpuPressureHandled,recoveryHandled,cpuBound,severeRenderPressure,renderPressure,gpuPressure,headroomRecovery,finalRenderDpr:qualityDprCurrent,error};
  };
 }"""
    if html.count(quality_adaptive_marker) != 1:
        raise SystemExit("No se encontró exactamente la función original de supervisión de resolución.")
    html = html.replace(quality_adaptive_marker, quality_adaptive_code, 1)

    # Preserve Babylon's native render-loop cadence: do not cap or pace frames below
    # the display's actual refresh rate. Only measure rendered frames for diagnostics.
    frame_maintenance_timing_code = r"""let lastPreWorldMaintenanceMs=0;
const frameMaintenanceTimingStats=Object.create(null);
function recordFrameMaintenanceTiming(kind,startedAt){
 const duration=Math.max(0,performance.now()-startedAt);
 let row=frameMaintenanceTimingStats[kind];
 if(!row)row=frameMaintenanceTimingStats[kind]={samples:0,lastMs:0,totalMs:0,maxMs:0,samplesMs:new Float32Array(120),cursor:0,count:0};
 row.samples++;row.lastMs=duration;row.totalMs+=duration;row.maxMs=Math.max(row.maxMs,duration);
 row.samplesMs[row.cursor]=duration;row.cursor=(row.cursor+1)%row.samplesMs.length;row.count=Math.min(row.samplesMs.length,row.count+1);
}
function getFrameMaintenanceTimingSnapshot(){
 const snapshot={};
 for(const [kind,row] of Object.entries(frameMaintenanceTimingStats)){
  const values=Array.from(row.samplesMs).slice(0,row.count).sort((a,b)=>a-b);
  const at=p=>values.length?Number(values[Math.min(values.length-1,Math.floor((values.length-1)*p))].toFixed(3)):null;
  snapshot[kind]={samples:row.samples,lastMs:Number(row.lastMs.toFixed(3)),meanMs:Number((row.totalMs/Math.max(1,row.samples)).toFixed(3)),p50Ms:at(.50),p95Ms:at(.95),p99Ms:at(.99),maxMs:Number(row.maxMs.toFixed(3))};
 }
 return snapshot;
}
"""
    frame_loop_marker = "engine.runRenderLoop(()=>{\n  const now=performance.now(),rawFrameMs=Math.max(0,now-last),dt=Math.max(0,Math.min(.10,rawFrameMs/1000));last=now;"
    frame_loop_replacement = frame_loop_marker
    frame_loop_replacement = frame_maintenance_timing_code + "\n" + frame_loop_replacement + "\n  const preWorldMaintenanceStarted=performance.now();let maintenanceStarted=preWorldMaintenanceStarted;\n  /* Gull transforms are applied in onBeforeRender after Babylon animation evaluation. */\n  maintenanceStarted=performance.now();maintainActiveEnemyVisuals(now);recordFrameMaintenanceTiming('enemyVisualRecovery',maintenanceStarted);\n  maintenanceStarted=performance.now();maintainNpcOverlayAnchors(now);recordFrameMaintenanceTiming('npcOverlayMaintenance',maintenanceStarted);\n  lastPreWorldMaintenanceMs=performance.now()-preWorldMaintenanceStarted;recordFrameMaintenanceTiming('total',preWorldMaintenanceStarted);"
    if html.count(frame_loop_marker) != 1:
        raise SystemExit("No se encontró el bucle nativo de Babylon para preservar la frecuencia de refresco del dispositivo.")
    html = html.replace(frame_loop_marker, frame_loop_replacement, 1)

    frame_clock_marker = "let last=performance.now(),mapClock=0,progressClock=0,fpsHudTime=0,fpsHudFrames=0;"
    frame_clock_replacement = frame_clock_marker
    if html.count(frame_clock_marker) != 1:
        raise SystemExit("No se encontró el reloj único del bucle nativo para medir los fotogramas renderizados.")
    html = html.replace(frame_clock_marker, frame_clock_replacement, 1)

    fps_sample_marker = "fpsHudTime+=dt;"
    fps_sample_replacement = "fpsHudTime+=rawFrameMs/1000;fpsHudFrames++;"
    if html.count(fps_sample_marker) != 1:
        raise SystemExit("No se encontró el contador único del HUD de FPS.")
    html = html.replace(fps_sample_marker, fps_sample_replacement, 1)

    fps_hud_marker = "const measured=engine.getFps(),meter=document.getElementById('fpsMeter');"
    fps_hud_replacement = "const measured=fpsHudTime>0?fpsHudFrames/fpsHudTime:0;renderedFps=measured;fpsHudFrames=0;const meter=document.getElementById('fpsMeter');"
    if html.count(fps_hud_marker) != 1:
        raise SystemExit("No se encontró el cálculo único del FPS real del HUD.")
    html = html.replace(fps_hud_marker, fps_hud_replacement, 1)

    fps_colour_marker = "meter.style.color=measured>=116?'#94d8a0':measured>=90?'#e6c27f':'#ff9a83';"
    fps_colour_replacement = "meter.style.color=measured>=58?'#94d8a0':measured>=45?'#e6c27f':'#ff9a83';"
    if html.count(fps_colour_marker) != 1:
        raise SystemExit("No se encontró el esquema único de color del HUD para pantallas de alta frecuencia.")
    html = html.replace(fps_colour_marker, fps_colour_replacement, 1)

    fps_title_marker = "meter.title='Objetivo: 120 FPS. Tiempo de fotograma P95: '+p95.toFixed(1)+' ms (120 FPS requiere ≤8,3 ms). DPR de renderizado: '+qualityDprCurrent.toFixed(2)+'.';"
    fps_title_replacement = "meter.title='Objetivo de Calidad: 60 FPS estables. Presupuesto P95: 16,7 ms; el percentil 99 debe mantenerse por debajo de 25 ms. DPR actual: '+qualityDprCurrent.toFixed(2)+'.';"
    if html.count(fps_title_marker) != 1:
        raise SystemExit("No se encontró el texto único del objetivo de FPS del HUD.")
    html = html.replace(fps_title_marker, fps_title_replacement, 1)

    visibility_clock_marker = "document.addEventListener('visibilitychange',()=>{last=performance.now();"
    visibility_clock_replacement = visibility_clock_marker
    if html.count(visibility_clock_marker) != 1:
        raise SystemExit("No se encontró el reinicio único del reloj al cambiar la visibilidad.")
    html = html.replace(visibility_clock_marker, visibility_clock_replacement, 1)

    webgl_clock_marker = "engine.resize();scene.activeCamera=camera;last=performance.now();"
    webgl_clock_replacement = webgl_clock_marker
    if html.count(webgl_clock_marker) != 1:
        raise SystemExit("No se encontró el reinicio único del reloj tras restaurar WebGL.")
    html = html.replace(webgl_clock_marker, webgl_clock_replacement, 1)

    health_fps_marker = "fps:Math.round(engine.getFps()),"
    health_fps_replacement = "fps:Math.round(renderedFps||engine.getFps()),"
    if html.count(health_fps_marker) != 1:
        raise SystemExit("No se encontró la lectura única del FPS del informe de salud.")
    html = html.replace(health_fps_marker, health_fps_replacement, 1)

    # Existing instanced water droplets: improve readability without increasing particle count or draw calls.
    splash_visual_replacements = (
        ("particle.size=wet?rand(.068,.104)", "particle.size=wet?rand(.12,.18)"),
        ("particle.life=particle.maxLife=wet?rand(.55,.82)", "particle.life=particle.maxLife=wet?rand(.72,1.02)"),
    )
    for old_code, new_code in splash_visual_replacements:
        if html.count(old_code) != 1:
            raise SystemExit(f"No se encontró exactamente el parámetro original de salpicaduras: {old_code}")
        html = html.replace(old_code, new_code, 1)

    high_res_texture_replacements = (
        ("function makePatternTexture(name,base,accents,style='grain',size=512,generateMipMaps=false){",
         "function makePatternTexture(name,base,accents,style='grain',size=highHeadroomQualityMobile?1024:512,generateMipMaps=false){",
         "default material textures"),
        ("const size=isPerformanceMode?(isConstrainedMobile?512:768):1024;",
         "const size=isPerformanceMode?(isConstrainedMobile?512:768):(highHeadroomQualityMobile?2048:1024);",
         "coastal sand"),
        ("'water',isConstrainedMobile?512:768)",
         "'water',isPerformanceMode?(isConstrainedMobile?512:768):(highHeadroomQualityMobile?1024:768))",
         "water texture"),
        ("const size=256,tex=new B.DynamicTexture(name,{width:size,height:size},scene,false),ctx=tex.getContext(),img=ctx.createImageData(size,size);",
         "const size=highHeadroomQualityMobile?512:256,tex=new B.DynamicTexture(name,{width:size,height:size},scene,false),ctx=tex.getContext(),img=ctx.createImageData(size,size);",
         "detail normal maps"),
    )
    for old_code,new_code,label in high_res_texture_replacements:
        if html.count(old_code) != 1:
            raise SystemExit(f"No se encontró exactamente una fórmula original para {label}.")
        html = html.replace(old_code,new_code,1)
    print("OK: materiales 1K, arena 2K y normales 512 px para teléfonos con margen gráfico.")

    coastal_profile_replacements = (
        (
            "const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);",
            "const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc,window.__ELSN_ATMOSPHERE?.moonDisc,window.__ELSN_ATMOSPHERE?.moonHalo].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);",
            "moon disc and halo in the reserved essential reflection set",
        ),
        (
            "  const cloudWindRate=.00042+.00014*Math.sin(elapsed*.0031);skyTexture.uOffset=(elapsed*cloudWindRate)%1;\n  // El cielo se desplaza con viento variable; la capa vertical acompaña el flujo atmosférico.\n  skyTexture.vOffset=Math.sin(elapsed*.00009)*.012;\n  const sunArc=elapsed*.00022;sunHalo.position.x=290+Math.sin(sunArc)*48;sunDisc.position.x=sunHalo.position.x;sunHalo.position.y=235+Math.sin(sunArc*.7)*22;sunDisc.position.y=sunHalo.position.y;\n  sun.direction.x=-.42+Math.sin(sunArc)*.055;sun.direction.z=.22+Math.cos(sunArc)*.045;hemi.intensity=.84+.035*Math.sin(elapsed*.002);sun.intensity=1.38+.08*Math.sin(elapsed*.0017);\n  animateWater(dt);",
            "  if(atmosphereSystem)atmosphereSystem.update(dt);\n  else{\n   const cloudWindRate=.00042+.00014*Math.sin(elapsed*.0031);skyTexture.uOffset=(elapsed*cloudWindRate)%1;\n   skyTexture.vOffset=Math.sin(elapsed*.00009)*.012;\n   const sunArc=elapsed*.00022;sunHalo.position.x=290+Math.sin(sunArc)*48;sunDisc.position.x=sunHalo.position.x;sunHalo.position.y=235+Math.sin(sunArc*.7)*22;sunDisc.position.y=sunHalo.position.y;\n   sun.direction.x=-.42+Math.sin(sunArc)*.055;sun.direction.z=.22+Math.cos(sunArc)*.045;hemi.intensity=.84+.035*Math.sin(elapsed*.002);sun.intensity=1.38+.08*Math.sin(elapsed*.0017);\n  }\n  animateWater(dt);",
            "unified atmospheric clock replacing the legacy pseudo-sun arc",
        ),

        (
            "const segments=isPerformanceMode?192:512,rows=isPerformanceMode?10:20,cols=segments+1;",
            "const segments=isPerformanceMode?192:512,rows=isPerformanceMode?10:(isTouchDevice?32:48),cols=segments+1;",
            "densidad radial de NordicSubmergedSand",
        ),
        (
            "const segments=coastColumns,rows=isPerformanceMode?13:(isTouchDevice?15:17),cols=segments+1;",
            "const segments=coastColumns,rows=isPerformanceMode?13:(isTouchDevice?32:48),cols=segments+1;",
            "densidad radial de LivingCoastalSand para coincidir con la triangulación del fondo submarino",
        ),
        (
            "const shoreHeight=terrainHeightOnIsland(island,x,z);\n    const y=window.NorseCoastalInteraction.seabedHeight(radius,island.r,shoreHeight);",
            "const shoreHeight=terrainHeightOnIsland(island,x,z);\n    const y=shoreHeight;",
            "perfil submarino único de NordicSubmergedSand",
        ),
        (
            "const seabedY=window.NorseCoastalInteraction.seabedHeight(d,is.r,analyticalHeight);",
            "const seabedY=analyticalHeight-.003;",
            "falda sumergida de IslandHeightfield",
        ),
        (
            "if(kind==='submerged'){\n     const distance=Math.hypot(x-island.x,z-island.z);\n     expected=window.NorseCoastalInteraction.seabedHeight(distance,island.r,terrainHeightOnIsland(island,x,z))-.003;\n    }else expected=livingBeachSurfaceAt(island,index,x,z);",
            "if(kind==='submerged')expected=terrainHeightOnIsland(island,x,z)-.003;\n    else expected=livingBeachSurfaceAt(island,index,x,z);",
            "perfil analítico de la auditoría submarina",
        ),
        (
            "probe.position=v(land[0].x+land[0].r*1.40,.42,land[0].z);",
            "probe.position=v(land[0].x,.42,land[0].z+land[0].r*1.40);",
            "sonda flotante dentro del alcance de cámara",
        ),



        (
            "if(shadowMap)shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:2);",
            "if(shadowMap)shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?3:4));",
            "cache high-quality shadows for three/four frames on mobile",
        ),
        (
            "renderPipeline.fxaaEnabled=true;renderPipeline.bloomEnabled=false;renderPipeline.grainEnabled=false;renderPipeline.chromaticAberrationEnabled=false;",
            "renderPipeline.fxaaEnabled=!highHeadroomQualityMobile;renderPipeline.bloomEnabled=false;renderPipeline.grainEnabled=false;renderPipeline.chromaticAberrationEnabled=false;",
            "avoid stacking FXAA on native 2x MSAA in the flagship quality profile",
        ),
        (
            "renderPipeline.samples=Math.max(1,Math.min(isTouchDevice?1:4,maxSamples));",
            "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples));",
            "enable 2x MSAA on high-headroom touch devices",
        ),



        (
            "const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024;",
            "const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024;",
            "restore the original 640-pixel mobile water reflection target",
        ),
        (
            "nordicWaterMirror.refreshRate=isTouchDevice?12:8;",
            "nordicWaterMirror.refreshRate=isTouchDevice?12:8;",
            "restore the original 12-frame mobile water reflection cadence",
        ),
        (
            "if(shadowMap)shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?3:4));",
            "if(shadowMap)shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?10:4));",
            "restore the original high-quality mobile shadow refresh cadence",
        ),
        (
            "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples));",
            "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples));if(highHeadroomQualityMobile&&renderPipeline.sharpen){renderPipeline.sharpenEnabled=true;renderPipeline.sharpen.edgeAmount=.34;renderPipeline.sharpen.colorAmount=.92;}",
            "use native 2x MSAA and restrained sharpening for flagship mobile without a second spatial upscaling pass",
        ),
    )
    for old_code, new_code, label in coastal_profile_replacements:
        old_count = html.count(old_code)
        if old_count == 1:
            html = html.replace(old_code, new_code, 1)
        elif old_count == 0 and html.count(new_code) == 1:
            # The source file may already contain this release substitution (for example
            # when a Vercel Preview is built directly from index.html).
            continue
        else:
            raise SystemExit(f"No se encontró exactamente una fórmula original o ya aplicada para {label}.")

    # Guard against later profile substitutions silently removing the debug-only MSAA selector.
    if "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:" not in html:
        raise SystemExit("La política final de calidad ha sobrescrito el selector MSAA del laboratorio de depuración.")

    atmosphere_init_marker = "function update(dt){"
    atmosphere_init_code = r"""
  let atmosphereSystem=null;
  try{
   if(typeof window.NorseAtmosphereSystem==='function'){
    atmosphereSystem=new window.NorseAtmosphereSystem({
     B,scene,camera,engine,sunLight:sun,hemiLight:hemi,skyDome,sunDisc,sunHalo,skyTexture,renderPipeline,
     waterMaterial:M.water,windowMaterial:M.windowGlow,hearths:hearthStates,fireLights,
     focusProvider:()=>onShip?ship.position:player.root.position,
     getShadowGenerator:()=>shadowGen,
     setShadowGenerator:generator=>{shadowGen=generator;},
     isPerformanceMode,isTouchDevice,isConstrainedMobile,highHeadroomQualityMobile,reportedMemory,
     timeOfDay:8.25,dayDurationSeconds:300
    });
    window.__ELSN_ATMOSPHERE=atmosphereSystem;
    if(typeof syncNordicWaterReflectionIsland==='function'){activeWaterReflectionIslandIndex=-2;syncNordicWaterReflectionIsland();}
    window.__ELSN_ATMOSPHERE_CONTROLS={
     setTime:value=>atmosphereSystem.setTime(value),
     pause:()=>atmosphereSystem.pause(),
     resume:()=>atmosphereSystem.resume(),
     setSpeed:value=>atmosphereSystem.setSpeed(value),
     setDayDuration:value=>atmosphereSystem.setDayDuration(value),
     setWeather:value=>atmosphereSystem.setWeather(value),
     setClimate:value=>atmosphereSystem.setClimate(value),
     state:()=>atmosphereSystem.getState()
    };
   }else console.warn('NorseAtmosphereSystem no está disponible; se conserva el cielo de respaldo.');
  }catch(atmosphereError){
   atmosphereSystem=null;
   console.error('No se pudo inicializar NorseAtmosphereSystem; se conserva el cielo de respaldo.',atmosphereError);
  }
"""
    if html.count(atmosphere_init_marker) != 1:
        raise SystemExit("No se encontró exactamente una función update(dt) para instalar el sistema atmosférico.")
    html = html.replace(atmosphere_init_marker, atmosphere_init_code + "\n" + atmosphere_init_marker, 1)

    # Compare the actual rendered height surfaces at their shared X/Z coordinates.
    # The 5 cm limit applies to seams between adjacent meshes, not to natural slopes
    # between neighbouring vertices inside one mesh.
    coastal_continuity_marker = "  async function auditIslandGeometry(){return await auditIslandGeometryScoped(null);}"
    coastal_continuity_code = r"""
  function coastalMeshTriangleHeightAtXZ(positions,rows,cols,centerX,centerZ,x,z){
   if(!positions||rows<2||cols<2||positions.length<rows*cols*3)return null;
   const dx=x-centerX,dz=z-centerZ,radius=Math.hypot(dx,dz),twoPi=Math.PI*2;
   if(!Number.isFinite(radius)||radius<1e-5)return null;
   const angle=(Math.atan2(dz,dx)+twoPi)%twoPi;
   const columnFloat=angle/twoPi*(cols-1),baseColumn=Math.max(0,Math.min(cols-2,Math.floor(columnFloat)));
   const columnFraction=columnFloat-baseColumn;
   const point=(row,column)=>{
    const offset=(row*cols+column)*3;
    return {x:Number(positions[offset]),y:Number(positions[offset+1]),z:Number(positions[offset+2])};
   };
   const inner0=Math.hypot(point(0,baseColumn).x-centerX,point(0,baseColumn).z-centerZ);
   const inner1=Math.hypot(point(0,baseColumn+1).x-centerX,point(0,baseColumn+1).z-centerZ);
   const outer0=Math.hypot(point(rows-1,baseColumn).x-centerX,point(rows-1,baseColumn).z-centerZ);
   const outer1=Math.hypot(point(rows-1,baseColumn+1).x-centerX,point(rows-1,baseColumn+1).z-centerZ);
   const inner=inner0+(inner1-inner0)*columnFraction,outer=outer0+(outer1-outer0)*columnFraction;
   const rowFloat=Math.max(0,Math.min(rows-1,(radius-inner)/Math.max(1e-8,outer-inner)*(rows-1)));
   const baseRow=Math.max(0,Math.min(rows-2,Math.floor(rowFloat)));
   const triangleY=(a,b,c)=>{
    const denominator=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
    if(Math.abs(denominator)<1e-10)return null;
    const wa=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/denominator;
    const wb=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/denominator;
    const wc=1-wa-wb,epsilon=1e-4;
    if(wa< -epsilon||wb< -epsilon||wc< -epsilon||wa>1+epsilon||wb>1+epsilon||wc>1+epsilon)return null;
    return wa*a.y+wb*b.y+wc*c.y;
   };
   const columns=[baseColumn,Math.max(0,baseColumn-1),Math.min(cols-2,baseColumn+1)];
   const rowCandidates=[baseRow,Math.max(0,baseRow-1),Math.min(rows-2,baseRow+1)];
   for(const row of rowCandidates)for(const column of columns){
    const a=point(row,column),b=point(row,column+1),c=point(row+1,column),d=point(row+1,column+1);
    const first=triangleY(a,b,c);if(Number.isFinite(first))return first;
    const second=triangleY(b,d,c);if(Number.isFinite(second))return second;
   }
   return null;
  }
  async function auditCoastalMeshContinuity(onlyIslandIndex=null){
   const started=performance.now(),thresholdMeters=.05,results=[];
   const indexes=Number.isInteger(onlyIslandIndex)?[onlyIslandIndex]:Array.from({length:land.length},(_,index)=>index);
   if(indexes.some(index=>index<0||index>=land.length))throw new RangeError('Invalid island index for coastal continuity audit: '+onlyIslandIndex);
   const makePair=name=>({name,sampleCount:0,missingSamples:0,missingHeightA:0,missingHeightB:0,maxAbsoluteGapMeters:0,outlierCount:0,worstSample:null,thresholdMeters});
   const addPairSample=(pair,x,z,heightA,heightB)=>{
    if(!Number.isFinite(heightA))pair.missingHeightA++;
    if(!Number.isFinite(heightB))pair.missingHeightB++;
    if(!Number.isFinite(heightA)||!Number.isFinite(heightB)){pair.missingSamples++;return;}
    const gap=Math.abs(heightA-heightB);pair.sampleCount++;
    if(gap>pair.maxAbsoluteGapMeters){
     pair.maxAbsoluteGapMeters=gap;
     pair.worstSample={x:Number(x.toFixed(3)),z:Number(z.toFixed(3)),heightA:Number(heightA.toFixed(4)),heightB:Number(heightB.toFixed(4)),gapMeters:Number(gap.toFixed(5))};
    }
    if(gap>thresholdMeters)pair.outlierCount++;
   };
   for(const index of indexes){
    const island=land[index],madeSeabed=!coastalSeabedMeshes[index],madeBeach=!livingBeachLayers[index];
    let islandResult=null;
    try{
     // Terrain is streamed on demand. A missing full-resolution heightfield is not
     // a zero-height seam: load the exact rendered mesh before sampling any pair.
     await ensureIslandTerrain(index);
     if(!islandTerrainMeshes[index])throw new Error('Full rendered IslandHeightfield unavailable for continuity audit: '+index);
     if(madeSeabed)buildCoastalSeabed(island,index);
     if(madeBeach)buildLivingBeachLayer(island,index);
     const terrain=islandTerrainMeshes[index],seabed=coastalSeabedMeshes[index],beach=livingBeachLayers[index];
     const seabedPositions=seabed?.getVerticesData(B.VertexBuffer.PositionKind)||null;
     const beachPositions=beach?.positions||null;
     const terrainHeight=(x,z)=>{
      // Prefer the exact triangle buffer currently uploaded for this heightfield;
      // getHeightAtCoordinates remains a guarded fallback for older runtime meshes.
      const direct=renderedIslandHeightAt(index,x,z);
      if(Number.isFinite(direct))return direct;
      if(!terrain||typeof terrain.getHeightAtCoordinates!=='function')return null;
      const value=terrain.getHeightAtCoordinates(x,z);
      return Number.isFinite(value)?value+terrainDeformationAt(index,x,z):null;
     };
     const islandBeach=makePair('IslandHeightfield ↔ LivingCoastalSand');
     const beachSeabed=makePair('LivingCoastalSand ↔ NordicSubmergedSand');
     const islandSeabed=makePair('IslandHeightfield ↔ NordicSubmergedSand');
     const sampleAngles=96;
     for(let angleIndex=0;angleIndex<sampleAngles;angleIndex++){
      const angle=angleIndex/sampleAngles*Math.PI*2,cs=Math.cos(angle),sn=Math.sin(angle);
      // The living beach overlays the rendered heightfield at three inland/intertidal radii.
      for(const ratio of [.80,.89,.98]){
       const radius=island.r*ratio,x=island.x+cs*radius,z=island.z+sn*radius;
       const heightA=terrainHeight(x,z);
       const heightB=coastalMeshTriangleHeightAtXZ(beachPositions,beach?.rows,beach?.cols,island.x,island.z,x,z);
       addPairSample(islandBeach,x,z,heightA,heightB);
      }
      // The two sandy layers share a narrow annulus. Sample its actual angle-dependent overlap.
      if(beach&&seabed&&Array.isArray(beach.radials)&&beach.segments>0){
       const columnFloat=angle/(Math.PI*2)*beach.segments,column=Math.min(beach.segments-1,Math.floor(columnFloat)),fraction=columnFloat-column;
       const inner0=beach.radials[column*2],inner1=beach.radials[(column+1)*2];
       const outer0=beach.radials[column*2+1],outer1=beach.radials[(column+1)*2+1];
       const beachInner=inner0+(inner1-inner0)*fraction,beachOuter=outer0+(outer1-outer0)*fraction;
       const overlapInner=Math.max(beachInner,island.r*(Number(seabed.metadata?.innerRatio)||1.075));
       const overlapOuter=beachOuter;
       if(overlapOuter-overlapInner>=.04){
        const radius=(overlapInner+overlapOuter)*.5,x=island.x+cs*radius,z=island.z+sn*radius;
        const heightA=coastalMeshTriangleHeightAtXZ(beachPositions,beach.rows,beach.cols,island.x,island.z,x,z);
        const heightB=coastalMeshTriangleHeightAtXZ(seabedPositions,seabed.metadata?.rows,seabed.metadata?.cols,island.x,island.z,x,z);
        addPairSample(beachSeabed,x,z,heightA,heightB);
       }
      }
      // The square heightfield skirt overlaps the submerged bed only along the island's diagonal corners.
      const radius=island.r*1.12,x=island.x+cs*radius,z=island.z+sn*radius;
      if(Math.abs(x-island.x)<=island.r-.02&&Math.abs(z-island.z)<=island.r-.02){
       const heightA=terrainHeight(x,z);
       const heightB=coastalMeshTriangleHeightAtXZ(seabedPositions,seabed?.metadata?.rows,seabed?.metadata?.cols,island.x,island.z,x,z);
       addPairSample(islandSeabed,x,z,heightA,heightB);
      }
     }
     islandResult={islandIndex:index,island:island.name,radiusMeters:island.r,pairs:[islandBeach,beachSeabed,islandSeabed]};
     for(const pair of islandResult.pairs){
      pair.maxAbsoluteGapMeters=Number(pair.maxAbsoluteGapMeters.toFixed(5));
      pair.passed=pair.sampleCount>=12&&pair.maxAbsoluteGapMeters<=thresholdMeters+1e-6;
      if(pair.worstSample)pair.worstSample.gapMeters=Number(pair.worstSample.gapMeters.toFixed(5));
     }
    }catch(error){
     islandResult={islandIndex:index,island:island?.name||String(index),radiusMeters:island?.r||null,pairs:[],error:String(error?.stack||error),passed:false};
    }finally{
     if(madeBeach){const layer=livingBeachLayers[index];if(layer){try{layer.mesh.dispose(false,false);}catch(_){}try{layer.material.dispose(false,false);}catch(_){}try{layer.coastalStateTexture.dispose();}catch(_){}livingBeachLayers[index]=null;}}
     if(madeSeabed){const mesh=coastalSeabedMeshes[index];try{mesh?.dispose(false,false);}catch(_){}coastalSeabedMeshes[index]=null;}
    }
    if(islandResult){islandResult.passed=Array.isArray(islandResult.pairs)&&islandResult.pairs.length===3&&islandResult.pairs.every(pair=>pair.passed===true);results.push(islandResult);}
   }
   const failed=results.filter(island=>!island.passed);
   return {schema:1,thresholdMeters,islandCount:results.length,passed:results.length===indexes.length&&failed.length===0,failedIslandCount:failed.length,durationMs:Number((performance.now()-started).toFixed(1)),islands:results};
  }
"""
    if html.count(coastal_continuity_marker) != 1:
        raise SystemExit("No se encontró exactamente el punto de inserción de la auditoría de continuidad costera.")
    html = html.replace(coastal_continuity_marker, coastal_continuity_code + "\n" + coastal_continuity_marker, 1)

    test_api_marker = "   auditIslandGeometryForIsland:(islandIndex)=>auditIslandGeometryScoped(islandIndex),"
    test_api_replacement = test_api_marker + "\n   auditCoastalMeshContinuity:(islandIndex=null)=>auditCoastalMeshContinuity(islandIndex),"
    if html.count(test_api_marker) != 1:
        raise SystemExit("No se pudo exponer la auditoría de continuidad entre mallas en el API de pruebas.")
    html = html.replace(test_api_marker, test_api_replacement, 1)

    # Expose a read-only, on-demand snapshot from the same lexical scope as the Babylon scene.
    # This function is called only when the Inspector user requests a world capture.
    world_snapshot_marker = " window.copyGameHealthDebug=()=>{"
    # 0.6.352 release gate: render-loop changes require a fresh build and real-gameplay acceptance.
    # Browser OS dependencies are installed on the isolated startup/fauna runners, not in this cache-warming build job.
    world_snapshot_code = r"""
 // A single controller owns the coastal route, flight attitude and full GLB hierarchy.
 const gullFlightRenderState=window.__ELSN_GULL_FLIGHT_RENDER__={active:true,frameTicks:0,updatedBirds:0,updateErrors:0,worldMatrixRecoveries:0,stalledBirds:0,lastTimestamp:null,lastError:null};
 Object.assign(gullFlightRenderState,{parentRepairs:0,ancestorMatrixRecoveries:0,visibilityRecoveries:0,stalledVisualBirds:0,movingBirds:0,frameDeltaSeconds:0,hierarchyRepairs:0,visualSamples:0,visualSampleErrors:0,analyticKinematicsUpdates:0,observerTicks:0,renderLoopTicks:0,renderLoopFallbackTicks:0,lastUpdateRenderLoopTick:-1,lastUpdateSource:null,registeredBirds:0,registeredBirdIds:[],emptyFlockTicks:0,lastSkipReason:'awaiting-first-frame',wingUpdateTicks:0,wingUpdateErrors:0,lastWingError:null});
 let gullFlightPreviousFrameSeconds=null,gullFlightLastRosterSnapshotAt=-Infinity;
 const GULL_HIERARCHY_REPAIR_INTERVAL_SECONDS=3;
 const GULL_VISUAL_SAMPLE_INTERVAL_SECONDS=.25;
 const clampGullFlight=(value,min,max)=>Math.max(min,Math.min(max,value));
 function evaluateCoastalGullFlightPoint(angle,phase,radius,altitude,centerX,centerZ){
  const major=Math.max(18,Number(radius)||18),minor=Math.max(12,major*.68),harmonic=phase*.19;
  return {
   x:centerX+major*Math.cos(angle)+major*.075*Math.cos(angle*2+harmonic),
   y:altitude+Math.sin(angle*2+phase)*.84+Math.sin(angle*.43+phase*.3)*.27+Math.sin(angle*3.1+phase*.2)*.12,
   z:centerZ+minor*Math.sin(angle)+minor*.09*Math.sin(angle*2+phase*.17)
  };
 }
 function recoverGullWorldHierarchy(bird){
  const root=bird&&bird.root,rig=bird&&bird.flightRig;
  if(!root||!rig||root.isDisposed?.())return null;
  if(root.parent){
   root.computeWorldMatrix(true);
   const worldMatrix=root.getWorldMatrix().clone(),worldScale=B.Vector3.One(),worldRotation=B.Quaternion.Identity(),worldPosition=B.Vector3.Zero();
   if(worldMatrix.decompose(worldScale,worldRotation,worldPosition)){
    root.parent=null;root.scaling.copyFrom(worldScale);root.rotationQuaternion=worldRotation.clone();root.position.copyFrom(worldPosition);
    gullFlightRenderState.parentRepairs++;
   }else{
    root.parent=null;gullFlightRenderState.parentRepairs++;
   }
  }
  const visualRoot=rig.visualRoot;
  if(visualRoot&&!visualRoot.isDisposed?.()&&visualRoot.parent!==root){
   visualRoot.parent=root;gullFlightRenderState.parentRepairs++;
  }
  for(const importedRoot of rig.importedRoots||[]){
   if(!importedRoot||importedRoot.isDisposed?.()||!visualRoot)continue;
   if(importedRoot.parent!==visualRoot){importedRoot.parent=visualRoot;gullFlightRenderState.parentRepairs++;}
  }
  const hierarchyNodes=rig.hierarchyNodes||[];
  for(const node of [root,visualRoot,...hierarchyNodes]){
   if(!node||node.isDisposed?.())continue;
   if(node._isWorldMatrixFrozen&&typeof node.unfreezeWorldMatrix==='function'){
    node.unfreezeWorldMatrix();gullFlightRenderState.ancestorMatrixRecoveries++;
    if(node===root)gullFlightRenderState.worldMatrixRecoveries++;
   }
   if(typeof node.setEnabled==='function'&&!node.isEnabled())node.setEnabled(true);
   if(typeof node.markAsDirty==='function')node.markAsDirty('position');
   try{node.computeWorldMatrix(true);}catch(_){}
  }
  const meshes=rig.meshes||[];
  for(const mesh of meshes){
   if(!mesh||mesh.isDisposed?.())continue;
   if(mesh._isWorldMatrixFrozen&&typeof mesh.unfreezeWorldMatrix==='function'){
    mesh.unfreezeWorldMatrix();gullFlightRenderState.ancestorMatrixRecoveries++;
   }
   if(typeof mesh.setEnabled==='function'&&!mesh.isEnabled())mesh.setEnabled(true);
   if(mesh.isVisible===false||Number(mesh.visibility??1)<=.01){
    mesh.isVisible=true;mesh.visibility=1;gullFlightRenderState.visibilityRecoveries++;
   }
   if(typeof mesh.markAsDirty==='function')mesh.markAsDirty('position');
   try{mesh.computeWorldMatrix(true);}catch(_){}
  }
  try{root.computeWorldMatrix(true);visualRoot?.computeWorldMatrix?.(true);}catch(_){}
  return {root,visualRoot,meshes};
 }
 function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){
  const birds=Array.isArray(ambientBirds)?ambientBirds:[];
  // Count controller callbacks even when the flock is empty. A zero roster is a
  // different defect from a render loop that never starts, and must be diagnosable.
  gullFlightRenderState.frameTicks++;
  gullFlightRenderState.lastTimestamp=Number.isFinite(nowSeconds)?nowSeconds:null;
  gullFlightRenderState.lastUpdateSource=String(updateSource||'unknown');
  gullFlightRenderState.lastUpdateRenderLoopTick=Number(gullFlightRenderState.renderLoopTicks)||0;
  if(birds.length!==gullFlightRenderState.registeredBirds||!Number.isFinite(gullFlightLastRosterSnapshotAt)||(Number.isFinite(nowSeconds)&&nowSeconds-gullFlightLastRosterSnapshotAt>=1)){
   gullFlightRenderState.registeredBirds=birds.length;
   gullFlightRenderState.registeredBirdIds=birds.map(b=>String(b&&b.root&&b.root.name||'unmounted'));
   gullFlightLastRosterSnapshotAt=Number.isFinite(nowSeconds)?nowSeconds:0;
  }
  if(!Number.isFinite(nowSeconds)){
   gullFlightRenderState.lastSkipReason='invalid-timestamp';
   gullFlightRenderState.updatedBirds=0;
   return;
  }
  if(!birds.length){
   gullFlightRenderState.emptyFlockTicks++;
   gullFlightRenderState.lastSkipReason='empty-flock';
   gullFlightRenderState.updatedBirds=0;
   gullFlightRenderState.movingBirds=0;
   return;
  }
  gullFlightRenderState.emptyFlockTicks=0;
  gullFlightRenderState.lastSkipReason=null;
  const frameDelta=gullFlightPreviousFrameSeconds===null?1/60:clampGullFlight(nowSeconds-gullFlightPreviousFrameSeconds,0,.20);
  gullFlightPreviousFrameSeconds=nowSeconds;
  gullFlightRenderState.frameDeltaSeconds=frameDelta;
  let updated=0,moving=0;
  for(let birdIndex=0;birdIndex<birds.length;birdIndex++){
   const b=birds[birdIndex];
   try{
    if(!b||!b.root||b.root.isDisposed?.()||!b.root.position)continue;
    const rig=b.flightRig;
    let hierarchy=b.__elsnGullHierarchyCache||null;
    const hierarchyRepairOffset=GULL_HIERARCHY_REPAIR_INTERVAL_SECONDS*(birdIndex/Math.max(1,birds.length));
    const hierarchyRepairDue=!hierarchy||hierarchy.root!==b.root||!!b.root.parent||
     (hierarchy.visualRoot&&hierarchy.visualRoot.parent!==b.root)||
     !Number.isFinite(b.__elsnGullNextHierarchyRepairAt)||
     nowSeconds>=b.__elsnGullNextHierarchyRepairAt;
    if(hierarchyRepairDue){
     hierarchy=recoverGullWorldHierarchy(b);
     b.__elsnGullHierarchyCache=hierarchy;
     b.__elsnGullHierarchyRepairAt=nowSeconds;
     const firstHierarchyRepairSchedule=!Number.isFinite(b.__elsnGullNextHierarchyRepairAt);
     b.__elsnGullNextHierarchyRepairAt=nowSeconds+GULL_HIERARCHY_REPAIR_INTERVAL_SECONDS+(firstHierarchyRepairSchedule?hierarchyRepairOffset:0);
     b.__elsnGullFlightMesh=hierarchy?(rig.firstFlightMesh||hierarchy.meshes.find(mesh=>mesh&&!mesh.isDisposed?.()&&mesh.isVisible!==false)||null):null;
     gullFlightRenderState.hierarchyRepairs++;
    }
    if(!hierarchy)continue;
    const phase=Number.isFinite(Number(b.phase))?Number(b.phase):0;
    const radius=Number.isFinite(Number(b.radius))?Math.max(18,Number(b.radius)):18;
    const altitude=Number.isFinite(Number(b.alt))?Number(b.alt):10;
    const baseAngularSpeed=clampGullFlight(Number(b.speed)||.18,.12,.28);
    if(!Number.isFinite(b.flightClockOrigin))b.flightClockOrigin=nowSeconds;
    const flightElapsed=Math.max(0,nowSeconds-b.flightClockOrigin);
    b.flightElapsed=flightElapsed;
    const gustPhase=flightElapsed*.19+phase*1.4;
    const angle=phase+flightElapsed*baseAngularSpeed+.08*Math.sin(flightElapsed*.47+phase*.37)+.025*Math.sin(gustPhase);
    const angularRate=baseAngularSpeed+.08*.47*Math.cos(flightElapsed*.47+phase*.37)+.025*.19*Math.cos(gustPhase);
    const gullFocus=onShip?ship.position:player.root.position;
    const targetCenterX=Number.isFinite(gullFocus?.x)?gullFocus.x:0;
    const targetCenterZ=Number.isFinite(gullFocus?.z)?gullFocus.z:0;
    const previousCenterX=Number.isFinite(Number(b.flightCenterX))?Number(b.flightCenterX):targetCenterX;
    const previousCenterZ=Number.isFinite(Number(b.flightCenterZ))?Number(b.flightCenterZ):targetCenterZ;
    const anchorBlend=b.capturePinned===true?0:Math.min(1,Math.max(0,frameDelta)*2.8);
    const homeCenterX=previousCenterX+(targetCenterX-previousCenterX)*anchorBlend;
    const homeCenterZ=previousCenterZ+(targetCenterZ-previousCenterZ)*anchorBlend;
    b.flightCenterX=homeCenterX;b.flightCenterZ=homeCenterZ;
    const centerX=homeCenterX+8*Math.sin(flightElapsed*.035+phase*.8);
    const centerZ=homeCenterZ+6*Math.sin(flightElapsed*.027+phase*1.3);
    const major=Math.max(18,radius),minor=Math.max(12,major*.68),angle2=angle*2+phase*.19,angleY1=angle*2+phase,angleY2=angle*.43+phase*.3,angleY3=angle*3.1+phase*.2,angleZ2=angle*2+phase*.17;
    const cosA=Math.cos(angle),sinA=Math.sin(angle),cos2=Math.cos(angle2),sin2=Math.sin(angle2),cosZ2=Math.cos(angleZ2),sinZ2=Math.sin(angleZ2);
    const currentX=centerX+major*cosA+major*.075*cos2;
    const currentY=altitude+Math.sin(angleY1)*.84+Math.sin(angleY2)*.27+Math.sin(angleY3)*.12;
    const currentZ=centerZ+minor*sinA+minor*.09*sinZ2;
    const vxAngle=-major*sinA-major*.15*sin2,vzAngle=minor*cosA+minor*.18*cosZ2;
    const vyAngle=1.68*Math.cos(angleY1)+.1161*Math.cos(angleY2)+.372*Math.cos(angleY3);
    const axAngle=-major*cosA-major*.3*cos2,azAngle=-minor*sinA-minor*.36*sinZ2;
    gullFlightRenderState.analyticKinematicsUpdates++;
    const horizontalDerivative=Math.max(.001,Math.hypot(vxAngle,vzAngle));
    const horizontalSpeed=horizontalDerivative*Math.abs(angularRate);
    const verticalSpeed=vyAngle*angularRate;
    const heading=Math.atan2(vxAngle,vzAngle);
    const pitch=-Math.atan2(verticalSpeed,Math.max(.001,horizontalSpeed));
    const curvature=(vxAngle*azAngle-vzAngle*axAngle)/Math.max(.001,Math.pow(horizontalDerivative,3));
    const bank=clampGullFlight(-Math.atan((horizontalSpeed*horizontalSpeed*curvature)/9.81),-.30,.30);
    const glideCycle=(flightElapsed+phase*2.6)%18;
    const gliding=glideCycle>11.5&&glideCycle<15.8;
    b.flightMode=gliding?'glide':'flap';
    b.flightSpeedMetersPerSecond=horizontalSpeed;
    b.flightHeadingRadians=heading;b.flightPitchRadians=pitch;b.flightBankRadians=bank;
    b.flightUpdateTicks=(Number(b.flightUpdateTicks)||0)+1;
    // La inspección visual puede fijar temporalmente la trayectoria sin interrumpir
    // el clip esquelético: la pausa solo existe mientras el harness mantiene capturePinned.
    if(b.capturePinned!==true){
    const actorPrevious=b.flightLastPosition;
    b.root.position.set(currentX,currentY,currentZ);
    b.root.rotationQuaternion=null;b.root.rotation.set(pitch,heading,bank);
    if(typeof b.root.markAsDirty==='function')b.root.markAsDirty('position');
    b.root.computeWorldMatrix(true);
    const actorPosition=b.root.position;
    if(actorPrevious){
     const dx=actorPosition.x-actorPrevious.x,dy=actorPosition.y-actorPrevious.y,dz=actorPosition.z-actorPrevious.z;
     b.flightLastStepMeters=Math.sqrt(dx*dx+dy*dy+dz*dz);
     if(b.flightLastStepMeters<.0001){gullFlightRenderState.stalledBirds++;b.flightStallSeconds=(Number(b.flightStallSeconds)||0)+frameDelta;}
     else{moving++;b.flightDistanceMeters=(Number(b.flightDistanceMeters)||0)+b.flightLastStepMeters;b.flightStallSeconds=0;}
    }
    if(actorPrevious){actorPrevious.x=actorPosition.x;actorPrevious.y=actorPosition.y;actorPrevious.z=actorPosition.z;}
    else b.flightLastPosition={x:actorPosition.x,y:actorPosition.y,z:actorPosition.z};
    const visualSampleOffset=GULL_VISUAL_SAMPLE_INTERVAL_SECONDS*(birdIndex/Math.max(1,birds.length));
    const visualSampleBucket=Math.floor((nowSeconds+visualSampleOffset)/GULL_VISUAL_SAMPLE_INTERVAL_SECONDS);
    const visualSampleDue=b.__elsnGullVisualSampleBucket!==visualSampleBucket;
    if(visualSampleDue){
     b.__elsnGullVisualSampleBucket=visualSampleBucket;
     const visualSampleElapsed=Number.isFinite(b.flightLastVisualSampleAt)?Math.max(0,nowSeconds-b.flightLastVisualSampleAt):frameDelta;
     b.flightLastVisualSampleAt=nowSeconds;gullFlightRenderState.visualSamples++;
     const visualRoot=hierarchy.visualRoot;
     try{visualRoot?.computeWorldMatrix?.(true);}catch(_){}
     let flightMesh=b.__elsnGullFlightMesh;
     if(!flightMesh||flightMesh.isDisposed?.()){
      flightMesh=rig.firstFlightMesh||hierarchy.meshes.find(mesh=>mesh&&!mesh.isDisposed?.()&&mesh.isVisible!==false)||null;
      b.__elsnGullFlightMesh=flightMesh;
     }
     let renderedPosition=null;
     if(flightMesh){
      try{
       flightMesh.computeWorldMatrix(true);
       // Track the mesh's world-space geometry bounds, not its local pivot origin.
       const flightBounds=flightMesh.getBoundingInfo?.()?.boundingBox;
       const minimum=flightBounds?.minimumWorld||null,maximum=flightBounds?.maximumWorld||null;
       if(minimum&&maximum&&[minimum.x,minimum.y,minimum.z,maximum.x,maximum.y,maximum.z].every(Number.isFinite)){
        renderedPosition={x:(minimum.x+maximum.x)*.5,y:(minimum.y+maximum.y)*.5,z:(minimum.z+maximum.z)*.5};
       }
      }
      catch(_){gullFlightRenderState.visualSampleErrors++;}
     }
     if(renderedPosition){
      const lastVisual=b.flightLastVisualPosition;
      if(lastVisual){
       const dx=renderedPosition.x-lastVisual.x,dy=renderedPosition.y-lastVisual.y,dz=renderedPosition.z-lastVisual.z;
       b.flightLastVisualStepMeters=Math.sqrt(dx*dx+dy*dy+dz*dz);
       if(b.flightLastVisualStepMeters<.0001){gullFlightRenderState.stalledVisualBirds++;b.flightVisualStallSeconds=(Number(b.flightVisualStallSeconds)||0)+visualSampleElapsed;}
       else b.flightVisualStallSeconds=0;
      }
      b.flightLastVisualPosition=renderedPosition;
     }
    }
    }
    const flight=b.flightRig&&b.flightRig.animationGroup||b.animation||null;
    if(flight){
     if(!flight.isPlaying)flight.start(true,1,flight.from,flight.to);
     if(gliding)flight.speedRatio=.48;
     else flight.speedRatio=.96+.08*Math.sin(flightElapsed*.7+phase);
    }
    updated++;
   }catch(error){
    gullFlightRenderState.updateErrors++;
    gullFlightRenderState.lastError=String(error&&error.message||error).slice(0,300);
   }
  }
  gullFlightRenderState.updatedBirds=updated;
  gullFlightRenderState.movingBirds=moving;
 }
 const gullWingBindPose=new WeakMap();
 const gullWingNativeTargetCache=new WeakMap();
 function getGullWingNativeTargets(flight){
  if(!flight||typeof flight!=='object')return null;
  const tracks=Array.isArray(flight.targetedAnimations)?flight.targetedAnimations:[];
  let cached=gullWingNativeTargetCache.get(flight);
  if(!cached||cached.tracks!==tracks||cached.length!==tracks.length){
   const targets=new WeakSet();
   for(const track of tracks){
    const target=track&&track.target;
    if(target&&typeof target==='object')targets.add(target);
   }
   cached={tracks,length:tracks.length,targets};
   gullWingNativeTargetCache.set(flight,cached);
  }
  return cached.targets;
 }
 function updateGullWingFlapPose(now){
  for(const bird of ambientBirds||[]){
   const rig=bird&&bird.flightRig,flight=rig&&rig.animationGroup;if(!rig)continue;
   const nativeTargets=getGullWingNativeTargets(flight);
   for(const item of [{key:'leftWing',sign:1},{key:'rightWing',sign:-1}]){
    const node=rig[item.key]&&rig[item.key].node;if(!node||node.isDisposed?.())continue;
    let state=gullWingBindPose.get(node);
    const rotation=node.rotationQuaternion?{kind:'q',x:node.rotationQuaternion.x,y:node.rotationQuaternion.y,z:node.rotationQuaternion.z,w:node.rotationQuaternion.w}:{kind:'e',x:node.rotation?.x||0,y:node.rotation?.y||0,z:node.rotation?.z||0};
    if(!state){state={kind:rotation.kind,baseQuaternion:node.rotationQuaternion?node.rotationQuaternion.clone():null,baseRotation:node.rotation?node.rotation.clone():null,last:rotation,lastMotionAt:now,fallback:false};gullWingBindPose.set(node,state);}
    if(!state.fallback){
     const delta=rotation.kind==='q'?Math.abs(rotation.x-state.last.x)+Math.abs(rotation.y-state.last.y)+Math.abs(rotation.z-state.last.z)+Math.abs(rotation.w-state.last.w):Math.abs(rotation.x-state.last.x)+Math.abs(rotation.y-state.last.y)+Math.abs(rotation.z-state.last.z);
     if(delta>.00035)state.lastMotionAt=now;state.last=rotation;
     const nativeTarget=!!(nativeTargets&&nativeTargets.has(node));
     if(nativeTarget&&now-state.lastMotionAt<.85)continue;state.fallback=true;
    }
    const flap=Math.sin(now*7.1+(Number(bird.phase)||0))*.42*item.sign;
    if(state.kind==='q'&&state.baseQuaternion){const d=B.Quaternion.RotationAxis(B.Axis.Z,flap);node.rotationQuaternion=state.baseQuaternion.multiply(d);}
    else if(state.baseRotation){node.rotation.copyFrom(state.baseRotation);node.rotation.z=state.baseRotation.z+flap;}
    try{node.computeWorldMatrix(true);}catch(_){}
   }
  }
 }
 function updateGullWingFlapPoseSafe(now,source='scene-observer'){
  try{
   updateGullWingFlapPose(now);
   gullFlightRenderState.wingUpdateTicks++;
   return true;
  }catch(error){
   gullFlightRenderState.wingUpdateErrors++;
   gullFlightRenderState.lastWingError=String(error&&error.message||error).slice(0,300);
   return false;
  }
 }
 const gullWingFlapObserver=scene.onBeforeRenderObservable.add(()=>{
  const flightUpdateStartedAt=performance.now();
  const now=flightUpdateStartedAt*.001;
  gullFlightRenderState.observerTicks++;
  updateAmbientGullFlight(now,'scene-observer');
  updateGullWingFlapPoseSafe(now,'scene-observer');
  try{recordFrameMaintenanceTiming('gullFlight',flightUpdateStartedAt);}catch(error){
   gullFlightRenderState.lastWingError='frame-timing: '+String(error&&error.message||error).slice(0,240);
  }
 });
 let enemyVisualRecoveryAt=0;
 window.__ELSN_ENEMY_VISUAL_REPAIR__={lastAt:0,scanned:0,repaired:0,fallbackBodies:0,nearbyHostiles:0,rootDetachRepairs:0,visualParentRepairs:0,importedRootRepairs:0,lastRepairActor:""};
 function maintainActiveEnemyVisuals(nowMs){
  if(!gameStarted||nowMs-enemyVisualRecoveryAt<350)return;
  enemyVisualRecoveryAt=nowMs;
  const diagnostics=window.__ELSN_ENEMY_VISUAL_REPAIR__,focus=player.root&&player.root.position;
  let scanned=0,repaired=0,fallbackBodies=0,nearbyHostiles=0,rootDetachRepairs=0,visualParentRepairs=0,importedRootRepairs=0,lastRepairActor="";if(!focus)return;
  for(const actor of enemies||[]){
   const parts=actor&&actor.parts,root=parts&&parts.root;
   if(!parts||!root||root.isDisposed?.()||actor.alive===false||parts.alive===false||actor.recruited===true||actor.surrendered===true||parts.recruited===true||parts.surrendered===true||actor.faction==='player'||parts.faction==='player')continue;
   scanned++;
   const mountedShipCrew=!!parts.vesselMount||Number.isInteger(actor.crewShipIndex);
   if(root.parent&&(actor.islandInvader===true||!mountedShipCrew)){
    try{
     root.computeWorldMatrix(true);
     const worldMatrix=root.getWorldMatrix().clone(),worldScale=B.Vector3.One(),worldRotation=B.Quaternion.Identity(),worldPosition=B.Vector3.Zero();
     if(worldMatrix.decompose(worldScale,worldRotation,worldPosition)){
      root.parent=null;root.scaling.copyFrom(worldScale);root.rotationQuaternion=null;root.rotation.copyFrom(worldRotation.toEulerAngles());root.position.copyFrom(worldPosition);root.computeWorldMatrix(true);
      rootDetachRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");
     }
    }catch(_){}
   }
   let position=root.position;try{if(root.getAbsolutePosition)position=root.getAbsolutePosition();}catch(_){}
   const dx=position.x-focus.x,dz=position.z-focus.z;if(dx*dx+dz*dz>72*72)continue;nearbyHostiles++;
   if(typeof root.isEnabled==='function'&&!root.isEnabled()){root.setEnabled(true);repaired++;}
   const real=parts.realHuman||null;
   if(real){
    const visualBody=real.visualBody||null,modelRoot=real.modelRoot||null,bodyBase=real.visualBodyLocalPosition||null,modelBase=real.modelRootLocalPosition||null;
    if(visualBody&&!visualBody.isDisposed?.()){
     if(visualBody.parent!==root){visualBody.parent=root;if(bodyBase)visualBody.position.copyFrom(bodyBase);else visualBody.position.set(0,.90,0);visualParentRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");}
     else if(bodyBase&&(Math.abs(visualBody.position.x-bodyBase.x)>.35||Math.abs(visualBody.position.y-bodyBase.y)>.55||Math.abs(visualBody.position.z-bodyBase.z)>.35)){visualBody.position.copyFrom(bodyBase);visualParentRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");}
    }
    if(modelRoot&&visualBody&&!modelRoot.isDisposed?.()){
     if(modelRoot.parent!==visualBody){modelRoot.parent=visualBody;if(modelBase)modelRoot.position.copyFrom(modelBase);else modelRoot.position.set(0,-.90,0);visualParentRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");}
     else if(modelBase&&(Math.abs(modelRoot.position.x-modelBase.x)>.35||Math.abs(modelRoot.position.y-modelBase.y)>.65||Math.abs(modelRoot.position.z-modelBase.z)>.35)){modelRoot.position.copyFrom(modelBase);visualParentRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");}
    }
    for(const importedRoot of real.roots||[]){if(!importedRoot||importedRoot.isDisposed?.()||!modelRoot||importedRoot===visualBody||importedRoot===modelRoot)continue;if(importedRoot.parent!==modelRoot){importedRoot.parent=modelRoot;importedRootRepairs++;repaired++;lastRepairActor=String(parts.name||root.name||"");}}
    for(const node of [visualBody,modelRoot,...(real.roots||[])]){if(!node||node.isDisposed?.())continue;if(typeof node.setEnabled==='function'&&!node.isEnabled()){node.setEnabled(true);repaired++;}}
    const meshes=Array.isArray(real.meshes)?real.meshes:[];
    const meshAuditDue=nowMs-(parts.__elsnEnemyMeshAuditAt||0)>=1200;
    if(meshAuditDue){
     parts.__elsnEnemyMeshAuditAt=nowMs;
     const meshAuditStarted=performance.now();let visibleCount=0;
     for(const mesh of meshes){if(!mesh||mesh.isDisposed?.())continue;if(typeof mesh.setEnabled==='function'&&!mesh.isEnabled?.()){mesh.setEnabled(true);repaired++;}if(mesh.isVisible===false||Number(mesh.visibility??1)<=.01){mesh.isVisible=true;mesh.visibility=1;repaired++;}if((!mesh.isEnabled||mesh.isEnabled())&&mesh.isVisible!==false&&Number(mesh.visibility??1)>.01)visibleCount++;}
     const fallback=parts.proceduralFallbackBody;
     if(fallback&&!fallback.isDisposed?.()){const useFallback=visibleCount===0;if(typeof fallback.setEnabled==='function'&&fallback.isEnabled()!==useFallback)fallback.setEnabled(useFallback);if(useFallback)fallbackBodies++;}
     recordFrameMaintenanceTiming('enemyMeshVisibilityAudit',meshAuditStarted);
    }else{
     const fallback=parts.proceduralFallbackBody;if(fallback&&!fallback.isDisposed?.()&&fallback.isEnabled?.())fallbackBodies++;
    }
   }else if(parts.body&&!parts.body.isDisposed?.()){
    if(parts.body.parent!==root){parts.body.parent=root;repaired++;lastRepairActor=String(parts.name||root.name||"");}
    if(typeof parts.body.setEnabled==='function'&&!parts.body.isEnabled()){parts.body.setEnabled(true);repaired++;}
    const meshes=parts.__elsnFallbackMeshBody===parts.body&&Array.isArray(parts.__elsnFallbackMeshes)
      ?parts.__elsnFallbackMeshes:(parts.__elsnFallbackMeshBody=parts.body,parts.__elsnFallbackMeshes=parts.body.getChildMeshes?parts.body.getChildMeshes(false):[]);
    if(nowMs-(parts.__elsnFallbackMeshAuditAt||0)>=1200){
     parts.__elsnFallbackMeshAuditAt=nowMs;const meshAuditStarted=performance.now();
     for(const mesh of meshes){if(!mesh||mesh.isDisposed?.())continue;if(typeof mesh.setEnabled==='function'&&!mesh.isEnabled?.()){mesh.setEnabled(true);repaired++;}if(mesh.isVisible===false||Number(mesh.visibility??1)<=.01){mesh.isVisible=true;mesh.visibility=1;repaired++;}}
     recordFrameMaintenanceTiming('enemyFallbackMeshAudit',meshAuditStarted);
    }
   }
   if(parts.factionBadge&&typeof parts.factionBadge.setEnabled==='function'&&!parts.factionBadge.isEnabled?.())parts.factionBadge.setEnabled(true);
  }
  diagnostics.lastAt=nowMs;diagnostics.scanned=scanned;diagnostics.repaired=repaired;diagnostics.fallbackBodies=fallbackBodies;diagnostics.nearbyHostiles=nearbyHostiles;diagnostics.rootDetachRepairs=rootDetachRepairs;diagnostics.visualParentRepairs=visualParentRepairs;diagnostics.importedRootRepairs=importedRootRepairs;diagnostics.lastRepairActor=lastRepairActor;
 }
 window.getGameWorldInspectionSnapshot=(options={})=>{
  if(!window.ELSNWorldInspection||typeof window.ELSNWorldInspection.capture!=='function'){
   throw new Error('El módulo de inspección del mundo no está disponible.');
  }
  const health=typeof window.getGameHealthDebug==='function'?window.getGameHealthDebug():null;
  return window.ELSNWorldInspection.capture({
   scene,land,player,villages,enemies,campGuards,companions,enemyShips,ambientFauna,ambientPeople,ambientBirds,
   worldColliders,habitableStructureRegistry,lastHabitableStructureAudit,islandTerrainMeshes,
   terrainHeightAt:(x,z)=>renderedTerrainSurfaceAt(x,z),
   playerDiagnostics:health?.player||null,
   runtime:{gameStarted:health?.gameStarted===true,worldUpdatePhase:health?.worldUpdatePhase??null,worldUpdateCount:health?.worldUpdateCount??null,fps:health?.runtime?.fps??null,graphicsProfile:health?.runtime?.graphicsProfile??null,gameplayEntryWarmup:health?.gameplayEntryWarmup??null,startupTimeline:health?.startupTimeline??null,wildlifeRuntime:health?.wildlifeRuntimeDiagnostics??null}
  },options);
 };
 window.getGameVisualActorDiagnostics=()=>{
  const enabled=node=>!!node&&(typeof node.isEnabled!=='function'||node.isEnabled());
  const visible=mesh=>!!mesh&&!mesh.isDisposed?.()&&enabled(mesh)&&mesh.isVisible!==false&&Number(mesh.visibility??1)>.01;
  const clubMeshes=realWeaponGroups&&realWeaponGroups.club&&realWeaponGroups.club.getChildMeshes?realWeaponGroups.club.getChildMeshes(false):[];
  try{realWeaponHolder?.computeWorldMatrix?.(true);realHandNode?.computeWorldMatrix?.(true);realPlayerModelPivot?.computeWorldMatrix?.(true);}catch(_){}
  const clubHolderPosition=realWeaponHolder?.getAbsolutePosition?.()||null,clubHandPosition=realHandNode?.getAbsolutePosition?.()||null;
  const clubHolderHandDistance=clubHolderPosition&&clubHandPosition?B.Vector3.Distance(clubHolderPosition,clubHandPosition):null;
  const guards=(humanEnemyParts||[]).filter(parts=>parts.root&&landIslandIndex(parts.root.position.x,parts.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(parts&&parts.name||'')));
  const homeWarriors=guards.map(parts=>{
   const real=parts.realHuman,meshes=real&&Array.isArray(real.meshes)?real.meshes:[];
   return {name:String(parts.name||''),rootEnabled:enabled(parts.root),realHuman:!!real,meshCount:meshes.length,visibleMeshCount:meshes.filter(visible).length,bodyEnabled:enabled(real&&real.visualBody),modelRootEnabled:enabled(real&&real.modelRoot)};
  });
  const wingPose=node=>{if(!node||node.isDisposed?.())return null;try{const local=typeof node.getLocalMatrix==='function'?node.getLocalMatrix():null,localValues=local?.asArray?.()||local?.m||null;if(localValues&&localValues.length>=16)return {kind:'m',source:'bone-local-matrix',values:Array.from(localValues).slice(0,16).map(value=>Number(value)||0)};if(typeof node.getFinalMatrix==='function'){const matrix=node.getFinalMatrix(),values=matrix?.asArray?.()||matrix?.m||null;if(values&&values.length>=16)return {kind:'m',source:'bone-final-matrix',values:Array.from(values).slice(0,16).map(value=>Number(value)||0)};}}catch(_){}const q=node.rotationQuaternion,r=node.rotation;return q?{kind:'q',x:q.x,y:q.y,z:q.z,w:q.w}:{kind:'e',x:r?.x||0,y:r?.y||0,z:r?.z||0};};
  const gulls=(ambientBirds||[]).filter(b=>b&&b.real).map(b=>{
   const flight=b.flightRig&&b.flightRig.animationGroup||b.animation||null,p=b.root&&b.root.position,rig=b.flightRig;
   const vectorPoint=value=>value?{x:Number(value.x)||0,y:Number(value.y)||0,z:Number(value.z)||0}:null;
   try{b.root?.computeWorldMatrix?.(true);rig?.visualRoot?.computeWorldMatrix?.(true);}catch(_){}
   const actorWorld=vectorPoint(b.root?.getAbsolutePosition?.()||p);
   const visualRootWorld=vectorPoint(rig?.visualRoot?.getAbsolutePosition?.());
   const meshes=rig?.meshes||[],visibleMeshes=meshes.filter(visible);
   const sampleMesh=rig?.firstFlightMesh||visibleMeshes[0]||null;
   try{sampleMesh?.computeWorldMatrix?.(true);}catch(_){}
   const renderedMeshWorld=vectorPoint(sampleMesh?.getAbsolutePosition?.());
   const visual=renderedMeshWorld||visualRootWorld;
   return {
    name:String(b.root&&b.root.name||''),rootEnabled:enabled(b.root),
    position:p?{x:p.x,y:p.y,z:p.z}:null,actorWorldPosition:actorWorld,
    visualRootPosition:visualRootWorld,renderedMeshPosition:renderedMeshWorld,
    visualPosition:visual,phase:Number(b.phase)||0,radius:Number(b.radius)||0,
    flightElapsed:Number(b.flightElapsed)||0,flightUpdateTicks:Number(b.flightUpdateTicks)||0,
    flightLastStepMeters:Number(b.flightLastStepMeters)||0,flightLastVisualStepMeters:Number(b.flightLastVisualStepMeters)||0,
    flightSpeedMetersPerSecond:Number(b.flightSpeedMetersPerSecond)||0,flightMode:String(b.flightMode||'unknown'),
    flightHeadingRadians:Number(b.flightHeadingRadians)||0,flightPitchRadians:Number(b.flightPitchRadians)||0,flightBankRadians:Number(b.flightBankRadians)||0,
    actorParentName:b.root?.parent?.name||null,visualParentIsActor:!!(rig?.visualRoot&&rig.visualRoot.parent===b.root),
    meshCount:meshes.length,visibleMeshCount:visibleMeshes.length,
    flightName:flight&&String(flight.name||''),flightPlaying:!!(flight&&flight.isPlaying),flightCurrentFrame:flight&&typeof flight.getCurrentFrame==='function'?Number(flight.getCurrentFrame()):null,hasFlightRig:!!rig,
    leftWingPose:wingPose(rig&&rig.leftWing&&rig.leftWing.node),rightWingPose:wingPose(rig&&rig.rightWing&&rig.rightWing.node),
    leftWingFallback:!!(rig&&rig.leftWing&&gullWingBindPose.get(rig.leftWing.node)?.fallback),
    rightWingFallback:!!(rig&&rig.rightWing&&gullWingBindPose.get(rig.rightWing.node)?.fallback)
   };
  });
   const npcHierarchy=node=>{const rows=[];let current=node;while(current&&rows.length<12){let isEnabled=null;try{isEnabled=typeof current.isEnabled==='function'?current.isEnabled():current.isVisible!==false;}catch(_){}rows.push({name:String(current.name||current.id||''),className:current.getClassName?.()||current.constructor?.name||'',enabled:isEnabled,visible:current.isVisible!==false,visibility:Number(current.visibility??1),parent:String(current.parent?.name||'')});current=current.parent;}return rows;};
   const describeNpcVisual=(parts,role)=>{
    const root=parts&&parts.root,real=parts&&parts.realHuman||null,fallback=parts&&parts.proceduralFallbackBody||(!real?parts?.body||null:null);
    const body=real?.visualBody||parts?.body||fallback||null;
    const meshes=real&&Array.isArray(real.meshes)?real.meshes:(body&&typeof body.getChildMeshes==='function'?body.getChildMeshes(false):[]);
    const fallbackMeshes=fallback&&typeof fallback.getChildMeshes==='function'?fallback.getChildMeshes(false):[];
    const position=root?.getAbsolutePosition?.()||root?.position||null;
    const playerPosition=player?.root?.getAbsolutePosition?.()||player?.root?.position||null;
    const distanceToPlayer=position&&playerPosition?Math.hypot(position.x-playerPosition.x,position.z-playerPosition.z):null;
    const groups=Array.isArray(real?.groups)?real.groups:[];
    const meshStates=(meshes||[]).slice(0,48).map(mesh=>{
     try{mesh.computeWorldMatrix?.(true);}catch(_){}
     const bounds=mesh?.getBoundingInfo?.()?.boundingBox||null;
     const activeTextures=mesh?.material&&typeof mesh.material.getActiveTextures==='function'?mesh.material.getActiveTextures():[];
     return {name:String(mesh?.name||''),enabled:enabled(mesh),visible:mesh?.isVisible!==false,visibility:Number(mesh?.visibility??1),vertices:Number(mesh?.getTotalVertices?.())||0,
      skinned:!!mesh?.skeleton,bones:mesh?.skeleton?.bones?.length??0,alwaysSelectAsActiveMesh:mesh?.alwaysSelectAsActiveMesh===true,
      worldPosition:(()=>{const p=mesh?.getAbsolutePosition?.();return p?{x:Number(p.x),y:Number(p.y),z:Number(p.z)}:null;})(),
      worldBounds:bounds?{min:{x:Number(bounds.minimumWorld.x),y:Number(bounds.minimumWorld.y),z:Number(bounds.minimumWorld.z)},max:{x:Number(bounds.maximumWorld.x),y:Number(bounds.maximumWorld.y),z:Number(bounds.maximumWorld.z)}}:null,
      material:mesh?.material?.name||null,materialReady:mesh?.material?.isReady?.(mesh)??null,
      textures:(activeTextures||[]).slice(0,16).map(texture=>({name:String(texture?.name||texture?.url||''),ready:texture?.isReady?.()??null}))};
    });
    const visibleMeshCount=meshStates.filter(mesh=>mesh.enabled&&mesh.visible&&mesh.visibility>.01&&mesh.vertices>0).length;
    const realModelReady=!!real&&meshStates.some(mesh=>mesh.vertices>0&&mesh.materialReady!==false);
    const fallbackReady=!!fallback&&fallbackMeshes.some(mesh=>Number(mesh.getTotalVertices?.())>0);
    const renderable=realModelReady||fallbackReady;
    const fallbackVisible=!!fallback&&enabled(fallback)&&fallbackMeshes.some(mesh=>visible(mesh)&&Number(mesh.getTotalVertices?.())>0);
    const realModelVisible=!!real&&enabled(real.visualBody)&&enabled(real.modelRoot)&&visibleMeshCount>0;
    return {name:String(parts?.name||root?.name||''),role,realHuman:!!real,modelType:real?(realModelReady?'glb':'glb-pending'):(fallbackReady?'procedural-fallback':'missing'),
     rootEnabled:enabled(root),bodyEnabled:enabled(body),modelRootEnabled:enabled(real?.modelRoot),visualBodyEnabled:enabled(real?.visualBody),
     realModelReady,fallbackReady,renderable,realModelVisible,fallbackVisible,visualPresent:enabled(root)&&(realModelVisible||fallbackVisible),meshCount:meshStates.length,visibleMeshCount,
     fallbackMeshCount:fallbackMeshes.length,position:position?{x:Number(position.x),y:Number(position.y),z:Number(position.z)}:null,
     distanceToPlayer:Number.isFinite(distanceToPlayer)?Number(distanceToPlayer.toFixed(2)):null,
     rootHierarchy:npcHierarchy(root),modelHierarchy:npcHierarchy(real?.modelRoot||body),
     animationGroups:groups.map(group=>({name:String(group?.name||''),playing:!!group?.isPlaying,currentFrame:typeof group?.getCurrentFrame==='function'?Number(group.getCurrentFrame()):null,targetedAnimations:group?.targetedAnimations?.length??0})),
     activeAnimation:real?.current?.name||null,walkAnimation:real?.walk?.name||null,walkPlaying:!!real?.walk?.isPlaying,
     meshStates};
   };
   window.__ELSN_GET_NPC_VISUAL_DIAGNOSTICS__=()=>({capturedAt:new Date().toISOString(),playerPosition:(()=>{const p=player?.root?.getAbsolutePosition?.()||player?.root?.position;return p?{x:Number(p.x),y:Number(p.y),z:Number(p.z)}:null;})(),
    warriors:(humanEnemyParts||[]).map(parts=>describeNpcVisual(parts,'warrior')),
    civilians:(humanCivilianParts||[]).map(parts=>describeNpcVisual(parts,'civilian')),
    hostileEntities:(enemies||[]).filter(enemy=>enemy&&enemy.parts&&enemy.alive!==false&&enemy.parts.faction!=='player'&&enemy.faction!=='player'&&!enemy.recruited&&!enemy.surrendered).map(enemy=>describeNpcVisual(enemy.parts,'hostile-warrior'))});
   const hostiles=(enemies||[]).filter(e=>e&&e.parts&&e.alive!==false&&e.parts.faction!=='player'&&e.faction!=='player'&&!e.recruited&&!e.surrendered).map(e=>{const p=e.parts,root=p.root,real=p.realHuman,body=real?.visualBody||p.body,meshes=real?.meshes||(body&&body.getChildMeshes?body.getChildMeshes(false):[]),fallback=p.proceduralFallbackBody,fallbackMeshes=fallback&&fallback.getChildMeshes?fallback.getChildMeshes(false):[],visibleMeshCount=(meshes||[]).filter(visible).length+((fallback&&enabled(fallback))?fallbackMeshes.filter(visible).length:0);return {name:String(p.name||''),position:root&&root.position?{x:root.position.x,y:root.position.y,z:root.position.z}:null,rootEnabled:enabled(root),bodyEnabled:enabled(body)||enabled(fallback),visibleMeshCount,meshCount:(meshes||[]).length+((fallback&&enabled(fallback))?fallbackMeshes.length:0),hasRealHuman:!!real,proceduralFallbackVisible:!!(fallback&&enabled(fallback))};});
  return {playerClub:{equipped:String(equippedWeapon||''),holderExists:!!realWeaponHolder,holderEnabled:enabled(realWeaponHolder),groupEnabled:enabled(realWeaponGroups&&realWeaponGroups.club),meshCount:clubMeshes.length,visibleMeshCount:clubMeshes.filter(visible).length,anchor:String(realWeaponAnchorType||''),calibrated:String(realWeaponAnchorType||'')==='club-local-player-anchor',holderParentIsModelPivot:!!(realWeaponHolder&&realWeaponHolder.parent===realPlayerModelPivot),holderHandDistance:clubHolderHandDistance,holderPosition:clubHolderPosition?{x:clubHolderPosition.x,y:clubHolderPosition.y,z:clubHolderPosition.z}:null,handPosition:clubHandPosition?{x:clubHandPosition.x,y:clubHandPosition.y,z:clubHandPosition.z}:null},
   flightController:{
    active:gullFlightRenderState.active===true,
    frameTicks:Number(gullFlightRenderState.frameTicks)||0,
    observerTicks:Number(gullFlightRenderState.observerTicks)||0,
    renderLoopTicks:Number(gullFlightRenderState.renderLoopTicks)||0,
    renderLoopFallbackTicks:Number(gullFlightRenderState.renderLoopFallbackTicks)||0,
    registeredBirds:Number(gullFlightRenderState.registeredBirds)||0,
    registeredBirdIds:Array.isArray(gullFlightRenderState.registeredBirdIds)?gullFlightRenderState.registeredBirdIds.slice(0,8):[],
    updatedBirds:Number(gullFlightRenderState.updatedBirds)||0,
    updateErrors:Number(gullFlightRenderState.updateErrors)||0,
    wingUpdateTicks:Number(gullFlightRenderState.wingUpdateTicks)||0,
    wingUpdateErrors:Number(gullFlightRenderState.wingUpdateErrors)||0,
    emptyFlockTicks:Number(gullFlightRenderState.emptyFlockTicks)||0,
    stalledBirds:Number(gullFlightRenderState.stalledBirds)||0,
    stalledVisualBirds:Number(gullFlightRenderState.stalledVisualBirds)||0,
    movingBirds:Number(gullFlightRenderState.movingBirds)||0,
    worldMatrixRecoveries:Number(gullFlightRenderState.worldMatrixRecoveries)||0,
    ancestorMatrixRecoveries:Number(gullFlightRenderState.ancestorMatrixRecoveries)||0,
    visibilityRecoveries:Number(gullFlightRenderState.visibilityRecoveries)||0,
    lastUpdateSource:String(gullFlightRenderState.lastUpdateSource||''),
    lastSkipReason:String(gullFlightRenderState.lastSkipReason||''),
    lastError:gullFlightRenderState.lastError||null,
    lastWingError:gullFlightRenderState.lastWingError||null
   },
   homeWarriors,gulls,hostiles,playerPosition:player.root&&player.root.position?{x:player.root.position.x,y:player.root.position.y,z:player.root.position.z}:null};
 };
 // The NPC audit is invoked only by Inspector/CI. A first call can initialise the snapshot
 // without requiring a previous call to the broader player/gull diagnostic API.
 window.getGameNpcVisualDiagnostics=()=>{
  if(typeof window.__ELSN_GET_NPC_VISUAL_DIAGNOSTICS__!=='function')window.getGameVisualActorDiagnostics();
  return typeof window.__ELSN_GET_NPC_VISUAL_DIAGNOSTICS__==='function'?window.__ELSN_GET_NPC_VISUAL_DIAGNOSTICS__():null;
 };
"""
    if html.count(world_snapshot_marker) != 1:
        raise SystemExit("No se encontró exactamente una API de copia del diagnóstico para exponer la inspección del mundo.")
    html = html.replace(world_snapshot_marker, world_snapshot_code + "\n" + world_snapshot_marker, 1)

    # Flight watchdog: if Babylon's scene observer is absent/stalled, advance the same gull
    # controller once after the render. This avoids duplicate updates while retaining
    # a deterministic engine-loop fallback and a diagnostic trail for the missed hook.
    gull_render_fallback_marker = "const performanceAuditActive=perfAuditScenario!=='sin seleccionar',perfGpuQuery=performanceAuditActive?beginPerfGpuQuery():null,renderStarted=performance.now();scene.render();lastRenderCpuMs=performance.now()-renderStarted;if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}"
    gull_render_fallback_replacement = "const performanceAuditActive=perfAuditScenario!=='sin seleccionar',perfGpuQuery=performanceAuditActive?beginPerfGpuQuery():null,renderStarted=performance.now(),flightWatch=window.__ELSN_GULL_FLIGHT_RENDER__;if(flightWatch)flightWatch.renderLoopTicks++;try{scene.render();}finally{const flightAfterRender=window.__ELSN_GULL_FLIGHT_RENDER__;if(flightAfterRender&&flightAfterRender.lastUpdateRenderLoopTick!==flightAfterRender.renderLoopTicks){const fallbackAt=performance.now()*.001;try{updateAmbientGullFlight(fallbackAt,'engine-render-loop-fallback');}catch(error){flightAfterRender.updateErrors++;flightAfterRender.lastError=String(error&&error.message||error).slice(0,300);}updateGullWingFlapPoseSafe(fallbackAt,'engine-render-loop-fallback');flightAfterRender.renderLoopFallbackTicks++;}}lastRenderCpuMs=performance.now()-renderStarted;if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}"
    if html.count(gull_render_fallback_marker) != 1:
        raise SystemExit("No se encontró exactamente el render principal donde instalar el watchdog de vuelo.")
    html = html.replace(gull_render_fallback_marker, gull_render_fallback_replacement, 1)



    # 0.6.309: time every existing world-update phase without changing its work or cadence.
    phase_update_marker = "function update(dt){"
    phase_timing_helpers = r"""const worldPhaseTimingStats=Object.create(null);
let worldPhaseTimingCurrent='',worldPhaseTimingStartedAt=0;
function flushWorldPhaseTiming(now){
 if(!worldPhaseTimingCurrent||worldPhaseTimingStartedAt<=0)return;
 const elapsed=Math.max(0,now-worldPhaseTimingStartedAt);
 let row=worldPhaseTimingStats[worldPhaseTimingCurrent];
 if(!row)row=worldPhaseTimingStats[worldPhaseTimingCurrent]={samples:0,lastMs:0,totalMs:0,meanMs:0,maxMs:0,samplesMs:new Float32Array(120),sampleCursor:0,sampleCount:0};
 row.samples++;row.lastMs=elapsed;row.totalMs+=elapsed;row.meanMs=row.totalMs/row.samples;row.maxMs=Math.max(row.maxMs,elapsed);
 row.samplesMs[row.sampleCursor]=elapsed;row.sampleCursor=(row.sampleCursor+1)%row.samplesMs.length;row.sampleCount=Math.min(row.samplesMs.length,row.sampleCount+1);
}
function setWorldUpdatePhase(value){
 const nextPhase=String(value||'unknown');
 const now=performance.now();
 if(nextPhase!==worldPhaseTimingCurrent){flushWorldPhaseTiming(now);worldPhaseTimingCurrent=nextPhase;worldPhaseTimingStartedAt=now;}
 worldUpdatePhase=nextPhase;
}
function finishWorldPhaseTiming(){
 flushWorldPhaseTiming(performance.now());worldPhaseTimingCurrent='';worldPhaseTimingStartedAt=0;
}
function getWorldPhaseTimingSnapshot(){
 const snapshot={};
 for(const [phase,row] of Object.entries(worldPhaseTimingStats)){
  const values=Array.from(row.samplesMs).slice(0,row.sampleCount).sort((a,b)=>a-b),at=p=>values.length?Number(values[Math.min(values.length-1,Math.floor((values.length-1)*p))].toFixed(3)):null;
  snapshot[phase]={samples:row.samples,lastMs:Number(row.lastMs.toFixed(3)),meanMs:Number(row.meanMs.toFixed(3)),p50Ms:at(.50),p95Ms:at(.95),p99Ms:at(.99),maxMs:Number(row.maxMs.toFixed(3))};
 }
 return snapshot;
}
"""
    if html.count(phase_update_marker) != 1:
        raise SystemExit("No se encontró exactamente una función update(dt) para instrumentar sus fases.")
    html = html.replace(phase_update_marker, phase_timing_helpers + "\n" + phase_update_marker, 1)
    phase_update_start = html.index(phase_update_marker)
    phase_update_end = html.find("\n function startNpcHumanModels()", phase_update_start)
    if phase_update_end < 0:
        raise SystemExit("No se encontró el final delimitado del actualizador del mundo.")
    phase_update_source = html[phase_update_start:phase_update_end]
    phase_assignment_count = len(re.findall(r"worldUpdatePhase\s*=\s*([^;]+);", phase_update_source))
    if phase_assignment_count != 21:
        raise SystemExit(f"Se esperaban 21 transiciones de fase del mundo; se encontraron {phase_assignment_count}.")
    phase_update_source, phase_replacements = re.subn(
        r"worldUpdatePhase\s*=\s*([^;]+);",
        lambda match: "setWorldUpdatePhase(" + match.group(1) + ");",
        phase_update_source,
    )
    if phase_replacements != 21:
        raise SystemExit("No se pudieron instrumentar todas las transiciones de fase del mundo.")
    html = html[:phase_update_start] + phase_update_source + html[phase_update_end:]

    # Split the broad environment/water bucket into its real owners without
    # changing execution order, cadence, quality or the amount of simulation.
    environment_phase_replacements = (
        ("worldUpdateCount++;setWorldUpdatePhase('environment / water');\n  updatePerformanceIslandStreaming(dt);\n  updateActiveIslandGrass(dt);\n  updateManagedWorldShadowCasters();",
         "worldUpdateCount++;setWorldUpdatePhase('environment / island streaming');\n  updatePerformanceIslandStreaming(dt);\n  setWorldUpdatePhase('environment / grass streaming');\n  updateActiveIslandGrass(dt);\n  setWorldUpdatePhase('environment / shadow caster maintenance');\n  updateManagedWorldShadowCasters();",
         "separate island streaming, full-density grass and shadow-caster maintenance"),
        ("habitableAuditAccumulator+=dt;const habitableAuditInterval=onShip ? .5 : 1.5;",
         "setWorldUpdatePhase('environment / settlement integrity');\n  habitableAuditAccumulator+=dt;const habitableAuditInterval=onShip ? .5 : 1.5;",
         "measure settlement integrity audit separately"),
        ("  if(atmosphereSystem)atmosphereSystem.update(dt);",
         "  setWorldUpdatePhase('environment / atmosphere');\n  if(atmosphereSystem)atmosphereSystem.update(dt);",
         "measure atmosphere separately"),
        ("  animateWater(dt);\n  updateWildlife(dt);",
         "  setWorldUpdatePhase('environment / water simulation');\n  animateWater(dt);\n  setWorldUpdatePhase('environment / wildlife simulation');\n  updateWildlife(dt);",
         "separate water simulation from wildlife"),
    )
    for old_phase_code, new_phase_code, phase_label in environment_phase_replacements:
        if html.count(old_phase_code) != 1:
            raise SystemExit(f"No se encontró exactamente una zona para medir {phase_label}.")
        html = html.replace(old_phase_code, new_phase_code, 1)

    performance_report_marker = "waterVertices:waterPositions.length/3}};"
    performance_report_replacement = "waterVertices:waterPositions.length/3},subsystems:{worldPhases:getWorldPhaseTimingSnapshot(),playerGroundNormalSampling:window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__&&typeof window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__==='function'?window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__():null,forestInstancing:typeof window.__ELSN_FOREST_INSTANCING_STATS__==='function'?window.__ELSN_FOREST_INSTANCING_STATS__():null,rockInstancing:typeof window.__ELSN_ROCK_INSTANCING__==='function'?window.__ELSN_ROCK_INSTANCING__():null,preWorldMaintenance:getFrameMaintenanceTimingSnapshot(),atmosphere:window.__ELSN_ATMOSPHERE&&typeof window.__ELSN_ATMOSPHERE.getPerformanceSnapshot==='function'?window.__ELSN_ATMOSPHERE.getPerformanceSnapshot():null,npcDialogue:window.__ELSN_NPC_DIALOGUES__&&typeof window.__ELSN_NPC_DIALOGUES__.getSnapshot==='function'?window.__ELSN_NPC_DIALOGUES__.getSnapshot():null,wildlife:window.__ELSN_WILDLIFE_DIAGNOSTICS__&&typeof window.__ELSN_WILDLIFE_DIAGNOSTICS__.getSnapshot==='function'?window.__ELSN_WILDLIFE_DIAGNOSTICS__.getSnapshot():{requested:wildlifeSpawnSpecs.length,loaded:ambientFauna.length}}};"
    if html.count(performance_report_marker) != 1:
        raise SystemExit("No se encontró el objeto único del informe de rendimiento para añadir métricas por subsistema.")
    html = html.replace(performance_report_marker, performance_report_replacement, 1)

    phase_flush_marker = "  lastWorldUpdateMs=performance.now()-worldUpdateStarted;"
    if html.count(phase_flush_marker) != 1:
        raise SystemExit("No se encontró el límite único de la actualización del mundo para cerrar la medición por fase.")
    html = html.replace(phase_flush_marker, "  finishWorldPhaseTiming();\n" + phase_flush_marker, 1)

    health_phase_marker = "worldUpdateMs:Number(lastWorldUpdateMs.toFixed(2)),renderCpuMs:Number(lastRenderCpuMs.toFixed(2)),"
    health_phase_replacement = health_phase_marker + "preWorldMaintenanceMs:Number(lastPreWorldMaintenanceMs.toFixed(3)),preWorldMaintenanceTimings:getFrameMaintenanceTimingSnapshot(),worldPhaseTimings:getWorldPhaseTimingSnapshot(),mapDrawMs:Number(lastMapDrawMs.toFixed(3)),mapDrawMaxMs:Number(mapDrawMaxMs.toFixed(3)),mapDrawSampleCount,habitableAuditMs:Number(habitableAuditLastMs.toFixed(3)),habitableAuditMaxMs:Number(habitableAuditMaxMs.toFixed(3)),habitableAuditCount,habitableAuditLastCacheHits,habitableAuditLastCacheMisses,"
    if html.count(health_phase_marker) != 1:
        raise SystemExit("No se encontró el objeto runtime único para publicar los tiempos de fase y del minimapa.")
    html = html.replace(health_phase_marker, health_phase_replacement, 1)

    map_clock_pattern = r"let last=performance\.now\(\),mapClock=0,progressClock=0,fpsHudTime=0,fpsHudFrames=0;"
    map_clock_replacement = "let last=performance.now(),mapClock=0,progressClock=0,fpsHudTime=0,fpsHudFrames=0;\n let lastMapDrawMs=0,mapDrawMaxMs=0,mapDrawSampleCount=0;"
    html, map_clock_count = re.subn(map_clock_pattern, map_clock_replacement, html, count=1)
    if map_clock_count != 1:
        raise SystemExit(f"No se encontró un único reloj compatible del bucle para medir el minimapa (encontrados={map_clock_count}).")

    map_draw_marker = "if(mapClock>=mapRefreshInterval){drawMap();mapClock=0;}"
    map_draw_replacement = "if(mapClock>=mapRefreshInterval){const mapDrawStarted=performance.now();drawMap();lastMapDrawMs=performance.now()-mapDrawStarted;mapDrawMaxMs=Math.max(mapDrawMaxMs,lastMapDrawMs);mapDrawSampleCount++;mapClock=0;}"
    if html.count(map_draw_marker) != 1:
        raise SystemExit("No se encontró el único punto de actualización del minimapa; no se cambian sus frecuencias.")
    html = html.replace(map_draw_marker, map_draw_replacement, 1)



    # Cache unchanged structural ground proofs and discover new roofed roots incrementally.
    habitable_registry_marker = r""" const habitableStructureRegistry=[];
 let lastHabitableStructureAudit=null,habitableAuditAccumulator=1.5;"""
    habitable_registry_replacement = r""" const habitableStructureRegistry=[];
 let habitableAuditLastMs=0,habitableAuditMaxMs=0,habitableAuditCount=0,habitableAuditLastCacheHits=0,habitableAuditLastCacheMisses=0;
 let lastHabitableStructureAudit=null,habitableAuditAccumulator=0;"""
    if html.count(habitable_registry_marker) != 1:
        raise SystemExit("No se encontró el registro único de estructuras habitables.")
    html = html.replace(habitable_registry_marker, habitable_registry_replacement, 1)

    cached_evaluator_marker = " function auditHabitableStructures(applyRepairs=true){"
    cached_evaluator_code = r"""  function evaluateHabitableStructureCached(entry){
   const root=entry&&entry.root;
   if(!root||root.isDisposed?.())return evaluateHabitableStructure(entry);
   let p;try{p=root.getAbsolutePosition?root.getAbsolutePosition():root.position;}catch(_){p=root.position;}
   if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z))return evaluateHabitableStructure(entry);
   const island=land[entry.islandIndex],rotationY=Number(root.rotation?.y)||0,scaleX=Number(root.scaling?.x)||1,groundY=Number(ground.position.y)||0;
   const cache=entry.__habitableAuditCache;
   if(cache&&cache.x===p.x&&cache.y===p.y&&cache.z===p.z&&cache.rotationY===rotationY&&cache.scaleX===scaleX&&
      cache.islandIndex===entry.islandIndex&&cache.islandX===(island?island.x:null)&&cache.islandZ===(island?island.z:null)&&cache.islandRadius===(island?island.r:null)&&
      cache.groundY===groundY&&cache.kind===entry.kind&&cache.baseOffset===entry.baseOffset&&cache.footprintRadius===entry.footprintRadius&&
      cache.safeRadiusFactor===entry.safeRadiusFactor&&cache.edgeBuffer===entry.edgeBuffer&&cache.maxRelief===entry.maxRelief&&cache.anchorTolerance===entry.anchorTolerance){
    habitableAuditLastCacheHits++;return cache.result;
   }
   habitableAuditLastCacheMisses++;
   const result=evaluateHabitableStructure(entry);
   entry.__habitableAuditCache={x:p.x,y:p.y,z:p.z,rotationY,scaleX,islandIndex:entry.islandIndex,islandX:island?island.x:null,
    islandZ:island?island.z:null,islandRadius:island?island.r:null,groundY,kind:entry.kind,baseOffset:entry.baseOffset,
    footprintRadius:entry.footprintRadius,safeRadiusFactor:entry.safeRadiusFactor,edgeBuffer:entry.edgeBuffer,
    maxRelief:entry.maxRelief,anchorTolerance:entry.anchorTolerance,result};
   return result;
  }
"""
    if html.count(cached_evaluator_marker) != 1:
        raise SystemExit("No se encontró el punto único para cachear la evaluación de terreno de estructuras.")
    html = html.replace(cached_evaluator_marker, cached_evaluator_code + cached_evaluator_marker, 1)

    audit_start_marker = "  const records=[],camera=scene.activeCamera&&scene.activeCamera.position?scene.activeCamera.position:null,autoRegisteredRoots=[];"
    audit_start_replacement = "  habitableAuditLastCacheHits=0;habitableAuditLastCacheMisses=0;\n" + audit_start_marker
    if html.count(audit_start_marker) != 1:
        raise SystemExit("No se encontró el inicio único de la auditoría de edificios para reiniciar sus contadores.")
    html = html.replace(audit_start_marker, audit_start_replacement, 1)

    evaluation_marker = "let result=evaluateHabitableStructure(entry),root=entry.root;"
    if html.count(evaluation_marker) != 1:
        raise SystemExit("No se encontró la evaluación única de cada estructura para reutilizar sus pruebas estáticas.")
    html = html.replace(evaluation_marker, "let result=evaluateHabitableStructureCached(entry),root=entry.root;", 1)

    audit_call_marker = "habitableAuditAccumulator=0;auditHabitableStructures(true);"
    audit_call_replacement = "habitableAuditAccumulator=0;const habitableAuditStartedAt=performance.now();try{auditHabitableStructures(true);}finally{habitableAuditLastMs=performance.now()-habitableAuditStartedAt;habitableAuditMaxMs=Math.max(habitableAuditMaxMs,habitableAuditLastMs);habitableAuditCount++;}"
    if html.count(audit_call_marker) != 1:
        raise SystemExit("No se encontró la llamada periódica única de la auditoría de estructuras.")
    html = html.replace(audit_call_marker, audit_call_replacement, 1)

    # Recorder telemetry must read scalar water timings, not run the expensive full
    # shoreline/foam geometry audit every 2.5 seconds.
    water_debug_marker = " window.__elSinNombreWaterDebugSnapshot=()=>{\n  const health=typeof window.getGameHealthDebug==='function'?window.getGameHealthDebug():null;"
    water_debug_replacement = """ window.__elSinNombreWaterTelemetrySnapshot=()=>({available:true,timings:{waterLastUpdateMs:Number(waterLastUpdateMs.toFixed(3)),waterLastNormalMs:Number(waterLastNormalMs.toFixed(3)),tidalFoamLastUpdateMs:Number(tidalFoamLastUpdateMs.toFixed(3)),beachUpdateLastMs:Number(beachUpdateLastMs.toFixed(3)),groundDynamicsLastUpdateMs:Number(groundDynamicsLastUpdateMs.toFixed(3))}});
 window.__elSinNombreWaterDebugSnapshot=(healthSnapshot=null)=>{
  const health=healthSnapshot&&typeof healthSnapshot==='object'?healthSnapshot:(typeof window.getGameHealthDebug==='function'?window.getGameHealthDebug():null);"""
    if html.count(water_debug_marker) != 1:
        raise SystemExit("No se encontró el snapshot de agua único para separar telemetría ligera de auditoría visual completa.")
    html = html.replace(water_debug_marker, water_debug_replacement, 1)


    # Deterministic, low-frequency civilian AI: existing actors, terrain and collision grid only.
    npc_behavior_pattern = r"(?ms)^[ \t]*// (?:Villagers walk between short work points|The village brain chooses roles, safe work points and steering; existing Babylon rigs and terrain physics remain authoritative\.).*?^[ \t]*const playerLookAt=playerPos\(\);"
    npc_behavior_replacement = r"""
   // Village NPCs use role schedules, local obstacle steering and bounded social reactions.
   // This reuses the existing actor roots, collision grid, animation clips and LOD cadence.
   const npcVillageBrain=window.ELSN_NPC_VILLAGE_BRAIN;
   const npcBrainRequiredMethods=['createState','chooseMode','chooseGoal','chooseStep','smoothAngle'];
   const npcBrainMissingMethods=npcBrainRequiredMethods.filter(name=>typeof npcVillageBrain?.[name]!=='function');
   const npcBrainHasLocomotion=typeof npcVillageBrain?.computeLocomotion==='function';
   const npcBrainProblemKey=[...npcBrainMissingMethods,...(!npcBrainHasLocomotion?['computeLocomotion:fallback']:[])].join(',');
   const npcBrainDiagnostics=window.__ELSN_NPC_BRAIN_DIAGNOSTICS__||(window.__ELSN_NPC_BRAIN_DIAGNOSTICS__={status:'unknown',missingMethods:[],computeLocomotionFallback:false,lastProblemKey:''});
   npcBrainDiagnostics.status=npcBrainMissingMethods.length?'unavailable':(npcBrainHasLocomotion?'ready':'degraded');
   npcBrainDiagnostics.missingMethods=npcBrainMissingMethods.slice();
   npcBrainDiagnostics.computeLocomotionFallback=!npcBrainHasLocomotion;
   if(npcBrainProblemKey!==npcBrainDiagnostics.lastProblemKey){
    if(npcBrainProblemKey)console.warn('NPC village brain compatibility issue; world update continues.',{missingMethods:npcBrainMissingMethods,computeLocomotionFallback:!npcBrainHasLocomotion});
    npcBrainDiagnostics.lastProblemKey=npcBrainProblemKey;
   }
   const npcBrainRuntime=window.__ELSN_NPC_BRAIN_RUNTIME__||(window.__ELSN_NPC_BRAIN_RUNTIME__=(()=>{
    const fallbackComputeLocomotion=(input,state)=>{
     const c=input||{},s=state||{},dt=Math.min(.12,Math.max(0,Number(c.dt)||0));
     const mode=String(c.mode||'work'),distance=Math.max(0,Number(c.distance)||0);
     const base=Number.isFinite(Number(c.baseSpeed))?Math.max(.05,Number(c.baseSpeed)):.78;
     const desired=mode==='flee'?Math.max(1.25,base*1.48):mode==='social'?.72:mode==='watch'?.34:mode==='rest'?.20:base;
     const moving=c.moving===true&&distance>.04,target=moving?desired:0,accel=target>(Number(s.speed)||0)?3.1:5.4;
     const previous=Number.isFinite(Number(s.speed))?Number(s.speed):0;
     s.speed=previous+(target-previous)*Math.min(1,dt*accel);
     const turn=Math.abs(Number(c.turnAngle)||0),turnScale=1-Math.min(.34,turn/Math.PI*.34),speed=Math.max(0,s.speed*turnScale);
     const gait=!moving||speed<.12?'idle':mode==='flee'?'run':speed>.88?'jog':'walk';
     return Object.freeze({speed,gait,turnRate:gait==='idle'?2.8:(gait==='run'?8.8:7.2),strideScale:gait==='run'?1.22:(gait==='jog'?1.08:1),acceleration:dt>0?(s.speed-previous)/dt:0});
    };
    return Object.freeze({fallbackComputeLocomotion});
   })());
   if(!ambientPeople.__npcEnvironment||elapsed>=Number(ambientPeople.__npcEnvironmentAt||0)){
    let atmosphere=null;
    try{atmosphere=window.__ELSN_ATMOSPHERE&&typeof window.__ELSN_ATMOSPHERE.getState==='function'?window.__ELSN_ATMOSPHERE.getState():null;}catch(_){}
    ambientPeople.__npcEnvironment={night:!!(atmosphere&&Number(atmosphere.night)>=.55),daylight:atmosphere&&Number.isFinite(Number(atmosphere.daylight))?Number(atmosphere.daylight):.5,weather:atmosphere&&atmosphere.weather?String(atmosphere.weather):''};
    ambientPeople.__npcEnvironmentAt=elapsed+2.5;
   }
   const npcEnvironment=ambientPeople.__npcEnvironment;
   const ambientNpcPlayerPosition=playerPos(),playerX=Number(ambientNpcPlayerPosition.x)||0,playerZ=Number(ambientNpcPlayerPosition.z)||0;
   if(npcBrainMissingMethods.length===0)ambientPeople.forEach((npc,i)=>{
    if(!npc||npc.recruited||!npc.parts||!npc.parts.root)return;
    const p=npc.parts.root,npcPosition=p.position;
    if(!worldEntityVisualDue(npc,npcPosition.x,npcPosition.z))return;
    if(!npc.brainState)npc.brainState=npcVillageBrain.createState(npc.parts.name||p.name,npc.parts.variant,elapsed);
    const brain=npc.brainState,homeX=Number(npc.homeX),homeZ=Number(npc.homeZ);
    if(!Number.isFinite(homeX)||!Number.isFinite(homeZ))return;
    const village=villages[npc.villageIndex]||null;
    const dxPlayer=playerX-p.position.x,dzPlayer=playerZ-p.position.z,playerDistanceSq=dxPlayer*dxPlayer+dzPlayer*dzPlayer;
    if(elapsed>=Number(brain.nextThreatScanAt||0)){
     brain.nextThreatScanAt=elapsed+1.1+(Number(brain.seed)%600)/1000;
     let nearestThreat=null,nearestThreatSq=12.5*12.5;
     for(const enemy of enemies){
      if(!enemy||enemy.alive===false||enemy.surrendered===true||enemy.recruited===true)continue;
      const enemyVillage=Number(enemy.villageIndex);
      if(Number.isFinite(enemyVillage)&&enemyVillage===Number(npc.villageIndex))continue;
      const enemyFaction=String(enemy.faction||enemy.parts&&enemy.parts.faction||'enemy').toLowerCase();
      if(enemyFaction==='player'||enemyFaction==='friendly'||enemyFaction==='ally')continue;
      const enemyRoot=enemy.parts&&enemy.parts.root||enemy.root;
      const enemyPosition=enemyRoot&&enemyRoot.position;
      if(!enemyPosition||!Number.isFinite(enemyPosition.x)||!Number.isFinite(enemyPosition.z))continue;
      const tx=enemyPosition.x-p.position.x,tz=enemyPosition.z-p.position.z,d2=tx*tx+tz*tz;
      if(d2<nearestThreatSq){nearestThreatSq=d2;nearestThreat={x:enemyPosition.x,z:enemyPosition.z};}
     }
     brain.threatNearby=!!nearestThreat;
     brain.threatX=nearestThreat?nearestThreat.x:null;
     brain.threatZ=nearestThreat?nearestThreat.z:null;
    }
    const nearPlayer=playerDistanceSq<9.5*9.5;
    const wantedMode=npcVillageBrain.chooseMode({now:elapsed,threatNearby:brain.threatNearby===true,night:npcEnvironment.night,daylight:npcEnvironment.daylight,playerNearby:nearPlayer,claimed:!!(village&&village.claimed)},brain);
    if(wantedMode!==brain.mode){
     if(wantedMode==='flee')brain.threatResponses=(brain.threatResponses||0)+1;
     if(wantedMode==='social')brain.socialApproaches=(brain.socialApproaches||0)+1;
     brain.mode=wantedMode;brain.goalMode='';brain.blockedCount=0;brain.nextDecisionAt=elapsed;
     npc.pause=0;npc.targetX=NaN;npc.targetZ=NaN;
    }
    const oldX=p.position.x,oldZ=p.position.z;
    const roleSpacing=1.55;
    const destinationIsOpen=(x,z)=>{
     if(!tryLandMove(x,z,.43))return false;
     for(const other of ambientPeople){
      if(!other||other===npc||other.recruited||Number(other.villageIndex)!==Number(npc.villageIndex))continue;
      const q=other.parts&&other.parts.root&&other.parts.root.position;if(!q)continue;
      const ox=x-q.x,oz=z-q.z;if(ox*ox+oz*oz<roleSpacing*roleSpacing)return false;
     }
     if(village&&Array.isArray(village.guards))for(const guard of village.guards){
      if(!guard||guard.alive===false||guard.recruited||!guard.parts||!guard.parts.root)continue;
      const q=guard.parts.root.position,ox=x-q.x,oz=z-q.z;
      if(ox*ox+oz*oz<1.30*1.30)return false;
     }
     return true;
    };
    npc.pause=Math.max(0,(Number(npc.pause)||0)-ambientDt);
    const currentGoalDistance=Number.isFinite(npc.targetX)&&Number.isFinite(npc.targetZ)?Math.hypot(npc.targetX-oldX,npc.targetZ-oldZ):Infinity;
    if(currentGoalDistance<.58){
     npc.targetX=NaN;npc.targetZ=NaN;
     npc.pause=Math.max(npc.pause||0,brain.mode==='rest'?rand(4.2,7.0):(brain.mode==='watch'?rand(1.3,2.5):(brain.mode==='social'?rand(1.2,2.1):rand(1.8,3.5))));
    }
    const goalExpired=elapsed>=Number(brain.goalExpiresAt||0);
    const noGoal=!Number.isFinite(npc.targetX)||!Number.isFinite(npc.targetZ)||brain.goalMode!==brain.mode;
    if(npc.pause<=0&&(noGoal||goalExpired||brain.blockedCount>=2)){
     const target=npcVillageBrain.chooseGoal({
      mode:brain.mode,homeX,homeZ,x:oldX,z:oldZ,variant:npc.parts.variant,seed:Number(brain.seed)+Number(brain.replans||0)*29,
      homeAngle:Number(npc.phase||0)*.24,playerX,playerZ,threatX:brain.threatX,threatZ:brain.threatZ
     },(x,z)=>Math.hypot(x-oldX,z-oldZ)>.82&&destinationIsOpen(x,z));
     brain.replans=(brain.replans||0)+1;
     if(target){
      npc.targetX=target.x;npc.targetZ=target.z;brain.goalMode=brain.mode;
      brain.goalExpiresAt=elapsed+(brain.mode==='flee'?4.6:((brain.mode==='social'||brain.mode==='watch')?5.2:8.5));
      brain.blockedCount=0;
     }else{
      brain.blockedCount=Math.min(6,(brain.blockedCount||0)+1);
      brain.goalExpiresAt=elapsed+1.45;
     }
    }
    let moved=0,walking=false;
    if(npc.pause<=0&&Number.isFinite(npc.targetX)&&Number.isFinite(npc.targetZ)){
     const targetDx=npc.targetX-oldX,targetDz=npc.targetZ-oldZ,targetDistance=Math.hypot(targetDx,targetDz);
     if(targetDistance>.42){
      const wantedHeading=Math.atan2(targetDx,targetDz);
      const turnDelta=Math.atan2(Math.sin(wantedHeading-p.rotation.y),Math.cos(wantedHeading-p.rotation.y));
      if(!brain.locomotionState)brain.locomotionState={speed:0};
      const motion=npcBrainHasLocomotion?npcVillageBrain.computeLocomotion({mode:brain.mode,baseSpeed:npc.speed,distance:targetDistance,dt:ambientDt,moving:true,turnAngle:turnDelta},brain.locomotionState):npcBrainRuntime.fallbackComputeLocomotion({mode:brain.mode,baseSpeed:npc.speed,distance:targetDistance,dt:ambientDt,moving:true,turnAngle:turnDelta},brain.locomotionState);
      const pace=motion.speed;
      const step=Math.min(targetDistance,Math.max(.012,pace*ambientDt));
      const move=npcVillageBrain.chooseStep({x:oldX,z:oldZ,targetX:npc.targetX,targetZ:npc.targetZ,step,side:i%2===0?1:-1},(x,z)=>{
       if(!tryLandMove(x,z,.43,oldX,oldZ))return false;
       for(const other of ambientPeople){
        if(!other||other===npc||other.recruited||Number(other.villageIndex)!==Number(npc.villageIndex))continue;
        const q=other.parts&&other.parts.root&&other.parts.root.position;if(!q)continue;
        const ox=x-q.x,oz=z-q.z;if(ox*ox+oz*oz<1.10*1.10)return false;
       }
       if(village&&Array.isArray(village.guards))for(const guard of village.guards){
        if(!guard||guard.alive===false||guard.recruited||!guard.parts||!guard.parts.root)continue;
        const q=guard.parts.root.position,ox=x-q.x,oz=z-q.z;
        if(ox*ox+oz*oz<1.15*1.15)return false;
       }
       if(brain.threatNearby&&Number.isFinite(brain.threatX)&&Number.isFinite(brain.threatZ)){
        const tx=x-brain.threatX,tz=z-brain.threatZ;if(tx*tx+tz*tz<2.05*2.05)return false;
       }
       return true;
      });
      if(move){
       p.position.x=move.x;p.position.z=move.z;
       moved=Math.hypot(move.x-oldX,move.z-oldZ);walking=moved>.004;
       if(walking){
        npc.walkPhase=(npc.walkPhase||0)+moved*(Math.PI*2/(pace>1?2.1:2.40));
        npc.stepDistance=(npc.stepDistance||0)+moved;
        if(npc.stepDistance>=1.20){npc.stepDistance-=1.20;NorseAudio.civilianStep();}
       }
       brain.blockedCount=0;
      }else{
       brain.blockedCount=Math.min(6,(brain.blockedCount||0)+1);
       brain.goalExpiresAt=Math.min(Number(brain.goalExpiresAt)||elapsed+1.2,elapsed+1.2);
      }
     }
    }
    p.position.y=terrainSurfaceAt(p.position.x,p.position.z)+actorGroundOffset(npc.parts);
    let wantedYaw=p.rotation.y;
    if(walking&&moved>.004)wantedYaw=Math.atan2(p.position.x-oldX,p.position.z-oldZ);
    else if((brain.mode==='social'||brain.mode==='watch'||nearPlayer)&&nearPlayer)wantedYaw=Math.atan2(playerX-p.position.x,playerZ-p.position.z);
    else if(Number.isFinite(npc.targetX)&&Number.isFinite(npc.targetZ))wantedYaw=Math.atan2(npc.targetX-p.position.x,npc.targetZ-p.position.z);
    p.rotation.y=npcVillageBrain.smoothAngle(p.rotation.y,wantedYaw,ambientDt,walking?7.6:3.2);
    npc.parts.actualMoveSpeed=ambientDt>0?moved/ambientDt:0;
    animateViking(npc.parts,npc.walkPhase||0,walking,'walk',false);
   });
"""
    if re.search(npc_behavior_pattern, html):
        html, npc_behavior_count = re.subn(
            npc_behavior_pattern, lambda _match: npc_behavior_replacement + "   const playerLookAt=playerPos();",
            html, count=1
        )
        if npc_behavior_count != 1:
            raise SystemExit(f"Se esperaba una sustitución de comportamiento NPC; se realizaron {npc_behavior_count}.")
    elif ("npcVillageBrain.chooseMode" in html and "npcVillageBrain.chooseStep" in html
          and "npcVillageBrain.computeLocomotion" in html):
        # A previously transformed build may already contain the complete NPC brain.
        print("OK: el cerebro avanzado de aldeanos ya está integrado en el código fuente.")
    else:
        raise SystemExit("No se encontró un bloque NPC conocido: ni el movimiento anterior ni el cerebro de aldeanos integrado.")

    # Render the ocean surface and its analytical normals in the vertex shader.
    # The CPU waterHeight() function remains the authoritative sampler for ships,
    # buoys, shoreline solving and the existing foam/backwash simulation.
    water_geometry_marker = "const waterBase=ground.getVerticesData(B.VertexBuffer.PositionKind).slice(),waterPositions=waterBase.slice(),waterIndices=ground.getIndices(),waterNormals=new Float32Array(waterBase.length);"
    if html.count(water_geometry_marker) != 1:
        raise SystemExit("No se encontró la única malla oceánica para migrar su deformación a GPU.")
    html = html.replace(water_geometry_marker, "const waterBase=ground.getVerticesData(B.VertexBuffer.PositionKind).slice();", 1)

    water_color_cache_marker = "const oceanDepthVertexColors=new Float32Array((waterBase.length/3)*4),oceanDepthBaseColors=new Float32Array((waterBase.length/3)*4);"
    if html.count(water_color_cache_marker) != 1:
        raise SystemExit("No se encontró el almacenamiento de color base del océano.")
    html = html.replace(water_color_cache_marker, "const oceanDepthVertexColors=new Float32Array((waterBase.length/3)*4);", 1)
    if html.count("  oceanDepthBaseColors.set(oceanDepthVertexColors);\n") != 1:
        raise SystemExit("No se encontró la copia única de colores base del océano.")
    html = html.replace("  oceanDepthBaseColors.set(oceanDepthVertexColors);\n", "", 1)

    water_grid_pattern = r"const waterGridSize=waterSubdivisions\+1,(WATER_DETAIL_RADIUS=isPerformanceMode\?.*?),WATER_DETAIL_RADIUS_SQ=WATER_DETAIL_RADIUS\*WATER_DETAIL_RADIUS,WATER_DETAIL_FADE_START_SQ=WATER_DETAIL_RADIUS_SQ\*\.55;\n const waterPositionBuffer=[^\n]+\n"
    html, water_grid_count = re.subn(
        water_grid_pattern,
        r"const \1,WATER_DETAIL_RADIUS_SQ=WATER_DETAIL_RADIUS*WATER_DETAIL_RADIUS,WATER_DETAIL_FADE_START_SQ=WATER_DETAIL_RADIUS_SQ*.55;\n",
        html,
        count=1,
    )
    if water_grid_count != 1:
        raise SystemExit("No se pudo sustituir el almacenamiento de vértices dinámicos del océano.")

    water_debug_start_marker = " // Instrumentación de solo lectura. Solo reserva buffers de muestreo en ?debug=1 o ?test=1."
    water_debug_end_marker = " function recordWaterCoastSolverDiagnostic("
    water_debug_start = html.find(water_debug_start_marker)
    water_debug_end = html.find(water_debug_end_marker, water_debug_start)
    if water_debug_start < 0 or water_debug_end <= water_debug_start:
        raise SystemExit("No se encontró el bloque de auditoría de vértices del agua.")
    water_debug_replacement = r""" const createWaterCoastSolverStats=()=>({samples:0,bracketFailures:0,finiteResiduals:0,converged:0,lastResidualMeters:null,maxResidualMeters:0,totalMs:0,lastMs:0,maxMs:0});
 const waterDebugSolverStats=coastalDiagnosticsEnabled?Object.assign(createWaterCoastSolverStats(),{initial:createWaterCoastSolverStats(),animated:createWaterCoastSolverStats()}):null;
 function getWaterVertexAgreementDiagnostics(){
  const gpu=window.__ELSN_WATER_GPU__||null;
  return {
   implemented:!!(gpu&&gpu.enabled),
   mode:gpu&&gpu.mode||'unavailable',
   requested:0,sampled:0,meanAbsErrorMeters:null,p95AbsErrorMeters:null,maxAbsErrorMeters:null,
   gpuReadback:false,meshVertexCount:waterBase.length/3,
   cpuMeshVertexEvaluations:0,dynamicPositionUploads:0,dynamicNormalUploads:0,
   comparison:'El vertex shader evalúa las mismas siete ondas y la envolvente analítica. No se fuerza una lectura GPU-CPU que sincronice y bloquee la canalización.'
  };
 }
"""
    html = html[:water_debug_start] + water_debug_replacement + html[water_debug_end:]

    # Remove the per-vertex phase cache; keep the canonical analytic height function.
    water_wave_cache_start = html.find(" const WATER_WAVE_STRIDE=")
    water_wave_cache_end = html.find(" function waterHeightFromWaveValues(", water_wave_cache_start)
    if water_wave_cache_start < 0 or water_wave_cache_end <= water_wave_cache_start:
        raise SystemExit("No se encontró la tabla CPU de fases del oleaje.")
    html = html[:water_wave_cache_start] + html[water_wave_cache_end:]

    water_normals_init = " for(let i=0;i<waterNormals.length;i+=3)waterNormals[i+1]=1;\n"
    if html.count(water_normals_init) != 1:
        raise SystemExit("No se encontró la inicialización única de las normales CPU obsoletas.")
    html = html.replace(water_normals_init, "", 1)

    water_far_cpu_start = html.find(" function waterFarHeightAtVertex(")
    water_clock_marker = "let oceanTime=0,waterAccumulator=0,waterNormalAccumulator=0,waterFarAccumulator=0,tidalFoamAccumulator=0,tidalFoamWorkPending=false,tidalFoamWorkElapsed=0;"
    water_clock_start = html.find(water_clock_marker, water_far_cpu_start)
    if water_far_cpu_start < 0 or water_clock_start <= water_far_cpu_start:
        raise SystemExit("No se encontró el bloque completo de deformación CPU y normales del océano.")
    water_clock_replacement = "let waterFocusX=NaN,waterFocusZ=NaN,waterLastUpdatedVertices=0,waterLastUploadedVertices=0,waterLastUploadBytes=0,waterLastUpdateMs=0,waterLastNormalMs=0;\n let oceanTime=0,tidalFoamAccumulator=0,tidalFoamWorkPending=false,tidalFoamWorkElapsed=0;"
    html = html[:water_far_cpu_start] + water_clock_replacement + html[water_clock_start+len(water_clock_marker):]

    water_cadence_pattern = r"\n const waterVertexStep=[^\n]+\n const waterNormalStep=[^\n]+\n const waterFarStep=[^\n]+\n"
    html, water_cadence_count = re.subn(water_cadence_pattern, "\n", html, count=1)
    if water_cadence_count != 1:
        raise SystemExit("No se encontraron las tres cadencias de deformación CPU que ya no necesita el mar GPU.")

    water_gpu_install_marker = " function createVesselFloatState(){"
    water_gpu_code = r""" // La misma superficie analítica se evalúa en GPU para todos los vértices visibles.
 // El atributo costero se calcula una sola vez; no se envían posiciones ni normales cada fotograma.
 ground.setVerticesData('norseWaterCoastalCap',waterCoastalCapStrength,false,1);
 class NordicWaterGpuPlugin extends B.MaterialPluginBase{
  constructor(material){super(material,'NordicWaterGpu',210,{NORSE_WATER_GPU:true});this._lastUniformBuffer=null;this._lastUniformFrame=-1;this._enable(true);}
  getClassName(){return 'NordicWaterGpuPlugin';}
  isCompatible(shaderLanguage){return shaderLanguage===B.ShaderLanguage.GLSL;}
  prepareDefines(defines){defines.NORSE_WATER_GPU=true;}
  getAttributes(attributes){attributes.push('norseWaterCoastalCap');}
  getUniforms(){
   return {ubo:[
    {name:'norseWaterTime',size:1,type:'float'},{name:'norseWaterFocus',size:2,type:'vec2'},
    {name:'norseWaterDetailRadiusSq',size:1,type:'float'},{name:'norseWaterDetailEnabled',size:1,type:'float'},
    {name:'norseWaterTideOffset',size:1,type:'float'},{name:'norseWaterSeaLevel',size:1,type:'float'},
    {name:'norseWaterCrestStrength',size:1,type:'float'},{name:'norseWaterShortScale',size:1,type:'float'}
   ],vertex:'#ifdef NORSE_WATER_GPU\nuniform float norseWaterTime;\nuniform vec2 norseWaterFocus;\nuniform float norseWaterDetailRadiusSq;\nuniform float norseWaterDetailEnabled;\nuniform float norseWaterTideOffset;\nuniform float norseWaterSeaLevel;\nuniform float norseWaterCrestStrength;\nuniform float norseWaterShortScale;\n#endif'};
  }
  _bindWater(uniformBuffer){
   if(!uniformBuffer||typeof uniformBuffer.updateFloat!=='function')return;
   const frameId=typeof scene.getFrameId==='function'?scene.getFrameId():NaN;
   if(Number.isFinite(frameId)&&this._lastUniformBuffer===uniformBuffer&&this._lastUniformFrame===frameId)return;
   const focusX=Number.isFinite(waterFocusX)?waterFocusX:(scene.activeCamera&&scene.activeCamera.position?scene.activeCamera.position.x:(onShip?ship.position.x:player.root.position.x));
   const focusZ=Number.isFinite(waterFocusZ)?waterFocusZ:(scene.activeCamera&&scene.activeCamera.position?scene.activeCamera.position.z:(onShip?ship.position.z:player.root.position.z));
   uniformBuffer.updateFloat('norseWaterTime',oceanTime);
   if(typeof uniformBuffer.updateFloat2==='function')uniformBuffer.updateFloat2('norseWaterFocus',focusX,focusZ);
   uniformBuffer.updateFloat('norseWaterDetailRadiusSq',WATER_DETAIL_RADIUS_SQ);
   uniformBuffer.updateFloat('norseWaterDetailEnabled',coastalDiagnosticOverrides.disableNearWaterDetail?0:1);
   uniformBuffer.updateFloat('norseWaterTideOffset',tideOffsetAt(oceanTime));
   uniformBuffer.updateFloat('norseWaterSeaLevel',Number(ground.position.y)||0);
   uniformBuffer.updateFloat('norseWaterCrestStrength',Number(oceanDepthSettings.waveCrestStrength)||0);
   uniformBuffer.updateFloat('norseWaterShortScale',coastalDiagnosticOverrides.disableShortVertexWaves?0:1);
   this._lastUniformBuffer=uniformBuffer;this._lastUniformFrame=frameId;
  }
  bindForSubMesh(uniformBuffer){this._bindWater(uniformBuffer);}
  hardBindForSubMesh(uniformBuffer){this._bindWater(uniformBuffer);}
  getCustomCode(shaderType,shaderLanguage){
   if(shaderType!=='vertex'||shaderLanguage!==B.ShaderLanguage.GLSL)return null;
   return {
    CUSTOM_VERTEX_DEFINITIONS:'attribute float norseWaterCoastalCap;',
    CUSTOM_VERTEX_UPDATE_POSITION:
     '#ifdef NORSE_WATER_GPU\n'+
     'float nwX=positionUpdated.x;float nwZ=positionUpdated.z;\n'+
     'float nwSlopeX=0.0;float nwSlopeZ=0.0;float nwDetailSlopeX=0.0;float nwDetailSlopeZ=0.0;\n'+
     
     'float nwDx=nwX-norseWaterFocus.x;float nwDz=nwZ-norseWaterFocus.y;\n'+
     'float nwDistanceSq=nwDx*nwDx+nwDz*nwDz;\n'+
     'float nwFadeT=clamp((norseWaterDetailRadiusSq-nwDistanceSq)/max(0.0001,norseWaterDetailRadiusSq*0.45),0.0,1.0);\n'+
     'float nwFade=nwFadeT*nwFadeT*(3.0-2.0*nwFadeT)*norseWaterDetailEnabled;\n'+
     'float nwFadeDx=0.0;float nwFadeDz=0.0;\n'+
     'if(nwFadeT>0.0&&nwFadeT<1.0&&norseWaterDetailEnabled>0.5){nwFadeDx=6.0*nwFadeT*(1.0-nwFadeT)*(-2.0*nwDx)/max(0.0001,norseWaterDetailRadiusSq*0.45);nwFadeDz=6.0*nwFadeT*(1.0-nwFadeT)*(-2.0*nwDz)/max(0.0001,norseWaterDetailRadiusSq*0.45);}\n'+
     'float nwP0=nwX*0.014+nwZ*0.018+norseWaterTime*0.48;\n'+
     'float nwP1=nwX*0.024+nwZ*0.018+norseWaterTime*0.82;\n'+
     'float nwP2=nwX*(-0.018)+nwZ*0.036-norseWaterTime*0.73;\n'+
     'float nwP3=nwX*0.066+nwZ*0.044+norseWaterTime*1.28;\n'+
     'float nwP4=nwX*0.145-nwZ*0.145-norseWaterTime*1.82;\n'+
     'float nwP5=nwX*(0.76*0.185)+nwZ*(-1.13*0.185)+norseWaterTime*2.15;\n'+
     'float nwP6=nwX*0.235+nwZ*0.18+norseWaterTime*2.8;\n'+
     'float nwS0=sin(nwP0);float nwC0=cos(nwP0);\n'+
     'float nwS1=sin(nwP1);float nwC1=cos(nwP1);\n'+
     'float nwS2=sin(nwP2);float nwC2=cos(nwP2);\n'+
     'float nwS3=sin(nwP3);float nwC3=cos(nwP3);\n'+
     'float nwS4=sin(nwP4);float nwC4=cos(nwP4);\n'+
     'float nwS5=sin(nwP5);float nwC5=cos(nwP5);\n'+
     'float nwS6=sin(nwP6);float nwC6=cos(nwP6);\n'+
     'float nwBase=nwS0*0.145+nwS1*0.365+nwS2*0.275;\n'+
     'float nwDetail=nwS3*0.185+nwS4*0.105+nwS5*0.064+nwS6*0.040;\n'+
     'float nwS3Positive=max(0.0,nwS3);float nwS4Positive=max(0.0,nwS4);\n'+
     'float nwS3Squared=nwS3Positive*nwS3Positive;float nwS4Squared=nwS4Positive*nwS4Positive;\n'+
     'float nwS3Cubed=nwS3Squared*nwS3Positive;float nwS4Cubed=nwS4Squared*nwS4Positive;\n'+
     'float nwCrest=nwS3Cubed*0.072*norseWaterCrestStrength;\n'+
     'float nwShortCrest=nwS4Cubed*0.044*norseWaterCrestStrength;\n'+
     'float nwDetailTotal=nwDetail+nwCrest+nwShortCrest;\n'+
     'float nwHeight=norseWaterTideOffset+nwBase+nwDetailTotal*nwFade*norseWaterShortScale;\n'+
     'float nwCap=norseWaterSeaLevel+0.38;float nwCoast=clamp(norseWaterCoastalCap,0.0,1.0);\n'+
     'positionUpdated.y=mix(nwHeight,min(nwHeight,nwCap),nwCoast);\n'+
     'nwSlopeX=nwC0*0.014*0.145+nwC1*0.024*0.365+nwC2*(-0.018)*0.275;\n'+
     'nwSlopeZ=nwC0*0.018*0.145+nwC1*0.018*0.365+nwC2*0.036*0.275;\n'+
     'nwDetailSlopeX=nwC3*0.066*0.185+nwC4*0.145*0.105+nwC5*(0.76*0.185)*0.064+nwC6*0.235*0.040;\n'+
     'nwDetailSlopeZ=nwC3*0.044*0.185+nwC4*(-0.145)*0.105+nwC5*(-1.13*0.185)*0.064+nwC6*0.18*0.040;\n'+
     'nwDetailSlopeX+=3.0*nwS3Squared*nwC3*0.066*0.072*norseWaterCrestStrength+3.0*nwS4Squared*nwC4*0.145*0.044*norseWaterCrestStrength;\n'+
     'nwDetailSlopeZ+=3.0*nwS3Squared*nwC3*0.044*0.072*norseWaterCrestStrength+3.0*nwS4Squared*nwC4*(-0.145)*0.044*norseWaterCrestStrength;\n'+
     'nwSlopeX+=(nwDetailSlopeX*nwFade+nwDetailTotal*nwFadeDx)*norseWaterShortScale;\n'+
     'nwSlopeZ+=(nwDetailSlopeZ*nwFade+nwDetailTotal*nwFadeDz)*norseWaterShortScale;\n'+
     'if(nwHeight>nwCap){nwSlopeX*=1.0-nwCoast;nwSlopeZ*=1.0-nwCoast;}\n'+
     '#ifdef VERTEXCOLOR\n'+
     'float nwInDetail=1.0-step(norseWaterDetailRadiusSq,nwDistanceSq);\n'+
     'float nwCrestLight=min(0.34,(nwS3Cubed*0.25+nwS4Cubed*0.09)*norseWaterCrestStrength*nwInDetail);\n'+
     'colorUpdated.rgb=min(vec3(1.0),colorUpdated.rgb*(vec3(1.0)+vec3(nwCrestLight,nwCrestLight*0.92,nwCrestLight*0.78)));\n'+
     '#endif\n'+
     '#endif',
    CUSTOM_VERTEX_UPDATE_NORMAL:
     '#ifdef NORSE_WATER_GPU\n'+
     '#ifdef NORMAL\n'+
     'normalUpdated=normalize(vec3(-nwSlopeX,1.0,-nwSlopeZ));\n'+
     '#endif\n'+
     '#endif'
   };
  }
 }
 const waterGpuPlugin=new NordicWaterGpuPlugin(M.water);
 window.__ELSN_WATER_GPU__={
  enabled:true,mode:'gpu-vertex-displacement',shader:'seven-wave-analytic',
  meshVertexCount:waterBase.length/3,coastalCapAttribute:'norseWaterCoastalCap',
  cpuMeshVertexEvaluations:0,dynamicPositionUploads:0,dynamicNormalUploads:0,dynamicColorUploads:0,
  analyticGameplaySampler:'waterHeight',shorelineSolver:'preserved',vesselFloat:'preserved',
  tidalFoam:'preserved',mirrorReflection:'preserved',gpuReadback:false,
  materialReady:()=>!!M.water.isReady(ground,false)
 };
"""
    if html.count(water_gpu_install_marker) != 1:
        raise SystemExit("No se encontró el punto único tras el límite costero del océano.")
    html = html.replace(water_gpu_install_marker, water_gpu_code + water_gpu_install_marker, 1)

    water_animation_start = html.find(" function animateWater(dt){")
    water_foam_start = html.find("  if(foamWorkDue){", water_animation_start)
    water_animation_end = html.find("\n function rand(a,b)", water_animation_start)
    if water_animation_start < 0 or water_foam_start <= water_animation_start or water_animation_end <= water_foam_start:
        raise SystemExit("No se encontró el bloque único de animación y espuma del agua.")
    water_animation_tail = html[water_foam_start:water_animation_end]
    water_texture_marker = "\nM.water.diffuseTexture.uOffset="
    water_texture_start = water_animation_tail.find(water_texture_marker)
    if water_texture_start < 0:
        raise SystemExit("No se encontró la animación de texturas del agua.")
    water_foam_update = water_animation_tail[:water_texture_start]
    # The final GPU-water replacement is assembled from a captured slice. Reapply the
    # active-island guard to that exact emitted slice, so later code generation cannot
    # accidentally restore a per-frame loop over all 13 cached foam meshes.
    active_foam_update_marker = """for(const foam of tidalFoamMeshes){
   const {island,segments,rows,cols,radialOffsets,positions,colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh"""
    active_foam_update_replacement = """for(const foam of tidalFoamMeshes){
   if(foam.index!==activeTidalFoamIslandIndex)continue;
   const {island,segments,rows,cols,radialOffsets,positions,colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh"""
    if "if(foam.index!==activeTidalFoamIslandIndex)continue;" not in water_foam_update:
        if water_foam_update.count(active_foam_update_marker) != 1:
            raise SystemExit("No se encontró el bucle único de espuma activa dentro del bloque GPU final.")
        water_foam_update = water_foam_update.replace(active_foam_update_marker,active_foam_update_replacement,1)
    water_animation_replacement = r""" function animateWater(dt){
  const frameStep=Math.max(0,Number(dt)||0);
  oceanTime+=frameStep;
  const activeCamera=scene.activeCamera,focus=activeCamera&&activeCamera.position?activeCamera.position:(onShip?ship.position:player.root.position);
  const fx=Number(focus.x)||0,fz=Number(focus.z)||0,focusDx=fx-waterFocusX,focusDz=fz-waterFocusZ;
  if(!Number.isFinite(waterFocusX)||focusDx*focusDx+focusDz*focusDz>=576){waterFocusX=fx;waterFocusZ=fz;}
  syncActiveBeachIsland();
  syncActiveTidalFoamIsland();
  syncNordicWaterReflectionIsland();
  tidalFoamAccumulator+=frameStep;
  const foamDue=!tidalFoamWorkPending&&tidalFoamAccumulator>=TIDAL_FOAM_UPDATE_STEP;
  if(foamDue){tidalFoamWorkElapsed=tidalFoamAccumulator;tidalFoamAccumulator=0;tidalFoamWorkPending=true;const activeFoam=tidalFoamMeshes.find(foam=>foam.index===activeTidalFoamIslandIndex);if(activeFoam)activeFoam._norseUpdateColumn=0;}
  const foamWorkDue=tidalFoamWorkPending,foamElapsed=foamWorkDue?tidalFoamWorkElapsed:0;
  waterLastUpdatedVertices=0;waterLastUploadedVertices=0;waterLastUploadBytes=0;waterLastNormalMs=0;
  const workStart=performance.now();
""" + water_foam_update + r"""
  if(M.water.diffuseTexture){M.water.diffuseTexture.uOffset=(oceanTime*.010)%1;M.water.diffuseTexture.vOffset=(oceanTime*.007)%1;}
  if(M.water.bumpTexture){M.water.bumpTexture.uOffset=(oceanTime*.0078)%1;M.water.bumpTexture.vOffset=(-oceanTime*.0058)%1;}
  waterLastUpdateMs=performance.now()-workStart;
 }"""
    html = html[:water_animation_start] + water_animation_replacement + html[water_animation_end:]

    # The GPU water renderer no longer uses the retired CPU vertex/normal accumulators.
    # Inspector and debug controls drive the current shader clock and shoreline foam only.
    water_tide_button_old = "debugForcedTideOffset=value;waterAccumulator=waterVertexStep;waterFarAccumulator=waterFarStep;waterNormalAccumulator=waterNormalStep;animateWater(1/60);refreshDiagnostics();"
    water_tide_button_new = "debugForcedTideOffset=value;tidalFoamAccumulator=Math.max(tidalFoamAccumulator,TIDAL_FOAM_UPDATE_STEP);animateWater(1/60);refreshDiagnostics();"
    if html.count(water_tide_button_old) != 1:
        raise SystemExit("The debug tide button still needs a unique GPU-compatible update path.")
    html = html.replace(water_tide_button_old, water_tide_button_new, 1)

    water_test_state_old = "waterAccumulator=waterVertexStep;waterNormalAccumulator=waterNormalStep;waterFarAccumulator=waterFarStep;tidalFoamAccumulator=TIDAL_FOAM_UPDATE_STEP;"
    water_test_state_new = "tidalFoamAccumulator=Math.max(tidalFoamAccumulator,TIDAL_FOAM_UPDATE_STEP);"
    if html.count(water_test_state_old) != 1:
        raise SystemExit("The test water-state setter still references removed CPU water accumulators.")
    html = html.replace(water_test_state_old, water_test_state_new, 1)

    water_near_detail_old = "waterAccumulator=waterVertexStep;waterNormalAccumulator=waterNormalStep;"
    water_near_detail_new = "animateWater(0);"
    if html.count(water_near_detail_old) != 1:
        raise SystemExit("The near-water diagnostic toggle still references removed CPU water accumulators.")
    html = html.replace(water_near_detail_old, water_near_detail_new, 1)

    retired_water_symbols = (
        "waterAccumulator", "waterNormalAccumulator", "waterFarAccumulator",
        "waterVertexStep", "waterNormalStep", "waterFarStep"
    )
    remaining_water_symbols = [symbol for symbol in retired_water_symbols if symbol in html]
    if remaining_water_symbols:
        raise SystemExit("Retired CPU water symbols remain in the generated GPU runtime: " + ", ".join(remaining_water_symbols))



    water_perf_vertices_marker = "waterVertices:waterPositions.length/3"
    if html.count(water_perf_vertices_marker) != 1:
        raise SystemExit("No se encontró el contador del agua en la auditoría de rendimiento.")
    html = html.replace(water_perf_vertices_marker, "waterVertices:waterBase.length/3", 1)

    water_coast_diagnostics_marker = "waterTotalVertices:waterPositions.length/3,waterPhaseCacheVertices:waterWaveBasis.length/WATER_WAVE_STRIDE"
    if html.count(water_coast_diagnostics_marker) != 1:
        raise SystemExit("No se encontró el diagnóstico de buffers antiguos del océano.")
    html = html.replace(
        water_coast_diagnostics_marker,
        "waterTotalVertices:waterBase.length/3,waterPhaseCacheVertices:0,waterGpuMode:(window.__ELSN_WATER_GPU__&&window.__ELSN_WATER_GPU__.mode)||'unavailable'",
        1
    )

    water_gpu_required_markers = (
        "function waterHeight(x,z,t=oceanTime,detailFade)",
        "window.NorseCoastalInteraction.writeWaterOpticalTint(physicalDepth,oceanDepthVertexColors,index,transition)",
        "ground.setVerticesData('norseWaterCoastalCap',waterCoastalCapStrength,false,1)",
        "class NordicWaterGpuPlugin extends B.MaterialPluginBase",
        "CUSTOM_VERTEX_UPDATE_POSITION",
        "CUSTOM_VERTEX_UPDATE_NORMAL",
        "positionUpdated.y=mix(nwHeight,min(nwHeight,nwCap),nwCoast)",
        "normalUpdated=normalize(vec3(-nwSlopeX,1.0,-nwSlopeZ))",
        "window.__ELSN_WATER_GPU__",
        "syncNordicWaterReflectionIsland()",
        "if(foamWorkDue){",
        "M.water.diffuseTexture.uOffset=(oceanTime*.010)%1",
        "waterLastUploadBytes=0;waterLastNormalMs=0;",
    )
    missing_water_gpu_markers = [marker for marker in water_gpu_required_markers if marker not in html]
    if missing_water_gpu_markers:
        raise SystemExit("El nuevo renderer GPU de agua está incompleto: " + ", ".join(missing_water_gpu_markers))
    if any(marker in html for marker in ("waterPositions", "waterNormals", "waterIndices", "waterWaveBasis", "waterPositionBuffer", "waterNormalBuffer", "oceanDepthBaseColors")):
        raise SystemExit("Quedan buffers/cachés CPU obsoletos en el renderer de agua.")

    # Validate the transformed runtime too; the earlier syntax check runs before these patches.
    transformed_scripts = re.findall(r"<script\b[^>]*>(.*?)</script\s*>", html, flags=re.IGNORECASE | re.DOTALL)
    transformed_inline_scripts = [block for block in transformed_scripts if block.strip()]
    with tempfile.TemporaryDirectory(prefix="norse-js-transformed-check-") as temp_dir:
        transformed_file = Path(temp_dir) / "game-inline-transformed.js"
        transformed_file.write_text("\n".join(transformed_inline_scripts), encoding="utf-8")
        transformed_check = subprocess.run([node, "--check", str(transformed_file)], capture_output=True, text=True)
        if transformed_check.returncode != 0:
            transformed_lines = transformed_file.read_text(encoding="utf-8").splitlines()
            error_line = None
            for stderr_line in transformed_check.stderr.splitlines():
                if "game-inline-transformed.js:" not in stderr_line:
                    continue
                match = re.search(r":(\d+)(?::\d+)?\s*$", stderr_line)
                if match:
                    error_line = int(match.group(1))
                    break
            context = ""
            if error_line is not None:
                start_line = max(1, error_line - 12)
                end_line = min(len(transformed_lines), error_line + 12)
                context = "\n--- Contexto del JavaScript transformado ---\n" + "\n".join(
                    f"{line_number}: {transformed_lines[line_number - 1]}"
                    for line_number in range(start_line, end_line + 1)
                )
            raise SystemExit(
                "JavaScript sintácticamente inválido después de aplicar las correcciones costeras:\n"
                + transformed_check.stderr + context
            )
    print("OK submerged seabed profile is applied once; 5 cm cross-mesh continuity audit is installed and syntax-checked.")

    # A tiny, unobtrusive build label matching the loading screen's muted gold typography.
    version_label = (
        f'<span id="game-build-version" aria-label="Versión {game_version}" '
        f'title="EL SIN NOMBRE · versión {game_version}">v{game_version}</span>'
    )
    version_label_style = (
        '<style id="game-build-version-style">'
        '#game-build-version{position:fixed;right:11px;bottom:calc(env(safe-area-inset-bottom,0px) + 7px);'
        'z-index:2147483000;pointer-events:none;user-select:none;white-space:nowrap;'
        'font:600 7px/1.2 system-ui,sans-serif;letter-spacing:.19em;'
        'color:rgba(226,196,135,.58);text-shadow:0 1px 3px rgba(0,0,0,.9)}'
        '</style>'
    )
    if 'id="game-build-version"' in html or 'id="game-build-version-style"' in html:
        raise SystemExit("La etiqueta de versión ya existe en el HTML fuente; se evita duplicarla.")
    if "</head>" not in html or "</body>" not in html:
        raise SystemExit("No se encontraron los puntos de inserción para la etiqueta discreta de versión.")
    html = html.replace("</head>", version_label_style + "\n</head>", 1)
    html = html.replace("</body>", version_label + "\n</body>", 1)

    # 0.6.372: keep the 1 MB gameplay runtime out of the parser-blocking inline HTML.
    # A same-origin deferred script can be streamed/compiled by the browser while the
    # loading shell is already painted, and it can be cached independently by the SW.
    inline_runtime_matches = list(re.finditer(r"<script[^>]*>.*?</script>", html, flags=re.IGNORECASE | re.DOTALL))
    if not inline_runtime_matches:
        raise SystemExit("No se encontró el runtime inline para externalizarlo.")
    runtime_match = max(inline_runtime_matches, key=lambda match: len(match.group(0)))
    runtime_tag_source = runtime_match.group(0)
    runtime_open_end = runtime_tag_source.find(">")
    runtime_attributes = runtime_tag_source[len("<script"):runtime_open_end].strip()
    runtime_source = runtime_tag_source[runtime_open_end + 1:-len("</script>")]

    # Final safety gate after all HTML transforms: startup prefetches wildlife files,
    # then consumes/imports one species at a time and releases its compressed source.
    wildlife_prefetch_marker = "const startupCriticalModelPrefetchEntries=["
    wildlife_prefetch_launch_marker = "startupCriticalModelPrefetchEntries.forEach(([url,label])=>{void prefetchStartupCriticalModel(url,label);});"
    wildlife_instantiator_marker = "const instantiateKind=async kind=>{"
    wildlife_download_marker = "const blob=await downloadWildlifeBlob(kind);"
    wildlife_store_marker = "wildlifeBlobs.set(kind,blob);"
    wildlife_import_marker = "instantiateWildlifeAnimal("
    wildlife_finally_marker = "finally{"
    wildlife_release_marker = "wildlifeBlobs.delete(kind);"
    wildlife_serial_loop_marker = "for(const kind of kinds)await instantiateKind(kind);"
    wildlife_instantiator_start = runtime_source.find(wildlife_instantiator_marker)
    wildlife_download_start = runtime_source.find(wildlife_download_marker, wildlife_instantiator_start)
    wildlife_store_start = runtime_source.find(wildlife_store_marker, wildlife_download_start)
    wildlife_import_start = runtime_source.find(wildlife_import_marker, wildlife_store_start)
    wildlife_finally_start = runtime_source.find(wildlife_finally_marker, wildlife_import_start)
    wildlife_release_start = runtime_source.find(wildlife_release_marker, wildlife_finally_start)
    wildlife_serial_loop_start = runtime_source.find(wildlife_serial_loop_marker, wildlife_release_start)
    if (wildlife_prefetch_marker not in runtime_source or wildlife_prefetch_launch_marker not in runtime_source or
            wildlife_instantiator_start < 0 or wildlife_download_start <= wildlife_instantiator_start or
            wildlife_store_start <= wildlife_download_start or wildlife_import_start <= wildlife_store_start or
            wildlife_finally_start <= wildlife_import_start or wildlife_release_start <= wildlife_finally_start or
            wildlife_serial_loop_start <= wildlife_release_start):
        raise SystemExit("El runtime debe precargar los modelos al inicio, después consumir/importar cada especie y liberar su Blob antes de continuar con la siguiente.")
    if "wildlifeBlobs.get(kind)" not in runtime_source or "kindTrace.state='importing';" not in runtime_source or "kindTrace.state='ready';" not in runtime_source:
        raise SystemExit("El runtime externalizado perdió la lectura de Blob o la telemetría de los rigs secuenciales.")
    if "window.__ELSN_WILDLIFE_STARTUP_TRACE__" not in runtime_source:
        raise SystemExit("El runtime externalizado perdió la telemetría de subfases de fauna.")

    # Offline media playback must never gate access to the game UI. Some browsers leave
    # HTMLAudioElement.play() pending while an uncached track is unavailable offline;
    # the previous finally() hid the entry gate only after that promise settled, blocking offline Service Worker restarts.
    offline_audio_gate_marker = """ // play() se invoca dentro del gesto real del usuario para cumplir las reglas de iOS/Android.
 startPreflightMenuMusic().finally(()=>{
  document.body.classList.remove('audio-gate');
  const profileDialog=document.getElementById('modeSelect');
  if(profileDialog)profileDialog.setAttribute('aria-hidden','false');
 });"""
    offline_audio_gate_replacement = """ // play() se invoca dentro del gesto real del usuario, pero su carga nunca bloquea la interfaz.
 startPreflightMenuMusic();
 document.body.classList.remove('audio-gate');
 const profileDialog=document.getElementById('modeSelect');
 if(profileDialog)profileDialog.setAttribute('aria-hidden','false');
 const firstProfileChoice=document.getElementById('chooseQuality');
 if(firstProfileChoice){try{firstProfileChoice.focus({preventScroll:true});}catch(_){try{firstProfileChoice.focus();}catch(__){}}}"""
    if runtime_source.count(offline_audio_gate_marker) != 1:
        raise SystemExit("No se encontró el único gate de audio de entrada que bloqueaba la interfaz offline.")
    runtime_source = runtime_source.replace(offline_audio_gate_marker, offline_audio_gate_replacement, 1)

    # Move keyboard focus to the newly visible campaign card rather than leaving it
    # inside the hidden loading layer. This keeps the screen handoff usable on keyboard
    # and assistive-technology paths without changing any campaign/gameplay controls.
    startup_campaign_focus_marker = """  if(introOverlay){introOverlay.setAttribute('aria-hidden','false');introOverlay.classList.add('open');}
  MenuMusic.start();"""
    startup_campaign_focus_replacement = """  if(introOverlay){introOverlay.setAttribute('aria-hidden','false');introOverlay.classList.add('open');}
  const loadingOverlay=document.getElementById('loading');if(loadingOverlay)loadingOverlay.setAttribute('aria-busy','false');
  const campaignFocusTarget=newGameChoiceButton||document.getElementById('newGameChoice');
  if(campaignFocusTarget&&!campaignFocusTarget.disabled){try{campaignFocusTarget.focus({preventScroll:true});}catch(_){try{campaignFocusTarget.focus();}catch(__){}}}
  MenuMusic.start();"""
    if runtime_source.count(startup_campaign_focus_marker) != 1:
        raise SystemExit("No se encontró la transición única al selector de campaña para restaurar el foco.")
    runtime_source = runtime_source.replace(startup_campaign_focus_marker, startup_campaign_focus_replacement, 1)

    # The visual inspector captures four views per animal on slow software-rendered CI.
    # Pin only the selected wildlife root while those images are taken: keep its current
    # skeletal animation running, but stop AI decisions and translation until the camera
    # sequence is complete. The API is available only in the explicit ?test=1 harness.
    fauna_pin_api_marker = """  window.__ELSN_FAUNA_CAPTURE_CONTROL__={
   setPinned(actorId,pinned){
    const bird=ambientBirds.find(entry=>entry?.real===true&&entry.root?.name===actorId);
    if(!bird)return false;
    bird.capturePinned=pinned===true;
    return true;
   }
  };"""
    fauna_pin_api_replacement = """  window.__ELSN_FAUNA_CAPTURE_CONTROL__={
   setPinned(actorId,pinned){
    const bird=ambientBirds.find(entry=>entry?.real===true&&entry.root?.name===actorId);
    if(bird){bird.capturePinned=pinned===true;return true;}
    const animal=ambientFauna.find(entry=>entry?.root?.name===actorId);
    if(!animal)return false;
    animal.capturePinned=pinned===true;
    if(animal.capturePinned){animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;animal._wildlifeNextDecisionAt=Infinity;}
    else animal._wildlifeNextDecisionAt=0;
    return true;
   }
  };"""
    if runtime_source.count(fauna_pin_api_marker) == 1:
        runtime_source = runtime_source.replace(fauna_pin_api_marker, fauna_pin_api_replacement, 1)
    elif not (
        "const findCaptureActor=actorId=>[...ambientFauna,...ambientBirds].find(entry=>" in runtime_source and
        "actor.capturePinned=pinned===true;return true;" in runtime_source
    ):
        raise SystemExit("El runtime no contiene ni la API heredada ni la API nueva de captura aislada para fauna terrestre y gaviotas.")

    wildlife_capture_pin_marker = "    if(!homeIsland||!root)continue;"
    wildlife_capture_pin_replacement = wildlife_capture_pin_marker + "\n    if(animal.capturePinned===true)continue;"
    if runtime_source.count(wildlife_capture_pin_marker) != 1:
        raise SystemExit("No se encontró exactamente el bucle de actualización de fauna para inmovilizar temporalmente el movimiento durante la inspección.")
    runtime_source = runtime_source.replace(wildlife_capture_pin_marker, wildlife_capture_pin_replacement, 1)

    # Validate every settlement defender (the four original villages plus nine island
    # garrisons) with the exact same bidirectional terrain/collision path planner used by
    # the patrol. A one-step "local exit" probe is insufficient: it can say the spawn is
    # recoverable even when the real loop planner rejects all eight first edges.
    village_guard_rescue_marker = "  for(const guard of campGuards)if(guard.alive)rescueParts(guard.parts,.62);"
    village_guard_rescue_replacement = village_guard_rescue_marker + "\n  for(const village of villages)for(const guard of village.guards||[])if(guard.alive&&!guard.recruited&&!guard.surrendered)rescueParts(guard.parts,.62);"
    if runtime_source.count(village_guard_rescue_marker) != 1:
        raise SystemExit("No se encontró exactamente el punto de recuperación de guardias para incluir las guarniciones de las 13 islas.")
    runtime_source = runtime_source.replace(village_guard_rescue_marker, village_guard_rescue_replacement, 1)

    # Cover all 13 settlements, not only the nine objects flagged islandGarrison.
    # This counter is consumed by the patrol acceptance job and prevents a partial
    # recovery pass from being mistaken for full 13-island coverage.
    garrison_route_relocation_marker = " const npcTestRouteRegistry=new Map();let npcTestRouteSequence=0;"
    garrison_route_relocation_replacement = """ function npcTestRouteStartCanMove(start,plan){
  if(!start||!plan?.accepted||!Array.isArray(plan.waypoints)||!plan.waypoints.length)return false;
  // Reject starts embedded in a prop collider and verify the first real 50 ms
  // locomotion-sized step, not merely a longer planner edge.
  if(!tryLandMove(start.x,start.z,.42))return false;
  const first=plan.waypoints[0],dx=first.x-start.x,dz=first.z-start.z,distance=Math.hypot(dx,dz);
  if(!Number.isFinite(distance)||distance<.02)return false;
  const probe=Math.min(.0525,distance);
  return tryLandMove(start.x+dx/distance*probe,start.z+dz/distance*probe,.42,start.x,start.z);
 }
 function repairBlockedIslandGarrisonStarts(targetIslandIndex=null){
  const result={checked:0,alreadyNavigable:0,relocated:0,failed:[],moves:[],targetIslandIndex:Number.isInteger(targetIslandIndex)?targetIslandIndex:null};
  const radialFractions=[.18,.22,.26,.30,.34,.38,.42,.46,.50,.54,.58,.62,.66];
  const angleCount=32,maxPlanCandidates=Number.isInteger(targetIslandIndex)?192:24;
  for(const village of villages){
   const islandIndex=Number.isInteger(village.landIndex)?village.landIndex:village.index;
   if(Number.isInteger(targetIslandIndex)&&islandIndex!==targetIslandIndex)continue;
   const island=land[islandIndex],guards=(village.guards||[]).filter(candidate=>
    candidate.alive&&!candidate.recruited&&!candidate.surrendered&&candidate.parts?.root?.parent===null&&
    Number.isFinite(candidate.parts.root.position?.x)&&Number.isFinite(candidate.parts.root.position?.z));
   if(!island||!guards.length)continue;
   result.checked++;
   // Match startNpcTestRoute: if any live defender already has a valid physical
   // out-and-back route, preserve the original spawn and do not move the NPC.
   const routeableGuard=guards.find(candidate=>{
    const p=candidate.parts.root.position,start={x:Number(p.x),z:Number(p.z)};
    return npcTestRouteStartCanMove(start,planNpcTestLandLoop(start,islandIndex,.42));
   });
   if(routeableGuard){result.alreadyNavigable++;continue;}
   // No defender in this settlement can complete the exact route contract.
   // Repair only the first eligible guard; the same-island candidate itself must
   // pass the full bidirectional planner before its spawn/home coordinates change.
   const guard=guards[0],root=guard.parts.root,start={x:Number(root.position.x),z:Number(root.position.z)};
   const startAngle=Math.atan2(start.z-island.z,start.x-island.x),candidates=[];
   for(const fraction of radialFractions){
    for(let step=0;step<angleCount;step++){
     const angle=startAngle+(step-Math.floor(angleCount/2))*(Math.PI*2/angleCount);
     const x=island.x+Math.cos(angle)*island.r*fraction,z=island.z+Math.sin(angle)*island.r*fraction;
     const dx=x-start.x,dz=z-start.z;
     if(dx*dx+dz*dz<.36)continue;
     if(landIslandIndex(x,z)!==islandIndex)continue;
     candidates.push({x,z,score:dx*dx+dz*dz});
    }
   }
   candidates.sort((a,b)=>a.score-b.score);
   let selected=null,plansTried=0;
   for(const candidate of candidates){
    if(!tryLandMove(candidate.x,candidate.z,.42))continue;
    if(plansTried>=maxPlanCandidates)break;
    plansTried++;
    const plan=planNpcTestLandLoop(candidate,islandIndex,.42);
    if(!npcTestRouteStartCanMove(candidate,plan))continue;
    selected={...candidate,plan};
    break;
   }
   if(!selected){
    result.failed.push({islandIndex,npcId:String(guard.parts.name||''),start,plansTried,reason:'No se encontró un punto de aparición con una ruta física local transitable.'});
    continue;
   }
   root.position.x=selected.x;
   root.position.z=selected.z;
   root.position.y=terrainSurfaceAt(selected.x,selected.z)+actorGroundOffset(guard.parts);
   if(guard.home){guard.home.x=selected.x;guard.home.z=selected.z;guard.home.y=0;}
   result.relocated++;
   result.moves.push({islandIndex,npcId:String(guard.parts.name||''),from:start,to:{x:selected.x,z:selected.z},distanceMeters:Number(Math.sqrt(selected.score).toFixed(2)),planner:selected.plan.diagnostics});
  }
  result.completedAt=performance.now();
  if(Number.isInteger(targetIslandIndex)){
   const history=window.__ELSN_GARRISON_ROUTE_RECOVERY_HISTORY__||(window.__ELSN_GARRISON_ROUTE_RECOVERY_HISTORY__=[]);
   history.push(result);
  }
  return result;
 }
 const garrisonRouteStartRecovery=testModeEnabled?repairBlockedIslandGarrisonStarts():
  {checked:0,alreadyNavigable:0,relocated:0,failed:[],moves:[],skipped:true,completedAt:performance.now()};
 if(testModeEnabled)window.__ELSN_GARRISON_ROUTE_RECOVERY__=garrisonRouteStartRecovery;
 const npcTestRouteRegistry=new Map();let npcTestRouteSequence=0;""";
    if runtime_source.count(garrison_route_relocation_marker) != 1:
        raise SystemExit("No se encontró exactamente el anclaje del registro de rutas para ubicar las reparaciones de guarnición.")
    runtime_source = runtime_source.replace(garrison_route_relocation_marker, garrison_route_relocation_replacement, 1)

    # A route is only accepted when the exact first physical step is executable.
    route_start_marker = """   const plan=planNpcTestLandLoop(start,index,.42);
   if(!plan.accepted){"""
    route_start_replacement = """   const plan=planNpcTestLandLoop(start,index,.42);
   if(!npcTestRouteStartCanMove(start,plan)){
    attempts.push({npcId:String(guard.parts.name||''),start,actualIslandIndex,startOnLand,
     reason:'El inicio no permite ejecutar el primer paso físico de la ruta.',planner:plan.diagnostics});
    continue;
   }
   if(!plan.accepted){"""
    if runtime_source.count(route_start_marker) != 1:
        raise SystemExit("No se encontró exactamente el punto de validación de la ruta NPC.")
    runtime_source = runtime_source.replace(route_start_marker, route_start_replacement, 1)

    # Revalidate/repair the exact live defender immediately before each island route.
    # Initial placement checks alone are insufficient: normal guard AI may walk a
    # defender into a collider during the loading handoff or before patrol observation.
    route_prepare_marker = """  const village=villages.find(entry=>(Number.isInteger(entry.landIndex)?entry.landIndex:entry.index)===index);
  const guards=village&&Array.isArray(village.guards)?village.guards.filter(candidate=>candidate.alive&&!candidate.recruited&&!candidate.surrendered&&
   candidate.parts&&candidate.parts.root&&candidate.parts.root.parent===null):[];"""
    route_prepare_replacement = """  const village=villages.find(entry=>(Number.isInteger(entry.landIndex)?entry.landIndex:entry.index)===index);
  const routeStartRecovery=repairBlockedIslandGarrisonStarts(index);
  const guards=village&&Array.isArray(village.guards)?village.guards.filter(candidate=>candidate.alive&&!candidate.recruited&&!candidate.surrendered&&
   candidate.parts&&candidate.parts.root&&candidate.parts.root.parent===null):[];"""
    if runtime_source.count(route_prepare_marker) != 1:
        raise SystemExit("No se encontró el inicio único de las rutas NPC para revalidar la guarnición en tiempo real.")
    runtime_source = runtime_source.replace(route_prepare_marker, route_prepare_replacement, 1)

    route_success_marker = """   return {accepted:true,routeId,npcId:route.npcId,islandIndex:index,start,waypoints:route.waypoints,"""
    route_success_replacement = """   return {accepted:true,routeId,npcId:route.npcId,islandIndex:index,start,waypoints:route.waypoints,startRecovery:routeStartRecovery,"""
    if runtime_source.count(route_success_marker) != 1:
        raise SystemExit("No se encontró el resultado único de inicio de la ruta para adjuntar la recuperación.")
    runtime_source = runtime_source.replace(route_success_marker, route_success_replacement, 1)

    route_failure_marker = """  return {accepted:false,reason:'Ningún defensor de esta isla tiene una ruta de ida y vuelta transitable.',islandIndex:index,attempts};"""
    route_failure_replacement = """  return {accepted:false,reason:'Ningún defensor de esta isla tiene una ruta de ida y vuelta transitable.',islandIndex:index,attempts,startRecovery:routeStartRecovery};"""
    if runtime_source.count(route_failure_marker) != 1:
        raise SystemExit("No se encontró el resultado fallido único de la ruta para adjuntar la recuperación.")
    runtime_source = runtime_source.replace(route_failure_marker, route_failure_replacement, 1)


    # 0.6.372: turn monolithic startup work into frame-budgeted slices without
    # changing terrain resolution, geometry, materials or visual density.
    terrain_start = "function createIslandTerrain(is,index){"
    terrain_end = "\n land.forEach((is,i)=>{"
    terrain_begin = runtime_source.find(terrain_start)
    terrain_finish = runtime_source.find(terrain_end, terrain_begin)
    if terrain_begin < 0 or terrain_finish < 0 or runtime_source.count(terrain_start) != 1:
        raise SystemExit("No se pudo localizar de forma única el constructor del terreno para dividir su CPU.")
    terrain_block = runtime_source[terrain_begin:terrain_finish]
    terrain_block = terrain_block.replace(terrain_start, "async function createIslandTerrain(is,index,options={}){", 1)
    terrain_color_marker = "   colors.push(Math.max(.30,Math.min(1,r)),Math.max(.30,Math.min(1,g)),Math.max(.27,Math.min(1,b)),1);\n  }"
    terrain_color_replacement = "   colors.push(Math.max(.30,Math.min(1,r)),Math.max(.30,Math.min(1,g)),Math.max(.27,Math.min(1,b)),1);\n   if((i/3)%1024===0&&performance.now()-terrainSliceStartedAt>=5.5){await yieldStartupFrame();terrainSliceStartedAt=performance.now();}\n  }"
    if terrain_block.count(terrain_color_marker) != 1:
        raise SystemExit("No se encontró el final único del cálculo cromático del terreno.")
    terrain_block = terrain_block.replace("  const colors=[];", "  const colors=[];let terrainSliceStartedAt=performance.now();", 1)
    terrain_block = terrain_block.replace(terrain_color_marker, terrain_color_replacement, 1)
    terrain_fallback_marker = "  replaceClonedDynamicTexture(mesh.material,'bumpTexture',albedoNormalGrass);"
    terrain_fallback_replacement = "  replaceClonedDynamicTexture(mesh.material,'bumpTexture',albedoNormalGrass);\n  const terrainFallbackMaterial=mesh.material;"
    if terrain_block.count(terrain_fallback_marker) != 1:
        raise SystemExit("No se encontró el material fallback único del terreno.")
    terrain_block = terrain_block.replace(terrain_fallback_marker, terrain_fallback_replacement, 1)
    terrain_pbr_marker = "terrainPBR.maxSimultaneousLights=2;mesh.material=terrainPBR;"
    terrain_pbr_replacement = "terrainPBR.maxSimultaneousLights=2;mesh.material=terrainPBR;terrainFallbackMaterial?.dispose(false,false);"
    if terrain_block.count(terrain_pbr_marker) != 1:
        raise SystemExit("No se encontró el intercambio único de material PBR del terreno.")
    terrain_block = terrain_block.replace(terrain_pbr_marker, terrain_pbr_replacement, 1)
    terrain_subdivision_marker = "  const subdivisions=Math.min(360,Math.max(112,Math.ceil(is.r*2/(isTouchDevice?.42:.36))));"
    terrain_subdivision_replacement = "  const isFarLod=options?.far===true;const subdivisions=isFarLod?28:Math.min(360,Math.max(112,Math.ceil(is.r*2/(isTouchDevice?.42:.36))));"
    if terrain_block.count(terrain_subdivision_marker) != 1:
        raise SystemExit("No se encontró el cálculo único de resolución del terreno.")
    terrain_block = terrain_block.replace(terrain_subdivision_marker, terrain_subdivision_replacement, 1)
    far_lod_marker = "  const gridSize=subdivisions+1,baseHeights=new Float32Array(gridSize*gridSize);"
    far_lod_replacement = """  if(isFarLod){
   mesh.material=islandFarTerrainMaterial;mesh.useVertexColors=true;mesh.useVertexAlpha=false;mesh.setEnabled(false);
   mesh.isPickable=false;mesh.checkCollisions=false;mesh.receiveShadows=false;mesh.castShadows=false;
   mesh.metadata=Object.assign({},mesh.metadata||{},{norseFarTerrainLod:true,islandIndex:index,subdivisions});
   mesh.refreshBoundingInfo(true);islandFarTerrainMeshes[index]=mesh;window.__ELSN_TERRAIN_STREAMING__={...(window.__ELSN_TERRAIN_STREAMING__||{}),farLodIslandCount:islandFarTerrainMeshes.filter(Boolean).length};return mesh;
  }
  const gridSize=subdivisions+1,baseHeights=new Float32Array(gridSize*gridSize);"""
    if terrain_block.count(far_lod_marker) != 1:
        raise SystemExit("No se encontró el punto único para separar el LOD lejano del terreno físico.")
    terrain_block = terrain_block.replace(far_lod_marker, far_lod_replacement, 1)
    terrain_mesh_marker = "const mesh=B.MeshBuilder.CreateGround('IslandHeightfield_'+index,{width:is.r*2,height:is.r*2,subdivisions,updatable:true},scene);\n  const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind);"
    terrain_mesh_replacement = "const mesh=B.MeshBuilder.CreateGround('IslandHeightfield_'+index,{width:is.r*2,height:is.r*2,subdivisions,updatable:true},scene);\n  if(!isFarLod)mesh.setEnabled(false);\n  const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind);"
    if terrain_block.count(terrain_mesh_marker) != 1:
        raise SystemExit("No se encontró el único punto de creación de la malla de terreno.")
    terrain_block = terrain_block.replace(terrain_mesh_marker, terrain_mesh_replacement, 1)
    if terrain_block.count("islandTerrainMeshes.push(mesh);") != 1:
        raise SystemExit("No se encontró el único registro del terreno por índice de isla.")
    terrain_block = terrain_block.replace("islandTerrainMeshes.push(mesh);", "mesh.setEnabled(true);islandTerrainMeshes[index]=mesh;", 1)
    runtime_source = runtime_source[:terrain_begin] + terrain_block + runtime_source[terrain_finish:]

    terrain_call_marker = """ land.forEach((is,i)=>{
  // Lower the sandy shore foundation below the heightfield; it must never cover the grass.
  let shore=B.MeshBuilder.CreateCylinder('shore'+i,{height:2.5,diameterTop:is.r*2,diameterBottom:(is.r+5)*2,tessellation:64},scene);
  shore.position=v(is.x,-4.30,is.z);shore.material=M.sand;shore.isPickable=false;shore.receiveShadows=false;shore.castShadows=false;shoreFoundationMeshes[i]=shore;
  createIslandTerrain(is,i);
 });"""
    terrain_call_replacement = """ const islandTerrainPrepared=new Set(),islandTerrainPromises=new Map(),islandFarTerrainMeshes=new Array(land.length),islandFarTerrainPromises=new Map();
 const islandFarTerrainMaterial=B.PBRMaterial?new B.PBRMaterial('DistantIslandTerrainLOD',scene):M.terrain;
 if(B.PBRMaterial){islandFarTerrainMaterial.albedoTexture=texTerrain;islandFarTerrainMaterial.albedoColor=new B.Color3(1,1,1);islandFarTerrainMaterial.bumpTexture=albedoNormalTerrain;islandFarTerrainMaterial.metallic=0;islandFarTerrainMaterial.roughness=.96;islandFarTerrainMaterial.useVertexColors=true;islandFarTerrainMaterial.backFaceCulling=true;islandFarTerrainMaterial.environmentIntensity=.22;islandFarTerrainMaterial.maxSimultaneousLights=2;texTerrain.uScale=GROUND_PHASE_A_DEFAULTS.textureRepeat;texTerrain.vScale=GROUND_PHASE_A_DEFAULTS.textureRepeat;albedoNormalTerrain.uScale=GROUND_PHASE_A_DEFAULTS.textureRepeat;albedoNormalTerrain.vScale=GROUND_PHASE_A_DEFAULTS.textureRepeat;}
 async function ensureIslandFarTerrain(index){
  if(!Number.isInteger(index)||index<0||index>=land.length||islandTerrainPrepared.has(index))return false;
  if(islandFarTerrainMeshes[index])return true;
  const pending=islandFarTerrainPromises.get(index);if(pending)return pending;
  const task=(async()=>{const mesh=await createIslandTerrain(land[index],index,{far:true});if(islandTerrainPrepared.has(index)){mesh?.dispose(false,false);islandFarTerrainMeshes[index]=null;return false;}if(mesh){try{await yieldStartupFrame();if(!islandFarTerrainMaterial.__norseShaderReady&&typeof scene.forceCompilationAsync==='function'){await scene.forceCompilationAsync(mesh,{useInstances:false});islandFarTerrainMaterial.__norseShaderReady=true;} }catch(error){console.warn('No se pudo precalentar el shader de silueta lejana de la isla '+index,error);}mesh.setEnabled(true);}return !!mesh;})();
  islandFarTerrainPromises.set(index,task);try{return await task;}finally{islandFarTerrainPromises.delete(index);}
 }
 async function ensureIslandTerrain(index){
  if(!Number.isInteger(index)||index<0||index>=land.length)throw new Error('Índice de isla inválido al preparar terreno: '+index);
  if(islandTerrainPrepared.has(index)&&islandTerrainMeshes[index])return true;
  const pending=islandTerrainPromises.get(index);if(pending)return pending;
  const task=(async()=>{
   const island=land[index],pendingFar=islandFarTerrainPromises.get(index);if(pendingFar)try{await pendingFar;}catch(error){console.warn('No se pudo completar el LOD lejano antes del terreno completo de la isla '+index,error);}
   const far=islandFarTerrainMeshes[index];
   if(!shoreFoundationMeshes[index]){
    const shore=B.MeshBuilder.CreateCylinder('shore'+index,{height:2.5,diameterTop:island.r*2,diameterBottom:(island.r+5)*2,tessellation:64},scene);
    shore.position=v(island.x,-4.30,island.z);shore.material=M.sand;shore.isPickable=false;shore.receiveShadows=false;shore.castShadows=false;shoreFoundationMeshes[index]=shore;
   }
   try{await createIslandTerrain(island,index);const fullMesh=islandTerrainMeshes[index];if(fullMesh){fullMesh.setEnabled(false);try{await yieldStartupFrame();if(typeof scene.forceCompilationAsync==='function')await scene.forceCompilationAsync(fullMesh,{useInstances:false});}catch(error){console.warn('No se pudo precalentar el shader del terreno completo de la isla '+index,error);}await yieldStartupFrame();fullMesh.setEnabled(true);}}catch(error){if(far)far.setEnabled(true);throw error;}
   if(far){far.dispose(false,false);islandFarTerrainMeshes[index]=null;}
   islandTerrainPrepared.add(index);
   window.__ELSN_TERRAIN_STREAMING__={mode:'active-island-plus-nearby-streaming',preparedIslandCount:islandTerrainPrepared.size,preparedIslandIndices:[...islandTerrainPrepared],farLodIslandCount:islandFarTerrainMeshes.filter(Boolean).length,activeIslandIndex:index,ready:true};
   return true;
  })();
  islandTerrainPromises.set(index,task);try{return await task;}finally{islandTerrainPromises.delete(index);}
 }
 const initialTerrainIslandIndex=landIslandIndex(NEW_CAMPAIGN_SPAWN.x,NEW_CAMPAIGN_SPAWN.z);
 if(initialTerrainIslandIndex<0)throw new Error('No se pudo identificar la isla inicial para construir su terreno.');
 await ensureIslandTerrain(initialTerrainIslandIndex);
 window.__ELSN_FAR_TERRAIN_WARMUP__=(async()=>{for(let index=0;index<land.length;index++){if(index===initialTerrainIslandIndex)continue;await ensureIslandFarTerrain(index);await yieldStartupFrame();}return islandFarTerrainMeshes.filter(Boolean).length;})().catch(error=>{console.warn('La preparación de siluetas lejanas continuará bajo demanda:',error);return islandFarTerrainMeshes.filter(Boolean).length;});
 window.__ELSN_TERRAIN_STREAMING__={mode:'active-island-plus-nearby-streaming',preparedIslandCount:islandTerrainPrepared.size,preparedIslandIndices:[...islandTerrainPrepared],farLodIslandCount:islandFarTerrainMeshes.filter(Boolean).length,activeIslandIndex:initialTerrainIslandIndex,ready:true};"""
    if runtime_source.count(terrain_call_marker) != 1:
        raise SystemExit("No se encontró el bucle único que crea los 13 terrenos.")
    runtime_source = runtime_source.replace(terrain_call_marker, terrain_call_replacement, 1)

    shrub_start = "function spawnNaturalVegetationAndFauna(){"
    shrub_end = "function updateWildlife(dt){"
    shrub_begin = runtime_source.find(shrub_start)
    shrub_finish = runtime_source.find(shrub_end, shrub_begin)
    if shrub_begin < 0 or shrub_finish < 0 or runtime_source.count(shrub_start) != 1:
        raise SystemExit("No se pudo localizar el generador de arbustos y fauna natural.")
    shrub_block = runtime_source[shrub_begin:shrub_finish]
    shrub_block = shrub_block.replace(shrub_start, "const vegetationPreparedIslands=new Set();\n async function spawnNaturalVegetationAndFauna(onlyIslandIndex=null){", 1)
    shrub_block = shrub_block.replace("  for(let idx=0;idx<land.length;idx++){", "  for(let idx=0;idx<land.length;idx++){\n   if(onlyIslandIndex!==null&&idx!==onlyIslandIndex)continue;\n   if(vegetationPreparedIslands.has(idx))continue;", 1)
    shrub_loop_end = "   }\n  }\n }\n "
    if shrub_block.count(shrub_loop_end) != 1:
        raise SystemExit("No se encontró el límite de isla del generador de arbustos.")
    shrub_block = shrub_block.replace(shrub_loop_end, "   }\n   vegetationPreparedIslands.add(idx);\n   await yieldStartupFrame();\n  }\n }\n ", 1)
    runtime_source = runtime_source[:shrub_begin] + shrub_block + runtime_source[shrub_finish:]
    island_scan_marker = "  activeBeachIslandScanAt=now;activeBeachIslandScanX=focus.x;activeBeachIslandScanZ=focus.z;activeBeachIslandScanOnShip=onShip;\n  if(nextIndex===activeBeachIslandIndex)return;"
    island_scan_replacement = "  activeBeachIslandScanAt=now;activeBeachIslandScanX=focus.x;activeBeachIslandScanZ=focus.z;activeBeachIslandScanOnShip=onShip;\n  if(nextIndex>=0&&bestRatioSquared<=4)scheduleIslandContentStreaming(nextIndex);\n  releaseDistantIslandTerrain(focus);\n  if(nextIndex===activeBeachIslandIndex)return;"
    if runtime_source.count(island_scan_marker) != 1:
        raise SystemExit("No se encontró el punto único de activación del streaming de isla cercana.")
    runtime_source = runtime_source.replace(island_scan_marker,island_scan_replacement,1)
    if runtime_source.count(" spawnNaturalVegetationAndFauna();") != 1:
        raise SystemExit("No se encontró la invocación única del generador de vegetación.")
    runtime_source = runtime_source.replace(" spawnNaturalVegetationAndFauna();", " await spawnNaturalVegetationAndFauna(initialTerrainIslandIndex);", 1)

    # The earlier HTML-stage forest transform already yields between tree/rock batches.
    # Do not apply a second transform to the extracted runtime; assert the sliced code survived.
    for marker in (
        "forestPlantSliceStartedAt={value:performance.now()}",
        "const plantedTree=createTree(x,z,rand(.78,1.12));if(plantedTree)trees.push(plantedTree);if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}",
        "const placedRock=createRock(x,z);if(placedRock)rocks.push(placedRock);",
        "if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}",
    ):
        if marker not in runtime_source:
            raise SystemExit("El runtime externalizado ha perdido el reparto por fotogramas de árboles/rocas: "+marker)


    if len(runtime_source) < 900_000 or runtime_attributes:
        raise SystemExit(
            f"El runtime inline principal cambió inesperadamente: {len(runtime_source):,} bytes; "
            f"atributos={runtime_attributes!r}."
        )
    if re.search(r"</script", runtime_source, flags=re.IGNORECASE):
        raise SystemExit("El runtime contiene un cierre </script> que no puede externalizarse de forma segura.")
    wildlife_local_root_guard = "const WILDLIFE_ASSET_ROOT=new URL('./assets/models/wildlife/',document.baseURI).href;"
    if runtime_source.count(wildlife_local_root_guard) != 1 or "raw.githubusercontent.com/trebeljahr/quaternius-showcase" in runtime_source:
        raise SystemExit(
            "El runtime externo no contiene exactamente una raíz de fauna same-origin: "
            f"local={runtime_source.count(wildlife_local_root_guard)}, "
            f"remote={runtime_source.count('raw.githubusercontent.com/trebeljahr/quaternius-showcase')}"
        )
    print("OK: el runtime externo usa una única raíz same-origin para los tres GLB de fauna.")

    runtime_asset_relative = f"assets/runtime/el-sin-nombre-runtime-{game_version}.js"
    runtime_asset_target = DIST / runtime_asset_relative
    runtime_asset_target.parent.mkdir(parents=True, exist_ok=True)
    runtime_asset_target.write_text(runtime_source, encoding="utf-8")
    deferred_runtime_tag = f'<script defer src="./{runtime_asset_relative}" fetchpriority="high"></script>'
    html = html[:runtime_match.start()] + deferred_runtime_tag + html[runtime_match.end():]
    runtime_preload_tag = f'<link rel="preload" as="script" href="./{runtime_asset_relative}" fetchpriority="high">'
    if runtime_asset_relative not in html or html.count(deferred_runtime_tag) != 1:
        raise SystemExit("No se pudo sustituir de forma única el runtime inline por su archivo diferido.")
    if runtime_preload_tag not in html:
        html = html.replace("</head>", runtime_preload_tag + "\n</head>", 1)
    if html.count(runtime_preload_tag) != 1:
        raise SystemExit("No se pudo priorizar la descarga del runtime diferido.")
    print(f"Runtime diferido: {runtime_asset_relative} ({len(runtime_source):,} bytes; script defer + preload).")

    (DIST / "index.html").write_text(html, encoding="utf-8")

    # Root-level invite entry. The guest mode is compiled as a constant, so
    # redirects, query stripping, PWA launch parameters and path parsing cannot
    # accidentally select the main campaign.
    guest_file_html = html.replace("<head>", '<head>\n<meta name="el-sin-nombre-guest-entry" content="true">', 1)
    guest_file_html = guest_file_html.replace(
        '<link rel="manifest" href="./manifest.webmanifest">',
        '<link rel="manifest" href="./guest-file-manifest.webmanifest">',
        1,
    )
    guest_entry_marker = 'name="el-sin-nombre-guest-entry" content="true"'
    guest_runtime_marker = f'./{runtime_asset_relative}'
    if guest_entry_marker not in guest_file_html or guest_runtime_marker not in guest_file_html:
        raise SystemExit("La página guest.html no conserva el marcador de invitado y el runtime compartido.")
    if 'const SHARE_NEW_GAME=!!document.querySelector(\'meta[name="el-sin-nombre-guest-entry"][content="true"]\')' not in runtime_source:
        raise SystemExit("El runtime compartido no detecta el modo invitado desde el marcador HTML.")
    if "el-sin-nombre-campaign-guest-v8" not in runtime_source:
        raise SystemExit("El runtime compartido no contiene el guardado guest-v8.")
    if 'href="./guest-file-manifest.webmanifest"' not in guest_file_html:
        raise SystemExit("La página guest.html no apunta a su manifiesto PWA independiente.")
    (DIST / "guest.html").write_text(guest_file_html, encoding="utf-8")

    # Dedicated invite route: the pathname survives PWA launch flows that may
    # discard query parameters from a shared URL.
    guest_dir = DIST / "guest"
    guest_dir.mkdir(parents=True, exist_ok=True)
    guest_html = html.replace("<head>", '<head>\n<base href="../">\n<meta name="el-sin-nombre-guest-entry" content="true">', 1)
    guest_html = guest_html.replace(
        '<link rel="manifest" href="./manifest.webmanifest">',
        '<link rel="manifest" href="./guest-manifest.webmanifest">',
        1,
    )
    if guest_entry_marker not in guest_html or guest_runtime_marker not in guest_html:
        raise SystemExit("La ruta /guest/ no conserva el marcador de invitado y el runtime compartido.")
    if 'href="./guest-manifest.webmanifest"' not in guest_html:
        raise SystemExit("La ruta /guest/ no apunta a su manifiesto PWA independiente.")
    if "el-sin-nombre-campaign-guest-v8" not in runtime_source:
        raise SystemExit("El runtime compartido no usa el guardado guest-v8.")
    (guest_dir / "index.html").write_text(guest_html, encoding="utf-8")

    # Canonical invite URL with its own PWA scope and a new, empty guest save slot.
    invite_dir = DIST / "invitado"
    invite_dir.mkdir(parents=True, exist_ok=True)
    invite_html = html.replace("<head>", '<head>\n<base href="../">\n<meta name="el-sin-nombre-guest-entry" content="true">', 1)
    invite_html = invite_html.replace(
        '<link rel="manifest" href="./manifest.webmanifest">',
        '<link rel="manifest" href="./invitado-manifest.webmanifest">',
        1,
    )
    if guest_entry_marker not in invite_html or guest_runtime_marker not in invite_html:
        raise SystemExit("La ruta /invitado/ no conserva el marcador de invitado y el runtime compartido.")
    if 'href="./invitado-manifest.webmanifest"' not in invite_html:
        raise SystemExit("La ruta /invitado/ no apunta a su manifiesto PWA independiente.")
    if "el-sin-nombre-campaign-guest-v8" not in runtime_source:
        raise SystemExit("El runtime compartido no usa el nuevo guardado de invitados.")
    (invite_dir / "index.html").write_text(invite_html, encoding="utf-8")

    # Both soundtrack tracks can be supplied either in their final paths or as one ZIP
    # uploaded to the repository root. Read ZIP members directly; do not extract arbitrary paths.
    optional_music_assets = [
        "assets/audio/menu/winter_s_final_toll.mp3",
        "assets/audio/gameplay/the_weight_of_empire.mp3",
    ]
    optional_music_results = []
    music_zip = ROOT / "el-sin-nombre-bandas-sonoras.zip"
    music_archive = None
    if music_zip.is_file():
        try:
            with zipfile.ZipFile(music_zip, "r") as archive:
                names = set(archive.namelist())
                missing = [relative for relative in optional_music_assets if relative not in names]
                if missing:
                    raise SystemExit("El ZIP de bandas sonoras no contiene: " + ", ".join(missing))
                for relative in optional_music_assets:
                    raw_audio = archive.read(relative)
                    if len(raw_audio) < 100_000 or not (raw_audio.startswith(b"ID3") or (raw_audio[0] == 0xFF and (raw_audio[1] & 0xE0) == 0xE0)):
                        raise SystemExit(f"Archivo MP3 no válido o demasiado pequeño en el ZIP: {relative}")
                    target = DIST / relative
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(raw_audio)
                    optional_music_results.append({
                        "path": relative,
                        "bytes": len(raw_audio),
                        "sha256": hashlib.sha256(raw_audio).hexdigest(),
                        "kind": "audio",
                    })
                music_archive = "zip"
        except zipfile.BadZipFile as exc:
            raise SystemExit(f"El paquete de bandas sonoras no es un ZIP válido: {exc}")
    for relative in optional_music_assets:
        if music_archive == "zip":
            break
        source = ROOT / relative
        if not source.is_file():
            print(f"WARN Optional soundtrack not present yet: {relative}")
            continue
        target = DIST / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        raw_audio = target.read_bytes()
        if len(raw_audio) < 100_000 or not (
            raw_audio.startswith(b"ID3") or (raw_audio[0] == 0xFF and (raw_audio[1] & 0xE0) == 0xE0)
        ):
            raise SystemExit(f"Archivo MP3 no válido o demasiado pequeño: {relative}")
        optional_music_results.append({
            "path": relative,
            "bytes": len(raw_audio),
            "sha256": hashlib.sha256(raw_audio).hexdigest(),
            "kind": "audio",
        })

    missing_music = [relative for relative in optional_music_assets if not (DIST / relative).is_file()]
    if missing_music:
        raise SystemExit(
            "No se publica una versión sin las dos bandas sonoras requeridas: "
            + ", ".join(missing_music)
        )

    for name in ("sw.js", "manifest.webmanifest", "guest-manifest.webmanifest", "invitado-manifest.webmanifest", "guest-file-manifest.webmanifest", "icon.svg", "ASSET-LICENSES.md"):
        source = ROOT / name
        if not source.exists():
            raise SystemExit(f"Falta el archivo de despliegue: {name}")
        shutil.copy2(source, DIST / name)

    # Every generated PWA entry must point at this exact code version.
    guest_start_urls = {
        "guest-manifest.webmanifest": f"./guest/index.html?newgame=1&v={game_version}",
        "invitado-manifest.webmanifest": f"./invitado/index.html?newgame=1&v={game_version}",
        "guest-file-manifest.webmanifest": f"./guest.html?v={game_version}",
    }
    for manifest_name, start_url in guest_start_urls.items():
        manifest_path = DIST / manifest_name
        manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest_data["start_url"] = start_url
        manifest_path.write_text(
            json.dumps(manifest_data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    results = []
    cover_asset_relative = "assets/cover/1797294211002.jpg"
    cover_source = ROOT / cover_asset_relative
    if not cover_source.is_file():
        raise SystemExit(f"Falta la portada original de alta resolución: {cover_asset_relative}")
    cover_bytes = cover_source.read_bytes()
    if cover_bytes[:3] != bytes((255, 216, 255)) or len(cover_bytes) > 2_000_000:
        raise SystemExit("La portada original no es un JPEG válido o supera 2 MB.")
    cover_target = DIST / cover_asset_relative
    cover_target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(cover_source, cover_target)
    results.append({
        "path": cover_asset_relative,
        "bytes": len(cover_bytes),
        "sha256": hashlib.sha256(cover_bytes).hexdigest(),
        "source": "user-provided: original high-resolution EL SIN NOMBRE launch artwork",
    })
    atmosphere_bytes = atmosphere_target.read_bytes()
    results.append({
        "path": "scripts/nordic/atmosphere-system.js",
        "bytes": len(atmosphere_bytes),
        "sha256": hashlib.sha256(atmosphere_bytes).hexdigest(),
        "source": "project-owned: scripts/nordic/atmosphere-system.js",
    })
    navigation_bytes = navigation_target.read_bytes()
    results.append({
        "path": "scripts/nordic/navigation-suite.js",
        "bytes": len(navigation_bytes),
        "sha256": hashlib.sha256(navigation_bytes).hexdigest(),
        "source": "project-owned: scripts/nordic/navigation-suite.js",
    })
    failures = []

    # Project-owned Nordic IBL: copy the supplied binary instead of downloading Babylon's generic environment.
    local_environment = ROOT / "scripts" / "nordic" / "environmentSpecular.env"
    if not local_environment.is_file():
        raise SystemExit(f"Falta el entorno nórdico local: {local_environment.relative_to(ROOT)}")
    local_size = local_environment.stat().st_size
    if local_size != 131395:
        raise SystemExit(
            f"Tamaño inesperado para environmentSpecular.env: {local_size:,} bytes; "
            "se esperaban exactamente 131,395 bytes."
        )
    environment_target = DIST / "assets" / "environmentSpecular.env"
    environment_target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(local_environment, environment_target)
    environment_bytes = environment_target.read_bytes()
    results.append({
        "path": "assets/environmentSpecular.env",
        "bytes": len(environment_bytes),
        "sha256": hashlib.sha256(environment_bytes).hexdigest(),
        "source": "project-generated: scripts/nordic/environmentSpecular.env",
    })
    print(f"OK assets/environmentSpecular.env: {len(environment_bytes):,} bytes (entorno nórdico local)")

    # Fetch unrelated assets concurrently, but keep large Grab3D rigged packages
    # on a single connection. Parallel 11–15 MB character downloads to the same
    # host previously timed out together on the GitHub runner.
    grab3d_downloads = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        jobs = {}
        for relative, (url, minimum, kind) in DOWNLOADS.items():
            if url.startswith("https://grab3d.com/"):
                grab3d_downloads[relative] = (url, minimum, kind)
                continue
            jobs[pool.submit(fetch, url, DIST / relative, minimum, kind)] = relative
        for job in as_completed(jobs):
            relative = jobs[job]
            try:
                result = job.result()
                results.append(result)
                print(f"OK {relative}: {result['bytes']:,} bytes")
            except Exception as exc:
                failures.append((relative, str(exc)))
                print(f"ERROR {relative}: {exc}", file=sys.stderr)

    if grab3d_downloads:
        print("Descargando modelos rigged de Grab3D secuencialmente para evitar timeouts por concurrencia.")
    for relative, (url, minimum, kind) in grab3d_downloads.items():
        try:
            result = fetch(url, DIST / relative, minimum, kind)
            results.append(result)
            print(f"OK {relative}: {result['bytes']:,} bytes")
        except Exception as exc:
            failures.append((relative, str(exc)))
            print(f"ERROR {relative}: {exc}", file=sys.stderr)

    if failures:
        print("\nNo se publica una versión incompleta:", file=sys.stderr)
        for relative, reason in failures:
            print(f"- {relative}: {reason}", file=sys.stderr)
        raise SystemExit(1)

    # Extract only the three PBR maps actually used by the beach; never ship the ZIP.
    texture_archive_relative = "assets/downloads/Ground060_2K-JPG.zip"
    texture_archive = DIST / texture_archive_relative
    try:
        with zipfile.ZipFile(texture_archive) as archive:
            wanted = {
                "Ground060_2K-JPG_Color.jpg": "assets/textures/sand-color.jpg",
                "Ground060_2K-JPG_NormalGL.jpg": "assets/textures/sand-normal-gl.jpg",
                "Ground060_2K-JPG_Roughness.jpg": "assets/textures/sand-roughness.jpg",
            }
            members = {Path(info.filename).name: info for info in archive.infolist() if not info.is_dir()}
            for source_name, output_name in wanted.items():
                info = members.get(source_name)
                if info is None:
                    raise RuntimeError(f"ambientCG ZIP is missing {source_name}")
                raw = archive.read(info)
                if len(raw) < 20_000 or not raw.startswith(b"\xff\xd8"):
                    raise RuntimeError(f"Invalid JPEG PBR texture: {source_name}")
                target = DIST / output_name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(raw)
                results.append({
                    "path": output_name,
                    "bytes": len(raw),
                    "sha256": hashlib.sha256(raw).hexdigest(),
                    "source": "https://ambientcg.com/view?id=Ground060 (Ground060_2K-JPG)",
                })
                print(f"OK {output_name}: {len(raw):,} bytes (ambientCG Ground 060, CC0 1.0)")
        texture_archive.unlink(missing_ok=True)
        results[:] = [item for item in results if item["path"] != texture_archive_relative]
    except Exception as exc:
        failures.append((texture_archive_relative, f"Could not extract CC0 sand PBR maps: {exc}"))

    if failures:
        print("\nNo se publica una versión incompleta:", file=sys.stderr)
        for relative, reason in failures:
            print(f"- {relative}: {reason}", file=sys.stderr)
        raise SystemExit(1)

    for music_asset in optional_music_results:
        results.append(music_asset)
        print(f"OK {music_asset['path']}: {music_asset['bytes']:,} bytes (banda sonora)")


    # Meshopt desactivado en esta candidata: conservar los GLB originales sin transformar.
    runtime_asset_bytes = runtime_asset_target.read_bytes()
    results.append({
        "path": runtime_asset_relative,
        "bytes": len(runtime_asset_bytes),
        "sha256": hashlib.sha256(runtime_asset_bytes).hexdigest(),
        "source": "project-generated: deferred main game runtime",
    })
    results.sort(key=lambda item: item["path"])

    # Keep large model/audio caches across code-only releases. The asset cache
    # changes only when the actual packaged resource bytes change, so a new
    # game version does not force every phone to download ~20 MB again.
    asset_fingerprint = hashlib.sha256(
        json.dumps(
            [(item["path"], item["sha256"]) for item in results],
            separators=(",", ":"), ensure_ascii=False,
        ).encode("utf-8")
    ).hexdigest()[:16]
    sw_path = DIST / "sw.js"
    sw_source = sw_path.read_text(encoding="utf-8")
    sw_version_token_count = sw_source.count(VERSION_TOKEN)
    if sw_version_token_count < 4:
        raise SystemExit(
            f"sw.js debe derivar sus referencias de versión del marcador central; encontrados: {sw_version_token_count}."
        )
    sw_source = sw_source.replace(VERSION_TOKEN, game_version)
    if VERSION_TOKEN in sw_source:
        raise SystemExit("Quedaron marcadores de versión sin sustituir en sw.js.")
    shell_match = re.search(r'const SHELL_CACHE = "el-sin-nombre-shell-([^"]+)";', sw_source)
    if not shell_match or not (shell_match.group(1) == game_version or shell_match.group(1).startswith(game_version + "-")):
        actual = shell_match.group(1) if shell_match else "no declarada"
        raise SystemExit(
            f"Versión de caché del service worker desincronizada: "
            f"index.html={game_version}, sw.js={actual}"
        )
    sw_source, replacements = re.subn(
        r'const ASSET_CACHE = "[^"]+";',
        f'const ASSET_CACHE = "el-sin-nombre-assets-{asset_fingerprint}";',
        sw_source,
        count=1,
    )
    if replacements != 1:
        raise SystemExit("No se pudo fijar la versión estable de caché de recursos.")
    sw_path.write_text(sw_source, encoding="utf-8")
    print(f"Asset cache fingerprint: {asset_fingerprint} (los recursos idénticos se conservan entre versiones).")

    manifest = {
        "game": "EL SIN NOMBRE",
        "version": game_version,
        "engine": {
            "name": "Babylon.js",
            "version": BABYLON_VERSION,
            "distribution": "UMD",
            "loaderVersion": BABYLON_VERSION,
            "defaultBackend": "WebGL2-preferred",
            "webGpu": "capability-probed; not enabled for gameplay yet",
        },
        "builtFrom": "bonillamarquezpablo-lab/Minimo-android",
        "assets": results,
    }
    (DIST / "assets").mkdir(parents=True, exist_ok=True)
    (DIST / "assets" / "asset-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    total = sum(item["bytes"] for item in results)
    print(f"\nBuild completo: {len(results)} recursos, {total:,} bytes.")
    print("Todas las mallas GLB se verificaron por su cabecera glTF.")
    print("El sitio se publica solo si se descargaron y validaron todos los recursos.")
    
    # Validate that the Inspector and its shared diagnostics are present in the generated site.
    inspector_packaging_test = subprocess.run(
        [node, str(ROOT / "scripts" / "test_inspector_phase1_packaging.cjs")], cwd=ROOT,
    )
    if inspector_packaging_test.returncode != 0:
        raise SystemExit(inspector_packaging_test.returncode)

    # Final gate: validate every generated entry point, manifest, asset hash and runtime script.
    validator = ROOT / "scripts" / "validate_release.py"
    validation = subprocess.run([sys.executable, str(validator)], cwd=ROOT)
    if validation.returncode != 0:
        raise SystemExit(validation.returncode)

if __name__ == "__main__":
    main()
