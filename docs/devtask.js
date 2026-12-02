/* Class Görevler: kabul kriterli kodlama görevi.
   Akış (SoduWork'teki iş/denetçi ayrımından esinlenildi, kod alınmadı):
   görev + kabul kriterleri → uygulayıcı model düzenleme blokları üretir → değişiklikler çalışma alanına
   geri alınabilir biçimde uygulanır → testler (kullanıcının yazdığı komut) → bağımsız inceleyici yalnız
   görev/kriter/diff/test çıktısını görür ve her kriter için somut kanıt verir → geçmezse gerekçelerle yeni
   düzeltme turu → kullanıcı onaylar (değişiklik kalır) ya da reddeder (tüm turlar geri alınır).
   Her adım denetim kaydına (hash zinciri) yazılır. Bu dosya DOM'a dokunmaz; Node testleri doğrudan çalıştırır. */
import { uid } from './agents/util.js';

export const STATUS = Object.freeze({
  draft: 'draft', running: 'running', choosing: 'choosing', needsFix: 'needs_fix', awaiting: 'awaiting_approval',
  approved: 'approved', rejected: 'rejected', failed: 'failed', cancelled: 'cancelled',
});
export const STATUS_LABEL = {
  draft: 'Taslak', running: 'Çalışıyor', choosing: 'Model seçimi bekliyor', needs_fix: 'Düzeltme gerekli', awaiting_approval: 'Onay bekliyor',
  approved: 'Onaylandı', rejected: 'Reddedildi', failed: 'Hata', cancelled: 'İptal edildi',
};

/* ---------------- satır diff'i (Myers, O((N+M)·D)) ---------------- */
const toLines = (text) => {
  if (text == null) return [];
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines;
};
const MAX_D = 2000;
function diffOps(a, b) {
  const n = a.length, m = b.length;
  if (!n && !m) return [];
  const max = n + m, off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace = [];
  for (let d = 0; d <= Math.min(max, MAX_D); d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) return backtrack(trace, a, b);
    }
  }
  /* çok farklı iki metin: hepsini sil + hepsini ekle (bellek sınırı) */
  return [...a.map((l) => ['-', l]), ...b.map((l) => ['+', l])];
}
function backtrack(trace, a, b) {
  const ops = []; let x = a.length, y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const w = trace[d], at = (k) => w[k + d + 1];
    const k = x - y;
    const prevK = (k === -d || (k !== d && at(k - 1) < at(k + 1))) ? k + 1 : k - 1;
    const prevX = at(prevK), prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push(['=', a[x - 1]]); x--; y--; }
    if (d > 0) { if (x === prevX) ops.push(['+', b[y - 1]]); else ops.push(['-', a[x - 1]]); }
    x = prevX; y = prevY;
  }
  return ops.reverse();
}

export function diffStats(before, after) {
  let add = 0, del = 0;
  for (const [t] of diffOps(toLines(before), toLines(after))) { if (t === '+') add++; else if (t === '-') del++; }
  return { add, del };
}

/** git biçiminde birleşik diff; aynıysa boş metin */
export function unifiedDiff(path, before, after, context = 3) {
  const ops = diffOps(toLines(before), toLines(after));
  if (!ops.some(([t]) => t !== '=')) return '';
  const head = `--- ${before == null ? '/dev/null' : 'a/' + path}\n+++ ${after == null ? '/dev/null' : 'b/' + path}\n`;
  /* her işlemin a/b satır numaraları */
  let ai = 0, bi = 0;
  const rows = ops.map(([t, line]) => { const r = { t, line, a: ai, b: bi }; if (t !== '+') ai++; if (t !== '-') bi++; return r; });
  const changes = rows.map((r, i) => (r.t !== '=' ? i : -1)).filter((i) => i >= 0);
  const hunks = [];
  let start = changes[0], end = changes[0];
  for (const i of changes.slice(1)) { if (i - end > 2 * context) { hunks.push([start, end]); start = i; } end = i; }
  hunks.push([start, end]);
  const body = hunks.map(([s, e]) => {
    const from = Math.max(0, s - context), to = Math.min(rows.length - 1, e + context);
    const slice = rows.slice(from, to + 1);
    const aLen = slice.filter((r) => r.t !== '+').length, bLen = slice.filter((r) => r.t !== '-').length;
    const aStart = aLen ? slice.find((r) => r.t !== '+').a + 1 : slice[0].a;
    const bStart = bLen ? slice.find((r) => r.t !== '-').b + 1 : slice[0].b;
    return `@@ -${aStart},${aLen} +${bStart},${bLen} @@\n` + slice.map((r) => (r.t === '=' ? ' ' : r.t) + r.line).join('\n');
  });
  return head + body.join('\n') + '\n';
}

