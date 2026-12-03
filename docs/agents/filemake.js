/* Dosya üretici (saf, DOM'suz; Node'da test edilir).
   "bunu Word olarak ver", "alışveriş listesi txt dosyası oluştur", "tabloyu Excel'e aktar" gibi istekler
   küçük modelin keyfine bırakılmaz: biçim kurallarla seçilir, mevcut metin kesin kurallarla dönüştürülür,
   modelin ürettiği içerik doğrulanır (JSON ayrıştırılır, CSV sütun sayısı tutar mı bakılır). */

const ASK = /(?:^|\s)(?:nedir|ne\s+demek|nasıl|neden|niçin|niye|kaç|hangi)(?:\s|$|[?.!])/i;
/* biçim adı → biçim. Sıra önemli: "excel" CSV'den, "web sayfası" HTML'den önce bakılır. */
const FMT = [
  ['docx', /word\s*(?:belgesi|dosyası)|\b(?:word|docx|ms\s*word)\b|belge\s+dosyası/i],
  ['xlsx', /excel\s*(?:tablosu|dosyası)|\b(?:excel|xlsx?)\b|hesap\s+tablosu|tablo\s+dosyası/i],
  ['csv', /\bcsv\b/i],
  ['json', /\bjson\b/i],
  ['html', /\bhtml\b|web\s+sayfa(?:sı)?|internet\s+sayfa(?:sı)?/i],
  ['md', /\b(?:md|markdown)\b/i],
  ['py', /\bpython\b|\.py\b/i],
  ['js', /\bjavascript\b|\.js\b/i],
  ['ics', /takvim\s+dosyası|\bics\b/i],
  ['txt', /\btxt\b|metin\s+dosyası|düz\s+metin|not\s+dosyası|text\s+dosyası/i],
];
const VERB = /(?:oluştur|yap|hazırla|ver|gönder|kaydet|indir|çevir|dönüştür|aktar|yaz|üret|çıkar|at)(?:[ıiuüae]r\s*m[ıiuü]s[ıiuü]n|y?[ae]bil[iı]r\s*m[ıiuü]s[ıiuü]n|sene|[ıiuü]n(?:[ıiuü]z)?|[ae]r\s*m[ıi]s[ıi]n)?(?:\s+(?:lütfen|bana|hemen))*\s*[.!?]*$/i;
const FILE_WORD = /dosya(?:s[ıi](?:n[ıi])?|y[ıi])?|olarak|biçiminde|formatında|şeklinde|['’]?(?:y?[ae])\s+(?:aktar|çevir|dönüştür)/i;
const LAST = /(?:^|\s)(?:bunu|bunları|şunu|bu\s+(?:metni|cevabı|yazıyı|tabloyu|listeyi|sohbeti|notu)|son\s+cevab[ıi]|yukarıdaki(?:\s+\S+)?|az\s+önceki(?:\s+\S+)?|yazdıklarını|cevabını|tabloyu|listeyi)(?:\s|$)/i;

export const FORMATS = {
  txt: { ext: 'txt', mime: 'text/plain;charset=utf-8', label: 'metin dosyası' },
  md: { ext: 'md', mime: 'text/markdown;charset=utf-8', label: 'Markdown dosyası' },
  csv: { ext: 'csv', mime: 'text/csv;charset=utf-8', label: 'CSV tablosu' },
  xlsx: { ext: 'csv', mime: 'text/csv;charset=utf-8', label: 'Excel’de açılan CSV tablosu' },
  json: { ext: 'json', mime: 'application/json', label: 'JSON dosyası' },
  html: { ext: 'html', mime: 'text/html;charset=utf-8', label: 'HTML sayfası' },
  docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word belgesi' },
  py: { ext: 'py', mime: 'text/x-python;charset=utf-8', label: 'Python dosyası' },
  js: { ext: 'js', mime: 'text/javascript;charset=utf-8', label: 'JavaScript dosyası' },
  ics: { ext: 'ics', mime: 'text/calendar;charset=utf-8', label: 'takvim dosyası' },
};

/** "bunu word olarak ver" → { fmt:'docx', fromLast:true, subject:'' }; dosya isteği değilse null */
export function fileRequest(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 400 || ASK.test(t)) return null;
  const f = FMT.find(([, rx]) => rx.test(t)); if (!f) return null;
  if (!VERB.test(t)) return null;
  if (!FILE_WORD.test(t) && !/\b(?:word|excel|json|csv|html|txt|md|markdown|docx|xlsx)\b|sayfası|belgesi|tablosu/i.test(t)) return null;
  const fmt = f[0];
  const fromLast = LAST.test(t);
  /* konu: biçim, fiil ve dolgu sözcükleri atılır (\b Türkçe harflerde çalışmadığı için sözcük sözcük) */
  const STOP = /^(?:bir|bana|lütfen|hemen|dosya(?:s[ıi](?:n[ıi])?|y[ıi])?|olarak|biçiminde|formatında|şeklinde|içeren|için|hakkında|ile|ilgili|belge(?:si)?|sayfa(?:sı)?|tablo(?:su)?|basit|yeni|küçük)$/i;
  let subject = t.replace(f[1], ' ').replace(VERB, ' ').replace(LAST, ' ').replace(/[.,:;!?]+/g, ' ')
    .split(/\s+/).filter((w) => w && !STOP.test(w)).join(' ').replace(/['’]?(?:y?[ae])$/i, '').trim();
  if (subject.length < 2) subject = '';
  /* "bunu…", "son cevabı…" ya da konusuz "ver / kaydet / indir / aktar / çevir": var olan cevap dönüştürülür;
     konusuz "oluştur / yaz / hazırla": model yeni içerik yazar */
  const convertVerb = /(?:ver|gönder|kaydet|indir|çevir|dönüştür|aktar|at)\S*(?:\s+(?:lütfen|bana|hemen))*\s*[.!?]*$/i.test(t);
  return { fmt, fromLast: fromLast || (!subject && convertVerb), subject };
}

/* ---------- metin dönüşümleri ---------- */
export function mdToText(md) {
  return String(md || '')
    .replace(/```[a-z0-9]*\n?([\s\S]*?)```/gi, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^(\s*)[-*+]\s+/gm, '$1• ')
    .replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(\*|_)(\S(?:.*?\S)?)\1/g, '$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Markdown tablolarını satır/hücre dizilerine çevirir */
export function mdTables(md) {
  const out = []; let cur = null;
  for (const line of String(md || '').split(/\r?\n/)) {
    const l = line.trim();
    if (/^\|.*\|$/.test(l) || (/\|/.test(l) && cur)) {
      if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(l)) continue;
      const cells = l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => mdToText(c).trim());
      (cur ||= []).push(cells);
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter((t) => t.length >= 1);
}

/** Satırları CSV'ye çevirir. Excel için ';' ayırıcı ve BOM (Türkçe harfler bozulmasın). */
export function toCsv(rows, { sep = ',', bom = false } = {}) {
  const q = (v) => { const s = String(v ?? ''); return /["\n\r]/.test(s) || s.includes(sep) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return (bom ? '﻿' : '') + rows.map((r) => r.map(q).join(sep)).join('\r\n') + '\r\n';
}
/** CSV'yi satırlara ayırır (tırnak destekli) */
export function parseCsv(text, sep) {
  const s = String(text || '').replace(/^﻿/, '');
  sep ||= [';', '\t', ','].map((c) => [c, (s.split(/\r?\n/)[0] || '').split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** Modelin cevabından yalnız dosya içeriğini çıkarır ("İşte dosyanız:" ve ``` çitleri atılır) */
export function cleanModelOutput(text, fmt) {
  let s = String(text || '').trim();
  const fence = s.match(/```[a-z0-9+-]*\s*\n([\s\S]*?)```/i);
  if (fence) s = fence[1];
  else s = s.replace(/^(?:(?:tabii|elbette|işte|aşağıda|tamam|sure|here)[^\n]*\n+)+/i, '').replace(/\n+(?:umarım|başka|bu dosya)[^\n]*$/i, '');
  if (fmt === 'json') { const a = s.indexOf('{'), b = s.indexOf('['); const st = [a, b].filter((x) => x >= 0).sort((x, y) => x - y)[0]; if (st > 0) s = s.slice(st); const e = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']')); if (e >= 0) s = s.slice(0, e + 1); }
  return s.trim();
}
/** İçerik biçime uyuyor mu */
export function validate(fmt, text) {
  const s = String(text || '').trim();
  if (!s) return { ok: false, error: 'boş içerik' };
  if (fmt === 'json') { try { return { ok: true, value: JSON.parse(s) }; } catch (e) { return { ok: false, error: `JSON geçersiz: ${e.message}` }; } }
  if (fmt === 'csv' || fmt === 'xlsx') {
    const rows = parseCsv(s); if (rows.length < 1) return { ok: false, error: 'tablo satırı yok' };
    const n = rows[0].length; const bad = rows.findIndex((r) => r.length !== n);
    return bad < 0 ? { ok: true, value: rows } : { ok: false, error: `${bad + 1}. satırda ${rows[bad].length} sütun var, başlıkta ${n}` };
  }
  if (fmt === 'ics' && !/BEGIN:VCALENDAR[\s\S]*END:VCALENDAR/.test(s)) return { ok: false, error: 'takvim başlığı (BEGIN:VCALENDAR) yok' };
  return { ok: true, value: s };
}

/* ---------- ZIP (STORE) ve Word ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** Sıkıştırmasız ZIP: [{ name, data: Uint8Array|string }] → Uint8Array */
export function zipStore(files) {
  const enc = new TextEncoder(); const chunks = []; const central = []; let off = 0;
  const le16 = (v) => [v & 255, (v >>> 8) & 255]; const le32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const crc = crc32(data);
    const head = new Uint8Array([0x50, 0x4b, 3, 4, ...le16(20), ...le16(0x0800), ...le16(0), ...le16(0), ...le16(0x21), ...le32(crc), ...le32(data.length), ...le32(data.length), ...le16(name.length), ...le16(0)]);
    chunks.push(head, name, data);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...le16(20), ...le16(20), ...le16(0x0800), ...le16(0), ...le16(0), ...le16(0x21), ...le32(crc), ...le32(data.length), ...le32(data.length), ...le16(name.length), ...le16(0), ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(off)]), name);
    off += head.length + name.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le16(files.length), ...le16(files.length), ...le32(cdSize), ...le32(off), 0, 0]);
  const all = [...chunks, ...central, end]; const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0)); let p = 0;
  for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}
const xesc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
/* satır içi **kalın** ve *eğik* → Word koşuları */
function runs(text) {
  const out = []; const rx = /(\*\*|__)(.+?)\1|(\*|_)(\S(?:.*?\S)?)\3|`([^`]+)`/g; let last = 0, m;
  const r = (t, rpr = '') => out.push(`<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${xesc(t)}</w:t></w:r>`);
  const s = String(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
  while ((m = rx.exec(s))) { if (m.index > last) r(s.slice(last, m.index)); if (m[2]) r(m[2], '<w:b/>'); else if (m[4]) r(m[4], '<w:i/>'); else r(m[5], '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>'); last = m.index + m[0].length; }
  if (last < s.length) r(s.slice(last));
  return out.join('');
}
const para = (text, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${runs(text)}</w:p>`;
/** Markdown → Word gövdesi: başlıklar, maddeler, numaralı liste, tablo, kod, paragraf */
export function mdToDocxBody(md) {
  const lines = String(md || '').replace(/\r/g, '').split('\n'); const out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { i++; while (i < lines.length && !/^```/.test(lines[i])) { out.push(`<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t xml:space="preserve">${xesc(lines[i])}</w:t></w:r></w:p>`); i++; } i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const block = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) block.push(lines[i++]);
      const rows = mdTables(block.join('\n'))[0] || [];
      out.push(`<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr>${rows.map((r, ri) => `<w:tr>${r.map((c) => `<w:tc><w:p>${ri === 0 ? runs(`**${c}**`) : runs(c)}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`);
      continue;
    }
    const h = l.match(/^(#{1,3})\s+(.*)$/); if (h) { out.push(para(h[2], `Heading${h[1].length}`)); i++; continue; }
    const b = l.match(/^\s*[-*+•]\s+(.*)$/); if (b) { out.push(para(`• ${b[1]}`, 'ListParagraph')); i++; continue; }
    const n = l.match(/^\s*(\d+)[.)]\s+(.*)$/); if (n) { out.push(para(`${n[1]}. ${n[2]}`, 'ListParagraph')); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const p = [l]; i++; while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*+•]\s|\s*\d+[.)]\s|```|\s*\|)/.test(lines[i])) p.push(lines[i++]);
    out.push(para(p.join(' ')));
  }
  return out.join('');
}
/** Markdown → .docx (Uint8Array). Word, LibreOffice ve Google Dokümanlar açar. */
/* Başlık metnin ilk satırından alındıysa gövdede ikinci kez yazılmasın */
const dropTitleLine = (md, title) => { const lines = String(md).split('\n'); const i = lines.findIndex((l) => l.trim()); if (i >= 0 && lines[i].replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim() === String(title).trim()) lines.splice(i, 1); return lines.join('\n'); };
export function makeDocx(md, { title = 'Belge' } = {}) {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const style = (id, name, rpr, ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}<w:rPr>${rpr}</w:rPr></w:style>`;
  return zipStore([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xesc(title)}</dc:title><dc:creator>Class</dc:creator></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'word/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="tr-TR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${style('Title', 'Title', '<w:b/><w:sz w:val="40"/>', '<w:spacing w:after="240"/>')}${style('Heading1', 'heading 1', '<w:b/><w:sz w:val="32"/>', '<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/>')}${style('Heading2', 'heading 2', '<w:b/><w:sz w:val="28"/>', '<w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/>')}${style('Heading3', 'heading 3', '<w:b/><w:sz w:val="24"/>', '<w:keepNext/><w:outlineLvl w:val="2"/>')}${style('ListParagraph', 'List Paragraph', '', '<w:ind w:left="360"/><w:spacing w:after="60"/>')}${style('Code', 'Code', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/>', '<w:spacing w:after="0"/>')}<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>` },
    { name: 'word/document.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${title ? para(title, 'Title') : ''}${mdToDocxBody(title ? dropTitleLine(md, title) : md)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>` },
  ]);
}

export const htmlDoc = (title, body) => `<!doctype html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${xesc(title)}</title>\n<style>body{font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:32px auto;padding:0 16px;color:#1f1f1f;background:#fff}h1,h2,h3{line-height:1.25}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}pre{background:#f4f4f4;padding:12px;border-radius:8px;overflow:auto}@media (prefers-color-scheme:dark){body{background:#1e1e1e;color:#eee}th,td{border-color:#444}pre{background:#2a2a2a}}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;

/** Dosya adı: Türkçe harfler korunur, tehlikeli karakterler atılır */
export function fileName(subject, ext) {
  const base = String(subject || 'class-dosya').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'class-dosya';
  return `${base}.${ext}`;
}

/** Var olan markdown metninden istenen biçimde dosya içeriği üretir (model gerekmez).
    html için mdHtml (uygulamanın markdown çevirici) verilir. Dönen: { data: string|Uint8Array, note } */
export function convertText(md, fmt, { title = '', mdHtml } = {}) {
  const text = String(md || '');
  if (fmt === 'md') return { data: text.trim() + '\n' };
  if (fmt === 'txt') return { data: mdToText(text) };
  if (fmt === 'docx') return { data: makeDocx(text, { title }) };
  if (fmt === 'html') return { data: htmlDoc(title || 'Class', mdHtml ? mdHtml(text) : `<pre>${xesc(text)}</pre>`) };
  if (fmt === 'csv' || fmt === 'xlsx') {
    const excel = fmt === 'xlsx'; const opt = { sep: excel ? ';' : ',', bom: excel };
    const t = mdTables(text);
    if (t.length) return { data: toCsv(t[0], opt), note: t.length > 1 ? `metinde ${t.length} tablo vardı; ilki alındı` : '' };
    const items = text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim()).filter(Boolean).map((l) => [mdToText(l).trim()]);
    return { data: toCsv([['Satır'], ...items], opt), note: 'metinde tablo yoktu; her satır bir hücre oldu' };
  }
  if (fmt === 'json') {
    const t = mdTables(text);
    if (t.length && t[0].length > 1) { const [h, ...rows] = t[0]; return { data: JSON.stringify(rows.map((r) => Object.fromEntries(h.map((k, i) => [k || `sütun${i + 1}`, r[i] ?? '']))), null, 2) + '\n' }; }
    return { data: JSON.stringify({ baslik: title || undefined, metin: mdToText(text).trim() }, null, 2) + '\n' };
  }
  const code = text.match(/```[a-z0-9+-]*\s*\n([\s\S]*?)```/i);
  return { data: (code ? code[1] : mdToText(text)).trim() + '\n' };
}

/** Modele verilecek kesin biçim talimatı */
export function formatPrompt(fmt) {
  return {
    txt: 'Yalnız düz metin yaz; markdown işareti kullanma.',
    md: 'Markdown biçiminde yaz (başlık, madde, gerekiyorsa tablo).',
    csv: 'Yalnız CSV yaz: ilk satır başlık, ayırıcı virgül, her satırda aynı sayıda sütun; açıklama ekleme.',
    xlsx: 'Yalnız CSV yaz: ilk satır başlık, ayırıcı noktalı virgül (;), her satırda aynı sayıda sütun; açıklama ekleme.',
    json: 'Yalnız geçerli JSON yaz (çift tırnak, sonda virgül yok); açıklama ekleme.',
    html: 'Yalnız <body> içine konacak HTML yaz (h1, p, ul, table…); <html>, <head> ya da açıklama yazma.',
    docx: 'Markdown biçiminde yaz (başlık, madde, gerekiyorsa tablo); bu metin Word belgesine çevrilecek.',
    py: 'Yalnız çalışan Python kodu yaz; açıklamaları # yorum satırı olarak koy.',
    js: 'Yalnız çalışan JavaScript kodu yaz; açıklamaları // yorum satırı olarak koy.',
    ics: 'Yalnız geçerli iCalendar (BEGIN:VCALENDAR … END:VCALENDAR) yaz; tarihleri YYYYMMDDTHHMMSS biçiminde ver.',
  }[fmt] || 'Yalnız dosyanın içeriğini yaz.';
}
