/* Kaynaklar paneli kartlarının bilgisi: tür sınıfı (simge + renk), okunur boyut, web adresi.
   Saf yardımcılar; Node'da sınanır (tests/srcmeta.test.mjs). Çizim: app.js renderSources. */

/** Kaynağın kart sınıfı: pdf, web, media, slides, sheet, doc, book, paper, text, code, file. Renkler style.css'te ([data-k]). */
export function srcClass(s) {
  const k = String(s?.kind || '').trim(), t = String(s?.title || '');
  if (k === 'PDF' || (!k && /\.pdf$/i.test(t))) return 'pdf';
  if (k === 'Web' || /^Kaynak:\s*https?:\/\//i.test(String(s?.text || ''))) return 'web';
  if (k === 'Ses/Video') return 'media';
  if (/^(PPTX|ODP)$/i.test(k)) return 'slides';
  if (/^(XLSX|ODS)$/i.test(k) || /\.(csv|tsv)$/i.test(t)) return 'sheet';
  if (/^(DOCX|ODT)$/i.test(k)) return 'doc';
  if (/^EPUB$/i.test(k)) return 'book';
  if (k === 'Makale') return 'paper';
  if (k === 'Metin') return 'text';
  if (s?.lang) return 'code';
  if (/\.(md|markdown|txt)$/i.test(t)) return 'text';
  return 'file';
}

/** Web kaynağının adresi: metin "Kaynak: <adres>" satırıyla başlar. Yalnız http(s) kabul edilir. */
export function srcUrl(s) {
  const m = /^Kaynak:\s*(https?:\/\/\S+)/i.exec(String(s?.text || ''));
  if (!m) return '';
  try { const u = new URL(m[1]); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}

/** Adresin alan adı (www. atılır). */
export function srcHost(s) {
  const u = srcUrl(s); if (!u) return '';
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

const one = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
/** Karakter sayısı okunur biçimde: 19 karakter · 7,2 bin karakter · 1,3 milyon karakter. */
export function fmtChars(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n < 1000) return `${n} karakter`;
  const k = Math.round(n / 100) / 10;
  if (k < 1000) return `${one(k)} bin karakter`;
  return `${one(n / 1e6)} milyon karakter`;
}

/** Kartın alt satırı: web kaynağında alan adı (simge zaten "web" der), diğerlerinde tür; ardından boyut. */
export function srcMeta(s) {
  const host = srcHost(s);
  return [host || String(s?.kind || 'Dosya'), fmtChars(String(s?.text || '').length)].join(' · ');
}