/* ---------------- düzenleme blokları ---------------- */
const SEARCH_RX = /^\s*<{5,9}\s*SEARCH\s*$/;
const MID_RX = /^\s*={5,9}\s*$/;
const REPLACE_RX = /^\s*>{5,9}\s*REPLACE\s*$/;
const FILE_RX = /^\s*(?:\*\*)?(?:FILE|DOSYA|File|Dosya)\s*:\s*(?:\*\*)?\s*`?([^`*\s][^`*]*?)`?\s*(?:\*\*)?\s*$/;
const BARE_PATH_RX = /^\s*`?((?:[\w@.-]+\/)*[\w@.-]+\.[\w-]+)`?\s*:?\s*$/;

/** FILE: yol + <<<<<<< SEARCH / ======= / >>>>>>> REPLACE bloklarını ayıklar */
export function parseEditBlocks(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const edits = []; let path = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(FILE_RX);
    if (f) { path = f[1].trim(); continue; }
    if (SEARCH_RX.test(line)) {
      const search = []; const replace = []; let j = i + 1;
      while (j < lines.length && !MID_RX.test(lines[j])) search.push(lines[j++]);
      j++;
      while (j < lines.length && !REPLACE_RX.test(lines[j])) replace.push(lines[j++]);
      if (j >= lines.length) break; /* yarım blok: yok say */
      edits.push({ path, search: search.join('\n'), replace: replace.join('\n') });
      i = j; continue;
    }
    if (!/^\s*```/.test(line)) { const p = line.match(BARE_PATH_RX); if (p && /[./]/.test(p[1])) path = p[1]; }
  }
  return edits;
}

export const safePath = (p) => {
  const s = String(p || '').trim().replace(/\\/g, '/');
  if (!s || s.includes('\0') || /^\//.test(s) || /^[a-z]:\//i.test(s) || s.split('/').some((seg) => seg === '..')) return '';
  return s.replace(/^\.\//, '');
};
const count = (hay, needle) => { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) >= 0) { n++; i += needle.length || 1; } return n; };

/** Düzenlemeleri bellekteki dosyalara uygular; dosyalara dokunmaz, yeni nesne döner */
export function applyEdits(files, edits) {
  const out = { ...files }; const errors = [];
  for (const e of edits || []) {
    const path = safePath(e.path);
    if (!path) { errors.push({ path: String(e.path || ''), reason: e.path ? 'Güvensiz yol (mutlak yol ya da ..) reddedildi.' : 'Blok için dosya yolu (FILE: …) yazılmamış.' }); continue; }
    const cur = out[path];
    const search = String(e.search ?? ''), replace = String(e.replace ?? '');
    if (!search.trim()) {
      if (cur != null && String(cur).trim()) { errors.push({ path, reason: 'Dosya zaten var; değiştirmek için SEARCH bölümüne mevcut satırları yaz.' }); continue; }
      out[path] = replace.endsWith('\n') ? replace : replace + '\n';
      continue;
    }
    if (cur == null) { errors.push({ path, reason: 'Dosya bulunamadı (SEARCH dolu olduğu için yeni dosya açılmadı).' }); continue; }
    const n = count(cur, search);
    if (n === 1) { const i = cur.indexOf(search); out[path] = cur.slice(0, i) + replace + cur.slice(i + search.length); continue; }
    if (n > 1) { errors.push({ path, reason: 'SEARCH metni dosyada birden fazla yerde geçiyor; daha çok satır ekleyerek tekilleştir.' }); continue; }
    /* satır sonu boşluklarını yok sayarak satır penceresi ara */
    const fl = String(cur).split('\n'), sl = search.split('\n').map((l) => l.trimEnd());
    const hits = [];
    for (let i = 0; i + sl.length <= fl.length; i++) if (sl.every((l, k) => fl[i + k].trimEnd() === l)) hits.push(i);
    if (hits.length === 1) { fl.splice(hits[0], sl.length, ...replace.split('\n')); out[path] = fl.join('\n'); continue; }
    errors.push({ path, reason: hits.length > 1 ? 'SEARCH metni dosyada birden fazla yerde geçiyor; daha çok satır ekleyerek tekilleştir.' : 'SEARCH metni dosyada bulunamadı (dosyadaki satırlarla birebir aynı olmalı).' });
  }
  return { files: out, errors };
}

/* ---------------- kabul kriterleri ve inceleme ---------------- */
export function parseCriteria(input) {
  const raw = Array.isArray(input) ? input.map((c) => (typeof c === 'string' ? c : c?.text || '')) : String(input || '').split('\n');
  const seen = new Set(); const out = [];
  for (const line of raw) {
    const t = String(line).replace(/^\s*(?:[-*•✓✔]|\d+\s*[.)]|K\d+\s*[:.)])\s*/i, '').trim();
    const key = t.toLocaleLowerCase('tr');
    if (!t || seen.has(key)) continue;
    seen.add(key); out.push({ id: `K${out.length + 1}`, text: t.slice(0, 300) });
    if (out.length >= 12) break;
  }
  return out;
}

const VAGUE = /^(?:iyi|güzel|tamam|ok|okay|lgtm|evet|olur|uygun|doğru|geçti|sorun yok|iyi görünüyor|güzel görünüyor|looks good|fine|yes|pass(?:ed)?|karşılandı|karşılanıyor)$/i;
const isVague = (s) => { const t = String(s || '').replace(/[.!…"'`]+/g, '').trim(); return t.length < 15 || VAGUE.test(t); };
const truthy = (v) => v === true || /^(?:true|evet|geçti|pass(?:ed)?|ok|yes|karşılandı)$/i.test(String(v ?? '').trim());

