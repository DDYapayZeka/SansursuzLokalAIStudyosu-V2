'use strict';

const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs/promises');
const { assertPublicUrl } = require('../search/content');

const YT_URL = 'https://www.youtube.com/watch?v=';
const DEFAULT_TIMEOUT = 90000;

const exec = (cmd, args = [], opts = {}) => new Promise((resolve, reject) => {
  const run = opts.runner || execFile;
  run(cmd, args, {
    timeout: opts.timeout || DEFAULT_TIMEOUT,
    maxBuffer: opts.maxBuffer || 8 * 1024 * 1024,
    cwd: opts.cwd || os.tmpdir(),
    env: { ...process.env, ...(opts.env || {}) },
  }, (err, stdout, stderr) => {
    if (err) return reject(new Error(String(stderr || err.message || err).trim() || `${cmd} başarısız`));
    resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
  });
});

const decode = (s) => String(s ?? '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => { const n = parseInt(h, 16); return Number.isInteger(n) && n >= 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : '\uFFFD'; })
  .replace(/&#(\d+);/g, (_, d) => { const n = Number(d); return Number.isInteger(n) && n >= 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : '\uFFFD'; })
  .trim();

const stripTags = (s) => String(decode(s)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function safeUrl(value) {
  const url = new URL(decode(value));
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Yalnızca http/https adresleri desteklenir.');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      /^\[?(::1|fe[89ab][0-9a-f]*:|::ffff:(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.))/i.test(host)) {
    throw new Error('Yerel/ağ içi adresler engellendi.');
  }
  return url.toString();
}

function parseJson(text) {
  const raw = String(text || '').trim();
  const start = raw.search(/[[{]/);
  if (start < 0) throw new Error('JSON çıktısı bulunamadı.');
  return JSON.parse(raw.slice(start));
}

function parseJsonLines(text) {
  return String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

function parseRss(xml) {
  const blocks = String(xml || '').match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  const items = [];
  for (const block of blocks) {
    const title = stripTags(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
    const rssLink = decode(block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]);
    const atomLink = decode(block.match(/<link[^>]+href\s*=\s*["']([^"']+)["']/i)?.[1]);
    let url = '';
    try { url = safeUrl(rssLink || atomLink); } catch { url = ''; }
    const description = stripTags(block.match(/<(description|summary|content)[^>]*>([\s\S]*?)<\/\1>/i)?.[2]).slice(0, 600);
    const pubDate = stripTags(block.match(/<(pubDate|published|updated)[^>]*>([\s\S]*?)<\/\1>/i)?.[2]);
    items.push({ title, url, description, pubDate });
  }
  return items;
}

function rx(value, fallback) {
  if (!value) return fallback;
  try { return new RegExp(value, 'i'); } catch { return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }
}

function extractLinks(text, input = {}) {
  const include = rx(input.filter, null);
  const exclude = rx(input.exclude, /(login|signup|logout|javascript:|mailto:|tel:|\.css|\.js|\.png|\.jpe?g|\.gif|\.svg|\.ico)/i);
  const found = String(text || '').match(/https?:\/\/[^\s)>"'`<>]+/gi) || [];
  const links = [];
  const seen = new Set();
  for (const raw of found) {
    const url = decode(raw.replace(/[.,;:]+$/, ''));
    if (seen.has(url) || (include && !include.test(url)) || exclude.test(url)) continue;
    seen.add(url); links.push(url);
    if (links.length >= (Number(input.limit) || 30)) break;
  }
  return links;
}

function parseVtt(raw, input = {}) {
  const seen = new Set();
  const withTime = Boolean(input.timestamps);
  return String(raw || '').split(/\r?\n\s*\r?\n/).flatMap((block) => {
    const cue = block.split(/\r?\n/).find((line) => line.includes('-->')) || '';
    const stamp = withTime ? cue.split('-->')[0].trim().slice(0, 8) + ' ' : '';
    return block.split(/\r?\n/)
      .filter((line) => line && !line.includes('-->') && !/^(WEBVTT|NOTE|Kind:|Language:)/i.test(line) && !/^\d+$/.test(line.trim()))
      .map((line) => decode(line.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
      .filter((line) => line && !seen.has(line) && Boolean(seen.add(line)))
      .map((line) => stamp + line);
  }).join(withTime ? '\n' : ' ');
}

async function underRoot(target, root) {
  const base = path.resolve(root);
  const file = path.isAbsolute(String(target || '')) ? path.resolve(target) : path.resolve(base, String(target || ''));
  const canonical = async (p) => {
    let cur = path.resolve(p);
    for (;;) {
      try { return await fs.realpath(cur); } catch {}
      const parent = path.dirname(cur);
      if (parent === cur) return cur;
      cur = parent;
    }
  };
  const [resolvedFile, resolvedBase] = await Promise.all([canonical(file), canonical(base)]);
  if (resolvedFile !== resolvedBase && !resolvedFile.startsWith(resolvedBase + path.sep)) throw new Error(`Dosya yalnızca ${base} altında olabilir.`);
  return resolvedFile;
}

async function fetchText(url, opts = {}) {
  let next = safeUrl(url);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublicUrl(next);
    const res = await fetch(next, {
      redirect: 'manual',
      signal: AbortSignal.timeout(opts.timeout || 15000),
      headers: { 'User-Agent': 'Class-NotebookLM-Toolkit/1.0', Accept: 'text/html,application/xml,text/plain,*/*' },
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Yönlendirme adresi bulunamadı.');
      next = safeUrl(new URL(loc, next).toString());
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > 2 * 1024 * 1024) throw new Error('İçerik çok büyük (2 MB sınırı).');
    return text;
  }
  throw new Error('Çok fazla yönlendirme.');
}

async function has(cmd, opts = {}) {
  try { await exec(cmd, ['--version'], { ...opts, timeout: 5000 }); return true; } catch { return false; }
}

async function status(opts = {}) {
  const notebooklm = await has('notebooklm', opts);
  const ytDlp = await has('yt-dlp', opts);
  return {
    ok: true,
    notebooklm,
    ytDlp,
    ready: notebooklm && ytDlp,
    hint: notebooklm && ytDlp ? '' : 'Özellikler için: pip install notebooklm-py yt-dlp ve notebooklm login',
  };
}

async function nlmJson(args, opts = {}) {
  const { stdout } = await exec('notebooklm', [...args, '--json'], opts);
  return parseJson(stdout);
}

async function addSources(urls, notebook, opts = {}) {
  const list = [...new Set((urls || []).filter(Boolean))];
  let added = 0, failed = 0;
  for (const url of list) {
    const args = ['source', 'add', safeUrl(url)];
    if (notebook) args.push('--notebook', String(notebook));
    args.push('--json');
    try {
      const result = await exec('notebooklm', args, opts);
      if (parseJson(result.stdout)?.source_id) added++; else failed++;
    } catch { failed++; }
    if (opts.delay) await opts.delay();
  }
  return { total: list.length, added, failed };
}

async function listVideos(url, limit, opts = {}) {
  const { stdout } = await exec('yt-dlp', ['--flat-playlist', '--print', 'https://www.youtube.com/watch?v=%(id)s', '--playlist-end', String(limit || 50), '--no-warnings', safeUrl(url)], opts);
  return [...new Set(stdout.split(/\r?\n/).map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u)))];
}

async function youtube(input = {}, opts = {}) {
  const action = String(input.action || 'list-only');
  const url = safeUrl(input.url);
  const videos = await listVideos(url, input.limit, opts);
  if (action === 'list-only') return { ok: true, action, videos, count: videos.length };
  if (action === 'playlist' || action === 'channel') {
    const imported = await addSources(videos, input.notebook, opts);
    return { ok: true, action, videos, count: videos.length, imported };
  }
  throw new Error('Bilinmeyen YouTube işlemi.');
}

async function webLinks(input = {}, opts = {}) {
  const mode = String(input.mode || 'extract');
  const source = String(input.target || input.url || '');
  const raw = mode === 'import-file'
    ? await fs.readFile(await underRoot(source, opts.importDir || path.join(os.tmpdir(), 'class-nlm-imports')), 'utf8')
    : await fetchText(source, opts);
  const links = extractLinks(raw, input);
  if (mode === 'extract') return { ok: true, links, count: links.length };
  return { ok: true, links, count: links.length, imported: await addSources(links, input.notebook, opts) };
}

async function transcript(input = {}, opts = {}) {
  const url = safeUrl(input.url);
  const langs = [String(input.lang || 'tr'), 'en'].filter((v, i, a) => a.indexOf(v) === i);
  let title = 'Video';
  try { title = (await exec('yt-dlp', ['--print', '%(title)s', '--no-warnings', url], opts)).stdout.trim() || 'Video'; } catch {}
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'class-nlm-'));
  try {
    for (const lang of langs) {
      for (const flag of ['--write-subs', '--write-auto-subs']) {
        const out = path.join(dir, '%(id)s');
        try { await exec('yt-dlp', [flag, '--sub-langs', `${lang}*`, '--skip-download', '--output', out, url], opts); } catch { continue; }
        const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.vtt'));
        if (!files.length) continue;
        const vtt = await fs.readFile(path.join(dir, files[0]), 'utf8');
        return { ok: true, title, url, lang, text: parseVtt(vtt, input) };
      }
    }
    throw new Error('Alt yazı bulunamadı.');
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function rss(input = {}, opts = {}) {
  const xml = await fetchText(input.url, opts);
  const items = parseRss(xml).slice(0, Number(input.limit) || 20);
  if (!items.length) throw new Error('RSS/Atom öğesi bulunamadı.');
  if (input.mode === 'list') return { ok: true, items, count: items.length };
  return { ok: true, items, count: items.length, imported: await addSources(items.map((i) => i.url), input.notebook, opts) };
}

async function ytSearch(input = {}, opts = {}) {
  const query = String(input.query || '').trim().slice(0, 200);
  if (!query) throw new Error('Arama sözcüğü gerekir.');
  const limit = Number(input.limit) || 10;
  const { stdout } = await exec('yt-dlp', ['--flat-playlist', '-j', '--playlist-end', String(limit), '--no-warnings', `ytsearch${limit}:${query}`], opts);
  const rows = parseJsonLines(stdout).map((v) => ({
    id: v.id || '', title: v.title || '', url: `${YT_URL}${v.id || ''}`,
    duration: v.duration_string || '', views: v.view_count || 0,
  })).filter((v) => v.id);
  if (input.mode === 'import') return { ok: true, rows, count: rows.length, imported: await addSources(rows.map((v) => v.url), input.notebook, opts) };
  return { ok: true, rows, count: rows.length };
}

async function channelScan(input = {}, opts = {}) {
  const url = safeUrl(input.url);
  if (input.mode === 'import-playlist') return youtube({ action: 'playlist', url: input.playlist || input.url, limit: input.limit, notebook: input.notebook }, opts);
  const base = url.replace(/\/$/, '');
  const playlistsUrl = base.includes('/playlists') ? base : `${base}/playlists`;
  let rows = [];
  try {
    const { stdout } = await exec('yt-dlp', ['--flat-playlist', '-j', '--no-warnings', playlistsUrl], opts);
    rows = parseJsonLines(stdout).map((v) => ({
      id: v.id || '', title: v.title || '', count: v.playlist_count || '?',
      url: `https://www.youtube.com/playlist?list=${v.id || ''}`,
    })).filter((v) => v.id);
  } catch {}
  if (!rows.length) {
    const videos = await listVideos(base, input.limit || 50, opts);
    return { ok: true, playlists: [], videos, count: videos.length };
  }
  return { ok: true, playlists: rows, count: rows.length };
}

async function allSources(opts) {
  const data = await nlmJson(['list'], opts);
  const books = data.notebooks || data;
  const rows = [];
  for (const nb of Array.isArray(books) ? books : []) {
    let sources = [];
    try { sources = (await nlmJson(['source', 'list', '--notebook', nb.id], opts)).sources || []; } catch {}
    rows.push({ id: nb.id, title: nb.title || 'Untitled', sources });
  }
  return rows;
}

async function notebooks(input = {}, opts = {}) {
  const mode = String(input.mode || 'search');
  const rows = await allSources(opts);
  if (mode === 'search') {
    const query = String(input.query || '').toLocaleLowerCase('tr');
    const matches = rows.flatMap((nb) => nb.sources
      .filter((s) => String(s.title || '').toLocaleLowerCase('tr').includes(query))
      .map((s) => ({ notebook: nb.title, notebookId: nb.id, title: s.title, id: s.id, status: s.status || '' })));
    return { ok: true, matches, count: matches.length };
  }
  if (mode === 'duplicates') {
    const map = new Map();
    for (const nb of rows) for (const s of nb.sources) {
      const title = String(s.title || '').trim();
      if (!title) continue;
      if (!map.has(title)) map.set(title, []);
      map.get(title).push(nb.title);
    }
    const duplicates = [...map].filter(([, names]) => names.length > 1).map(([title, names]) => ({ title, notebooks: [...new Set(names)], count: names.length }));
    return { ok: true, duplicates, count: duplicates.length };
  }
  if (mode === 'backup') {
    const root = opts.backupRoot || path.join(os.homedir(), 'Downloads', 'notebooklm-backup');
    const dir = await underRoot(input.output || root, root);
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, `notebooklm_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    const backup = {
      backup_date: new Date().toISOString(), app: 'Class', source: 'notebooklm-toolkit',
      total_notebooks: rows.length, total_sources: rows.reduce((n, r) => n + r.sources.length, 0),
      notebooks: rows.map(({ id, title, sources }) => ({ id, title, sources, source_count: sources.length })),
    };
    await fs.writeFile(file, JSON.stringify(backup, null, 2), 'utf8');
    return { ok: true, file, total_notebooks: backup.total_notebooks, total_sources: backup.total_sources };
  }
  throw new Error('Bilinmeyen defter işlemi.');
}

async function handleApi(pathname, body = {}, opts = {}) {
  const input = body && typeof body === 'object' ? body : {};
  if (pathname === '/api/nlm/youtube') return youtube(input, opts);
  if (pathname === '/api/nlm/web-links') return webLinks(input, opts);
  if (pathname === '/api/nlm/transcript') return transcript(input, opts);
  if (pathname === '/api/nlm/rss') return rss(input, opts);
  if (pathname === '/api/nlm/yt-search') return ytSearch(input, opts);
  if (pathname === '/api/nlm/channel-scan') return channelScan(input, opts);
  if (pathname === '/api/nlm/notebooks') return notebooks(input, opts);
  throw new Error('Bilinmeyen NotebookLM Toolkit uç noktası.');
}

module.exports = {
  exec, safeUrl, parseJson, parseJsonLines, parseRss, extractLinks, parseVtt, fetchText,
  status, youtube, webLinks, transcript, rss, ytSearch, channelScan, notebooks, handleApi,
};
