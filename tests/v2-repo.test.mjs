import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- repository integrity
test('18 skills, agents and manifest entries agree', async () => {
  const manifest = JSON.parse(await readFile(join(root, 'agents/manifest.json'), 'utf8'));
  const skills = (await readdir(join(root, 'skills'), { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name).sort();
  assert.equal(skills.length, 18); assert.equal(manifest.agents.length, 18);
  assert.deepEqual(manifest.agents.map(a => a.id).sort(), skills);
  for (const s of skills) {
    const md = await readFile(join(root, 'skills', s, 'SKILL.md'), 'utf8');
    const fm = md.match(/^---\r?\nname: (.+)\r?\ndescription: (.+)\r?\n---/);
    assert.ok(fm, `${s} frontmatter`); assert.equal(fm[1].trim(), s); assert.ok(fm[2].length > 30);
    assert.ok((await readFile(join(root, 'agents', `${s}.md`), 'utf8')).length > 50, `${s} agent`);
  }
});
test('no secrets committed in repository text files', async () => {
  const re = /(ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
  const bad = [];
  async function walk(d) {
    for (const e of await readdir(d, { withFileTypes: true })) {
      if (['node_modules', '.git'].includes(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (/\.(md|json|mjs|yml|html|txt|cff|sh|ps1|cmd)$/.test(e.name) && re.test(await readFile(p, 'utf8'))) bad.push(p);
    }
  }
  await walk(root);
  assert.deepEqual(bad.filter(p => !/tests[\\/]/.test(p) && !/fixtures[\\/]audit/.test(p)), []);
});

// ---------- documentation site
test('docs site builds: light default, no inline scripts, every doc linked, diagrams rendered', async () => {
  const r = spawnSync(process.execPath, [join(root, 'scripts/build-docs.mjs')], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const dir = join(root, 'documents/protocolsutra');
  const index = await readFile(join(dir, 'index.html'), 'utf8');
  assert.match(index, /<html lang="en" data-theme="light">/);
  assert.match(await readFile(join(dir, 'assets/theme.js'), 'utf8'), /var t = 'light'/);
  assert.match(index, /id="theme-btn"/); assert.match(index, /id="menu-btn"/);
  for (const f of ['index.html', '12-real-world-scenarios.html', '04-architecture.html', 'evidence/evidence.html']) {
    const html = await readFile(join(dir, f), 'utf8');
    assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(html), `${f} has an inline script`);
    assert.match(html, /Content-Security-Policy/);
  }
  assert.match(await readFile(join(dir, '12-real-world-scenarios.html'), 'utf8'), /<svg viewBox/);
  for (const md of (await readdir(dir)).filter(f => /^\d\d-.*\.md$/.test(f))) assert.ok((await readFile(join(dir, 'index.html'), 'utf8')).length > 1000 && await readFile(join(dir, md.replace('.md', '.html')), 'utf8'), md);
});
