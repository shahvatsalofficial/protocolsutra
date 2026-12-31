import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as ps from '../packages/core/index.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = args => spawnSync(process.execPath, [join(root, 'packages/cli/index.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, PROTOCOLSUTRA_SIGNING_KEY: '' } });

// ---------- CLI
test('CLI --version prints package version', async () => assert.equal(cli(['--version']).stdout.trim(), JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version));
test('CLI audit poisoned exits 2', () => assert.equal(cli(['audit', '--input', 'fixtures/audit/poisoned.json']).status, 2));
test('CLI policy deny exits 2, allow exits 0', () => {
  assert.equal(cli(['policy', '--policy', 'fixtures/policy/policy.json', '--call', 'fixtures/policy/call-ssrf.json']).status, 2);
  assert.equal(cli(['policy', '--policy', 'fixtures/policy/policy.json', '--call', 'fixtures/policy/call-allowed.json']).status, 0);
});
test('CLI diff breaking exits 2', () => assert.equal(cli(['diff', '--before', 'fixtures/diff/v1.json', '--after', 'fixtures/diff/v2.json']).status, 2));
test('CLI --strict turns REVIEW into exit 3', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-strict-')); const f = join(dir, 'm.json');
  await writeFile(f, JSON.stringify({ kind: 'mcp-snapshot', name: 'n', protocolVersion: '2099-01-01', capabilities: { tools: {} }, tools: [] }));
  assert.equal(cli(['validate', '--input', f]).status, 0);
  assert.equal(cli(['validate', '--input', f, '--strict']).status, 3);
});
test('CLI --format all writes json, md and html', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-all-')); const base = join(dir, 'audit');
  assert.equal(cli(['audit', '--input', 'fixtures/audit/poisoned.json', '--format', 'all', '--out', base]).status, 2);
  for (const e of ['json', 'md', 'html']) assert.ok((await readFile(`${base}.${e}`, 'utf8')).length > 200, e);
});
