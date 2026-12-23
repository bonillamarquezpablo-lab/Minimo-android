#!/usr/bin/env python3
"""Check the repository's persistent Codex setup and review gates."""

from __future__ import annotations

import re
import sys
import tomllib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXPECTED_AGENTS = {
    "coordinator",
    "performance-cpu-gpu-adreno840",
    "quality-mode-60fps",
    "performance-mode",
    "babylon-world",
    "characters-ecosystem",
    "qa-startup",
}
EXPECTED_SKILLS = {
    "performance-analysis",
    "startup-repair",
    "graphics-validation",
    "final-review",
}


def fail(message: str) -> None:
    print(f"CODEX TEAM SETUP: FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def require_file(path: Path) -> str:
    if not path.is_file():
        fail(f"required project file is missing: {path.relative_to(ROOT)}")
    return path.read_text(encoding="utf-8")


instructions = require_file(ROOT / "AGENTS.md")
if not instructions.strip():
    fail("AGENTS.md must contain project instructions")

config_path = ROOT / ".codex/config.toml"
config_text = require_file(config_path)
try:
    config = tomllib.loads(config_text)
except tomllib.TOMLDecodeError as error:
    fail(f".codex/config.toml is invalid TOML: {error}")
thread_limit = config.get("agents", {}).get("max_concurrent_threads_per_session")
if not isinstance(thread_limit, int) or thread_limit < 6:
    fail("Codex agent concurrency must allow at least six concurrent threads")

agent_dir = ROOT / ".codex/agents"
agent_files = sorted(agent_dir.glob("*.toml"))
agents: dict[str, dict] = {}
for path in agent_files:
    try:
        agent = tomllib.loads(path.read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as error:
        fail(f"{path.relative_to(ROOT)} is invalid TOML: {error}")
    name = agent.get("name")
    if not isinstance(name, str) or not name:
        fail(f"{path.relative_to(ROOT)} must define a non-empty agent name")
    if name in agents:
        fail(f"duplicate Codex agent name: {name}")
    if not isinstance(agent.get("description"), str) or not agent["description"].strip():
        fail(f"Codex agent {name} must define a description")
    if not isinstance(agent.get("developer_instructions"), str) or not agent["developer_instructions"].strip():
        fail(f"Codex agent {name} must define developer instructions")
    agents[name] = agent
missing_agents = EXPECTED_AGENTS - agents.keys()
if missing_agents:
    fail("required Codex agents are missing: " + ", ".join(sorted(missing_agents)))

skill_root = ROOT / ".agents/skills"
for skill_name in EXPECTED_SKILLS:
    path = skill_root / skill_name / "SKILL.md"
    content = require_file(path)
    frontmatter = re.match(r"\A---\s*\n([\s\S]*?)\n---(?:\s|$)", content)
    if not frontmatter:
        fail(f"{path.relative_to(ROOT)} must start with YAML frontmatter")
    fields = frontmatter.group(1)
    name_match = re.search(r"^name:\s*['\"]?([^'\"\n]+)['\"]?\s*$", fields, re.MULTILINE)
    description_match = re.search(r"^description:\s*(\S.*)$", fields, re.MULTILINE)
    if not name_match or name_match.group(1).strip() != skill_name:
        fail(f"{path.relative_to(ROOT)} must identify the skill as {skill_name}")
    if not description_match:
        fail(f"{path.relative_to(ROOT)} must include a skill description")

workflow = require_file(ROOT / ".github/workflows/validate-pr.yml")
for test_name in (
    "test_codex_team_setup.py",
    "test_sw_install_resilience.cjs",
    "test_water_diagnostics.cjs",
    "test_wildlife_rig_contract.cjs",
    "test_quality_mode_contract.cjs",
    "test_performance_mode_contract.cjs",
):
    if test_name not in workflow:
        fail(f"validate-pr.yml must run {test_name}")

codeowners = require_file(ROOT / ".github/CODEOWNERS")
if "@bonillamarquezpablo-lab" not in codeowners:
    fail("CODEOWNERS must route review to the repository owner")
require_file(ROOT / ".github/PULL_REQUEST_TEMPLATE.md")
if "Quality graphics profile regression contract" not in workflow or "Performance graphics profile regression contract" not in workflow:
    fail("validate-pr.yml must report Quality and Performance profile contracts independently")

coastal_workflow = require_file(ROOT / ".github/workflows/coastal-reference.yml")
inspector_job = coastal_workflow.split("\n  unified-inspector:\n", 1)
publisher_job = coastal_workflow.split("\n  publish-inspector-status:\n", 1)
if len(inspector_job) != 2 or len(publisher_job) != 2:
    fail("the coastal Inspector and its protected publisher must be separate jobs")
diagnostic_job = inspector_job[1].split("\n  publish-inspector-status:\n", 1)[0]
if re.search(r"(?m)^    environment:", diagnostic_job):
    fail("the coastal diagnostic job must run before publication approval")
if "environment:\n      name: inspector-status-publish" in publisher_job[1]:
    fail("the coastal Inspector publisher must save verified captures automatically without a manual approval wait")
if "if: always() && github.event_name != 'pull_request'" not in publisher_job[1]:
    fail("automatic Inspector publication must exclude pull requests")
for trusted_branch in ("main", "feat/inspector-single-view-capture", "feat/inspector-coastal-texture-ab-capture"):
    if trusted_branch not in publisher_job[1]:
        fail(f"automatic Inspector publication must be restricted to trusted branches: {trusted_branch}")
if "permissions:\n      contents: write" not in publisher_job[1]:
    fail("only the isolated Inspector publisher job may receive repository write permission")
if "artifacts/hrafn-before-after/before/" not in coastal_workflow or "artifacts/hrafn-before-after/after/" not in coastal_workflow:
    fail("the automatic Inspector publisher must receive original PNGs to recover valid partial captures")

patrol_workflow = require_file(ROOT / ".github/workflows/explorer-patrol.yml")
publisher_job = patrol_workflow.split("\n  publish-report:\n", 1)
if len(publisher_job) != 2 or "name: inspector-status-publish" not in publisher_job[1]:
    fail("the explorer patrol publisher must be isolated behind inspector publication approval")
if not re.search(r"(?m)^  contents: read$", patrol_workflow):
    fail("the patrol test job must not receive repository write permission")
if "if: always() && github.event_name != 'pull_request' && needs.patrol.outputs.report_available == 'true'" not in publisher_job[1]:
    fail("the explorer patrol must not publish pull-request results automatically or without a report")
if "uses: actions/download-artifact@v4" not in publisher_job[1] or "contents: write" not in publisher_job[1]:
    fail("the gated publisher must download its isolated report and hold write permission only in that job")

print(
    "CODEX TEAM SETUP: PASS "
    f"({len(agents)} agents; {len(EXPECTED_SKILLS)} required skills; "
    "CI and review files present)."
)
