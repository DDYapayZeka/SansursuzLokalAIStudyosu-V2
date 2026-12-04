/* Kaynak bilgileri (künye) ve kaynakça pencereleri.
   - Düzenle: başlık, tür, yazarlar, yıl, dergi/kitap, cilt, sayı, sayfa, yayıncı, DOI, adres, erişim tarihi; "Metin" kaynağında metnin kendisi.
   - Yeni (sohbette “künyeyi elle gir”, okunamayan “künye: …” satırı ya da Kaynak ekle penceresindeki çip): DOI ile Crossref'ten (yoksa OpenAlex'ten) getir ya da elle gir. Kaynak metni künye + özettir; tam metin olmadığı yazılır.
   - Kaynakça: seçili / tüm kaynaklar ya da tek kaynak; APA 7, MLA 9, Chicago, Harvard, IEEE, BibTeX, RIS; kopyala (biçimli) ya da indir.
   Saf kısım: docs/citation.js. Kayıt app.js'te (IndexedDB): deps.updateSource / deps.addSource hata verirse pencere açık kalır, girilenler kaybolmaz. */
import { TYPES, STYLES, normalizeCite, validateCite, authorsText, lookupDoi, citeHtml, citeSourceText, bibliography, inText, extractDoi } from './citation.js';
import { effectiveCite } from './srcmeta.js';