function parseJsonLoose(text) {
  const t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('JSON yok');
  const s = t.slice(a, b + 1);
  try { return JSON.parse(s); } catch { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); }
}

/** İnceleyici cevabını kriter kriter doğrular; somut gerekçesi olmayan onayı kabul etmez */
export function parseReview(text, criteria, { tests } = {}) {
  const problems = []; let data = null;
  try { data = parseJsonLoose(text); } catch { problems.push('İnceleme cevabı JSON biçiminde değil; kriter kararları okunamadı.'); }
  const list = Array.isArray(data?.verdicts) ? data.verdicts : Array.isArray(data?.criteria) ? data.criteria : Array.isArray(data?.results) ? data.results : [];
  const verdicts = criteria.map((c, i) => {
    const v = list.find((x) => String(x?.id || '').trim().toUpperCase() === c.id) || (list.every((x) => !x?.id) ? list[i] : null);
    if (!v) return { id: c.id, text: c.text, ok: false, evidence: data ? 'İnceleyici bu kriteri değerlendirmedi.' : 'İnceleme okunamadı.' };
    const ev = String(v.evidence ?? v.reason ?? v.gerekce ?? v.gerekçe ?? '').trim().slice(0, 1200);
    const ok = truthy(v.ok ?? v.pass ?? v.passed);
    if (ok && isVague(ev)) return { id: c.id, text: c.text, ok: false, evidence: `Belirsiz gerekçe kabul edilmedi: "${ev || '(boş)'}". Somut kanıt (dosya, satır, test çıktısı) gerekir.` };
    return { id: c.id, text: c.text, ok, evidence: ev || 'Gerekçe yazılmadı.' };
  });
  const st = tests?.status;
  if (st === 'failed') problems.push(`Testler başarısız${tests.exitCode != null ? ` (çıkış kodu ${tests.exitCode})` : ''}.`);
  if (st === 'error') problems.push(`Testler çalıştırılamadı: ${tests.output || tests.reason || 'bilinmeyen hata'}`.slice(0, 300));
  const pass = criteria.length > 0 && verdicts.every((v) => v.ok) && st !== 'failed' && st !== 'error' && !!data;
  return { pass, verdicts, summary: String(data?.summary || '').slice(0, 1200), problems };
}

