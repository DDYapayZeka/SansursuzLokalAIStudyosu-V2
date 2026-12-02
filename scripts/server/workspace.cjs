'use strict';
/* Görevler için yerel çalışma alanı (yalnız yerel sunucu, aynı köken; serve.cjs'nin host/origin denetiminin arkasında).
   - Yalnız "open" ile açılmış git depolarına erişilir; yol kaçışı (.., mutlak yol, sembolik bağ, .git) reddedilir.
   - Değişiklikler "stage" ile anlık görüntü alınarak yazılır; görüntü diske de kaydedilir, sunucu yeniden başlasa da
     "revert" hepsini geri alır (yeni açılan dosyalar silinir). "commit" görüntüyü bırakır, değişiklik kalır.
   - Dosya, model onu okuduktan sonra değiştiyse (hash) yazma 409 ile reddedilir.
   - Test komutunu model değil kullanıcı yazar; arayüz çalıştırmadan önce onay ister. Zaman aşımı ve iptal süreç
     grubunu sonlandırır. */
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const sha256 = (text) => crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const exists = (p) => fs.lstat(p).then(() => true, () => false);
const git = (cwd, args, { maxBuffer = 8 * 1024 * 1024 } = {}) => new Promise((resolve, reject) => {
  execFile('git', args, { cwd, maxBuffer, timeout: 20000, windowsHide: true }, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || err.message).trim())) : resolve(String(stdout))));
});
const within = (root, p) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
const NPM_DEFAULT_TEST = /no test specified/i;

