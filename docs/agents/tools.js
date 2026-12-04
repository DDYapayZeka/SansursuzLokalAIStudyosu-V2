import { escapeHtml, extOf, fold, normalizeText, truncate, uid } from './util.js';
import { imageRequest, videoRequest, editRequest, isImageFile } from './intent.js';
import { editImage, describe as describeEdits } from './photoedit.js';
import { fileRequest, FORMATS, convertText, cleanModelOutput, validate, formatPrompt, fileName, toCsv, mdToText } from './filemake.js';
import { createPerf } from '../perf.js';
import { searchTerms, browserSearch, answerMessages, cleanAnswer, sourceDigest } from './webanswer.js';
import { LANGUAGES, detectLanguage, codeHtml, codeStats } from '../code.js';

const localPerf = createPerf({ fetchImpl: null });

export function createTools() {
  const registry = new Map();
  return {
    register(name, fn) { registry.set(name, fn); return fn; },
    get(name) { return registry.get(name) || null; },
    async run(name, input = {}, ctx = {}) {
      const fn = registry.get(name);
      if (!fn) throw new Error(`Araç bulunamadı: ${name}`);
      return fn(input, ctx);
    },
    names() { return [...registry.keys()]; },
  };
}

const artifactText = (text, filename = 'class-output.txt', mime = 'text/plain') => ({ type: 'text', mime, filename, content: String(text ?? ''), size: new TextEncoder().encode(String(text ?? '')).byteLength });

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => String(v).trim() !== ''));
}

export function serializeCsv(rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

const flatten = (value, prefix = '', out = {}) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else out[prefix] = value;
  return out;
};

export function csvToJson(text) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim() || `sütun_${i + 1}`, r[i] ?? ''])));
}

export function jsonToCsv(value) {
  const data = Array.isArray(value) ? value : [flatten(value)];
  if (!data.length) return '';
  const objects = data.map((item) => (item && typeof item === 'object' && !Array.isArray(item) ? item : { değer: item }));
  const keys = [...new Set(objects.flatMap((o) => Object.keys(o)))];
  return serializeCsv([keys, ...objects.map((o) => keys.map((k) => o[k] ?? ''))]);
}