/* ---------------- model mesajları ---------------- */
const tail = (s, n) => { const t = String(s || ''); return t.length > n ? '…' + t.slice(-n) : t; };
const IMPL_SYSTEM = [
  'Sen bir kodlama ajanısın. Görevi kabul kriterlerini karşılayacak en küçük değişiklikle yap.',
  'Önce "Plan:" başlığıyla 1-5 maddelik kısa bir plan yaz. Sonra değişiklikleri YALNIZCA şu biçimde ver:',
  'FILE: göreli/yol.js',
  '<<<<<<< SEARCH',
  '(dosyadaki mevcut satırlar, birebir)',
  '=======',
  '(yerine gelecek satırlar)',
  '>>>>>>> REPLACE',
  'Yeni dosya için SEARCH bölümünü boş bırak. Her blok tek bir yerde eşleşmeli. Mutlak yol ya da .. kullanma.',
  'Komut çalıştırmayı önerme; testleri sistem kullanıcının izniyle çalıştırır. Dosyanın tamamını yeniden yazma.',
].join('\n');

export function buildImplementMessages({ task, criteria, files = {}, tree = [], previous = null, maxChars = 48000 }) {
  let budget = maxChars;
  const fileText = Object.entries(files).map(([p, c]) => {
    if (c == null) return `### ${p}\n(dosya yok — gerekirse SEARCH boş blokla oluştur)`;
    const body = String(c).slice(0, Math.max(0, budget)); budget -= body.length;
    return `### ${p}\n\`\`\`\n${body}${body.length < String(c).length ? '\n… (kısaltıldı)' : ''}\n\`\`\``;
  }).join('\n\n');
  const parts = [
    `Görev: ${task.title ? task.title + '\n' : ''}${task.description || ''}`.trim(),
    'Kabul kriterleri:\n' + criteria.map((c) => `${c.id}: ${c.text}`).join('\n'),
    tree.length ? 'Depodaki dosyalar (ilk 300):\n' + tree.slice(0, 300).join('\n') : '',
    fileText ? 'Seçili dosyaların güncel içeriği:\n\n' + fileText : 'Seçili dosya yok; gerekiyorsa yeni dosya oluştur.',
  ];
  if (previous) {
    const fails = (previous.review?.verdicts || []).filter((v) => !v.ok).map((v) => `- ${v.id} ✗ ${v.evidence}`);
    parts.push([
      'ÖNCEKİ TUR GEÇMEDİ. Aşağıdaki gerekçeleri gider; dosyalar önceki turun değişiklikleri uygulanmış hâlde yukarıda.',
      fails.length ? 'İnceleyici gerekçeleri:\n' + fails.join('\n') : '',
      (previous.problems || []).length ? 'Sorunlar:\n' + previous.problems.map((p) => '- ' + p).join('\n') : '',
      previous.tests && previous.tests.status !== 'not_run' ? `Test (${previous.tests.status}) çıktısının sonu:\n\`\`\`\n${tail(previous.tests.output, 3000)}\n\`\`\`` : '',
    ].filter(Boolean).join('\n\n'));
  }
  return [{ role: 'system', content: IMPL_SYSTEM }, { role: 'user', content: parts.filter(Boolean).join('\n\n') }];
}

const REVIEW_SYSTEM = [
  'Sen bağımsız bir kod inceleyicisisin. Değişikliği yapan sen değilsin; yalnız sana verilen görev, kabul kriterleri, diff ve test sonucuna dayan.',
  'Her kriter için ayrı karar ver ve somut kanıt yaz (dosya adı, diff satırı ya da test çıktısı). "İyi görünüyor" gibi belirsiz gerekçe geçersiz sayılır.',
  'Test başarısızsa ilgili kriterleri geçirme. Emin değilsen ok:false ver ve neyin eksik olduğunu yaz.',
  'YALNIZCA şu JSON\'u döndür:',
  '{"verdicts":[{"id":"K1","ok":true,"evidence":"..."}],"summary":"kısa genel değerlendirme"}',
].join('\n');

