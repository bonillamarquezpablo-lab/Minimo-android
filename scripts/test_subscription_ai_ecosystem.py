#!/usr/bin/env python3
"""Contract checks for the subscription-only EL SIN NOMBRE agent ecosystem."""
from pathlib import Path
import re
import tomllib
ROOT = Path(__file__).resolve().parents[1]
AGENTS = {'coordinator','performance-cpu-gpu-adreno840','quality-mode-60fps','performance-mode','babylon-world','characters-ecosystem','qa-startup'}
SKILLS = {'performance-analysis','startup-repair','graphics-validation','final-review'}
def require(ok, message):
    if not ok: raise SystemExit('AI ECOSYSTEM: FAIL: ' + message)
config = tomllib.loads((ROOT / '.codex/config.toml').read_text(encoding='utf-8'))
require(config.get('agents', {}).get('max_concurrent_threads_per_session', 0) >= 6, 'Codex concurrency setting missing')
for name in AGENTS:
    profile = tomllib.loads((ROOT / '.codex/agents' / (name + '.toml')).read_text(encoding='utf-8'))
    require(profile.get('name') == name, 'wrong Codex profile: ' + name)
    copilot = (ROOT / '.github/agents' / (name + '.agent.md')).read_text(encoding='utf-8')
    fm = re.match(r'\A---\s*\n([\s\S]*?)\n---(?:\s|$)', copilot)
    require(bool(fm), 'invalid Copilot profile frontmatter: ' + name)
    require(re.search(r'^name:\s*' + re.escape(name) + r'\s*$', fm.group(1), re.M), 'Copilot profile name mismatch: ' + name)
    require(re.search(r'^description:\s*\S', fm.group(1), re.M), 'Copilot profile description missing: ' + name)
for name in SKILLS:
    content = (ROOT / '.agents/skills' / name / 'SKILL.md').read_text(encoding='utf-8')
    require(content.startswith('---') and ('name: ' + name) in content[:500], 'invalid shared skill: ' + name)
for file in ['AGENTS.md','.github/copilot-instructions.md','.github/workflows/inspector-task-issue-bridge.yml','.github/workflows/validate-ai-ecosystem.yml','scripts/inspector-task-issue-bridge.cjs','scripts/test_inspector_issue_bridge.cjs','docs/AI_ECOSYSTEM_SUBSCRIPTION_ONLY.md']:
    require((ROOT / file).is_file(), 'missing integration file: ' + file)
workflow = (ROOT / '.github/workflows/inspector-task-issue-bridge.yml').read_text(encoding='utf-8')
require('workflow_run:' in workflow and 'workflow_dispatch:' in workflow, 'bridge must be automatic and manually runnable')
require('issues: write' in workflow and 'GITHUB_TOKEN' in workflow, 'bridge must use scoped GitHub token')
require('OPENAI_API_KEY' not in workflow and 'ANTHROPIC_API_KEY' not in workflow, 'no external model API keys allowed')
doc = (ROOT / 'docs/AI_ECOSYSTEM_SUBSCRIPTION_ONLY.md').read_text(encoding='utf-8')
require('no utiliza API de pago' in doc, 'document paid-API-free operation')
print('AI ECOSYSTEM: PASS (7 Codex profiles, 7 Copilot profiles, 4 shared skills and GitHub issue bridge).')
