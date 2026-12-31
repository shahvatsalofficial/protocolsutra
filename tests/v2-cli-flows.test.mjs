import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as ps from '../packages/core/index.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fx = async f => JSON.parse(await readFile(join(root, 'fixtures', f), 'utf8'));
const cli = args => spawnSync(process.execPath, [join(root, 'packages/cli/index.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, PROTOCOLSUTRA_SIGNING_KEY: '' } });

test('CLI --format all without --out errors', () => assert.equal(cli(['audit', '--input', 'fixtures/audit/clean.json', '--format', 'all']).status, 1));
test('CLI capsule export, verify, tamper detected', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-cap-')); const cap = join(dir, 'c.json');
  assert.equal(cli(['capsule', 'export', '--input', 'examples/reports/mcp-validation.json', '--out', cap]).status, 0);
  assert.equal(cli(['capsule', 'verify', '--input', cap]).status, 0);
  const o = JSON.parse(await readFile(cap, 'utf8')); o.evidence.gate = 'PASS'; await writeFile(cap, JSON.stringify(o));
  assert.equal(cli(['capsule', 'verify', '--input', cap]).status, 2);
});
test('CLI gate combines reports', () => {
  assert.equal(cli(['gate', '--report', 'examples/reports/mcp-validation.json', '--report', 'examples/reports/replay-passing.json']).status, 2);
  assert.equal(cli(['gate', '--report', 'examples/reports/replay-passing.json']).status, 0);
});
test('CLI fixture create writes a file that validates', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ps-fx-')); const out = join(dir, 'm.json');
  assert.equal(cli(['fixture', 'create', '--kind', 'mcp', '--out', out]).status, 0);
  assert.equal(cli(['validate', '--input', out]).status, 0);
});
test('CLI unknown command exits 1', () => assert.equal(cli(['bogus']).status, 1));
test('CLI missing option value exits 1', () => assert.equal(cli(['validate', '--input']).status, 1));
test('CLI malformed JSON exits 1', async () => { const dir = await mkdtemp(join(tmpdir(), 'ps-bad-')); const f = join(dir, 'x.json'); await writeFile(f, '{nope'); assert.equal(cli(['validate', '--input', f]).status, 1); });
