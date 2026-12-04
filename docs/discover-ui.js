/* "Kaynak ekle" penceresinde Kaynakları keşfet: akıllı kutuya konu yaz → web'de bul → seç → kaynak olarak ekle (NotebookLM gibi).
   Kendi giriş kutusu yok: srcadd-ui.js kısa sözü buraya gönderir (window.defterDiscover.search). Sonuç yokken kutu gizlidir.
   Yerel sunucu varsa tüm web'de arar ve sayfaları okur; yoksa tarayıcıdan Vikipedi'de arar, eklerken makalenin tam metnini alır.
   Saf kısım: docs/discover.js. */
import { discoverQuery, wikiDiscover, existingUrls, mergeResults, wikiPage, wikiFullText, sourceBody, domainOf } from './discover.js';

const A = () => window.defterApp, H = () => window.defterHub;
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter((x) => x != null && x !== false)); return e; };
const EXT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';

const css = document.createElement('style');
css.textContent = `#srcDlg .dsc{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:var(--p2);border:1px solid var(--line)}
#srcDlg .dsc[hidden]{display:none}#srcDlg .dscHead{display:flex;flex-direction:column;gap:2px}#srcDlg .dscHead b{font-size:14px}#srcDlg .dscHead small{color:var(--mu);font-size:12px;line-height:1.4}
#srcDlg .dscRow{display:flex;gap:8px}#srcDlg .dscRow input{flex:1;min-width:0;background:var(--p)}
#srcDlg .dscSt{font-size:12.5px;color:var(--mu)}#srcDlg .dscSt:empty{display:none}#srcDlg .dscSt.err{color:var(--er)}#srcDlg .dscSt.ok{color:var(--ok)}
#srcDlg .dscList{display:flex;flex-direction:column;gap:6px;max-height:min(44vh,420px);overflow:auto;overscroll-behavior:contain}#srcDlg .dscList:empty{display:none}
#srcDlg .dlg label.dscRes{flex-direction:row;align-items:flex-start;gap:10px;padding:9px 8px 9px 10px;border-radius:12px;background:var(--p);border:1px solid var(--line);color:var(--tx);cursor:pointer;font-size:13px}
#srcDlg .dsc input.chk{padding:0;width:22px;height:22px;flex:none;border-radius:7px;background:transparent}#srcDlg .dsc input.chk:checked{background:var(--ac)}#srcDlg .dscRes input.chk{margin-top:1px}#srcDlg .dscRes.done{opacity:.62;cursor:default}
#srcDlg .dscT{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
#srcDlg .dscT b{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#srcDlg .dscT small{color:var(--mu);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#srcDlg .dscS{font-size:12.5px;color:var(--mu);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#srcDlg .dscOpen{color:var(--mu);display:grid;place-items:center;width:30px;height:30px;border-radius:8px;flex:none}#srcDlg .dscOpen:hover{color:var(--ac);background:var(--p2)}
#srcDlg .dscFoot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}#srcDlg .dscFoot[hidden]{display:none}
#srcDlg .dlg .dscFoot label.chk{color:var(--mu);font-size:13px}
#srcDlg .dscHead{flex-direction:row;align-items:baseline;justify-content:space-between;gap:8px}#srcDlg .dscX{font-size:12px;color:var(--mu);background:none;border:0;padding:2px 4px;cursor:pointer}#srcDlg .dscX:hover{color:var(--ac)}`;
document.head.append(css);

