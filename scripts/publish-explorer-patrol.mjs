import fs from 'node:fs';

const reportPath = 'artifacts/explorer-patrol/report.json';
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const token = process.env.GITHUB_TOKEN;
const repository = process.env.GITHUB_REPOSITORY;
const branch = process.env.PATROL_STATUS_BRANCH || 'inspector-status';
if (!token || !repository) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required to publish Inspector data.');

const api = 'https://api.github.com/repos/' + repository + '/contents/';
const headers = {
  Accept: 'application/vnd.github+json',
  Authorization: 'Bearer ' + token,
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json'
};
async function put(relativePath, content, message, options = {}) {
  const endpoint = api + relativePath.split('/').map(encodeURIComponent).join('/');
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const lookup = await fetch(endpoint + '?ref=' + encodeURIComponent(branch), { headers, cache: 'no-store' });
    let sha = null;
    if (lookup.ok) {
      const current = await lookup.json();
      sha = current.sha || null;
      if (options.latestRunId !== undefined) {
        let existingRunId = null;
        try {
          const existingReport = JSON.parse(Buffer.from(current.content || '', 'base64').toString('utf8'));
          const parsed = Number(existingReport?.run?.id);
          if (Number.isSafeInteger(parsed) && parsed >= 0) existingRunId = parsed;
        } catch (_) {}
        if (existingRunId === null) {
          throw new Error('Refusing to overwrite ' + relativePath + ': current latest report has no valid run ID.');
        }
        if (existingRunId > options.latestRunId) {
          console.log('[EXPLORER_PATROL_PUBLISHED] latest.json preserved newer run ' + existingRunId + '; skipped older run ' + options.latestRunId);
          return { skipped: true };
        }
      }
    } else if (lookup.status !== 404) {
      throw new Error('Could not read ' + relativePath + ': HTTP ' + lookup.status);
    }
    const body = {
      message, branch,
      content: Buffer.from(content, 'utf8').toString('base64')
    };
    if (sha) body.sha = sha;
    const response = await fetch(endpoint, { method: 'PUT', headers, body: JSON.stringify(body) });
    if (response.ok) {
      const saved = await response.json();
      console.log('[EXPLORER_PATROL_PUBLISHED] ' + relativePath + ' commit=' + (saved.commit?.sha || 'unknown'));
      return { skipped: false };
    }
    const detail = (await response.text()).slice(0, 500);
    if (response.status === 409 && attempt < maxAttempts - 1) {
      console.warn('[EXPLORER_PATROL_PUBLISHED] Concurrent update for ' + relativePath + '; re-reading latest content (attempt ' + (attempt + 2) + '/' + maxAttempts + ').');
      await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
      continue;
    }
    throw new Error('Could not publish ' + relativePath + ': HTTP ' + response.status + ' ' + detail);
  }
  throw new Error('Could not publish ' + relativePath + ': optimistic-lock retries exhausted.');
}
const serialized = JSON.stringify(report, null, 2) + '\n';
const latestPath = 'inspector/data/explorer-patrol/latest.json';
const candidateRunId = Number(report.run?.id);
if (!Number.isSafeInteger(candidateRunId) || candidateRunId < 0) {
  throw new Error('Refusing to publish latest patrol: candidate run ID is invalid.');
}
await put(latestPath, serialized, 'Publish latest Level 1 explorer patrol', { latestRunId: candidateRunId });
if (process.env.GITHUB_RUN_ID) {
  await put('inspector/data/explorer-patrol/runs/' + process.env.GITHUB_RUN_ID + '.json', serialized, 'Archive Level 1 explorer patrol ' + process.env.GITHUB_RUN_ID);
}
