#!/usr/bin/env python3
"""Regression tests for the verified persistent asset cache."""
from pathlib import Path
import json
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import build_site  # noqa: E402


class AssetCacheIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="elsn-asset-cache-test-")
        self.original_root = build_site.ROOT
        self.original_dist = build_site.DIST
        self.original_manifest = build_site._ASSET_CACHE_MANIFEST
        build_site.ROOT = Path(self.temp.name)
        build_site.DIST = build_site.ROOT / "dist"
        build_site.DIST.mkdir(parents=True)
        build_site._ASSET_CACHE_MANIFEST = None

    def tearDown(self):
        build_site.ROOT = self.original_root
        build_site.DIST = self.original_dist
        build_site._ASSET_CACHE_MANIFEST = self.original_manifest
        self.temp.cleanup()

    def _asset(self):
        path = build_site.DIST / "assets" / "audio" / "cache-probe.ogg"
        path.parent.mkdir(parents=True)
        path.write_bytes(b"verified-audio-payload-0123456789")
        return path

    def test_fingerprint_is_stable_and_tracks_asset_spec(self):
        first = build_site.asset_cache_fingerprint()
        self.assertEqual(first, build_site.asset_cache_fingerprint())
        original = build_site.DOWNLOADS
        try:
            build_site.DOWNLOADS = dict(original)
            build_site.DOWNLOADS["assets/test-cache-probe.bin"] = (
                "https://example.invalid/probe.bin", 10, "audio"
            )
            self.assertNotEqual(first, build_site.asset_cache_fingerprint())
        finally:
            build_site.DOWNLOADS = original

    def test_legacy_skin_root_restores_original_declared_body_ancestor_not_transform_parent(self):
        document = {
            "nodes": [
                {"name": "RootNode", "children": [1]},
                {"name": "AnimalArmature", "children": [2]},
                {"name": "Body", "children": [3, 4]},
                {"name": "Spine"},
                {"name": "Head"},
            ],
            # The old build stored the source root before rewriting it to the
            # transform-only AnimalArmature parent.
            "skins": [{
                "skeleton": 1,
                "joints": [3, 4],
                "extras": {"elsnOriginalSkeletonRoot": 2},
            }],
        }
        repairs = build_site.repair_terrestrial_animal_skin_roots(
            document, "assets/models/wildlife/Deer.glb"
        )
        self.assertEqual(document["skins"][0]["skeleton"], 2)
        self.assertEqual(len(repairs), 1)
        self.assertEqual(repairs[0]["originalRoot"], 1)
        self.assertEqual(repairs[0]["repairedRoot"], 2)
        self.assertEqual(repairs[0]["repairedRootName"], "Body")
        self.assertEqual(document["extras"]["elsnAnimalSkinRoot"]["algorithm"], "animal-source-skeleton-root-v3")
        self.assertEqual(document["skins"][0]["extras"]["elsnSkeletonRootRepair"]["rootNode"], 2)
        self.assertEqual(
            build_site.repair_terrestrial_animal_skin_roots(
                document, "assets/models/wildlife/Deer.glb"
            ),
            [],
            "Normalization must be idempotent on the restored source root.",
        )

    def test_wildlife_skin_root_preserves_source_declared_body_ancestor(self):
        document = {
            "nodes": [
                {"name": "RootNode", "children": [1]},
                {"name": "AnimalArmature", "children": [2]},
                {"name": "Body", "children": [3, 4]},
                {"name": "Spine"},
                {"name": "Head"},
            ],
            "skins": [{"skeleton": 2, "joints": [2, 3, 4]}],
        }
        repairs = build_site.repair_terrestrial_animal_skin_roots(
            document, "assets/models/wildlife/Wolf.glb"
        )
        self.assertEqual(repairs, [])
        self.assertEqual(document["skins"][0]["skeleton"], 2)
        self.assertEqual(document["extras"]["elsnAnimalSkinRoot"]["skins"][0]["rootName"], "Body")

    def test_wildlife_skin_root_rejects_a_declared_root_that_does_not_contain_every_joint(self):
        document = {
            "nodes": [
                {"name": "RootNode", "children": [1, 4]},
                {"name": "AnimalArmature", "children": [2]},
                {"name": "Body", "children": [3]},
                {"name": "Spine"},
                {"name": "ExternalJoint"},
            ],
            "skins": [{"skeleton": 1, "joints": [2, 3, 4]}],
        }
        with self.assertRaisesRegex(RuntimeError, "no valid declared/original skeleton ancestor"):
            build_site.repair_terrestrial_animal_skin_roots(
                document, "assets/models/wildlife/Stag.glb"
            )

    def test_legacy_wildlife_glb_cache_is_preserved_only_as_verified_reprocessing_input(self):
        relative = "assets/models/wildlife/Wolf.glb"
        url = "https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/pinned/Wolf.glb"
        cache_file = build_site.ROOT / ".asset-cache" / relative
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        payload = b"legacy-processed-wildlife-glb-payload"
        cache_file.write_bytes(payload)
        import hashlib
        digest = hashlib.sha256(payload).hexdigest()
        manifest_path = build_site._asset_cache_manifest_path()
        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(json.dumps({
            "schemaVersion": build_site.ASSET_CACHE_SCHEMA_VERSION,
            "entries": {
                relative: {
                    "url": url,
                    "kind": "glb",
                    "minimumBytes": 10,
                    "specFingerprint": "old-transform-fingerprint",
                    "processing": "procedural-vertex-coat-v3-skeleton-root-v1",
                    "bytes": len(payload),
                    "sha256": digest,
                }
            },
        }), encoding="utf-8")
        build_site._ASSET_CACHE_MANIFEST = None
        destination = build_site.DIST / relative

        self.assertIsNone(build_site.restore_verified_asset_cache(url, destination, 10, "glb"))
        self.assertTrue(cache_file.is_file(), "A known previous wildlife generation must be retained for controlled reprocessing.")
        restored = build_site.restore_legacy_wildlife_glb_cache(url, destination, 10)
        self.assertIsNotNone(restored)
        self.assertEqual(restored["source"], "verified-legacy-wildlife-input")
        self.assertEqual(destination.read_bytes(), payload)

        cache_file.write_bytes(b"tampered")
        destination.unlink()
        rejected = build_site.restore_legacy_wildlife_glb_cache(url, destination, 10)
        self.assertIsNone(rejected, "A legacy model whose SHA-256 no longer matches must never be reused.")
        self.assertFalse(destination.exists())

    def test_manifest_round_trip_restores_exact_verified_bytes(self):
        url = "https://example.invalid/cache-probe.ogg"
        source = self._asset()
        expected = source.read_bytes()
        saved = build_site.persist_verified_asset_cache(url, source, 10, "audio")
        self.assertEqual(saved["sha256"], build_site._sha256_file(source))
        source.unlink()

        restored = build_site.restore_verified_asset_cache(url, source, 10, "audio")
        self.assertIsNotNone(restored)
        self.assertEqual(restored["source"], "verified-asset-cache")
        self.assertEqual(source.read_bytes(), expected)

    def test_corrupt_cache_is_rejected_and_invalidated(self):
        url = "https://example.invalid/cache-probe.ogg"
        source = self._asset()
        build_site.persist_verified_asset_cache(url, source, 10, "audio")
        cache_file = build_site.ROOT / ".asset-cache" / "assets" / "audio" / "cache-probe.ogg"
        cache_file.write_bytes(b"X" * cache_file.stat().st_size)
        source.unlink()

        restored = build_site.restore_verified_asset_cache(url, source, 10, "audio")
        self.assertIsNone(restored)
        self.assertFalse(cache_file.exists())
        manifest = build_site._load_asset_cache_manifest()
        self.assertNotIn("assets/audio/cache-probe.ogg", manifest["entries"])

    def test_changed_source_url_does_not_reuse_old_asset(self):
        source = self._asset()
        build_site.persist_verified_asset_cache(
            "https://example.invalid/old.ogg", source, 10, "audio"
        )
        source.unlink()
        restored = build_site.restore_verified_asset_cache(
            "https://example.invalid/new.ogg", source, 10, "audio"
        )
        self.assertIsNone(restored)

    def test_legacy_cache_without_manifest_is_not_trusted(self):
        source = self._asset()
        cache_file = build_site.ROOT / ".asset-cache" / "assets" / "audio" / "cache-probe.ogg"
        cache_file.parent.mkdir(parents=True)
        cache_file.write_bytes(source.read_bytes())
        source.unlink()

        restored = build_site.restore_verified_asset_cache(
            "https://example.invalid/cache-probe.ogg", source, 10, "audio"
        )
        self.assertIsNone(restored)
        self.assertFalse(cache_file.exists())


class BuiltWildlifeAssetTests(unittest.TestCase):
    def test_all_production_terrestrial_glbs_have_normalized_armature_roots(self):
        for species in ("Deer", "Wolf", "Stag"):
            path = build_site.DIST / "assets" / "models" / "wildlife" / f"{species}.glb"
            self.assertTrue(path.is_file(), f"Required wildlife asset missing from built dist: {path}")
            label = path.relative_to(build_site.DIST).as_posix()
            document = build_site.validate_rigged_animal_glb(path, label)
            self.assertEqual(
                document["extras"]["elsnAnimalSkinRoot"]["algorithm"],
                "animal-armature-root-v1",
            )
            nodes = document["nodes"]
            root_index = document["extras"]["elsnAnimalSkinRoot"]["rootNode"]
            self.assertEqual(nodes[root_index].get("name"), "AnimalArmature")
            self.assertTrue(all(skin.get("skeleton") == root_index for skin in document["skins"]))



if __name__ == "__main__":
    unittest.main(verbosity=2)