function mount() {
  const dlg = document.getElementById('srcDlg'); const form = dlg?.querySelector('form.dlg'); if (!form || form.querySelector('.dsc')) return;
  const q = { value: '', focus() { document.getElementById('srcOmni')?.focus(); } }; /* konu akıllı kutudan gelir */
  const go = { disabled: false };
  const where = el('small', { textContent: '' });
  const head = el('b', { textContent: 'Bulunan kaynaklar' });
  const close = el('button', { type: 'button', className: 'dscX', textContent: 'Kapat' });
  const st = el('div', { className: 'dscSt', role: 'status' }); st.setAttribute('aria-live', 'polite');
  const list = el('div', { className: 'dscList' });
  const all = el('input', { type: 'checkbox', className: 'chk', id: 'dscAll' });
  const add = el('button', { type: 'button', className: 'btn primary', id: 'dscAdd', textContent: 'Seçilenleri ekle' });
  const foot = el('div', { className: 'dscFoot', hidden: true }, el('label', { className: 'chk' }, all, 'Tümünü seç'), add);
  const box = el('section', { className: 'dsc', id: 'dsc', hidden: true }, el('div', { className: 'dscHead' }, head, close), where, st, list, foot);
  box.setAttribute('aria-label', 'Web’de bulunan kaynaklar');
  const anchor = document.getElementById('srcOmniSt') || form.querySelector('p.muted') || form.querySelector('h3'); anchor.after(box);

  let results = [], ctl = null, srv = false, busy = false;
  const say = (t, kind = '') => { st.textContent = t; st.className = 'dscSt' + (kind ? ' ' + kind : ''); };
  const picked = () => results.filter((r) => r.checked && !r.added);
  const sync = () => {
    const n = picked().length, free = results.filter((r) => !r.added).length;
    add.textContent = n ? `Seçilenleri ekle (${n})` : 'Seçilenleri ekle'; add.disabled = busy || !n;
    all.checked = free > 0 && n === free; all.disabled = busy || !free; foot.hidden = !results.length;
  };
  const render = () => {
    list.replaceChildren(...results.map((r) => {
      const cb = el('input', { type: 'checkbox', className: 'chk', checked: !!r.checked && !r.added, disabled: !!r.added || busy });
      cb.onchange = () => { r.checked = cb.checked; sync(); };
      const open = el('a', { className: 'dscOpen', href: r.url, target: '_blank', rel: 'noopener noreferrer', title: 'Sayfayı yeni sekmede aç', innerHTML: EXT });
      open.setAttribute('aria-label', `${r.title} sayfasını aç`); open.onclick = (e) => e.stopPropagation();
      const meta = [domainOf(r.url), r.via, r.added ? 'defterde var ✓' : ''].filter(Boolean).join(' · ');
      return el('label', { className: 'dscRes' + (r.added ? ' done' : '') }, cb, el('span', { className: 'dscT' }, el('b', { textContent: r.title, title: r.title }), el('small', { textContent: meta }), r.snippet ? el('span', { className: 'dscS', textContent: r.snippet }) : null), open);
    }));
    sync();
  };
  async function refreshWhere() {
    try { srv = !!(await H()?.server?.())?.ok; } catch { srv = false; }
    where.textContent = srv ? 'Web’de bulunan sayfalar; seçtiklerin okunup kaynak olur (yerel sunucu).'
      : 'Vikipedi’de bulunan makaleler; seçtiklerin tam metniyle kaynak olur. Tüm web için bilgisayarda yerel sunucuyu başlat.';
  }
  const haveUrls = async () => { try { const d = await A().searchData(); const id = A().current()?.id; return existingUrls((d.sources || []).filter((s) => s.nbId === id)); } catch { return new Set(); } };

  async function search() {
    const topic = discoverQuery(q.value);
    if (!topic) { say('Önce bir konu yaz.', 'err'); q.focus(); return; }
    if (!A()?.current?.()) { say('Kaynak eklemek için önce bir not defteri aç.', 'err'); return; }
    ctl?.abort(); ctl = new AbortController(); const signal = ctl.signal;
    box.hidden = false; head.textContent = `“${topic}” için kaynaklar`;
    go.disabled = true; results = []; render(); say(`“${topic}” aranıyor…`);
    try {
      await refreshWhere();
      const rows = srv ? await H().gen.web(topic, (t) => say(t), signal) : await wikiDiscover(topic, { signal });
      if (signal.aborted) return;
      results = mergeResults([rows], await haveUrls(), 10); render();
      const fresh = results.filter((r) => !r.added).length;
      say(results.length ? `${results.length} kaynak bulundu${srv ? '' : ' (Vikipedi)'}${fresh < results.length ? `; ${results.length - fresh} tanesi defterde zaten var` : ''}. Eklemek istediklerini seç.` : `“${topic}” için kaynak bulunamadı. Başka sözcüklerle dene.`, results.length ? '' : 'err');
    } catch (e) { if (!signal.aborted) say('Arama yapılamadı: ' + (e?.message || e) + (srv ? '' : ' (Vikipedi’ye ulaşılamadı; bağlantını kontrol et.)'), 'err'); }
    finally { go.disabled = false; }
  }

  /* Eklerken kaynağın olabildiğince tamamı alınır; alınamazsa bu, kaynak metnine açıkça yazılır. */
  async function fullText(r, signal) {
    const w = wikiPage(r.url);
    if (w) { const t = await wikiFullText(w, { signal }).catch(() => ''); if (t.trim()) return { text: t }; }
    if (!w && (r.content || '').length >= 600) return { text: r.content };
    if (!w) { try { const pg = await H().gen.page(r.url); if (pg?.text) return { text: pg.text }; } catch {} }
    if (r.content) return { text: r.content, note: w ? 'Yalnız makalenin giriş bölümü eklendi; tam metin alınamadı.' : 'Sayfanın tamamı okunamadı; yalnız bulunan bölüm eklendi.' };
    return { text: r.snippet || '', note: 'Sayfa okunamadı; yalnız arama özeti eklendi.' };
  }
  add.onclick = async () => {
    const pick = picked(); if (!pick.length) return;
    if (!A()?.current?.()) { say('Kaynak eklemek için önce bir not defteri aç.', 'err'); return; }
    ctl?.abort(); ctl = new AbortController(); const signal = ctl.signal;
    busy = true; go.disabled = true; render(); let n = 0, part = 0;
    const batch = A().srcBatch || ((f) => f());
    try {
      await batch(async () => { for (const r of pick) {
        if (signal.aborted) break;
        say(`Ekleniyor ${n + 1}/${pick.length}: ${r.title}`);
        const { text, note } = await fullText(r, signal);
        if (!String(text).trim()) continue;
        await A().addSource(r.title, sourceBody(r, text, note), 'Web');
        r.added = true; r.checked = false; n++; if (note) part++;
        render();
      } });
      if (!signal.aborted) say(n ? `${n} kaynak eklendi${part ? ` (${part} tanesinin yalnız bir bölümü okunabildi; kaynağın içinde yazıyor)` : ''}. Sohbet artık bunlara dayanarak cevap verir.` : 'Seçilen sayfalardan okunabilir metin alınamadı.', n ? 'ok' : 'err');
    } catch (e) { say('Eklenemedi: ' + (e?.message || e), 'err'); }
    finally { busy = false; go.disabled = false; render(); }
  };
  all.onchange = () => { for (const r of results) if (!r.added) r.checked = all.checked; render(); };
  const reset = () => { ctl?.abort(); busy = false; go.disabled = false; results = []; render(); say(''); box.hidden = true; };
  close.onclick = reset;
  new MutationObserver(() => { if (dlg.open) refreshWhere(); else reset(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  refreshWhere();
  const run = (topic) => { q.value = String(topic || ''); return search(); };
  window.defterDiscover = {
    search: run,
    open: (topic = '') => { if (!dlg.open) dlg.showModal(); const o = document.getElementById('srcOmni'); if (topic) { if (o) o.value = topic; run(topic); } else o?.focus(); },
  };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
