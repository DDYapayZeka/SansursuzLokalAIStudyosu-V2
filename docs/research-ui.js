/* Bilimsel araştırma mesajı: arama adımları (her sorgu ve sonuç sayısı), yazar-yıl atıf rozetleri (doğrulandı işareti, +N),
   makale kartları (TAM METİN rozeti, DOI, PDF / Kaydet / Atıf / Bağlantı). Veri scholar.js'ten gelir. */
import { authorYear, authorsShort, verified, citeAPA, citeBibTeX, citeRIS, MODES } from './scholar.js';
import { fromPaper } from './citation.js';

const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null || v === false) continue; if (n.includes('-')) e.setAttribute(n, v === true ? '' : v); else e[n] = v; } k.flat().forEach((c) => c != null && e.append(c)); return e; };
const S = (d, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const SI = {
  pdf: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  save: S('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  saved: S('<path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/>'),
  cite: S('<path d="M10 7H6a1 1 0 0 0-1 1v4h5V8M10 12c0 3-1.5 4.5-4 5M19 7h-4a1 1 0 0 0-1 1v4h5V8M19 12c0 3-1.5 4.5-4 5"/>'),
  link: S('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  check: S('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>', 14),
  search: S('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', 14),
  doc: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 14),
  flask: S('<path d="M9 3h6M10 3v6L4.6 18.4A1.8 1.8 0 0 0 6.2 21h11.6a1.8 1.8 0 0 0 1.6-2.6L14 9V3"/><path d="M7.5 15h9"/>', 18),
};
const nf = (x) => Number(x || 0).toLocaleString('tr-TR');
const PHASE = { plan: 'Arama sorguları hazırlanıyor…', search: 'Veri tabanlarında aranıyor…', fulltext: 'Açık erişim tam metinler okunuyor…', write: 'Makalelere dayanarak yazılıyor…' };

function stepsNode(sci, live) {
  const st = sci.steps || [], searches = st.filter((s) => !s.full), fulls = st.filter((s) => s.full && s.got);
  const label = `${MODES[sci.mode]?.label || 'Hızlı'} · ${searches.length} arama${sci.papers?.length ? ` · ${sci.papers.length} makale` : ''}${fulls.length ? ` · ${fulls.length} tam metin` : ''}`;
  const sum = el('summary', { className: 'sciSum' }, el('span', { className: 'sciSumIc', innerHTML: SI.search }), el('span', { textContent: label }), live && sci.phase ? el('em', { className: 'sciPhase', textContent: PHASE[sci.phase] || '' }) : null);
  const rows = st.map((s) => el('li', { className: 'sciStep' + (s.err ? ' err' : s.count == null ? ' run' : '') },
    el('span', { className: 'sciDb', textContent: s.db }),
    el('q', { className: 'sciQ', textContent: s.q }),
    el('em', { className: 'sciCnt', textContent: s.err ? s.err : s.count == null ? 'aranıyor…' : s.full ? 'okundu' : `${nf(s.count)} sonuç${s.got ? ` · ${s.got} alındı` : ''}` })));
  return el('details', { className: 'sciSteps', open: !!live }, sum, el('ol', { className: 'sciStepList' }, ...rows));
}

/** Atıf menüsü: APA / BibTeX / RIS panoya */
function citeMenu(anchor, p, deps) {
  const copy = (txt, name) => navigator.clipboard?.writeText(txt).then(() => deps.toast?.(`${name} atfı kopyalandı`)).catch(() => deps.toast?.('Panoya yazılamadı'));
  deps.showMenu(anchor, [
    { label: 'APA 7', sub: citeAPA(p).slice(0, 90), run: () => copy(citeAPA(p), 'APA') },
    { label: 'BibTeX', sub: 'LaTeX / Zotero', run: () => copy(citeBibTeX(p), 'BibTeX') },
    { label: 'RIS', sub: 'EndNote / Mendeley', run: () => copy(citeRIS(p), 'RIS') },
  ], { title: 'Atıf kopyala' });
}

/** Makale kartı */
export function paperCard(p, i, deps, m) {
  const badges = [];
  if (p.fullText) badges.push(el('span', { className: 'sciBadge ft', textContent: 'TAM METİN' }));
  else if (p.oa) badges.push(el('span', { className: 'sciBadge', textContent: 'AÇIK ERİŞİM' }));
  if (/review/i.test(p.type || '')) badges.push(el('span', { className: 'sciBadge', textContent: 'DERLEME' }));
  if (verified(p)) badges.push(el('span', { className: 'sciBadge ok', title: `${p.dbs.join(' + ')} kaydı${p.doi ? ' · DOI var' : ''}`, innerHTML: `${SI.check}<span>Doğrulandı</span>` }));
  const meta = [authorsShort(p), p.venue, p.year || 't.y.', p.cited ? `${nf(p.cited)} atıf` : ''].filter(Boolean).join(' · ');
  const id = p.doi ? el('a', { className: 'sciDoi', href: `https://doi.org/${encodeURI(p.doi)}`, target: '_blank', rel: 'noopener noreferrer', textContent: `doi:${p.doi}` })
    : p.pmid ? el('a', { className: 'sciDoi', href: p.url, target: '_blank', rel: 'noopener noreferrer', textContent: `PMID ${p.pmid}` }) : null;
  const act = (ic, label, run, extra = {}) => el('button', { type: 'button', className: 'sciAct', title: label, 'aria-label': label, innerHTML: `${SI[ic]}<span>${label}</span>`, onclick: run, ...extra });
  const bPdf = act('pdf', 'PDF', () => deps.openPdf({ url: p.pdfUrl, title: p.title, landing: p.url }), p.pdfUrl ? {} : { disabled: true, title: 'Açık erişim PDF bulunamadı' });
  const bSave = act(p.saved ? 'saved' : 'save', p.saved ? 'Kaydedildi' : 'Kaydet', async () => {
    if (p.saved) return;
    const text = `${citeAPA(p)}\n\n${p.abstract ? `Özet: ${p.abstract}\n\n` : ''}Kaynak: ${p.url}${p.pdfUrl ? `\nPDF: ${p.pdfUrl}` : ''}\nVeri tabanı: ${p.dbs.join(', ')}`;
    /* künye veri tabanı kaydından (OpenAlex / Europe PMC) gelir; uydurulmaz. Kayıt başarısızsa düğme eski haline döner. */
    bSave.disabled = true;
    try {
      const s = await deps.addSource(p.title.slice(0, 300), text, 'Makale', '', { cite: fromPaper(p) || undefined, abstract: p.abstract || undefined });
      if (!s) { bSave.disabled = false; return; }
      p.saved = true; bSave.innerHTML = `${SI.saved}<span>Kaydedildi</span>`; bSave.setAttribute('aria-label', 'Kaydedildi'); deps.persist?.();
      deps.notify?.(`“${p.title.slice(0, 80)}” künyesiyle kaynaklara eklendi.`, { kind: 'ok' });
    } catch (e) { bSave.disabled = false; deps.notify?.(`Kaydedilemedi: ${e?.message || e}`, { kind: 'err' }); }
  });
  const bCite = act('cite', 'Atıf', (e) => citeMenu(e.currentTarget, p, deps));
  const bLink = act('link', 'Bağlantı', () => window.open(p.url, '_blank', 'noopener'), p.url ? {} : { disabled: true });
  return el('article', { className: 'sciCard', 'data-n': String(i + 1) },
    el('div', { className: 'sciTop' }, el('span', { className: 'sciNum', textContent: String(i + 1) }), ...badges),
    el('b', { className: 'sciTitle', textContent: p.title }),
    el('div', { className: 'sciMeta', textContent: meta }),
    id,
    p.abstract ? el('details', { className: 'sciAbs' }, el('summary', { textContent: 'Özet' }), el('p', { textContent: p.abstract })) : null,
    el('div', { className: 'sciActs' }, bPdf, bSave, bCite, bLink));
}

/* md() [n] rozetlerini yazar-yıl rozetlerine çevirir; yan yana atıflar tek rozet + "+N" olur */
function chipify(root, papers, deps, m) {
  const chips = [...root.querySelectorAll('.cite-chip')];
  const groups = []; let cur = null;
  for (const c of chips) {
    let prev = c.previousSibling; while (prev && prev.nodeType === 3 && !prev.textContent.trim()) prev = prev.previousSibling;
    if (cur && prev === cur[cur.length - 1]) cur.push(c); else groups.push((cur = [c]));
  }
  for (const g of groups) {
    const ps = g.map((c) => papers[+c.dataset.n - 1]).filter(Boolean);
    if (!ps.length) { g.forEach((c) => c.remove()); continue; }
    const p = ps[0], idx = papers.indexOf(p);
    const main = el('button', { type: 'button', className: 'sciChip', title: p.title, 'aria-label': `Kaynak ${idx + 1}: ${authorYear(p)}${verified(p) ? ', doğrulandı' : ''}`, innerHTML: `<span>${authorYear(p).replace(/[<&]/g, '')}</span>${verified(p) ? SI.check : ''}` });
    main.onclick = (e) => deps.showMenu(e.currentTarget, [], { title: `Kaynak ${idx + 1}`, body: paperCard(p, idx, deps, m) });
    const wrap = el('span', { className: 'sciCites' }, main);
    if (ps.length > 1) {
      const more = el('button', { type: 'button', className: 'sciMore', textContent: `+${ps.length - 1}`, 'aria-label': `${ps.length - 1} kaynak daha` });
      more.onclick = (e) => deps.showMenu(e.currentTarget, [], { title: `${ps.length} kaynak`, body: el('div', { className: 'sciCardList' }, ...ps.map((x) => paperCard(x, papers.indexOf(x), deps, m))) });
      wrap.append(more);
    }
    g[0].replaceWith(wrap); g.slice(1).forEach((c) => c.remove());
  }
}

/** Sohbetteki araştırma mesajı */
export function researchNode(m, deps) {
  const sci = m.sci || {}, papers = sci.papers || [];
  const root = el('div', { className: 'sciMsg' });
  root.append(stepsNode(sci, m.live));
  const ans = el('div', { className: 'sciAns' });
  if (m.text) { ans.innerHTML = deps.md(m.text); chipify(ans, papers, deps, m); }
  else if (m.live) ans.append(el('span', { className: 'agThink', textContent: PHASE[sci.phase] || 'Hazırlanıyor…' }));
  root.append(ans);
  if (!m.live) {
    const notes = [];
    if (sci.wrote && sci.model) notes.push(`Cevabı ${sci.model} yazdı; yalnız aşağıdaki makalelerin özetlerine${sci.fullTextUsed ? ' ve açık erişim tam metinlerine' : ''} dayanması istendi. Önemli kararlar için makalenin kendisini oku.`);
    if (sci.bad) notes.push(`Cevapta listede olmayan ${sci.bad} atıf numarası vardı; silindi.`);
    if (sci.refsDropped) notes.push('Modelin yazdığı kaynakça gösterilmedi (uydurma olabilir); kaynaklar veri tabanı kayıtlarından.');
    if (sci.wrote && papers.length && !(sci.used || []).length) notes.push('Model cevabında hiç atıf kullanmadı; cevabı makalelerle karşılaştırarak oku.');
    if (notes.length) root.append(el('ul', { className: 'sciNotes' }, ...notes.map((t) => el('li', { textContent: t }))));
  }
  if (papers.length) {
    const SHOW = 3, list = el('div', { className: 'sciCardList' }, ...papers.slice(0, SHOW).map((p, i) => paperCard(p, i, deps, m)));
    const box = el('section', { className: 'sciSrcs', 'aria-label': 'Kaynaklar' }, el('div', { className: 'sciSrcHd', innerHTML: `${SI.doc}<span>Kaynaklar · ${papers.length} makale</span>` }), list);
    if (papers.length > SHOW) {
      const more = el('button', { type: 'button', className: 'btn sm sciAll', textContent: `+${papers.length - SHOW} kaynak daha` });
      more.onclick = () => { list.append(...papers.slice(SHOW).map((p, i) => paperCard(p, i + SHOW, deps, m))); more.remove(); };
      box.append(more);
    }
    root.append(box);
  }
  return root;
}