export function buildReviewMessages({ task, criteria, diff, tests }) {
  const t = tests || { status: 'not_run' };
  const testText = t.status === 'not_run'
    ? `Testler çalıştırılmadı: ${t.reason || 'test çalıştırıcı yok'}`
    : `Test komutu: ${t.command || '?'}\nDurum: ${t.status}${t.exitCode != null ? ` (çıkış kodu ${t.exitCode})` : ''}\nÇıktının sonu:\n\`\`\`\n${tail(t.output, 4000)}\n\`\`\``;
  return [
    { role: 'system', content: REVIEW_SYSTEM },
    { role: 'user', content: [
      `Görev: ${task.title ? task.title + '\n' : ''}${task.description || ''}`.trim(),
      'Kabul kriterleri:\n' + criteria.map((c) => `${c.id}: ${c.text}`).join('\n'),
      testText,
      'Görev başından bu yana toplam diff:\n```diff\n' + (String(diff || '').slice(0, 24000) || '(değişiklik yok)') + '\n```',
    ].join('\n\n') },
  ];
}

/* ---------------- çalışma alanları ---------------- */
/** Bellekte dosyalar: testler ve çevrimdışı kaynak çalışma alanı için temel */
export function createMemoryWorkspace(initial = {}, { kind = 'memory', label = 'Bellek', test = null, onCommit = null } = {}) {
  const files = new Map(Object.entries(initial));
  const snaps = new Map();
  return {
    kind, label, canTest: typeof test === 'function', test,
    list: async () => [...files.keys()].sort(),
    read: async (paths) => Object.fromEntries((paths || []).map((p) => [p, files.has(p) ? files.get(p) : null])),
    stage: async (changes, token) => {
      const id = token || uid('stg'); const snap = snaps.get(id) || new Map(); snaps.set(id, snap);
      for (const [p, c] of Object.entries(changes)) {
        if (!snap.has(p)) snap.set(p, files.has(p) ? files.get(p) : null);
        if (c == null) files.delete(p); else files.set(p, c);
      }
      return id;
    },
    commit: async (token) => {
      const snap = snaps.get(token); snaps.delete(token);
      if (snap && onCommit) await onCommit(Object.fromEntries([...snap.keys()].map((p) => [p, files.has(p) ? files.get(p) : null])));
    },
    revert: async (token) => {
      const snap = snaps.get(token); if (!snap) return;
      for (const [p, orig] of snap) { if (orig == null) files.delete(p); else files.set(p, orig); }
      snaps.delete(token);
    },
  };
}

/* ---------------- görev döngüsü ---------------- */
const abortErr = () => new DOMException('İptal edildi', 'AbortError');
const isAbort = (e) => e?.name === 'AbortError';

