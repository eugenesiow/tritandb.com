// Keep Cargo optional for the static site build. Test the same Rust file that the MDX page imports.
import { strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addCrate } from '../site.config.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tritan-quickstart-'));
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: dir, encoding: 'utf8' });

try {
  run('cargo', 'init', '--name', 'inference', '--vcs', 'none');
  run(...addCrate.split(' '));
  copyFileSync(new URL('../src/data/quickstart.rs', import.meta.url), join(dir, 'src/main.rs'));
  const expected = 'sum(received) = 720\nsum(completed) = 600';
  for (const state of ['fresh', 'reopened']) {
    strictEqual(run('cargo', 'run', '--quiet').trim(), expected, `Unexpected totals on ${state} database`);
  }
  console.log('Quickstart totals matched on a fresh database and after reopening it.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
