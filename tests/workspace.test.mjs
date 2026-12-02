import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

import { createWorkspaceApi, sha256 } from '../scripts/server/workspace.cjs';

const mkRepo = async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'class-ws-'));
  await fs.mkdir(path.join(root, 'src'));
  await fs.writeFile(path.join(root, 'src', 'math.js'), 'export const add = (a, b) => a - b;\n');
  await fs.writeFile(path.join(root, 'package.json'), JSON.stringify({ name: 'demo', scripts: { test: 'node --test' } }));
  const git = (...a) => execFileSync('git', a, { cwd: root, stdio: 'pipe' });
  git('init', '-q'); git('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.'); git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'ilk');
  return root;
};
const setup = async () => {
  const root = await mkRepo();
  const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'class-ws-state-'));
  const api = createWorkspaceApi({ stateDir });
  const call = (p, body, opts) => api.handle('/api/ws/' + p, body, opts);
  const opened = await call('open', { root });
  return { root, stateDir, api, call, opened };
};

test('open yalnız git deposunu kabul eder ve test komutu önerir', async () => {
  const { opened, call } = await setup();
  assert.equal(opened.ok, true);
  assert.equal(opened.git, true);
  assert.equal(opened.suggestedTest, 'npm test');
  const plain = await fs.mkdtemp(path.join(os.tmpdir(), 'class-plain-'));
  await assert.rejects(() => call('open', { root: plain }), /git deposu değil/);
  await assert.rejects(() => call('open', { root: 'göreli/yol' }), /mutlak/);
  await assert.rejects(() => call('open', { root: '/' }), /kök|ev/);
});

test('açılmamış kök ile okuma reddedilir', async () => {
  const { call } = await setup();
  const other = await mkRepo();
  await assert.rejects(() => call('read', { root: other, paths: ['src/math.js'] }), /önce aç/i);
});

test('files ve read depo içeriğini verir, yol kaçışlarını reddeder', async () => {
  const { root, call } = await setup();
  const ls = await call('files', { root: (await fs.realpath(root)) });
  assert.ok(ls.files.includes('src/math.js'));
  const r = await call('read', { root, paths: ['src/math.js', 'yok.js'] });
  assert.match(r.files['src/math.js'], /a - b/);
  assert.equal(r.files['yok.js'], null);
  assert.equal(r.hashes['src/math.js'], sha256('export const add = (a, b) => a - b;\n'));
  for (const bad of ['../dışarı', '/etc/passwd', '.git/config', 'src/../../x']) {
    await assert.rejects(() => call('read', { root, paths: [bad] }), /güvensiz|izin yok/i, bad);
  }
  /* sembolik bağla depo dışına çıkma */
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'class-out-'));
  await fs.writeFile(path.join(outside, 'gizli.txt'), 'gizli');
  await fs.symlink(outside, path.join(root, 'bag'));
  await assert.rejects(() => call('read', { root, paths: ['bag/gizli.txt'] }), /güvensiz|dışında/i);
});

test('stage değişikliği uygular, revert hepsini geri alır ve yeni dosyayı siler', async () => {
  const { root, call } = await setup();
  const before = await fs.readFile(path.join(root, 'src/math.js'), 'utf8');
  const s1 = await call('stage', { root, changes: { 'src/math.js': 'export const add = (a, b) => a + b;\n', 'test/math.test.js': 'yeni\n' }, expect: { 'src/math.js': sha256(before), 'test/math.test.js': null } });
  assert.ok(s1.token);
  assert.match(await fs.readFile(path.join(root, 'src/math.js'), 'utf8'), /a \+ b/);
  /* ikinci tur aynı jetonla: ilk asıl içerik korunur */
  await call('stage', { root, token: s1.token, changes: { 'src/math.js': 'export const add = (a, b) => b + a;\n' } });
  await call('revert', { token: s1.token });
  assert.equal(await fs.readFile(path.join(root, 'src/math.js'), 'utf8'), before);
  await assert.rejects(() => fs.access(path.join(root, 'test/math.test.js')));
});

test('stage dosya bu arada değiştiyse çakışma verir; commit değişikliği kalıcı bırakır', async () => {
  const { root, call } = await setup();
  await assert.rejects(() => call('stage', { root, changes: { 'src/math.js': 'x\n' }, expect: { 'src/math.js': sha256('eski içerik') } }), (e) => e.status === 409 && /değişti/.test(e.message));
  const s = await call('stage', { root, changes: { 'src/math.js': 'kalıcı\n' } });
  await call('commit', { token: s.token });
  assert.equal(await fs.readFile(path.join(root, 'src/math.js'), 'utf8'), 'kalıcı\n');
  await assert.rejects(() => call('revert', { token: s.token }), /bulunamadı/);
});

test('anlık görüntü diske yazılır: sunucu yeniden başlasa da geri alınabilir', async () => {
  const { root, call, stateDir } = await setup();
  const s = await call('stage', { root, changes: { 'src/math.js': 'değişti\n' } });
  const api2 = createWorkspaceApi({ stateDir });
  await api2.handle('/api/ws/revert', { token: s.token });
  assert.match(await fs.readFile(path.join(root, 'src/math.js'), 'utf8'), /a - b/);
});

test('diff git farkını ve izlenmeyen dosyaları verir', async () => {
  const { root, call } = await setup();
  await fs.writeFile(path.join(root, 'src/math.js'), 'export const add = (a, b) => a + b;\n');
  await fs.writeFile(path.join(root, 'yeni.txt'), 'x\n');
  const d = await call('diff', { root });
  assert.match(d.diff, /-export const add = \(a, b\) => a - b;/);
  assert.ok(d.untracked.includes('yeni.txt'));
});

test('test komutu çalışır: geçti, kaldı, zaman aşımı, iptal', async () => {
  const { root, call } = await setup();
  const ok = await call('test', { root, command: 'node -e "console.log(\'tamam\')"' });
  assert.equal(ok.status, 'passed'); assert.equal(ok.exitCode, 0); assert.match(ok.output, /tamam/);
  const bad = await call('test', { root, command: 'node -e "process.exit(3)"' });
  assert.equal(bad.status, 'failed'); assert.equal(bad.exitCode, 3);
  const slow = await call('test', { root, command: 'node -e "setTimeout(()=>{}, 20000)"', timeoutMs: 400 });
  assert.equal(slow.status, 'failed'); assert.equal(slow.timedOut, true);
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 300);
  const cut = await call('test', { root, command: 'node -e "setTimeout(()=>{}, 20000)"' }, { signal: ctl.signal });
  assert.equal(cut.status, 'cancelled');
  await assert.rejects(() => call('test', { root, command: '' }), /komut/);
  await assert.rejects(() => call('test', { root, command: 'echo a\necho b' }), /tek satır/);
});

test('serve.cjs içindeki yerel require yolları gerçekten var (".cjs" uzantısı kendiliğinden eklenmez)', async () => {
  const src = await fs.readFile(new URL('../scripts/server/serve.cjs', import.meta.url), 'utf8');
  const dir = path.dirname(new URL('../scripts/server/serve.cjs', import.meta.url).pathname);
  const reqs = [...src.matchAll(/require\("(\.{1,2}\/[^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(reqs.length >= 2);
  for (const r of reqs) {
    const base = path.resolve(dir, r);
    const ok = await Promise.any([base, base + '.js', base + '.json', path.join(base, 'index.js')].map((p) => fs.stat(p).then((s) => s.isFile() || Promise.reject()))).then(() => true, () => false);
    assert.ok(ok, `require("${r}") çözülemiyor`);
  }
});
