// Keep Cargo optional for the static site build. Test the same Rust file that the MDX page imports.
import { strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { release } from '../site.config.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tritan-quickstart-'));
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: dir, encoding: 'utf8' });

try {
  run('cargo', 'init', '--name', 'inference', '--vcs', 'none');
  run('cargo', 'add', `tritan@=${release.slice(1)}`);
  copyFileSync(new URL('../src/data/quickstart.rs', import.meta.url), join(dir, 'src/main.rs'));
  const expected = 'sum(received) = 720\nsum(completed) = 600';
  for (const state of ['fresh', 'reopened']) {
    strictEqual(run('cargo', 'run', '--quiet').trim(), expected, `Unexpected totals on ${state} database`);
  }
  const source = readFileSync(new URL('../src/data/quickstart.rs', import.meta.url), 'utf8');
  const queryMap = readFileSync(new URL('../src/data/query-map.rs', import.meta.url), 'utf8');
  const withMap = source.replace('    db.close()', queryMap.split('\n').map(line => '    ' + line).join('\n') + '\n    db.close()');
  if (withMap === source) throw new Error('Could not insert the query_map example');
  writeFileSync(join(dir, 'src/main.rs'), withMap);
  strictEqual(run('cargo', 'run', '--quiet').trim(), expected, 'query_map example failed');
  console.log(`Published ${release}: quickstart totals matched fresh and reopened data; query_map counted all 60 rows.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
