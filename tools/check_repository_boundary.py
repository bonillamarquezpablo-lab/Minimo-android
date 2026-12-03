#!/usr/bin/env python3
"""Reject Android application project files in the EL SIN NOMBRE web-game repository."""

from __future__ import annotations

import subprocess
import sys

ANDROID_ONLY_PREFIXES = (
    "app/",
    "gradle/",
)
ANDROID_ONLY_EXACT_PATHS = {
    "settings.gradle",
    "settings.gradle.kts",
    "build.gradle",
    "build.gradle.kts",
    "gradle.properties",
    "gradlew",
    "gradlew.bat",
    "codemagic.yaml",
    "app/src/main/AndroidManifest.xml",
}


def tracked_paths() -> list[str]:
    result = subprocess.run(
        ["git", "ls-files", "-z"],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    return [
        item.decode("utf-8", errors="strict")
        for item in result.stdout.split(b"\0")
        if item
    ]


def main() -> int:
    violations: list[str] = []
    for path in tracked_paths():
        normalized = path.replace("\\", "/")
        lowered = normalized.lower()
        leaf = lowered.rsplit("/", 1)[-1]
        suffix = "." + leaf.rsplit(".", 1)[-1] if "." in leaf else ""
        if (
            lowered.startswith(ANDROID_ONLY_PREFIXES)
            or lowered in ANDROID_ONLY_EXACT_PATHS
            or suffix in {".kt", ".kts"}
        ):
            violations.append(path)

    if violations:
        print("Repository boundary violation: Android application files found in the EL SIN NOMBRE game repository:")
        for path in sorted(violations):
            print(f" - {path}")
        return 1

    print("Repository boundary OK: no Android Gradle project, manifest or Kotlin application source is tracked here.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
