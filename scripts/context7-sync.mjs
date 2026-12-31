// Register the rendered docs feed, or refresh its existing Context7 library after deployment.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { site } from '../site.config.mjs';

export async function syncContext7({ apiKey, libraryId = '', expectedRevision = '', fetchImpl = fetch }) {
  if (!apiKey) return { status: 'not-configured', message: 'Add a write-enabled CONTEXT7_API_KEY Actions secret to activate registration and refresh.' };
  const feedUrl = `${site}/llms.txt`;
  const live = await fetchImpl(feedUrl, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(30_000) });
  if (!live.ok) throw new Error(`Published docs feed returned HTTP ${live.status}`);
  const content = await live.text();
  if (!content.startsWith('# TritanDB\n') || !content.includes(`${site}/docs/node.md`)) throw new Error('Published docs feed is incomplete');
  if (expectedRevision && !content.includes(`Website revision: \`${expectedRevision}\``)) {
    throw new Error('The expected production revision is not live; refusing to index a stale deployment');
  }
  async function post(endpoint, payload) {
    const response = await fetchImpl(`https://context7.com/api${endpoint}`, {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(60_000),
    });
    const result = await response.json();
    if (endpoint === '/v1/refresh' && response.status === 400 && result.error === 'too-early') {
      return { deferred: true };
    }
    // Report codes, not response bodies that could contain credentials or account information.
    if (!response.ok) {
      const code = String(result.error ?? 'request_failed').replaceAll(apiKey, '[redacted]');
      throw new Error(`Context7 ${endpoint}: HTTP ${response.status} (${code})`);
    }
    return result;
  }
  if (!libraryId) {
    const result = await post('/v2/add/llmstxt', { llmstxtUrl: feedUrl });
    libraryId = result.libraryName;
    if (typeof libraryId !== 'string' || !libraryId.startsWith('/')) throw new Error('Context7 did not return a library ID');
    if (!result.alreadyAvailable) return { status: 'submitted', libraryId, message: 'Published Markdown feed submitted for indexing.' };
  }
  // Compare the revision Context7 actually indexed, rather than re-parsing unchanged docs daily.
  const params = new URLSearchParams({ libraryId, query: 'Website revision current documentation release', type: 'json' });
  const indexed = await fetchImpl(`https://context7.com/api/v2/context?${params}`, {
    headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(30_000),
  });
  if (indexed.status === 429) return { status: 'deferred', libraryId, message: 'Context7 query rate limit reached; the daily catch-up workflow will retry.' };
  const indexedData = await indexed.json();
  if (!indexed.ok && indexed.status !== 404) {
    const code = String(indexedData.error ?? 'request_failed').replaceAll(apiKey, '[redacted]');
    throw new Error(`Context7 index check: HTTP ${indexed.status} (${code})`);
  }
  const indexedText = (indexedData.infoSnippets ?? []).map(snippet => snippet.content ?? '').join('\n');
  const revision = indexedText.match(/Website revision:\s*`([a-f\d]{40})`/i)?.[1];
  const liveRevision = content.match(/Website revision:\s*`([a-f\d]{40})`/i)?.[1];
  if (revision && revision === liveRevision) {
    return { status: 'up-to-date', libraryId, message: `Context7 already indexes production revision ${revision}.` };
  }
  const refresh = await post('/v1/refresh', { libraryName: libraryId });
  if (refresh.deferred) return { status: 'deferred', libraryId, message: 'Context7 declined an early refresh (too-early). The existing index remains available; the daily catch-up workflow will retry.' };
  return { status: 'refresh-started', libraryId, message: 'Context7 refresh requested for the published Markdown feed.' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await syncContext7({
      apiKey: process.env.CONTEXT7_API_KEY,
      libraryId: process.env.CONTEXT7_LIBRARY_ID,
      expectedRevision: process.env.EXPECTED_SITE_REVISION,
    });
    console.log(`${result.status}: ${result.message}`);
    if (result.libraryId) console.log(`Context7 library: https://context7.com${result.libraryId}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Context7\n\n${result.message}\n\n` +
        (result.libraryId ? `Library: https://context7.com${result.libraryId}\n\nSet the repository variable \`CONTEXT7_LIBRARY_ID\` to \`${result.libraryId}\` to refresh it directly on future deployments.\n` : 'Registration has not run; no API key is configured.\n'));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