export function createTaskRunner({ workspace, implement, review, models = {}, audit = null, store, now = Date.now, maxRounds = 4 }) {
  const ws = () => (typeof workspace === 'function' ? workspace() : workspace);
  const mdl = () => (typeof models === 'function' ? models() : models) || {};
  const log = (type, payload, jobId) => audit?.append(type, payload, { actor: 'gorev', jobId }).catch?.(() => {});
  const save = async (task) => { task.updatedAt = now(); await store.put('tasks', task); return task; };
  const get = async (id) => { const t = await store.get('tasks', id); if (!t) throw new Error('Görev bulunamadı.'); return t; };

  const create = async ({ title = '', description = '', criteria, files = [], testCommand = '' } = {}) => {
    const crit = parseCriteria(criteria);
    if (!String(description || title).trim()) throw new Error('Görevi bir cümleyle tanımla.');
    if (!crit.length) throw new Error('En az bir kabul kriteri yaz (her satıra bir tane).');
    const w = ws();
    const task = {
      id: uid('task'), title: String(title || description).trim().slice(0, 120), description: String(description || '').trim(),
      criteria: crit, files: [...new Set((files || []).map(safePath).filter(Boolean))], testCommand: String(testCommand || '').trim(),
      workspace: { kind: w.kind, label: w.label }, status: STATUS.draft, rounds: [], baseline: {}, token: null,
      diff: '', stats: { add: 0, del: 0 }, createdAt: now(), updatedAt: now(),
    };
    await save(task);
    await log('task.created', { title: task.title, criteria: crit.map((c) => c.text), files: task.files, workspace: task.workspace, testCommand: task.testCommand }, task.id);
    return task;
  };

  const extractPlan = (text) => (text.match(/Plan\s*:?\s*\n([\s\S]*?)(?=\n\s*(?:FILE|DOSYA)\s*:|\n\s*<{5,9}\s*SEARCH|$)/i)?.[1] || '').trim().slice(0, 1500);
  const editsOf = (task, edits) => [...new Set([...task.files, ...edits.map((e) => safePath(e.path)).filter(Boolean)])];

  /* Tur gövdesi: düzenlemeleri uygula → test → bağımsız inceleme. Hata/iptalde görev bellekteki hâliyle kaydedilir
     (diske yazılmış değişikliğin geri alma jetonu kaybolmasın). */
  const runRound = async (task, r, { text, edits }, { signal, onStep, pushed = false }) => {
    const w = ws();
    const finish = async (status, extra = {}) => { r.endedAt = now(); if (!pushed && !task.rounds.includes(r)) task.rounds.push(r); Object.assign(task, { status, ...extra }); return save(task); };
    try {
      if (signal?.aborted) throw abortErr();
      r.output = String(text || '').slice(0, 16000);
      r.plan = extractPlan(String(text || ''));
      r.edits = edits.map((e) => ({ path: e.path, search: e.search.split('\n').length, replace: e.replace.split('\n').length }));
      if (!edits.length) {
        r.problems.push('Model düzenleme bloğu üretmedi (FILE: … <<<<<<< SEARCH … ======= … >>>>>>> REPLACE).');
        await log('round.implemented', { round: r.n, model: r.implementer, edits: 0, problems: r.problems }, task.id);
        return finish(STATUS.needsFix);
      }
      const paths = editsOf(task, edits);
      const before = await w.read(paths);
      const { files: next, errors } = applyEdits(before, edits);
      r.errors = errors; r.problems.push(...errors.map((e) => `${e.path || '?'}: ${e.reason}`));
      const changes = Object.fromEntries(paths.filter((p) => next[p] !== before[p]).map((p) => [p, next[p]]));
      r.changed = Object.keys(changes);
      if (!r.changed.length) {
        r.problems.push('Hiçbir değişiklik uygulanamadı.');
        await log('round.implemented', { round: r.n, model: r.implementer, edits: edits.length, changed: [], errors }, task.id);
        return finish(STATUS.needsFix);
      }
      for (const p of r.changed) if (!(p in task.baseline)) task.baseline[p] = before[p];
      task.token = await w.stage(changes, task.token);
      await save(task); /* jeton hemen kalıcı: sonraki adımlar patlasa da "Reddet" geri alabilir */
      r.diff = r.changed.map((p) => unifiedDiff(p, before[p], next[p])).join('');
      const finals = await w.read(Object.keys(task.baseline));
      /* çevrimdışı (bellek/kaynak) çalışma alanı sayfa yenilense de sürsün diye son içerikler görevde tutulur (küçükse) */
      const size = Object.values(finals).reduce((n, c) => n + String(c ?? '').length, 0);
      task.finals = size <= 400000 ? finals : null;
      task.diff = Object.keys(task.baseline).map((p) => unifiedDiff(p, task.baseline[p], finals[p])).join('');
      task.stats = Object.keys(task.baseline).reduce((st, p) => { const d = diffStats(task.baseline[p], finals[p]); return { add: st.add + d.add, del: st.del + d.del }; }, { add: 0, del: 0 });
      await log('round.implemented', { round: r.n, model: r.implementer, edits: edits.length, changed: r.changed, errors }, task.id);
      if (signal?.aborted) throw abortErr();

      if (w.canTest && typeof w.test === 'function' && task.testCommand) {
        onStep(`Testler çalışıyor: ${task.testCommand}`);
        try { r.tests = await w.test(task.testCommand, { signal }); } catch (e) { if (isAbort(e) || signal?.aborted) throw e; r.tests = { status: 'error', output: String(e?.message || e), command: task.testCommand }; }
      } else {
        r.tests = { status: 'not_run', reason: !w.canTest ? 'Bu çalışma alanında test çalıştırıcı yok (yerel sunucu bağlı değil).' : 'Test komutu girilmedi.' };
      }
      if (r.tests.output) r.tests.output = tail(r.tests.output, 12000);
      await log('round.tested', { round: r.n, command: r.tests.command || task.testCommand || '', status: r.tests.status, exitCode: r.tests.exitCode ?? null, durationMs: r.tests.durationMs ?? null }, task.id);
      if (signal?.aborted) throw abortErr();

      onStep(`Bağımsız inceleme (${r.reviewer})`);
      let rtext = '';
      try { rtext = String(await review(buildReviewMessages({ task, criteria: task.criteria, diff: task.diff, tests: r.tests }), { signal, role: 'reviewer' }) || ''); }
      catch (e) { if (isAbort(e) || signal?.aborted) throw e; rtext = ''; r.problems.push(`İnceleme yapılamadı: ${e?.message || e}`); }
      if (signal?.aborted) throw abortErr();
      r.review = parseReview(rtext, task.criteria, { tests: r.tests });
      r.review.raw = rtext.slice(0, 8000);
      r.problems.push(...r.review.problems);
      await log('round.reviewed', { round: r.n, model: r.reviewer, pass: r.review.pass, failed: r.review.verdicts.filter((v) => !v.ok).map((v) => v.id) }, task.id);
      return finish(r.review.pass ? STATUS.awaiting : STATUS.needsFix, { limitReached: !r.review.pass && r.n >= maxRounds });
    } catch (e) {
      if (isAbort(e) || signal?.aborted) { await log('round.cancelled', { round: r.n }, task.id); return finish(STATUS.cancelled); }
      r.problems.push(String(e?.message || e));
      await log('round.failed', { round: r.n, error: String(e?.message || e).slice(0, 500) }, task.id);
      return finish(STATUS.failed, { error: String(e?.message || e) });
    }
  };

  /* round: tek model ya da `candidates` ile birden çok model. Çok modelde her adayın diff'i yan yana hazırlanır,
     dosyalara dokunulmaz; kullanıcı choose() ile birini seçince o aday uygulanır, test edilir ve incelenir. */
  const round = async (id, { signal, onStep = () => {}, candidates = [] } = {}) => {
    const task = await get(id);
    if ([STATUS.approved, STATUS.rejected].includes(task.status)) throw new Error('Bu görev kapandı.');
    const w = ws(); const m = mdl();
    const multi = [...new Set((candidates || []).map((x) => String(x || '').trim()).filter(Boolean))];
    const r = { n: task.rounds.length + 1, implementer: m.implementer || '?', reviewer: m.reviewer || m.implementer || '?', startedAt: now(), plan: '', edits: [], changed: [], errors: [], diff: '', tests: null, review: null, problems: [] };
    const fail = async (e) => {
      r.endedAt = now(); if (!task.rounds.includes(r)) task.rounds.push(r);
      if (isAbort(e) || signal?.aborted) { await log('round.cancelled', { round: r.n }, task.id); task.status = STATUS.cancelled; return save(task); }
      r.problems.push(String(e?.message || e)); task.status = STATUS.failed; task.error = String(e?.message || e);
      await log('round.failed', { round: r.n, error: String(e?.message || e).slice(0, 500) }, task.id);
      return save(task);
    };
    let outs;
    try {
      if (signal?.aborted) throw abortErr();
      task.status = STATUS.running; await save(task);
      onStep('Dosyalar okunuyor');
      const tree = (await w.list().catch(() => [])).slice(0, 2000);
      const current = await w.read(task.files);
      const previous = task.rounds[task.rounds.length - 1] || null;
      const msgs = buildImplementMessages({ task, criteria: task.criteria, files: current, tree, previous });
      outs = [];
      for (const model of multi.length >= 2 ? multi : [null]) {
        onStep(`Uygulayıcı (${model || r.implementer}) çalışıyor`);
        const text = String(await implement(msgs, { signal, role: 'implementer', ...(model ? { model } : {}) }) || '');
        if (signal?.aborted) throw abortErr();
        outs.push({ model: model || r.implementer, text, edits: parseEditBlocks(text) });
      }
      if (outs.length > 1) {
        const paths = [...new Set(outs.flatMap((o) => editsOf(task, o.edits)))];
        const before = await w.read(paths);
        r.candidates = outs.map((o) => {
          const { files: next, errors } = applyEdits(before, o.edits);
          const changed = paths.filter((p) => next[p] !== before[p]);
          const stats = changed.reduce((st, p) => { const d = diffStats(before[p], next[p]); return { add: st.add + d.add, del: st.del + d.del }; }, { add: 0, del: 0 });
          return { model: o.model, plan: extractPlan(o.text), output: o.text.slice(0, 16000), edits: o.edits, errors, changed, stats, diff: changed.map((p) => unifiedDiff(p, before[p], next[p])).join('') };
        });
        r.implementer = 'seçim bekliyor';
        r.endedAt = now(); task.rounds.push(r); task.status = STATUS.choosing; delete task.error;
        await log('round.candidates', { round: r.n, models: r.candidates.map((c) => c.model), stats: r.candidates.map((c) => c.stats), errors: r.candidates.map((c) => c.errors.length) }, task.id);
        return save(task);
      }
    } catch (e) { return fail(e); }
    r.implementer = outs[0].model;
    return runRound(task, r, outs[0], { signal, onStep });
  };

  const choose = async (id, index, { signal, onStep = () => {} } = {}) => {
    const task = await get(id);
    const r = task.rounds[task.rounds.length - 1];
    if (task.status !== STATUS.choosing || !r?.candidates) throw new Error('Bu görev model seçimi beklemiyor.');
    const c = r.candidates[Number(index)];
    if (!c) throw new Error('Böyle bir aday yok.');
    r.chosen = Number(index); r.implementer = c.model; r.startedAt = now();
    task.status = STATUS.running; await save(task);
    await log('round.chosen', { round: r.n, model: c.model, rejected: r.candidates.filter((_, i) => i !== r.chosen).map((x) => x.model) }, task.id);
    return runRound(task, r, { text: c.output, edits: c.edits }, { signal, onStep, pushed: true });
  };

  const decide = async (id, decision, note = '', { force = false } = {}) => {
    const task = await get(id); const w = ws();
    if (decision === 'approve') {
      if (task.status === STATUS.needsFix && !force) throw new Error('İnceleme geçmedi; yine de onaylamak için açıkça onayla.');
      if (![STATUS.awaiting, STATUS.needsFix].includes(task.status)) throw new Error('Bu görev şu anda onaya hazır değil.');
      if (task.token) await w.commit(task.token);
      task.status = STATUS.approved;
    } else if (decision === 'reject') {
      if ([STATUS.approved, STATUS.rejected].includes(task.status)) throw new Error('Bu görev kapandı.');
      if (task.token) await w.revert(task.token);
      task.status = STATUS.rejected;
    } else throw new Error('Bilinmeyen karar.');
    task.decision = { decision, note: String(note || '').slice(0, 500), forced: !!force, at: now(), by: 'kullanıcı' };
    await save(task);
    await log(decision === 'approve' ? 'task.approved' : 'task.rejected', { note: task.decision.note, forced: task.decision.forced, stats: task.stats }, task.id);
    return task;
  };

  const list = async () => (await store.all('tasks')).sort((a, b) => b.updatedAt - a.updatedAt);
  const remove = async (id) => { const t = await get(id); if (![STATUS.approved, STATUS.rejected, STATUS.draft, STATUS.failed].includes(t.status)) throw new Error('Açık değişikliği olan görev silinemez; önce onayla ya da reddet.'); await store.del('tasks', id); };
  return { create, round, choose, decide, get, list, remove };
}
