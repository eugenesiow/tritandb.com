// Optional integration check: pass the documented release's tritan-server binary.
// Use the guide's actual payloads and SQL, with an ephemeral database and loopback port.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { release } from '../site.config.mjs';

const binary = process.argv[2];
assert.ok(binary, 'Usage: npm run check:otlp -- /absolute/path/to/tritan-server');
assert.equal(execFileSync(resolve(binary), ['--version'], { encoding: 'utf8' }).trim(), `tritan-server ${release.slice(1)}`, 'Server version differs from the documentation release');
const guide = readFileSync(new URL('../src/content/docs/docs/guides/otlp.mdx', import.meta.url), 'utf8');
const [sql, histogramSql] = [...guide.matchAll(/<<'SQL'\n([\s\S]*?)\nSQL/g)].map(match => match[1]);
assert.ok(sql && histogramSql, 'Missing counter or histogram SQL example');
const payload = readFileSync(new URL('../public/examples/otlp-metrics.json', import.meta.url));
const histogramPayload = readFileSync(new URL('../public/examples/otlp-histograms.json', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'tritan-otlp-docs-'));
const server = spawn(resolve(binary), ['--dir', dir, '--listen', '127.0.0.1:0']);
const exited = once(server, 'exit');
let logs = '';
server.stdout.on('data', chunk => { logs += chunk; });
server.stderr.on('data', chunk => { logs += chunk; });

try {
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(`Server did not start: ${logs}`)), 10_000);
    const finish = (error, value) => { clearTimeout(timer); error ? reject(error) : resolve(value); };
    const data = () => {
      const address = logs.match(/127\.0\.0\.1:(\d+)/)?.[0];
      if (address) finish(null, `http://${address}`);
    };
    server.stdout.on('data', data);
    server.stderr.on('data', data);
    server.once('error', error => finish(error));
    server.once('exit', () => finish(new Error(`Server exited: ${logs}`)));
    data();
  });
  const request = async (path, options) => {
    const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000), ...options });
    assert.equal(response.status, 200, `${path}: ${await response.clone().text()}`);
    return response;
  };
  for (const path of ['/v1/metrics', '/api/v1/otlp/v1/metrics']) {
    const response = await request(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' }, body: gzipSync(payload) });
    assert.deepEqual(await response.json(), {});
  }
  const response = await request('/api/v1/sql?format=csv', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: sql });
  const [header, values] = (await response.text()).trim().split(/\r?\n/);
  assert.equal(header, 'increase(value),rate(value)');
  const [increase, rate] = values.split(',').map(Number);
  assert.equal(increase, 8);
  assert.ok(Math.abs(rate - 8 / 60) < 1e-12, `Unexpected rate: ${rate}`);
  const params = new URLSearchParams({ query: 'inference_requests_total{job="inference"}', time: '2026-01-01T14:06:30Z' });
  const prom = await (await request(`/api/v1/query?${params}`)).json();
  assert.equal(prom.data.result.length, 1);
  assert.equal(prom.data.result[0].value[1], '3');
  assert.equal(prom.data.result[0].metric.instance, 'worker-1');
  const accepted = await request('/v1/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: histogramPayload });
  assert.deepEqual(await accepted.json(), {});
  const histogramRows = await (await request('/api/v1/sql?format=json', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: histogramSql })).json();
  assert.equal(histogramRows.length, 1);
  const row = histogramRows[0];
  assert.equal(row.observations, 8);
  assert.equal(row.total, 20);
  assert.equal(row.mean, 2.5);
  assert.ok(Math.abs(row.median - 2 ** 1.5) < 1e-12);
  assert.equal(row.fraction, 0.25);
  const histogramParams = new URLSearchParams({ query: 'histogram_quantile(0.5, rate(rpc_duration_seconds[30s]))', time: '2026-01-01T14:06:30Z' });
  const histogramProm = await (await request(`/api/v1/query?${histogramParams}`)).json();
  assert.equal(histogramProm.data.result.length, 1);
  assert.ok(Math.abs(Number(histogramProm.data.result[0].value[1]) - 2 ** 1.5) < 1e-12);
  const invalid = JSON.parse(payload);
  invalid.resourceMetrics[0].scopeMetrics[0].metrics[0].sum.dataPoints.push({ timeUnixNano: '0', asInt: '1' });
  const partial = await (await request('/v1/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(invalid) })).json();
  assert.equal(partial.partialSuccess.rejectedDataPoints, '1');
  assert.match(partial.partialSuccess.errorMessage, /no valid time/);
  console.log(`OTLP ${release} verified: JSON/gzip on both paths, SQL counters and native histogram aggregates, PromQL counter/median, and partial-success response.`);
} finally {
  server.kill('SIGTERM');
  await exited;
  rmSync(dir, { recursive: true, force: true });
}