const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [a, v] of Object.entries(p)) { if (v == null || v === false) continue; if (a in e && !a.startsWith('aria') && a !== 'role') e[a] = v; else e.setAttribute(a.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), v === true ? '' : v); } e.append(...k.flat().filter((x) => x != null && x !== false)); return e; };
const LS = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const KIND = { article: 'Makale', conference: 'Makale', report: 'Rapor', book: 'Kitap', chapter: 'Kitap', thesis: 'Tez', web: 'Web' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const SPIN = '<span class="spin" aria-hidden="true"></span>';

/* Türe göre görünen alanlar ve etiketleri (gizli alanlar kaydedilmez) */
const SHOW = {
  article: { container: 'Dergi', volume: 1, issue: 1, pages: 1, url: 1 },
  book: { publisher: 'Yayınevi', url: 1 },
  chapter: { container: 'Kitabın adı', pages: 1, publisher: 'Yayınevi', url: 1 },
  conference: { container: 'Bildiri kitabı / konferans', pages: 1, publisher: 'Yayıncı', url: 1 },
  report: { publisher: 'Kurum / arşiv', url: 1 },
  thesis: { publisher: 'Üniversite', genre: 1, url: 1 },
  web: { container: 'Site adı', url: 1, accessed: 1 },
};
const FIELDS = [
  ['type', 'Tür', 'select'], ['year', 'Yıl', 'input', { inputMode: 'numeric', maxLength: 4, placeholder: 'ör. 2021', autocomplete: 'off' }],
  ['authors', 'Yazarlar', 'textarea', { rows: 3, placeholder: 'Soyad, Ad (her satıra bir yazar)', wide: 1, help: 'Her satıra bir yazar: “Soyad, Ad”. Kurum yazarı için süslü parantez: {Dünya Sağlık Örgütü}' }],
  ['container', 'Dergi', 'input', { wide: 1 }], ['volume', 'Cilt', 'input', { autocomplete: 'off' }], ['issue', 'Sayı', 'input', { autocomplete: 'off' }],
  ['pages', 'Sayfalar', 'input', { placeholder: '45–67', autocomplete: 'off' }], ['publisher', 'Yayıncı', 'input', {}],
  ['genre', 'Tez türü', 'select'], ['url', 'Adres (URL)', 'input', { type: 'url', inputMode: 'url', placeholder: 'https://…', wide: 1 }],
  ['accessed', 'Erişim tarihi', 'input', { type: 'date' }],
];

export function mountSrcEdit(deps) {
  const notify = (t, o) => deps.notify(t, o);
  /* ------------ Künye penceresi ------------ */
  const dlg = el('dialog', { id: 'srcEditDlg', className: 'seDlg', ariaLabelledby: 'seHead' });
  const form = el('form', { className: 'dlg seForm', method: 'dialog', noValidate: true });
  const head = el('h3', { id: 'seHead', textContent: 'Kaynak bilgileri' });
  const intro = el('p', { className: 'muted seIntro', id: 'seIntro' });
  const inp = {}, err = {}, wrap = {};
  const fieldErr = (k) => (err[k] = el('small', { className: 'seErr', id: `se-${k}-err`, hidden: true }));
  /* başlık */
  inp.title = el('input', { id: 'se-title', required: true, maxLength: 500, autocomplete: 'off', ariaRequired: 'true' });
  wrap.title = el('label', { className: 'seF wide', htmlFor: 'se-title' }, el('span', { className: 'seL' }, 'Başlık ', el('em', { textContent: '*', ariaHidden: 'true' })), inp.title, fieldErr('title'));
  /* DOI + getir */
  inp.doi = el('input', { id: 'se-doi', inputMode: 'url', autocomplete: 'off', spellcheck: false, placeholder: '10.1038/s41586-020-2649-2 ya da https://doi.org/…' });
  const fetchB = el('button', { type: 'button', className: 'btn', id: 'seFetch', innerHTML: '<span>Bilgileri getir</span>' });
  const doiSt = el('p', { className: 'seSt', id: 'se-doi-st', role: 'status', ariaLive: 'polite' });
  wrap.doi = el('div', { className: 'seF wide seDoi' }, el('label', { className: 'seL', htmlFor: 'se-doi', textContent: 'DOI' }), el('div', { className: 'seRow' }, inp.doi, fetchB), fieldErr('doi'), doiSt);
  inp.doi.setAttribute('aria-describedby', 'se-doi-st');
  /* diğer alanlar */
  const grid = el('div', { className: 'seGrid' });
  for (const [k, label, tag, o = {}] of FIELDS) {
    const { wide, help, ...attrs } = o;
    const c = inp[k] = el(tag, { id: `se-${k}`, ...attrs });
    if (k === 'type') TYPES.forEach(([v, t]) => c.append(el('option', { value: v, textContent: t })));
    if (k === 'genre') [['', 'Belirtilmemiş'], ['phd', 'Doktora'], ['masters', 'Yüksek lisans']].forEach(([v, t]) => c.append(el('option', { value: v, textContent: t })));
    const lab = el('span', { className: 'seL', id: `se-${k}-l`, textContent: label });
    const h = help ? el('small', { className: 'seHelp', id: `se-${k}-help`, textContent: help }) : null;
    if (h) c.setAttribute('aria-describedby', h.id);
    wrap[k] = el('label', { className: 'seF' + (wide ? ' wide' : ''), htmlFor: c.id }, lab, c, h, fieldErr(k));
    grid.append(wrap[k]);
  }
  /* metin (yalnız "Metin" kaynağında düzenlenir) */
  inp.text = el('textarea', { id: 'se-text', rows: 8 });
  const textNote = el('small', { className: 'seHelp', id: 'se-text-help' });
  wrap.text = el('label', { className: 'seF wide seText', htmlFor: 'se-text' }, el('span', { className: 'seL', textContent: 'Metin' }), inp.text, textNote, fieldErr('text'));
  inp.text.setAttribute('aria-describedby', textNote.id);
  /* önizleme */
  const prev = el('p', { className: 'sePrevT', id: 'se-prev' }), prevIn = el('small', { className: 'sePrevIn' });
  const preview = el('section', { className: 'sePrev', ariaLabel: 'Atıf önizlemesi (APA 7)' }, el('b', { textContent: 'Önizleme · APA 7' }), prev, prevIn);
  const formErr = el('p', { className: 'seFormErr', role: 'alert', hidden: true });
  const cancelB = el('button', { type: 'button', className: 'btn', textContent: 'Vazgeç' });
  const saveB = el('button', { type: 'button', className: 'btn primary', id: 'seSave', textContent: 'Kaydet' });
  const meta = el('details', { className: 'seMore', open: true }, el('summary', { textContent: 'Atıf bilgileri' }), grid);
  form.append(head, intro, wrap.title, wrap.doi, meta, wrap.text, preview, formErr, el('div', { className: 'row end seActs' }, cancelB, saveB));
  dlg.append(form); document.body.append(dlg);

  let mode = null, ctl = null, abstract = '', origin = null, snap = '', saving = false;
  const val = (k) => (inp[k].value ?? '').trim();
  function syncType() {
    const t = inp.type.value, show = SHOW[t] || SHOW.article;
    for (const k of ['container', 'volume', 'issue', 'pages', 'publisher', 'genre', 'url', 'accessed']) {
      wrap[k].hidden = !show[k];
      if (typeof show[k] === 'string') document.getElementById(`se-${k}-l`).textContent = show[k];
    }
  }
  function readCite() {
    const t = inp.type.value, show = SHOW[t] || SHOW.article;
    const raw = { type: t, authors: inp.authors.value, year: val('year'), title: val('title'), doi: val('doi'), origin: origin?.name, fetchedAt: origin?.at };
    for (const k of ['container', 'volume', 'issue', 'pages', 'publisher', 'genre', 'url', 'accessed']) if (show[k]) raw[k] = val(k);
    const c = normalizeCite(raw);
    if (c) delete c.title; /* künye başlığı kaynak başlığıdır */
    return c;
  }
  const state = () => JSON.stringify({ t: val('title'), c: readCite(), x: wrap.text.hidden ? '' : inp.text.value });
  function renderPrev() {
    const c = readCite(), title = val('title');
    if (!title && !c) { prev.textContent = 'Başlık ve künye bilgisi girildikçe atıf burada görünür.'; prevIn.textContent = ''; return; }
    prev.innerHTML = citeHtml({ ...(c || { type: inp.type.value }), title: title || '…' }, 'apa'); /* citeHtml kaçışlıdır */
    prevIn.textContent = `Metin içi: ${inText({ ...(c || {}), title }, 'apa')}`;
  }
  function clearErrs() { for (const k of Object.keys(err)) { err[k].hidden = true; err[k].textContent = ''; inp[k]?.removeAttribute('aria-invalid'); const d = (inp[k]?.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== err[k].id); if (inp[k]) d.length ? inp[k].setAttribute('aria-describedby', d.join(' ')) : inp[k].removeAttribute('aria-describedby'); } formErr.hidden = true; }
  function showErrs(errs) {
    clearErrs(); let first = null;
    for (const [k, m] of Object.entries(errs)) {
      if (!err[k]) continue; err[k].textContent = m; err[k].hidden = false; inp[k].setAttribute('aria-invalid', 'true');
      inp[k].setAttribute('aria-describedby', [(inp[k].getAttribute('aria-describedby') || ''), err[k].id].join(' ').trim());
      if (!first) first = k;
    }
    if (first) { if (wrap[first].closest('details')) meta.open = true; inp[first].focus(); }
    return !first;
  }
  function fill(c = {}, title = '') {
    inp.title.value = title; inp.type.value = c.type || 'article'; inp.year.value = c.year || ''; inp.authors.value = authorsText(c.authors);
    for (const k of ['container', 'volume', 'issue', 'pages', 'publisher', 'doi', 'url', 'accessed']) inp[k].value = c[k] || '';
    inp.genre.value = c.genre || ''; syncType(); renderPrev();
  }
  function setBusy(b) {
    saving = b; saveB.disabled = b; cancelB.disabled = b; form.setAttribute('aria-busy', String(b));
    saveB.innerHTML = b ? `${SPIN}<span>Kaydediliyor…</span>` : (mode?.kind === 'new' ? 'Kaynak olarak ekle' : 'Kaydet');
  }

  async function fetchDoi() {
    const raw = val('doi');
    if (!raw) { showErrs({ doi: 'Önce bir DOI yaz (ör. 10.1038/s41586-020-2649-2).' }); return; }
    ctl?.abort(); ctl = new AbortController(); const signal = ctl.signal;
    clearErrs(); fetchB.disabled = true; fetchB.innerHTML = `${SPIN}<span>Getiriliyor…</span>`; wrap.doi.setAttribute('aria-busy', 'true');
    doiSt.className = 'seSt'; doiSt.textContent = 'Crossref’te aranıyor…';
    try {
      const out = await lookupDoi(raw, { signal });
      if (signal.aborted) return;
      const keep = { url: val('url'), accessed: val('accessed') };
      origin = { name: out.origin, at: out.cite.fetchedAt }; abstract = out.abstract || '';
      fill({ ...out.cite, url: out.cite.url || keep.url, accessed: out.cite.accessed || keep.accessed }, out.cite.title);
      doiSt.className = 'seSt ok';
      doiSt.textContent = `${out.origin} kaydından dolduruldu${abstract ? ' (özet de alındı)' : ''}. Kaydetmeden önce kontrol et.`;
      inp.title.focus();
    } catch (e) {
      if (signal.aborted || e?.code === 'ABORT') return;
      doiSt.className = 'seSt err'; doiSt.textContent = e?.message || String(e);
      if (e?.code === 'BAD_DOI') showErrs({ doi: e.message });
    } finally { if (ctl?.signal === signal) { fetchB.disabled = false; fetchB.innerHTML = '<span>Bilgileri getir</span>'; wrap.doi.removeAttribute('aria-busy'); } }
  }

  async function save() {
    if (saving) return;
    const title = val('title'), c = readCite();
    const errs = validateCite(c || {}, { title });
    if (!wrap.text.hidden && !inp.text.value.trim()) errs.text = 'Metin boş olamaz.';
    if (mode.kind === 'new' && !c) errs.doi = errs.doi || 'Künye için en az bir bilgi gir (DOI, yazar, yıl, dergi ya da yayıncı) ya da DOI ile getir.';
    if (!showErrs(errs)) return;
    setBusy(true);
    try {
      if (mode.kind === 'new') {
        const full = { ...c, title };
        const s = await deps.addSource(title, citeSourceText(full, abstract), KIND[c.type] || 'Makale', '', { cite: c, origin: 'cite', abstract: abstract || undefined });
        if (!s) throw new Error('Kaynak eklenemedi.');
        snap = state(); dlg.close();
        notify(`“${title}” künyesiyle eklendi${abstract ? ' (özetiyle)' : ''}. Tam metin için PDF'ini de ekleyebilirsin.`, { kind: 'ok' });
      } else {
        const s = mode.s, next = { ...s, title, cite: c || undefined, updatedAt: Date.now() };
        if (!c) delete next.cite;
        if (!wrap.text.hidden) next.text = inp.text.value.trim();
        if (s.origin === 'cite' && c) { if (abstract) next.abstract = abstract; next.text = citeSourceText({ ...c, title }, next.abstract || ''); }
        await deps.updateSource(next);
        snap = state(); dlg.close();
        notify(`“${title}” güncellendi.`, { kind: 'ok' });
      }
    } catch (e) {
      formErr.textContent = `Kaydedilemedi: ${e?.message || e}. Girdiğin bilgiler duruyor; tekrar deneyebilirsin.`; formErr.hidden = false;
    } finally { setBusy(false); }
  }
  /* Kaydedilmemiş değişiklik varsa kapatmadan önce sor */
  function tryClose() { if (saving) return; if (state() !== snap && !confirm('Kaydedilmemiş değişiklikler var. Pencere kapatılsın mı?')) return; snap = state(); dlg.close(); }
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => { if (e.target !== inp.doi) requestAnimationFrame(renderPrev); if (e.target.getAttribute('aria-invalid')) { const k = e.target.id.replace(/^se-/, ''); if (err[k]) { err[k].hidden = true; e.target.removeAttribute('aria-invalid'); } } });
  inp.type.addEventListener('change', () => { syncType(); renderPrev(); });
  inp.doi.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); fetchDoi(); } });
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target !== inp.doi) e.preventDefault(); });
  fetchB.onclick = fetchDoi; saveB.onclick = save; cancelB.onclick = tryClose;
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); tryClose(); });
  dlg.addEventListener('close', () => { ctl?.abort(); ctl = null; mode = null; });

  /** Var olan kaynağın bilgilerini düzenle. opts.doi verilirse DOI alanı doldurulur; opts.fetch ile hemen getirilir. */
  function edit(s, opts = {}) {
    if (!s) return;
    mode = { kind: 'edit', s }; abstract = s.abstract || ''; origin = s.cite?.origin ? { name: s.cite.origin, at: s.cite.fetchedAt } : null;
    head.textContent = 'Kaynak bilgileri';
    intro.textContent = 'Künyeyi gir ya da DOI ile getir. Bilgiler yalnız senin girdiğin ya da DOI kaydından gelir; boş bırakılan alan atıfta yer almaz.';
    fill(s.cite || {}, s.title);
    const found = !s.cite?.doi && (opts.doi || extractDoi(String(s.text || '').slice(0, 6000)));
    if (found) inp.doi.value = found;
    const editable = s.kind === 'Metin' && s.origin !== 'cite';
    wrap.text.hidden = !editable; inp.text.value = editable ? s.text : '';
    textNote.textContent = editable ? 'Sohbet bu metne dayanarak cevap verir.' : '';
    doiSt.className = 'seSt'; doiSt.textContent = found && !opts.fetch ? `Metinde DOI bulundu: ${found}. “Bilgileri getir” ile künyeyi doldurabilirsin.` : s.cite?.origin ? `Künye kaynağı: ${s.cite.origin}${s.cite.fetchedAt ? ` (${new Date(s.cite.fetchedAt).toLocaleDateString('tr-TR')})` : ''}.` : '';
    clearErrs(); setBusy(false); meta.open = true;
    if (!dlg.open) dlg.showModal();
    snap = state();
    if (opts.fetch && inp.doi.value) fetchDoi(); else inp.title.focus();
  }
  /** DOI ya da elle künye girerek yeni kaynak */
  function create(opts = {}) {
    if (!deps.current()) { notify('Kaynak eklemek için önce bir not defteri aç.', { kind: 'err' }); return; }
    mode = { kind: 'new' }; abstract = ''; origin = null;
    head.textContent = 'DOI ya da künye ile kaynak ekle';
    intro.textContent = 'DOI yazıp “Bilgileri getir”e bas (Crossref, bulunamazsa OpenAlex) ya da bilgileri elle gir. Bu kaynak künye ve varsa özet içerir; tam metin için makalenin PDF’ini ayrıca ekle.';
    fill(opts.cite ? { type: 'article', ...opts.cite } : { type: 'article' }, opts.title || opts.cite?.title || ''); inp.doi.value = opts.doi || opts.cite?.doi || '';
    wrap.text.hidden = true; inp.text.value = '';
    doiSt.className = 'seSt'; doiSt.textContent = '';
    clearErrs(); setBusy(false); meta.open = true;
    if (!dlg.open) dlg.showModal();
    snap = state();
    if (opts.doi) fetchDoi(); else if (opts.cite) inp.title.focus(); else inp.doi.focus();
  }

  /* ------------ Kaynakça penceresi ------------ */
  const bdlg = el('dialog', { id: 'bibDlg', className: 'bibDlg', ariaLabelledby: 'bibHead' });
  const bform = el('form', { className: 'dlg', method: 'dialog' });
  const bHead = el('h3', { id: 'bibHead', textContent: 'Kaynakça' });
  const sel = (id, label, opts, val) => { const s = el('select', { id }); opts.forEach(([v, t]) => s.append(el('option', { value: v, textContent: t }))); s.value = val; return [s, el('label', { className: 'seF', htmlFor: id }, el('span', { className: 'seL', textContent: label }), s)]; };
  const [bStyle, bStyleL] = sel('bibStyle', 'Biçim', STYLES, LS.get('class-bib-style', 'apa'));
  const [bLang, bLangL] = sel('bibLang', 'Terimler', [['tr', 'Türkçe (t.y., vd., ve)'], ['en', 'İngilizce (n.d., et al., and)']], LS.get('class-bib-lang', 'tr'));
  const [bScope, bScopeL] = sel('bibScope', 'Kapsam', [['on', 'Sohbette seçili kaynaklar'], ['all', 'Tüm kaynaklar']], 'on');
  const bWarn = el('div', { className: 'bibWarn', hidden: true });
  const bList = el('ol', { className: 'bibList', ariaLabel: 'Kaynakça girdileri' });
  const bEmpty = el('p', { className: 'bibEmpty', hidden: true });
  const bSt = el('p', { className: 'seSt', role: 'status', ariaLive: 'polite' });
  const bCopy = el('button', { type: 'button', className: 'btn primary', id: 'bibCopy', textContent: 'Kopyala' });
  const bDl = el('button', { type: 'button', className: 'btn', id: 'bibDl', textContent: 'İndir' });
  const bClose = el('button', { type: 'button', className: 'btn', textContent: 'Kapat', onclick: () => bdlg.close() });
  bform.append(bHead, el('div', { className: 'bibOpts' }, bStyleL, bLangL, bScopeL), bWarn, bList, bEmpty, bSt, el('div', { className: 'row end' }, bClose, bDl, bCopy));
  bform.addEventListener('submit', (e) => e.preventDefault());
  bdlg.append(bform); document.body.append(bdlg);
  let only = null, rows = [];
  function renderBib() {
    const style = bStyle.value, lang = bLang.value; LS.set('class-bib-style', style); LS.set('class-bib-lang', lang);
    bLangL.hidden = style === 'bibtex' || style === 'ris';
    const pool = only ? [only] : bScope.value === 'all' ? deps.sources() : deps.sources().filter((s) => s.enabled !== false);
    const items = [], missing = [];
    for (const s of pool) { const c = effectiveCite(s); if (c) items.push({ s, c }); else missing.push(s); }
    rows = bibliography(items, style, { lang });
    const code = style === 'bibtex' || style === 'ris';
    bList.className = 'bibList' + (code ? ' code' : '') + (style === 'ieee' ? ' num' : '');
    bList.replaceChildren(...rows.map((r) => {
      const li = el('li');
      if (code) li.append(el('pre', { textContent: r.text })); else li.innerHTML = r.html; /* r.html: partsHtml ile kaçışlı */
      if (r.c.derived) li.append(el('small', { className: 'bibNote', textContent: 'Künye yok: yalnız sayfa adresi, başlık ve eklendiği gün kullanıldı.' }));
      if (only && !code) li.append(el('small', { className: 'bibNote', textContent: `Metin içi: ${inText(r.c, style, { lang })}` }));
      return li;
    }));
    bWarn.hidden = !missing.length; bWarn.replaceChildren();
    if (missing.length) {
      bWarn.append(el('b', { textContent: `${missing.length} kaynağın künyesi yok; kaynakçaya alınmadı.` }), el('span', { textContent: ' Bilgileri girmek için:' }));
      const ul = el('ul');
      for (const s of missing.slice(0, 8)) ul.append(el('li', {}, el('span', { textContent: s.title }), el('button', { type: 'button', className: 'btn sm', textContent: 'Bilgileri düzenle', ariaLabel: `${s.title}: bilgileri düzenle`, onclick: () => { bdlg.close(); edit(s); } })));
      if (missing.length > 8) ul.append(el('li', { textContent: `… ve ${missing.length - 8} kaynak daha` }));
      bWarn.append(ul);
    }
    bEmpty.hidden = rows.length > 0;
    bEmpty.textContent = pool.length ? 'Kaynakçaya alınacak künyeli kaynak yok. Kaynak kartındaki ⋯ menüsünden “Bilgileri düzenle” ile künye ekle ya da DOI ile getir.' : bScope.value === 'on' && deps.sources().length ? 'Sohbette seçili kaynak yok. Kapsamı “Tüm kaynaklar” yap ya da kaynak seç.' : 'Bu not defterinde henüz kaynak yok.';
    bCopy.disabled = bDl.disabled = !rows.length; bSt.textContent = ''; bSt.className = 'seSt';
  }
  const sep = () => (bStyle.value === 'bibtex' || bStyle.value === 'ris' ? '\n\n' : '\n');
  bCopy.onclick = async () => {
    const text = rows.map((r) => r.text).join(sep()), html = rows.map((r) => `<p>${r.html}</p>`).join('');
    try {
      if (navigator.clipboard?.write && window.ClipboardItem && !/bibtex|ris/.test(bStyle.value)) {
        try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]); }
        catch { await navigator.clipboard.writeText(text); }
      } else await navigator.clipboard.writeText(text);
      bSt.className = 'seSt ok'; bSt.textContent = `Kopyalandı: ${rows.length} kaynak, ${STYLES.find(([k]) => k === bStyle.value)[1]}.`;
    } catch { bSt.className = 'seSt err'; bSt.textContent = 'Kopyalanamadı: tarayıcı panoya erişime izin vermedi. Metni seçip elle kopyalayabilirsin.'; }
  };
  bDl.onclick = () => {
    const st = bStyle.value, ext = st === 'bibtex' ? 'bib' : st === 'ris' ? 'ris' : 'txt';
    const type = st === 'bibtex' ? 'application/x-bibtex' : st === 'ris' ? 'application/x-research-info-systems' : 'text/plain';
    const name = (only ? only.title : deps.current()?.title || 'kaynakca').toLocaleLowerCase('tr').normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'kaynakca';
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.text).join(sep()) + '\n'], { type: `${type};charset=utf-8` }));
    const a = el('a', { href: url, download: `${name}-${st}.${ext}` }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    bSt.className = 'seSt ok'; bSt.textContent = `${name}-${st}.${ext} indirildi.`;
  };
  [bStyle, bLang, bScope].forEach((s) => s.addEventListener('change', renderBib));
  /** Kaynakça penceresi; source verilirse yalnız o kaynağın atıfı */
  function openBib(source = null) {
    if (!deps.current()) { notify('Önce bir not defteri aç.', { kind: 'err' }); return; }
    only = source; bHead.textContent = source ? 'Atıf' : 'Kaynakça'; bScopeL.hidden = !!source;
    renderBib(); if (!bdlg.open) bdlg.showModal(); bStyle.focus();
  }
  return { edit, create, openBib, isOpen: () => dlg.open || bdlg.open };
}