function createWorkspaceApi({ stateDir = path.join(os.tmpdir(), 'class-workspace-snapshots'), maxRead = 1024 * 1024, maxWrite = 2 * 1024 * 1024 } = {}) {
  const roots = new Set();
  const snaps = new Map();
  const running = new Map();

  const realRoot = async (root) => {
    if (typeof root !== 'string' || !root.trim()) throw fail(400, 'Depo yolu gerekli.');
    let real; try { real = await fs.realpath(root); } catch { throw fail(404, 'Klasör bulunamadı.'); }
    return real;
  };
  const openedRoot = async (root) => {
    const real = await realRoot(root);
    if (!roots.has(real)) throw fail(403, 'Bu depo açık değil; önce aç (Görevler → Depo bağla).');
    return real;
  };

  /* göreli yolu depo içinde güvenle çöz */
  const safeRel = async (root, rel) => {
    const s = String(rel ?? '').replace(/\\/g, '/').trim();
    const bad = () => fail(400, `Güvensiz yol: ${s || '(boş)'}`);
    if (!s || s.includes('\0') || path.isAbsolute(s) || /^[a-z]:/i.test(s) || s.startsWith('/')) throw bad();
    const segs = s.split('/').filter((x) => x && x !== '.');
    if (!segs.length || segs.some((x) => x === '..')) throw bad();
    if (segs[0] === '.git') throw fail(400, 'Bu yola izin yok: .git');
    const abs = path.resolve(root, ...segs);
    if (!within(root, abs) || abs === root) throw bad();
    let probe = abs;
    while (!(await exists(probe)) && within(root, path.dirname(probe)) && probe !== root) probe = path.dirname(probe);
    const real = await fs.realpath(probe).catch(() => probe);
    if (!within(root, real)) throw fail(400, `Güvensiz yol: ${s} depo dışında (sembolik bağ).`);
    return { abs, rel: segs.join('/') };
  };
  const readText = async (abs) => {
    let st; try { st = await fs.stat(abs); } catch { return { text: null }; }
    if (!st.isFile()) return { text: null, note: 'dosya değil' };
    if (st.size > maxRead) return { text: null, note: `çok büyük (${Math.round(st.size / 1024)} KB)` };
    const buf = await fs.readFile(abs);
    if (buf.subarray(0, 8000).includes(0)) return { text: null, note: 'ikili dosya' };
    return { text: buf.toString('utf8') };
  };

  const snapFile = (token) => path.join(stateDir, token.replace(/[^a-z0-9_-]/gi, '') + '.json');
  const saveSnap = async (token, snap) => { await fs.mkdir(stateDir, { recursive: true }); await fs.writeFile(snapFile(token), JSON.stringify(snap)); };
  const loadSnap = async (token) => {
    if (typeof token !== 'string' || !/^stg_[a-f0-9]{16,}$/.test(token)) throw fail(400, 'Geçersiz anlık görüntü jetonu.');
    if (snaps.has(token)) return snaps.get(token);
    try { const snap = JSON.parse(await fs.readFile(snapFile(token), 'utf8')); snaps.set(token, snap); return snap; }
    catch { throw fail(404, 'Anlık görüntü bulunamadı (zaten onaylanmış ya da geri alınmış olabilir).'); }
  };
  const dropSnap = async (token) => { snaps.delete(token); await fs.rm(snapFile(token), { force: true }); };

  const suggestTest = async (root) => {
    try {
      const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
      if (pkg?.scripts?.test && !NPM_DEFAULT_TEST.test(pkg.scripts.test)) return 'npm test';
    } catch {}
    if (await exists(path.join(root, 'pytest.ini')) || await exists(path.join(root, 'pyproject.toml'))) return 'python -m pytest';
    if (await exists(path.join(root, 'Cargo.toml'))) return 'cargo test';
    if (await exists(path.join(root, 'go.mod'))) return 'go test ./...';
    return '';
  };

  const killTree = (child) => {
    if (!child.pid) return;
    if (process.platform === 'win32') { try { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }); } catch {} return; }
    try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch {} }
    setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 2000).unref?.();
  };

  const routes = {
    async open({ root }) {
      if (typeof root !== 'string' || !path.isAbsolute(root.trim())) throw fail(400, 'Depo yolu mutlak olmalı (ör. /home/ad/proje ya da C:\\proje).');
      const real = await realRoot(root.trim());
      const st = await fs.stat(real);
      if (!st.isDirectory()) throw fail(400, 'Bu bir klasör değil.');
      if (real === path.parse(real).root || real === os.homedir()) throw fail(400, 'Dosya sistemi kökü ya da ev klasörünün kendisi açılamaz; proje klasörünü seç.');
      if (!(await exists(path.join(real, '.git')))) throw fail(400, 'Bu klasör bir git deposu değil (git init ile başlatılmış bir proje seç).');
      roots.add(real);
      const branch = await git(real, ['rev-parse', '--abbrev-ref', 'HEAD']).then((s) => s.trim(), () => '');
      return { ok: true, root: real, name: path.basename(real), git: true, branch, suggestedTest: await suggestTest(real) };
    },
    async files({ root }) {
      const real = await openedRoot(root);
      const out = await git(real, ['ls-files', '-co', '--exclude-standard', '-z']);
      const files = out.split('\0').filter(Boolean).sort();
      return { ok: true, files: files.slice(0, 5000), truncated: files.length > 5000 };
    },
    async read({ root, paths }) {
      const real = await openedRoot(root);
      if (!Array.isArray(paths) || paths.length > 60) throw fail(400, 'paths 1-60 öğelik bir dizi olmalı.');
      const files = {}, hashes = {}, notes = {};
      for (const p of paths) {
        const { abs, rel } = await safeRel(real, p);
        const { text, note } = await readText(abs);
        files[rel] = text; hashes[rel] = text == null ? null : sha256(text); if (note) notes[rel] = note;
      }
      return { ok: true, files, hashes, notes };
    },
    async stage({ root, token, changes, expect }) {
      const real = await openedRoot(root);
      if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw fail(400, 'changes nesnesi gerekli.');
      const entries = Object.entries(changes);
      if (!entries.length || entries.length > 60) throw fail(400, 'Bir seferde 1-60 dosya yazılabilir.');
      const plan = [];
      for (const [p, content] of entries) {
        if (content != null && (typeof content !== 'string' || content.length > maxWrite)) throw fail(400, `${p}: içerik metin olmalı ve 2 MB'ı geçmemeli.`);
        const { abs, rel } = await safeRel(real, p);
        const cur = (await readText(abs)).text;
        plan.push({ abs, rel, content, cur });
      }
      const conflicts = plan.filter((x) => expect && Object.prototype.hasOwnProperty.call(expect, x.rel) && (x.cur == null ? null : sha256(x.cur)) !== expect[x.rel]).map((x) => x.rel);
      if (conflicts.length) throw fail(409, `Dosya bu arada değişti: ${conflicts.join(', ')}. Görevi yeni bir turla yeniden çalıştır.`);
      let id = token, snap;
      if (id) { snap = await loadSnap(id); if (snap.root !== real) throw fail(400, 'Jeton başka bir depoya ait.'); }
      else { id = 'stg_' + crypto.randomBytes(12).toString('hex'); snap = { root: real, files: {}, createdAt: Date.now() }; }
      for (const x of plan) if (!Object.prototype.hasOwnProperty.call(snap.files, x.rel)) snap.files[x.rel] = x.cur;
      for (const x of plan) if (x.content == null && snap.files[x.rel] !== null) throw fail(400, `${x.rel}: mevcut dosyayı silme desteklenmiyor.`);
      snaps.set(id, snap); await saveSnap(id, snap);
      for (const x of plan) {
        if (x.content == null) { await fs.rm(x.abs, { force: true }); continue; }
        await fs.mkdir(path.dirname(x.abs), { recursive: true });
        await fs.writeFile(x.abs, x.content, 'utf8');
      }
      return { ok: true, token: id, changed: plan.map((x) => x.rel) };
    },
    async commit({ token }) { await loadSnap(token); await dropSnap(token); return { ok: true }; },
    async revert({ token }) {
      const snap = await loadSnap(token);
      const restored = [];
      for (const [rel, orig] of Object.entries(snap.files)) {
        const { abs } = await safeRel(snap.root, rel);
        if (orig == null) await fs.rm(abs, { force: true });
        else { await fs.mkdir(path.dirname(abs), { recursive: true }); await fs.writeFile(abs, orig, 'utf8'); }
        restored.push(rel);
      }
      await dropSnap(token);
      return { ok: true, restored };
    },
    async diff({ root }) {
      const real = await openedRoot(root);
      const diff = await git(real, ['diff', 'HEAD', '--no-color', '--no-ext-diff']).catch(() => git(real, ['diff', '--no-color', '--no-ext-diff']));
      const untracked = (await git(real, ['ls-files', '--others', '--exclude-standard', '-z']).catch(() => '')).split('\0').filter(Boolean);
      return { ok: true, diff: diff.slice(0, 400000), truncated: diff.length > 400000, untracked: untracked.slice(0, 500) };
    },
    async test({ root, command, timeoutMs }, { signal } = {}) {
      const real = await openedRoot(root);
      const cmd = String(command ?? '').trim();
      if (!cmd) throw fail(400, 'Test komutu boş.');
      if (/[\r\n]/.test(cmd)) throw fail(400, 'Test komutu tek satır olmalı.');
      if (cmd.length > 400) throw fail(400, 'Test komutu çok uzun.');
      if (running.has(real)) throw fail(409, 'Bu depoda zaten bir test çalışıyor.');
      const limit = Math.min(Math.max(Number(timeoutMs) || 300000, 100), 900000);
      const started = Date.now();
      return new Promise((resolve) => {
        let out = '', timedOut = false, cancelled = false;
        const child = spawn(cmd, { cwd: real, shell: true, detached: process.platform !== 'win32', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' } });
        running.set(real, child);
        const add = (d) => { out += d.toString('utf8'); if (out.length > 400000) out = out.slice(-200000); };
        child.stdout.on('data', add); child.stderr.on('data', add);
        const timer = setTimeout(() => { timedOut = true; killTree(child); }, limit);
        const onAbort = () => { cancelled = true; killTree(child); };
        if (signal?.aborted) onAbort(); else signal?.addEventListener?.('abort', onAbort, { once: true });
        const done = (code, sig, extra = '') => {
          clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); running.delete(real);
          const status = cancelled ? 'cancelled' : !timedOut && code === 0 ? 'passed' : 'failed';
          resolve({ ok: true, status, exitCode: code, signal: sig || null, timedOut, command: cmd, durationMs: Date.now() - started,
            output: (out + extra + (timedOut ? `\n[zaman aşımı: ${Math.round(limit / 1000)} sn sonra durduruldu]` : '') + (cancelled ? '\n[kullanıcı durdurdu]' : '')).slice(-200000) });
        };
        child.on('error', (e) => done(null, null, `\n[başlatılamadı: ${e.message}]`));
        child.on('close', (code, sig) => done(code, sig));
      });
    },
  };

  const handle = async (urlPath, body = {}, opts = {}) => {
    const name = String(urlPath || '').replace(/^\/api\/ws\//, '').replace(/\/+$/, '');
    const fn = Object.prototype.hasOwnProperty.call(routes, name) ? routes[name] : null;
    if (!fn) throw fail(404, 'Bilinmeyen çalışma alanı işlemi.');
    return fn(body || {}, opts);
  };
  return { handle };
}

module.exports = { createWorkspaceApi, sha256 };