export function htmlToText(html) {
  const src = String(html ?? '');
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(src, 'text/html');
    doc.querySelectorAll('script,style,nav,footer,header,aside').forEach((n) => n.remove());
    return (doc.body?.innerText || doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return src.replace(/<(script|style|nav|footer|header|aside)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n').trim();
}

const bullets = (value, depth = 0) => {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) return value.map((v) => `${pad}- ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
  if (value && typeof value === 'object') return Object.entries(value).map(([k, v]) => {
    if (v && typeof v === 'object') return `${pad}- **${k}**\n${bullets(v, depth + 1)}`;
    return `${pad}- **${k}**: ${v}`;
  }).join('\n');
  return `${pad}- ${value}`;
};

export function sentences(text) {
  return String(text ?? '').replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n{2,}/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 24);
}

export function extractiveSummary(text, count = 5) {
  const list = sentences(text);
  if (list.length <= count) return list.join('\n\n');
  const freq = new Map();
  for (const word of normalizeText(text).split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 4) continue;
    freq.set(word, (freq.get(word) || 0) + 1);
  }
  const scored = list.map((s, i) => ({ i, s, score: normalizeText(s).split(/[^\p{L}\p{N}]+/u).reduce((n, w) => n + (freq.get(w) || 0), 0) / Math.sqrt(s.length || 1) }));
  return scored.sort((a, b) => b.score - a.score).slice(0, count).sort((a, b) => a.i - b.i).map((x) => x.s).join('\n\n');
}

export function makeQuiz(text, count = 5) {
  const words = normalizeText(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 5);
  const freq = new Map();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
  const key = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([w]) => w);
  const pool = [...new Set(words)];
  const list = sentences(text).slice(0, Math.max(count, 1));
  const questions = list.map((sentence, i) => {
    const answer = key.find((w) => normalizeText(sentence).includes(w)) || pool.find((w) => normalizeText(sentence).includes(w)) || pool[i % Math.max(1, pool.length)] || 'kavram';
    const masked = sentence.replace(new RegExp(answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '______');
    const wrong = pool.filter((w) => w !== answer && w.length > 4).slice(i * 3, i * 3 + 3);
    const options = [answer, ...wrong].sort(() => (uid('s').length % 3) - 1);
    return { q: masked, options, answer: options.indexOf(answer), explanation: `Doğru kavram: ${answer}.` };
  });
  return { questions };
}

const hash32 = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
};

export function posterSvg(prompt, options = {}) {
  const text = String(prompt || 'Class').trim().slice(0, 160);
  const h = hash32(text);
  const palettes = [
    ['#0f172a', '#38bdf8', '#a78bfa'], ['#111827', '#34d399', '#fbbf24'],
    ['#1c1917', '#f97316', '#f472b6'], ['#172554', '#60a5fa', '#c084fc'],
    ['#052e2b', '#2dd4bf', '#fde68a'], ['#2e1065', '#c084fc', '#67e8f9'],
  ];
  const [bg, a, b] = palettes[h % palettes.length];
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > 26) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) lines.push(line);
  const shown = lines.slice(0, 6).map((l, i) => `<text x="60" y="${430 + i * 54}" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="38" font-weight="${i === 0 ? 700 : 500}">${escapeHtml(l)}</text>`).join('');
  const dots = Array.from({ length: 26 }, (_, i) => {
    const x = 60 + ((h >>> (i % 16)) + i * 61) % 1080;
    const y = 60 + ((h >>> ((i + 3) % 16)) + i * 37) % 300;
    const r = 3 + ((h >>> (i % 12)) % 14);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 2 ? a : b}" opacity="${0.25 + (i % 5) * 0.12}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${escapeHtml(text)}"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${a}" stop-opacity="0.35"/></linearGradient></defs><rect width="1200" height="720" rx="28" fill="${bg}"/><rect width="1200" height="720" rx="28" fill="url(#g)"/>${dots}<text x="60" y="90" fill="${b}" font-family="system-ui,sans-serif" font-size="24" letter-spacing="6">CLASS · YEREL AJAN</text>${shown}<text x="60" y="680" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="18">Çevrimdışı üretildi · kaynaklar cihazında kaldı</text></svg>`;
  return { type: 'text', mime: 'image/svg+xml', filename: options.filename || 'class-poster.svg', content: svg, size: new TextEncoder().encode(svg).byteLength };
}

async function readCodeInput(input) {
  const name = String(input.filename || input.file?.name || '');
  const fileText = typeof input.file?.text === 'function' ? await input.file.text() : '';
  const text = String(fileText || input.text || '');
  const hint = String(input.language || '').toLowerCase();
  const language = LANGUAGES.find((l) => l.id === hint || l.label.toLowerCase() === hint || l.ext.includes(hint) || l.ext.includes(extOf(name)))
    || detectLanguage(name, text);
  return { name, text, language };
}

async function perfRequest(ctx, path, payload) {
  const harness = await ctx?.harnesses?.pick?.('rust', 'api');
  if (!harness) return null;
  try {
    return await harness.fetchApi(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch { return null; }
}

function retrieve(ctx, query, limit = 6) {
  const sources = ctx.bridge?.enabledSources?.() || [];
  const q = new Set(normalizeText(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  return sources.map((s) => ({ title: s.title, text: s.text || '', score: [...q].reduce((n, w) => n + (normalizeText(s.text).includes(w) ? 1 : 0), 0) }))
    .sort((a, b) => b.score - a.score).slice(0, limit);
}

const nlmServer = async (ctx) => {
  const server = await ctx.harnesses.pick('server', 'api');
  if (!server) throw new Error('NotebookLM Toolkit için yerel Class sunucusu gerekir. linux.sh / mac.sh / windows.bat ile sunucuyu başlat.');
  return server;
};
const nlmPost = async (ctx, path, payload) => {
  const server = await nlmServer(ctx);
  const result = await server.fetchApi(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (result?.ok === false) throw new Error(result.error || 'NotebookLM Toolkit işlemi başarısız.');
  return result;
};
const nlmList = (rows, fn, empty = 'Sonuç yok.') => (rows?.length ? rows.map((r, i) => `${i + 1}. ${fn(r)}`).join('\n') : empty);
const nlmUrl = (input) => String(input.url || input.text || input.query || '').match(/https?:\/\/[^\s<>"')]+/i)?.[0] || '';
const nlmImport = (r) => r?.imported ? `\n\n**İçe aktarma:** ${r.imported.added} eklendi, ${r.imported.failed} başarısız (toplam ${r.imported.total}).` : '';

export function registerCoreTools(tools) {
  tools.register('text.write', async (input, ctx) => {
    const prompt = String(input.prompt || '');
    const fallback = String(input.fallback || '');
    const isDemo = ctx.bridge?.engine?.kind === 'demo';
    const harness = (input.llm === false || isDemo) ? null : await ctx.harnesses.pick('any', 'llm');
    if (!harness) return artifactText(fallback || prompt, input.filename || 'class-output.txt');
    const messages = [
      { role: 'system', content: input.system || 'Türkçe, net ve kaynaklara dayalı yaz. Kısa cevap ver.' },
      { role: 'user', content: prompt },
    ];
    try {
      const out = String(await harness.complete(messages, { maxTokens: input.maxTokens }) || '').trim();
      if (!out || /^Demo kipi/i.test(out)) return artifactText(fallback || prompt, input.filename || 'class-output.txt');
      return artifactText(out, input.filename || 'class-output.txt');
    } catch { return artifactText(fallback || prompt, input.filename || 'class-output.txt'); }
  });

  tools.register('text.summary', async (input, ctx) => {
    const raw = input.sources?.length ? input.sources : retrieve(ctx, input.query || input.text || '', 8);
    const hits = raw.map((s) => ({ title: s.title || s.name || 'Web', text: s.text || s.content || s.snippet || '' }));
    const body = hits.map((s, i) => `[${i + 1}] ${s.title}\n${s.text}`).join('\n\n');
    const fallback = extractiveSummary(body || input.text || '', 6);
    return tools.run('text.write', { prompt: `Aşağıdaki kaynaklardan Türkçe bir özet çıkar. Madde madde, 200 kelimeyi geçme.\n\n${body.slice(0, 12000)}`, fallback, filename: 'class-ozet.md' }, ctx);
  });

  tools.register('text.quiz', async (input, ctx) => {
    const hits = input.sources?.length ? input.sources : retrieve(ctx, input.query || '', 6);
    const body = hits.map((s) => s.text).join('\n\n') || input.text || '';
    return { type: 'json', mime: 'application/json', filename: 'class-quiz.json', content: makeQuiz(body, Number(input.count) || 5), size: 0 };
  });

  tools.register('perf.tokenize', async (input, ctx) => {
    const text = String(input.text || '');
    const data = await perfRequest(ctx, '/api/perf/tokenize', { text });
    const tokens = data ? Math.round(Number(data.tokens) || 0) : await localPerf.count(text);
    return { type: 'json', mime: 'application/json', filename: 'class-tokenler.json', content: { tokens, engine: data?.engine || 'js' }, size: 0 };
  });

  tools.register('perf.compact', async (input, ctx) => {
    const text = String(input.text || '');
    const maxTokens = Number(input.maxTokens) || 2048;
    const data = await perfRequest(ctx, '/api/perf/compact', { text, maxTokens });
    const output = data && typeof data.text === 'string' ? data.text : await localPerf.compact(text, maxTokens);
    return artifactText(output, input.filename || 'class-baglam.md', 'text/markdown');
  });

  tools.register('perf.search', async (input, ctx) => {
    const query = String(input.query || '');
    const items = Array.isArray(input.items) ? input.items : retrieve(ctx, query, 8);
    const data = await perfRequest(ctx, '/api/perf/search', { query, items, limit: Number(input.limit) || 6 });
    const results = data && Array.isArray(data.results) ? data.results : await localPerf.search(query, items, Number(input.limit) || 6);
    return { type: 'json', mime: 'application/json', filename: 'class-hizli-aramalar.json', content: { results, engine: data?.engine || 'js' }, size: 0 };
  });

  tools.register('code.inspect', async (input) => {
    const { name, text, language } = await readCodeInput(input);
    const stats = codeStats(text, language);
    return { type: 'json', mime: 'application/json', filename: (input.filename || name || 'kod').replace(/\.[^.]+$/, '') + '.json', content: { language: language?.label || 'bilinmiyor', ...stats }, size: 0 };
  });

  tools.register('code.toHtml', async (input) => {
    const { name, text, language } = await readCodeInput(input);
    if (!language) throw new Error('Kod dili algılanamadı. Ruby, Python, Java, JavaScript veya Go dosyası ekleyin ya da language belirtin.');
    const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>${escapeHtml(name || language.label)}</title><body>${codeHtml(text, language, name)}</body></html>`;
    return artifactText(html, (input.filename || name || 'kod').replace(/\.[^.]+$/, '') + '.html', 'text/html');
  });

  tools.register('convert.csvToJson', async (input) => {
    const json = csvToJson(input.text || '');
    return artifactText(JSON.stringify(json, null, 2), input.filename?.replace(/\.csv$/i, '.json') || 'class.json', 'application/json');
  });

  tools.register('convert.jsonToCsv', async (input) => artifactText(jsonToCsv(input.value ?? JSON.parse(input.text || '[]')), input.filename?.replace(/\.json$/i, '.csv') || 'class.csv', 'text/csv'));

  tools.register('convert.jsonToMarkdown', async (input) => artifactText(bullets(input.value ?? JSON.parse(input.text || '{}')), input.filename?.replace(/\.json$/i, '.md') || 'class.md', 'text/markdown'));

  tools.register('convert.htmlToText', async (input) => artifactText(htmlToText(input.text || ''), input.filename?.replace(/\.html?$/i, '.txt') || 'class.txt'));

  tools.register('convert.textToHtml', async (input) => artifactText(`<!doctype html><html lang="tr"><meta charset="utf-8"><title>${escapeHtml(input.title || 'Class')}</title><body>${String(input.text || '').split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')}</body></html>`, input.filename?.replace(/\.[^.]+$/, '.html') || 'class.html', 'text/html'));

  tools.register('convert.dispatch', async (input, ctx) => {
    const file = input.file;
    if (!file) throw new Error('Dönüştürülecek dosya yok. Sohbete bir dosya ekleyip "dosya dönüştür" yazın.');
    const name = file.name || 'dosya';
    const ext = extOf(name);
    const target = String(input.target || '').replace(/^\./, '').toLowerCase();
    const textTypes = ['txt', 'md', 'markdown', 'csv', 'json', 'html', 'htm', 'xml', ...LANGUAGES.flatMap((l) => l.ext)];
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return tools.run('image.transcode', { file, mime: target === 'jpg' ? 'image/jpeg' : target && ['png', 'jpeg', 'webp'].includes(target) ? `image/${target}` : 'image/png', max: Number(input.max) || 2048 }, ctx);
    if (['mp3', 'wav', 'm4a', 'flac', 'opus', 'mp4', 'mkv', 'mov', 'webm'].includes(ext)) {
      const fmt = target || (['mp3', 'wav', 'm4a', 'flac', 'opus'].includes(ext) ? 'mp3' : 'mp4');
      return tools.run('convert.media', { file, options: { kind: ['mp3', 'wav', 'm4a', 'flac', 'opus'].includes(fmt) ? 'audio' : 'video', format: fmt, quality: 'balanced' } }, ctx);
    }
    if (!textTypes.includes(ext)) throw new Error(`".${ext}" dosyası tarayıcıda dönüştürülemiyor. Metin, CSV/JSON, HTML ve görseller çevrimdışı çalışır; ses/video için yerel sunucu gerekir.`);
    const raw = typeof file.text === 'function' ? await file.text() : String(input.text || '');
    if (ext === 'csv') return tools.run('convert.csvToJson', { text: raw, filename: name }, ctx);
    if (ext === 'json') {
      const value = JSON.parse(raw);
      return target === 'csv' ? tools.run('convert.jsonToCsv', { value, filename: name }, ctx) : tools.run('convert.jsonToMarkdown', { value, filename: name }, ctx);
    }
    if (['html', 'htm', 'xml'].includes(ext)) return tools.run('convert.htmlToText', { text: raw, filename: name }, ctx);
    if (LANGUAGES.some((l) => l.ext.includes(ext))) return tools.run('code.toHtml', { file, text: raw, filename: name }, ctx);
    return tools.run('convert.textToHtml', { text: raw, filename: name, title: name }, ctx);
  });

  tools.register('image.poster', async (input) => posterSvg(input.prompt || input.text || 'Class', input));

  /* Komut sözcükleri atıldıktan sonra kalan konu ("dağ resmi çiz" → "dağ"; "resim çiz" → "") */
  const imageSubject = (raw) => String(raw || '')
    .replace(/^\s*(?:lütfen\s+)?(?:bana\s+|bir\s+)*(?:görsel|resim|fotoğraf|illüstrasyon|çizim|poster)\s+(?:üret|oluştur|çiz|yap|hazırla)\s*[:,-]?\s*/i, '')
    .replace(/\s*(?:bir\s+)?(?:resmi(?:ni)?|resim|görseli(?:ni)?|görsel|fotoğrafı(?:nı)?|fotoğraf|çizimi(?:ni)?|posteri(?:ni)?|poster)?\s*(?:çiz|oluştur|üret|yap|hazırla)\s*[.!]*$/i, '')
    .replace(/^(?:bir|bana|lütfen)$/i, '')
    .trim();
  const cleanImagePrompt = (raw) => String(raw || '')
    .replace(/^\s*(?:bana\s+|bir\s+)?(?:görsel|resim|fotoğraf|illüstrasyon|çizim)\s+(?:üret|oluştur|çiz|yap)\s*[:,-]?\s*/i, '')
    .replace(/\s+(?:resmi(?:ni)?|görseli(?:ni)?|fotoğrafı(?:nı)?|çizimi(?:ni)?|posteri(?:ni)?)\s+(?:çiz|oluştur|üret|yap|hazırla)\s*[.!]*$/i, '')
    .replace(/\s+çiz\s*[.!]*$/i, '')
    .trim() || String(raw || 'clean editorial illustration').trim();

  /* Yerel modelin yazdığı İngilizce istemi süz: ilk anlamlı satır, tırnaksız, en çok 400 karakter.
     Model yoksa (istem = kullanıcının cümlesi) ya da cevap bozuksa konu kullanılır. */
  const briefPrompt = (brief, request, subject) => {
    let p = String(brief || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
    p = p.replace(/^(?:prompt|istem|english\s+prompt)\s*[:：-]\s*/i, '').replace(/^["'“”‘’`*]+|["'“”‘’`*]+$/g, '').trim();
    const bad = !p || p === String(request || '').trim() || p.length > 400 || /^(?:sure|certainly|here|of course|tabii|elbette|tamam|üzgünüm|sorry|i\s+can(?:'|no)t|as an ai)/i.test(p);
    return bad ? (subject || p || request) : p;
  };

  tools.register('image.sd', async (input, ctx) => {
    /* Kullanıcının asıl cümlesinde çizilecek bir konu var mı? ("resim çiz" tek başına yetmez) */
    const request = String(input.text || '');
    const ir = imageRequest(request);
    const subject = ir ? ir.subject : imageSubject(request);
    if (request && !subject) throw new Error('Ne çizilsin? Konuyu da yaz (ör. “dağ resmi çiz”, “gün batımında deniz görseli üret”).');
    /* Küçük yerel model istemi bozarsa (boş, çok uzun, "Tabii! İşte…" gibi) konu doğrudan kullanılır */
    const prompt = cleanImagePrompt(briefPrompt(input.prompt, request, subject));
    const hubGen = globalThis.defterHub?.gen;
    const hasApiImage = Boolean(hubGen?.apiCaps?.()?.image);
    const server = await ctx.harnesses.pick('server', 'api');

    /* Sağlayıcı yoksa sahte görsel üretilmez. Yalnız açıkça poster istenirse çevrimdışı SVG poster yapılır. */
    /* WebGPU'lu tarayıcı: sunucusuz, cihazda üretim (docs/webimage.js, hubGen.image içinden) */
    const hasWebImage = Boolean(hubGen?.image) && !!(await hubGen?.browserImage?.());
    if (!server && !hasApiImage && !hasWebImage) {
      if (/poster/i.test(request)) return tools.run('image.poster', { ...input, prompt: imageSubject(request) || prompt }, ctx);
      throw Object.assign(new Error('Görsel üretilemedi: bu tarayıcıda WebGPU (ekran kartı erişimi) yok ve bağlı bir görsel modeli de yok, bu yüzden sahte görsel gönderilmedi. Seçenekler: güncel Chrome ya da Edge’de aç (görsel tarayıcının içinde üretilir, kurulum gerekmez); ya da Class’ı PC’de yerel sunucuyla aç; ya da sohbete “sağlayıcı seç” yazıp Gemini anahtarını gir.'), { off: true });
    }

    // Preferred path: defterHub.gen.image handles local auto-start/auto-swap AND OpenAI-compatible API
    if (hubGen?.image) {
      const res = await hubGen.image({
        prompt,
        neg: input.negative || '',
        w: Number(input.width) || 512,
        h: Number(input.height) || 512,
        steps: Number(input.steps) || 0,
        cfg: Number(input.cfg) || 0,
      }, (t, p) => ctx.onPhase?.(t, p), ctx.signal);
      const img = String(res?.img || '');
      if (!img) throw new Error('Görsel modeli görsel döndürmedi.');
      return { type: 'data', mime: 'image/png', filename: 'class-gorsel.png', content: img, dataUrl: img, prompt, size: Math.round(img.length * 0.75) };
    }

    // Direct server path (e.g. when running outside browser hub)
    const result = await server.fetchApi('/api/images/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctx.signal,
      body: JSON.stringify({
        prompt,
        negative_prompt: input.negative || '',
        steps: Number(input.steps) || undefined,
        cfg_scale: Number(input.cfg) || undefined,
        width: Number(input.width) || 512,
        height: Number(input.height) || 512,
      }),
    });
    const raw = result?.image || result?.images?.[0] || '';
    if (!raw) throw new Error('Görsel sunucusu görsel döndürmedi.');
    const dataUrl = raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`;
    return { type: 'data', mime: 'image/png', filename: 'class-gorsel.png', content: dataUrl, dataUrl, prompt, model: result?.model || '', size: Math.round(raw.length * 0.75) };
  });

  tools.register('image.transcode', async (input) => {
    const file = input.file;
    if (!file || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') throw new Error('Görsel dönüştürme için tarayıcı gerekir.');
    const bitmap = await createImageBitmap(file);
    const max = Number(input.max) || 2048;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const mime = ['image/png', 'image/jpeg', 'image/webp'].includes(input.mime) ? input.mime : 'image/png';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.9));
    if (!blob) throw new Error('Görsel dönüştürülemedi.');
    const ext = mime.split('/')[1].replace('jpeg', 'jpg');
    return { type: 'blob', mime, filename: (file.name || 'gorsel').replace(/\.[^.]+$/, '') + '.' + ext, blob, size: blob.size };
  });

  /* Fotoğraf düzenleme: yerel işlemler cihazda (modelsiz); üretken düzenleme PC'deki yerel görsel modeliyle (img2img) */
  /* Dosya ajanı: son cevabı ya da istenen içeriği Word / CSV (Excel) / JSON / HTML / TXT / MD / kod dosyası yapar ve sohbete koyar.
     Var olan metin kesin kurallarla dönüştürülür; yeni içerik modelden istenir ve biçimi doğrulanır (bozuksa bir kez düzelttirilir). */
  tools.register('file.create', async (input, ctx) => {
    const text = String(input.text || '');
    const req = fileRequest(text);
    if (!req) throw new Error('Hangi biçimde dosya istediğini anlayamadım. Örnek: “bunu Word olarak ver”, “alışveriş listesi için txt dosyası oluştur”, “tabloyu Excel’e aktar”.');
    const F = FORMATS[req.fmt]; const b = ctx.bridge || {};
    let data; let note = ''; let title = req.subject;
    if (req.fromLast) {
      const last = b.lastAnswer?.();
      if (!last?.text) throw new Error('Dosyaya çevrilecek bir cevap yok. Önce bir şey sor ya da “… hakkında Word belgesi oluştur” diye yaz.');
      title ||= String(last.text).replace(/^#+\s*/, '').split('\n').find((l) => l.trim())?.replace(/[*_`#]/g, '').trim().slice(0, 60) || 'class-belge';
      ctx.onPhase?.(`Son cevap ${F.label} yapılıyor…`);
      const r = convertText(last.text, req.fmt, { title, mdHtml: b.md });
      data = r.data; note = r.note || '';
    } else {
      const harness = b.engine?.kind === 'demo' ? null : await ctx.harnesses.pick('any', 'llm');
      if (!harness) throw new Error('Yeni içerik yazmak için bir model gerekli (Model’den seç). Var olan bir cevabı dosya yapmak için “bunu Word olarak ver” de.');
      ctx.onPhase?.(`${F.label} için içerik yazılıyor…`);
      const ask = async (extra = '') => cleanModelOutput(await harness.complete([
        { role: 'system', content: `Kullanıcı bir ${F.label} istiyor. ${formatPrompt(req.fmt)} Türkçe yaz. Sadece dosyanın içeriğini ver.` },
        { role: 'user', content: text + extra },
      ], { maxTokens: 1500 }), req.fmt);
      let body = await ask(); let v = validate(req.fmt, body);
      if (!v.ok) { ctx.onPhase?.('Biçim hatası düzeltiliyor…'); body = await ask(`\n\nÖnceki denemen geçersizdi (${v.error}). Kurala tam uy.`); v = validate(req.fmt, body); }
      if (!v.ok) throw new Error(`Model geçerli bir ${F.label} yazamadı (${v.error}); sahte dosya gönderilmedi. Daha büyük bir model dene ya da içeriği önce sohbette iste, sonra “bunu ${req.fmt === 'xlsx' ? 'Excel' : req.fmt.toUpperCase()} olarak ver” de.`);
      if (req.fmt === 'json') data = JSON.stringify(v.value, null, 2) + '\n';
      else if (req.fmt === 'csv' || req.fmt === 'xlsx') data = toCsv(v.value, { sep: req.fmt === 'xlsx' ? ';' : ',', bom: req.fmt === 'xlsx' });
      else if (req.fmt === 'txt') data = mdToText(body);
      else data = convertText(body, req.fmt, { title: title || '', mdHtml: b.md }).data;
      title ||= 'class-dosya';
    }
    const blob = new Blob([data], { type: F.mime });
    const filename = fileName(title, F.ext);
    if (req.fmt === 'xlsx') note = [note, 'Excel’de açılan CSV (gerçek .xlsx değil)'].filter(Boolean).join(' · ');
    return { type: 'blob', mime: F.mime, filename, blob, size: blob.size, note };
  });

  tools.register('image.edit', async (input, ctx) => {
    const files = (input.files || [input.file]).filter(Boolean);
    const file = files.find(isImageFile);
    if (!file) throw new Error('Düzenlenecek fotoğraf yok: fotoğrafı ekleyip yaz (ör. “bu fotoğrafı siyah beyaz yap”).');
    const req = editRequest(String(input.text || ''), { hasImage: true });
    if (!req) throw new Error('Ne yapılsın? Ör. “siyah beyaz yap”, “90 derece döndür”, “kare kırp”, “öndeki nesneyi kaldır”, “yazıyı sil”, “yazıyı “İndirim” yap”, “16:9 genişlet”.');
    const base = String(file.name || 'fotograf').replace(/\.[^.]+$/, '');
    /* rötuş (nesne / yazı silme, yazı değiştirme, genişletme): kullanıcı yeri pencerede işaretler, cihazda doldurulur */
    if (req.retouch) {
      if (typeof document === 'undefined') throw new Error('Rötuş penceresi tarayıcı ister.');
      ctx.onPhase?.('Fotoğrafta düzeltilecek yeri işaretle…');
      const { openRetouch } = await import('../retouch-ui.js');
      let server = null; try { server = await ctx.harnesses.pick('server'); } catch {}
      const r = await openRetouch(file.file || file, req.retouch, { signal: ctx.signal, server });
      const ext = r.blob.type === 'image/jpeg' ? 'jpg' : 'png';
      const suffix = { object: 'nesne-silindi', 'text-erase': 'yazi-silindi', text: 'yazi-degisti', expand: 'genisletildi' }[r.mode] || 'duzenlendi';
      return { type: 'blob', mime: r.blob.type, filename: `${base}-${suffix}.${ext}`, blob: r.blob, size: r.blob.size, note: r.note, width: r.width, height: r.height };
    }
    if (req.ops.length) {
      ctx.onPhase?.('Fotoğraf cihazda düzenleniyor…');
      const r = await editImage(file.file || file, req.ops);
      const ext = r.blob.type === 'image/jpeg' ? 'jpg' : 'png';
      return { type: 'blob', mime: r.blob.type, filename: `${base}-duzenlendi.${ext}`, blob: r.blob, size: r.blob.size, note: describeEdits(req.ops), width: r.width, height: r.height };
    }
    /* üretken düzenleme: yalnız yerel sunucu (ajan) */
    const server = await ctx.harnesses.pick('server');
    if (!server) throw Object.assign(new Error('Bu düzenleme (arka plan, nesne silme / ekleme, tarz değiştirme) bir görsel modeli ister; bu cihazda yok, bu yüzden sahte sonuç gönderilmedi. Ajanla yapmak için Class’ı PC’de yerel sunucuyla aç ve bir görsel modeli (ör. SD-Turbo) indir. Modelsiz yapılabilenler: döndür, aynala, kırp, boyutlandır, parlaklık, kontrast, renk, siyah beyaz, sepya, bulanık, keskin; nesne ya da yazı silme, yazı değiştirme ve genişletme (yeri sen işaretlersin).'), { off: true });
    ctx.onPhase?.('Ajan (yerel sunucu) fotoğrafı düzenliyor…');
    /* model 512–768 px ile çalışır: fotoğraf önce küçültülür, kenarlar 64'ün katına yuvarlanır */
    const small = await editImage(file.file || file, [], { maxSide: 768, mime: 'image/png' });
    const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('Fotoğraf okunamadı.')); fr.readAsDataURL(small.blob); });
    const r64 = (v) => Math.max(256, Math.round(v / 64) * 64);
    const result = await server.fetchApi('/api/images/edit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctx.signal,
      body: JSON.stringify({ prompt: req.prompt, image: b64, strength: Number(input.strength) || 0.55, width: r64(small.width), height: r64(small.height) }),
    });
    const raw = result?.image || result?.images?.[0] || '';
    if (!raw) throw new Error('Görsel modeli düzenlenmiş fotoğrafı döndürmedi.');
    const dataUrl = raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`;
    return { type: 'data', mime: 'image/png', filename: `${base}-duzenlendi.png`, content: dataUrl, dataUrl, prompt: req.prompt, model: result?.model || '', size: Math.round(raw.length * 0.75) };
  });

  tools.register('convert.media', async (input, ctx) => {
    const server = await ctx.harnesses.pick('server', 'api');
    if (!server) throw new Error('Ses/video dönüştürme yerel sunucu ister. Tarayıcıda yalnızca metin, CSV/JSON, HTML ve görsel dönüşümleri çevrimdışı çalışır.');
    const q = new URLSearchParams({ name: input.file?.name || input.filename || 'dosya', opts: JSON.stringify(input.options || {}) });
    const result = await server.fetchApi(`/api/convert/media?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: input.file });
    return { type: 'url', mime: '', filename: result.name || 'output', url: result.url, size: result.size || 0 };
  });

  /* Video ve Müzik ajanları: Stüdyo'daki üreticileri (yerel sunucu) çalıştırır; sonuç sohbette oynatıcı kartıyla görünür */
  const cleanMediaPrompt = (raw) => String(raw || '')
    .replace(/^\s*(?:bana\s+|bir\s+)?(?:video|animasyon|klip|müzik|şarkı|melodi|beste|ses efekti)\s+(?:üret|oluştur|yap|çek|bestele|hazırla)\s*[:,-]?\s*/i, '')
    .replace(/\s+(?:videosu(?:nu)?|animasyonu(?:nu)?|klibi(?:ni)?|müziği(?:ni)?|şarkısı(?:nı)?|melodisi(?:ni)?|bestesi(?:ni)?)\s+(?:üret|oluştur|yap|çek|bestele|hazırla)\s*[.!]*$/i, '')
    .replace(/\s+(?:video|animasyon|müzik|şarkı|melodi)\s+(?:üret|oluştur|yap|çek|bestele|hazırla)\s*[.!]*$/i, '')
    .trim();
  tools.register('video.gen', async (input, ctx) => {
    const gen = globalThis.defterHub?.gen; if (!gen?.video) throw new Error('Video stüdyosu yüklenemedi.');
    const vr = videoRequest(String(input.text || ''));
    const prompt = cleanMediaPrompt(briefPrompt(input.prompt, input.text, vr?.subject) || input.text) || 'a short cinematic scene, smooth camera motion';
    const r = await gen.video({ prompt, duration: Number(input.duration) || 3 }, (t) => ctx.onPhase?.(t), ctx.signal);
    if (!r?.video) throw new Error('Video modeli video döndürmedi.');
    return { type: 'media', kind: 'video', url: r.video, filename: r.name || 'class-video.mp4', prompt };
  });
  tools.register('music.gen', async (input, ctx) => {
    const gen = globalThis.defterHub?.gen; if (!gen?.music) throw new Error('Müzik stüdyosu yüklenemedi.');
    const prompt = cleanMediaPrompt(input.prompt || input.text) || 'calm lo-fi piano';
    const r = await gen.music({ prompt, duration: Number(input.duration) || 10 }, (t) => ctx.onPhase?.(t), ctx.signal);
    if (!r?.audio) throw new Error('Müzik modeli ses döndürmedi.');
    return { type: 'media', kind: 'audio', url: r.audio, filename: r.name || 'class-muzik.wav', prompt };
  });

  /* Seslendirme: Ses stüdyosunun üreticisi (yerel sunucudaki Türkçe sesler ya da API TTS) → sohbette oynatıcı.
     İkisi de yoksa tarayıcının kendi sesiyle okunur ve bu açıkça yazılır. */
  const plainText = (t) => String(t || '').replace(/\[(\d+)\]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#>|]/g, '').replace(/\s+/g, ' ').trim();
  tools.register('audio.speak', async (input, ctx) => {
    let text = String(input.text || '').replace(/^\s*seslendir\s*[:,-]?\s*/i, '').replace(/\s*(?:sesli\s+oku|seslendir)\s*[.!]*$/i, '').trim();
    if (!text || /^(?:bunu|onu|son\s+cevabı|cevabı|son\s+mesajı)$/i.test(text)) text = plainText(ctx.bridge?.lastAnswer?.()?.text);
    if (!text) throw new Error('Seslendirilecek metin yok: “seslendir: metin” ya da “son cevabı seslendir” yaz.');
    text = text.slice(0, 4000);
    const gen = globalThis.defterHub?.gen;
    if (gen?.speech) {
      try {
        const r = await gen.speech({ text }, (t) => ctx.onPhase?.(t), ctx.signal);
        if (r?.audio) return { type: 'media', kind: 'audio', url: r.audio, filename: r.name || 'class-ses.wav', prompt: r.text || text.slice(0, 120) };
        if (r?.blob) return { type: 'media', kind: 'audio', blob: r.blob, filename: r.name || 'class-ses.mp3', prompt: r.text || text.slice(0, 120) };
      } catch (err) { if (ctx.signal?.aborted) throw err; }
    }
    if (typeof speechSynthesis === 'undefined') throw new Error('Ses üretilemedi: yerel sunucu ya da API seslendirme modeli yok ve tarayıcı sesli okumayı desteklemiyor.');
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = input.language || 'tr-TR';
    speechSynthesis.speak(utter);
    return artifactText(`Tarayıcının kendi sesiyle okundu (yerel sunucu ya da API seslendirme modeli bağlı değil):\n\n${text}`, 'class-ses.txt');
  });

  tools.register('audio.transcribe', async (input, ctx) => {
    if (!ctx.bridge?.transcribe) throw new Error('Yazıya dökme için Class yerel sunucusu gerekir.');
    const text = await ctx.bridge.transcribe(input.file, { language: input.language || 'auto', name: input.file?.name || 'ses.wav', onPhase: input.onPhase });
    return artifactText(text, 'class-yaziya-dokum.md');
  });

  tools.register('web.search', async (input, ctx) => {
    const query = searchTerms(input.query || '');
    const server = await ctx.harnesses.pick('server', 'api');
    if (server) {
      const result = await server.fetchApi('/api/web-search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, resultLimit: Number(input.limit) || 5, limit: Number(input.limit) || 5, fetchLimit: 4 }) });
      const rows = result?.results || result?.sources || [];
      return { type: 'web', mime: '', filename: '', query, content: rows, text: rows.length ? `“${query}” için ${rows.length} web kaynağı` : `“${query}” için web’de sonuç yok.`, size: 0, via: 'server' };
    }
    /* yerel sunucu yok: tarayıcıdan Vikipedi (CORS açık, anahtar gerekmez). Tüm web değil; bunu cevapta açıkça söyleriz. */
    const search = input.searchFn || (typeof globalThis.fetch === 'function' ? (q) => browserSearch(q, { signal: ctx.signal }) : null);
    if (search && input.browser !== false) {
      try {
        const rows = await search(query);
        if (rows?.length) return { type: 'web', mime: '', filename: '', query, content: rows, text: `“${query}” için Vikipedi’de ${rows.length} kaynak (yerel sunucu yokken yalnız Vikipedi aranır)`, size: 0, via: 'wikipedia' };
      } catch (err) { if (ctx.signal?.aborted) throw err; }
    }
    const local = retrieve(ctx, query, 5);
    return { type: 'web', mime: '', filename: '', query, content: local.map((r) => ({ title: r.title, url: r.url || '', snippet: truncate(r.text, 200), content: r.text })), text: local.length ? `İnternete ulaşılamadı; kaynaklarında eşleşen ${local.length} parça var.` : 'İnternete ulaşılamadı ve kaynaklarında eşleşme yok.', size: 0, offline: true, via: 'local' };
  });

  /* Kaynaklı cevap: sohbette doğrudan yazı + numaralı kaynak kartları (dosya değil) */
  tools.register('web.answer', async (input, ctx) => {
    const search = input.search || {};
    const sources = (input.sources || search.content || []).filter((r) => r && (r.content || r.snippet)).slice(0, 6);
    const question = searchTerms(input.query || search.query || '');
    const note = search.via === 'wikipedia' ? '\n\n_Yerel sunucu bağlı değil: tüm web yerine Vikipedi arandı._' : search.via === 'local' ? '\n\n_İnternete ulaşılamadı: yalnız defterdeki kaynaklara bakıldı._' : '';
    const done = (text) => ({ type: 'web', mime: '', filename: '', content: sources, text: text + note, size: 0 });
    if (!sources.length) return done(sourceDigest(question, []));
    const isDemo = ctx.bridge?.engine?.kind === 'demo';
    const harness = isDemo ? null : await ctx.harnesses.pick('any', 'llm');
    if (harness) {
      try {
        const out = cleanAnswer(await harness.complete(answerMessages(question, sources), { maxTokens: 500 }), sources.length);
        if (out && !/^Demo kipi/i.test(out)) return done(`**${question}**\n\n${out}`);
      } catch (err) { if (ctx.signal?.aborted) throw err; }
    }
    return done(sourceDigest(question, sources));
  });

  tools.register('nlm.status', async (input, ctx) => {
    const server = await nlmServer(ctx);
    const r = await server.fetchApi('/api/nlm/status');
    return artifactText(`**NotebookLM Toolkit durumu**\n\n- notebooklm CLI: ${r.notebooklm ? 'hazır' : 'yok'}\n- yt-dlp: ${r.ytDlp ? 'hazır' : 'yok'}\n- hazır: ${r.ready ? 'evet' : 'hayır'}${r.hint ? `\n\n${r.hint}` : ''}`, 'class-nlm-durum.md');
  });

  tools.register('nlm.youtube', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/youtube', { action: input.action || 'list-only', url: nlmUrl(input), limit: Number(input.limit) || 50, notebook: input.notebook });
    return artifactText(`**YouTube · ${r.action} · ${r.count} video**\n\n${nlmList(r.videos, (v) => `[${v}](${v})`, 'Video bulunamadı.')}${nlmImport(r)}`, 'class-youtube.md');
  });

  tools.register('nlm.webLinks', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/web-links', { mode: input.mode || 'extract', target: input.target || nlmUrl(input), filter: input.filter, exclude: input.exclude, limit: Number(input.limit) || 30, notebook: input.notebook });
    return artifactText(`**Web bağlantıları · ${r.count}**\n\n${nlmList(r.links, (v) => `[${v}](${v})`, 'Bağlantı bulunamadı.')}${nlmImport(r)}`, 'class-web-linkler.md');
  });

  tools.register('nlm.transcript', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/transcript', { url: nlmUrl(input), lang: input.lang || 'tr', timestamps: Boolean(input.timestamps), format: input.format || 'md' });
    return artifactText(`# ${r.title}\n\n**Kaynak:** ${r.url} · **Dil:** ${r.lang}\n\n---\n\n${r.text}`, 'class-transkript.md');
  });

  tools.register('nlm.rss', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/rss', { mode: input.mode || 'list', url: nlmUrl(input), limit: Number(input.limit) || 20, notebook: input.notebook });
    return artifactText(`**RSS/Atom · ${r.count} öğe**\n\n${nlmList(r.items, (i) => `**${i.title || 'Başlıksız'}** — ${i.url}${i.description ? `\n  ${truncate(i.description, 180)}` : ''}`, 'Öğe bulunamadı.')}${nlmImport(r)}`, 'class-rss.md');
  });

  tools.register('nlm.ytSearch', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/yt-search', { mode: input.mode || 'list', query: input.query || input.text || '', limit: Number(input.limit) || 10, notebook: input.notebook });
    return artifactText(`**YouTube araması · ${r.count} sonuç**\n\n${nlmList(r.rows, (v) => `**${v.title || 'Başlıksız'}** — ${v.duration || '??:??'} · ${v.views} izlenme · ${v.url}`, 'Sonuç yok.')}${nlmImport(r)}`, 'class-youtube-ara.md');
  });

  tools.register('nlm.channelScan', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/channel-scan', { mode: input.mode || 'scan', url: nlmUrl(input), playlist: input.playlist, limit: Number(input.limit) || 50, notebook: input.notebook });
    const body = r.playlists?.length
      ? nlmList(r.playlists, (p) => `**${p.title || 'Playlist'}** (${p.count}) — ${p.url}`, 'Playlist bulunamadı.')
      : nlmList(r.videos, (v) => `[${v}](${v})`, 'Video bulunamadı.');
    return artifactText(`**Kanal taraması · ${r.count}**\n\n${body}${nlmImport(r)}`, 'class-kanal.md');
  });

  tools.register('nlm.notebooks', async (input, ctx) => {
    const r = await nlmPost(ctx, '/api/nlm/notebooks', { mode: input.mode || 'search', query: input.query || input.text || '', notebook: input.notebook, output: input.output });
    if (input.mode === 'backup') return artifactText(`**Yedek hazır**\n\nDosya: \`${r.file}\`\nDefter: ${r.total_notebooks} · Kaynak: ${r.total_sources}`, 'class-yedek.md');
    if (input.mode === 'duplicates') return artifactText(`**Mükerrer kaynaklar · ${r.count}**\n\n${nlmList(r.duplicates, (d) => `**${d.title}** — ${d.notebooks.join(', ')} (${d.count})`, 'Mükerrer yok.')}`, 'class-mukerrer.md');
    return artifactText(`**Defterlerde arama · ${r.count}**\n\n${nlmList(r.matches, (m) => `**${m.title || 'Başlıksız'}** — ${m.notebook} · ${m.status || ''}`, 'Eşleşme yok.')}`, 'class-defter-ara.md');
  });

  tools.register('note.save', async (input, ctx) => {
    if (!ctx.bridge?.putOutput) throw new Error('Not kaydetmek için Class arayüzü gerekir.');
    const out = { id: uid('out'), nbId: ctx.nbId || '', type: 'note', title: input.title || 'Ajan notu', text: String(input.text || ''), addedAt: Date.now(), agentJobId: input.jobId || '' };
    await ctx.bridge.putOutput(out);
    return { type: 'json', mime: 'application/json', filename: 'class-not.json', content: out, size: 0 };
  });

  tools.register('review.rules', async (input) => {
    const failures = [];
    const value = input.value;
    for (const rule of input.rules || []) {
      const check = rule.check || 'nonEmpty';
      let ok = true;
      if (check === 'nonEmpty') ok = !!value && String(typeof value === 'object' ? value.text ?? value.content ?? JSON.stringify(value) : value).trim().length >= (Number(rule.min) || 1);
      else if (check === 'validJson') { try { JSON.parse(typeof value === 'string' ? value : JSON.stringify(value)); } catch { ok = false; } }
      else if (check === 'hasArtifact') ok = !!value && (value.type || value.blob || value.content || value.url || value.dataUrl);
      else if (check === 'hasUrl') ok = !!value?.url;
      else if (check === 'equals') ok = value === rule.value;
      else if (check === 'forbidden') ok = !fold(value?.text || value?.content || '').includes(fold(rule.value || ''));
      if (!ok) failures.push(rule.text || check);
    }
    return { ok: failures.length === 0, failures, checkedAt: Date.now() };
  });

  tools.register('review.llm', async (input, ctx) => {
    const harness = await ctx.harnesses.pick('any', 'llm');
    if (!harness) return { ok: true, failures: [], skipped: true };
    try {
      const text = await harness.complete([
        { role: 'system', content: 'Sen bir inceleme ajanısın. Kriterleri tek tek kontrol et. Hepsi geçerse sadece "OK" yaz, değilse başarısız kriterleri madde madde yaz.' },
        { role: 'user', content: `Kriterler:\n${(input.criteria || []).map((c) => '- ' + c.text).join('\n')}\n\nÇıktı:\n${String(input.value?.text ?? input.value?.content ?? JSON.stringify(input.value)).slice(0, 8000)}` },
      ], { maxTokens: 300 });
      const failed = !/^\s*OK\s*$/i.test(text);
      return { ok: !failed, failures: failed ? [truncate(text, 500)] : [], skipped: false };
    } catch { return { ok: true, failures: [], skipped: true }; }
  });

  return tools;
}
