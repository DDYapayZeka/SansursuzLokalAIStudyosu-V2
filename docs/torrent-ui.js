/* Dönüştür stüdyosu › Torrent ve sohbetteki torrent işleri.
   - Oluştur: kendi dosyalarından (ya da klasöründen) .torrent + magnet. Dosyalar bu cihazdan çıkmaz.
   - Oku: .torrent dosyasının ya da magnet bağlantısının içindeki bilgiler.
   Class torrent indirmez, paylaşmaz (seed etmez): paylaşım, .torrent bir torrent istemcisinde açılınca başlar. */
import { createTorrent, parseTorrent, parseMagnet, makeMagnet, findMagnet, filesToEntries, splitLines, validateOptions, shareSteps, fmtSize, MAX_TORRENT_BYTES } from './torrent.js';
import { torrentSource } from './srcadd.js';

const VER = { v1: 'BitTorrent v1', v2: 'BitTorrent v2', hybrid: 'Karma (v1 + v2)' };
const dateTr = (d) => (d ? d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const isTorrentFile = (f) => /\.torrent$/i.test(f?.name || '') || f?.type === 'application/x-bittorrent';
export { isTorrentFile };

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
}

/** Stüdyo sekmesi. H: convert.js'in ortak arayüz yardımcıları. */
export function mountTorrent(root, H) {
  const { el, btn, sec, field, input, check, chips, picker, results, status, bar } = H;
  let uid = 0; const id = (p) => `tg-${p}-${++uid}`;

  /* bir alanın altına hata satırı; aria-invalid + aria-describedby */
  function errLine(ctrl) {
    const e = el('p', { className: 'seErr', id: id('err'), hidden: true, role: 'alert' });
    const set = (msg) => { e.textContent = msg || ''; e.hidden = !msg; if (msg) { ctrl.setAttribute('aria-invalid', 'true'); ctrl.setAttribute('aria-describedby', e.id); } else { ctrl.removeAttribute('aria-invalid'); ctrl.removeAttribute('aria-describedby'); } };
    return { el: e, set };
  }
  function dl(rows) {
    return el('dl', { className: 'tgDl' }, ...rows.filter(([, v]) => v != null && v !== '' && v !== false).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', {}, v instanceof Node ? v : String(v))]));
  }
  function copyRow(label, value, st) {
    const box = el('input', { className: 'stIn tgMono', value, readOnly: true, 'aria-label': label, onfocus: (e) => e.target.select() });
    const b = btn('Kopyala', async () => { const ok = await copyText(value); st.set(ok ? `${label} kopyalandı.` : 'Kopyalanamadı; kutudaki metni seçip elle kopyala.', ok ? 'ok' : 'err'); });
    b.setAttribute('aria-label', `${label} kopyala`);
    return el('div', { className: 'hbRow tgCopy' }, box, b);
  }
  function fileList(files) {
    const max = 200; const ul = el('ul', { className: 'tgFiles' });
    for (const f of files.slice(0, max)) ul.append(el('li', {}, el('span', { textContent: f.path.join('/') }), el('small', { textContent: fmtSize(f.length) })));
    if (files.length > max) ul.append(el('li', { className: 'muted' }, el('span', { textContent: `… ve ${files.length - max} dosya daha` })));
    return ul;
  }

  /* ---------- Oluştur ---------- */
  function makeUi() {
    const sum = el('p', { className: 'hint tgSum', role: 'status' });
    const nameIn = input({ id: id('name'), maxLength: 200, placeholder: 'ör. Ders notları', autocomplete: 'off' });
    const nameHelp = el('small', { className: 'seHelp' });
    const pick = picker('', true, 'Paylaşma hakkın olan dosyalar · dosyalar bu cihazdan çıkmaz', () => sync());
    const dirIn = el('input', { type: 'file', multiple: true, hidden: true }); dirIn.setAttribute('webkitdirectory', ''); dirIn.setAttribute('directory', '');
    dirIn.onchange = () => { pick.add([...dirIn.files]); dirIn.value = ''; };
    const dirB = btn('Klasör seç', () => dirIn.click()); dirB.setAttribute('aria-label', 'Paylaşılacak klasörü seç');
    nameIn.addEventListener('input', () => { delete nameIn.dataset.auto; nameErr.set(''); });
    function sync() {
      const fs = pick.files; const { single, folder } = filesToEntries(fs);
      const total = fs.reduce((n, f) => n + (f.size || 0), 0);
      sum.textContent = fs.length ? `${fs.length} dosya · toplam ${fmtSize(total)}${folder ? ` · klasör: ${folder}` : ''}` : '';
      if (single) { nameIn.value = fs[0].name; nameIn.disabled = true; nameHelp.textContent = 'Tek dosyada torrentin adı dosyanın kendi adıdır.'; }
      else {
        nameIn.disabled = false;
        if (folder && (!nameIn.value || nameIn.dataset.auto)) { nameIn.value = folder; nameIn.dataset.auto = '1'; }
        else if (!folder && nameIn.dataset.auto) { nameIn.value = ''; delete nameIn.dataset.auto; }
        nameHelp.textContent = folder ? 'Klasörün adı; indirenlerde bu adla bir klasör oluşur.' : 'Birden çok dosya: indirenlerde bu adla bir klasör oluşur.';
      }
      nameErr.set('');
    }
    const trIn = el('textarea', { className: 'stIn', id: id('tr'), rows: 3, placeholder: 'udp://izleyici.ornek.org:1337/announce', spellcheck: false });
    const wsIn = el('textarea', { className: 'stIn', id: id('ws'), rows: 2, placeholder: 'https://ornek.org/dosyalar/', spellcheck: false });
    const cmIn = input({ id: id('cm'), maxLength: 2000, placeholder: 'İsteğe bağlı' });
    const priv = check('Özel torrent (yalnız izleyici üzerinden; DHT ve eş değişimi kapalı)', false);
    const nameErr = errLine(nameIn), trErr = errLine(trIn), wsErr = errLine(wsIn), cmErr = errLine(cmIn);
    const ERR = { name: nameErr, trackers: trErr, webSeeds: wsErr, comment: cmErr };
    const CTRL = { name: nameIn, trackers: trIn, webSeeds: wsIn, comment: cmIn };
    trIn.addEventListener('input', () => trErr.set('')); wsIn.addEventListener('input', () => wsErr.set(''));
    const showErrs = (errs) => { for (const k of Object.keys(ERR)) ERR[k].set(''); for (const e of errs) ERR[e.field]?.set(e.message); const first = errs.find((e) => CTRL[e.field]); CTRL[first?.field]?.focus(); };

    const opts = sec('Ayarlar',
      el('div', { className: 'hbF' }, el('label', { htmlFor: nameIn.id, textContent: 'Torrent adı' }), nameIn, nameHelp, nameErr.el),
      el('div', { className: 'hbF' }, el('label', { htmlFor: trIn.id, textContent: 'İzleyiciler (isteğe bağlı)' }), trIn, el('small', { className: 'seHelp', textContent: 'Her satıra bir adres: udp://, http(s):// ya da wss://. Boş bırakırsan istemciler birbirini DHT ile bulur.' }), trErr.el),
      el('div', { className: 'hbF' }, el('label', { htmlFor: wsIn.id, textContent: 'Web kaynağı (isteğe bağlı)' }), wsIn, el('small', { className: 'seHelp', textContent: 'Dosyalar bir web adresinde de duruyorsa yaz: kimse paylaşmasa bile oradan indirilir. Tek dosyada dosyanın adresi, klasörde klasörün adresi.' }), wsErr.el),
      el('div', { className: 'hbF' }, el('label', { htmlFor: cmIn.id, textContent: 'Açıklama' }), cmIn, cmErr.el),
      priv);
    const st = status(), pb = bar(), out = results(), card = el('div', { className: 'tgRes', hidden: true });
    let ac = null;
    const stopB = btn('Durdur', () => ac?.abort(), 'danger'); stopB.hidden = true;
    const goB = btn('Torrent oluştur', run, 'primary');
    async function run() {
      showErrs([]);
      if (!pick.files.length) { st.set('Önce paylaşmak istediğin dosyaları ya da klasörü seç.', 'err'); return; }
      const { entries, single, folder } = filesToEntries(pick.files);
      const o = { name: nameIn.value.trim(), trackers: splitLines(trIn.value), webSeeds: splitLines(wsIn.value), comment: cmIn.value.trim(), private: priv.checked };
      const errs = validateOptions(o, { single });
      if (errs.length) { showErrs(errs); st.set('Formda düzeltilmesi gereken alanlar var.', 'err'); return; }
      const total = pick.files.reduce((n, f) => n + f.size, 0);
      ac = new AbortController(); goB.disabled = true; stopB.hidden = false; stopB.disabled = false; out.reset(); card.hidden = true; card.replaceChildren(); pb.set(0);
      root.setAttribute('aria-busy', 'true');
      st.set(`Parmak izleri hesaplanıyor… (${fmtSize(total)})`);
      let last = 0;
      try {
        const r = await createTorrent(entries, { ...o, signal: ac.signal, onProgress: (d, t) => { const now = Date.now(); if (now - last > 150 || d === t) { last = now; const pc = t ? Math.floor((d / t) * 100) : 100; pb.set(pc); st.set(`Parmak izleri hesaplanıyor… %${pc} · ${fmtSize(d)} / ${fmtSize(t)}`); } } });
        const blob = new Blob([r.torrent], { type: 'application/x-bittorrent' });
        const fname = `${r.name}.torrent`;
        out.add(fname, blob, { note: `${r.files.length} dosya · ${fmtSize(r.length)}` });
        renderMade(r, folder);
        st.set('Torrent hazır. Paylaşmak için aşağıdaki adımları izle.', 'ok');
        try { window.defterApp?.chatFiles?.('Torrent', [{ name: fname, blob }], 'Torrent'); } catch {}
      } catch (e) {
        if (e.code === 'ABORT') st.set('Durduruldu; torrent oluşturulmadı.');
        else { if (e.errors) showErrs(e.errors); st.set(e.message || String(e), 'err'); }
      } finally { goB.disabled = false; stopB.hidden = true; pb.set(null); ac = null; root.removeAttribute('aria-busy'); }
    }
    function renderMade(r, folder) {
      const st2 = status();
      card.replaceChildren(
        el('h4', { textContent: 'Torrent hazır' }),
        dl([['Ad', r.name], ['Boyut', `${fmtSize(r.length)} · ${r.files.length} dosya`], ['Parça', `${r.pieceCount} × ${fmtSize(r.pieceLength)}`], ['Bilgi kimliği', el('code', { className: 'tgMono', textContent: r.infoHash })], ['İzleyici', r.trackers.length ? `${r.trackers.length} adres` : 'yok (DHT ile bulunur)'], ['Web kaynağı', r.webSeeds.join(', ')], ['Özel', r.private ? 'evet' : '']]),
        el('div', { className: 'hbF' }, el('span', { textContent: 'Magnet bağlantısı' }), copyRow('Magnet bağlantısı', r.magnet, st2)),
        el('div', { className: 'tgSteps' }, el('b', { textContent: 'Paylaşmak için' }), el('ol', {}, ...shareSteps({ multi: r.multi, folder }).map((s) => el('li', { textContent: s })))),
        el('p', { className: 'hint', textContent: 'Yalnız paylaşma hakkın olan dosyaları paylaş. Torrentte paylaşan herkesin IP adresi diğer eşlere görünür.' }),
        st2);
      card.hidden = false;
    }
    return el('div', { className: 'cvTool tgMake' },
      pick.el, el('div', { className: 'stBtns' }, dirB, dirIn), sum, opts,
      el('div', { className: 'stBtns' }, goB, stopB), pb, st, out.el, card);
  }

  /* ---------- Oku ---------- */
  function readUi() {
    const card = el('div', { className: 'tgRes', hidden: true, 'aria-live': 'polite' }); const st = status();
    const pick = picker('.torrent,application/x-bittorrent', false, '.torrent dosyası (en fazla 16 MB)', (fs) => { if (fs[0]) readFile(fs[0]); });
    const magIn = el('textarea', { className: 'stIn tgMono', id: id('mag'), rows: 2, placeholder: 'magnet:?xt=urn:btih:…', spellcheck: false });
    const magErr = errLine(magIn); magIn.addEventListener('input', () => magErr.set(''));
    const readB = btn('Magnet’i oku', () => readMagnet());
    magIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); readMagnet(); } });
    async function readFile(f) {
      card.hidden = true; card.replaceChildren();
      if (!isTorrentFile(f) && f.size > MAX_TORRENT_BYTES) { st.set(`${f.name}: torrent dosyası değil ya da çok büyük.`, 'err'); return; }
      st.set(`${f.name} okunuyor…`);
      try { const p = await parseTorrent(new Uint8Array(await f.arrayBuffer())); render(p, 'file'); st.set(`${f.name} okundu.`, 'ok'); }
      catch (e) { st.set(`${f.name}: ${e.message || e}`, 'err'); }
    }
    function readMagnet() {
      const raw = magIn.value.trim(); card.hidden = true; card.replaceChildren();
      if (!raw) { magErr.set('Magnet bağlantısını yapıştır.'); magIn.focus(); return; }
      const link = findMagnet(raw) || raw;
      try { const m = parseMagnet(link); render({ ...m, magnet: makeMagnet(m), files: null }, 'magnet'); st.set('Magnet bağlantısı okundu.', 'ok'); }
      catch (e) { magErr.set(e.message); magIn.focus(); st.set(''); }
    }
    function render(p, kind) {
      const st2 = status();
      const rows = [['Ad', p.name || '(adı yok)'], ['Boyut', p.length ? `${fmtSize(p.length)}${p.fileCount ? ` · ${p.fileCount} dosya` : ''}` : ''],
        ['Parça', p.pieceCount ? `${p.pieceCount} × ${fmtSize(p.pieceLength)}` : ''], ['Sürüm', VER[p.version] || ''],
        ['Bilgi kimliği', p.infoHash ? el('code', { className: 'tgMono', textContent: p.infoHash }) : ''], ['v2 kimliği', p.infoHashV2 ? el('code', { className: 'tgMono', textContent: p.infoHashV2 }) : ''],
        ['Özel', p.private ? 'evet (yalnız izleyici üzerinden)' : ''], ['İzleyiciler', p.trackers.length ? el('ul', { className: 'tgList' }, ...p.trackers.slice(0, 30).map((t) => el('li', { textContent: t }))) : 'yok (DHT)'],
        ['Web kaynakları', p.webSeeds.length ? el('ul', { className: 'tgList' }, ...p.webSeeds.map((t) => el('li', { textContent: t }))) : ''],
        ['Açıklama', p.comment], ['Oluşturan', p.createdBy], ['Tarih', dateTr(p.creationDate)]];
      card.replaceChildren(el('h4', { textContent: kind === 'magnet' ? 'Magnet bağlantısı' : 'Torrent dosyası' }), dl(rows),
        p.files?.length ? el('details', { className: 'tgDet', open: p.files.length <= 20 }, el('summary', { textContent: `Dosyalar (${p.files.length})` }), fileList(p.files)) : null,
        kind === 'magnet' ? el('p', { className: 'hint', textContent: 'Magnet yalnız torrentin kimliğini taşır; dosya listesi ve boyut, bir torrent istemcisi eşlere bağlanınca görünür.' }) : null,
        el('div', { className: 'hbF' }, el('span', { textContent: 'Magnet bağlantısı' }), copyRow('Magnet bağlantısı', p.magnet, st2)),
        el('p', { className: 'hint', textContent: 'Class torrent indirmez. İndirmek ya da paylaşmak için bu dosyayı / bağlantıyı bilgisayarındaki torrent istemcisinde aç; yalnız yasal içerik indir.' }), st2);
      card.hidden = false;
    }
    return el('div', { className: 'cvTool tgRead' }, pick.el,
      el('div', { className: 'hbF' }, el('label', { htmlFor: magIn.id, textContent: 'ya da magnet bağlantısı' }), el('div', { className: 'hbRow' }, magIn, readB), magErr.el),
      st, card);
  }

  const makeBox = makeUi(), readBox = readUi();
  const body = el('div', { className: 'tgBody' });
  const show = (v) => body.replaceChildren(v === 'read' ? readBox : makeBox);
  const mode = chips([['make', 'Oluştur'], ['read', 'Torrent / magnet oku']], 'make', show);
  mode.setAttribute('aria-label', 'Torrent işi');
  root.replaceChildren(el('p', { className: 'muted cvIntro', textContent: 'Kendi dosyalarından torrent dosyası ve magnet bağlantısı oluştur ya da bir torrentin içinde ne olduğunu gör. Dosyalar bu cihazdan çıkmaz; Class torrent indirmez ve paylaşmaz.' }), mode, body);
  show('make');
}

/* ---------- Sohbet: "torrent yap" (ekli dosyalar), .torrent ekle + "aç", magnet yapıştır ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const md = (s) => String(s).replace(/[\\`*_[\]<>|]/g, (c) => `\\${c}`);
function infoText(p, title) {
  const L = [`**${title}** · ${md(p.name || '(adı yok)')}`];
  if (p.length) L.push(`- Boyut: ${fmtSize(p.length)}${p.fileCount ? ` · ${p.fileCount} dosya` : ''}`);
  if (p.infoHash) L.push(`- Bilgi kimliği: \`${p.infoHash}\``);
  if (p.infoHashV2) L.push(`- v2 kimliği: \`${p.infoHashV2}\``);
  if (p.version && p.version !== 'v1') L.push(`- Sürüm: ${VER[p.version]}`);
  if (p.private) L.push('- Özel torrent (yalnız izleyici üzerinden)');
  L.push(`- İzleyici: ${p.trackers?.length ? p.trackers.slice(0, 5).map((t) => `\`${t}\``).join(', ') + (p.trackers.length > 5 ? ` ve ${p.trackers.length - 5} tane daha` : '') : 'yok (DHT)'}`);
  if (p.webSeeds?.length) L.push(`- Web kaynağı: ${p.webSeeds.map((t) => `\`${t}\``).join(', ')}`);
  if (p.comment) L.push(`- Açıklama: ${md(p.comment)}`);
  if (p.createdBy || p.creationDate) L.push(`- Oluşturan: ${md([p.createdBy, dateTr(p.creationDate)].filter(Boolean).join(' · '))}`);
  if (p.files?.length) { L.push('', `**Dosyalar (${p.files.length})**`); for (const f of p.files.slice(0, 15)) L.push(`- ${md(f.path.join('/'))} · ${fmtSize(f.length)}`); if (p.files.length > 15) L.push(`- … ve ${p.files.length - 15} dosya daha`); }
  return L.join('\n');
}
/** kind: 'make' | 'info' | 'magnet'. Dönen nesne sohbet görevinin sonucudur. */
export async function chatTorrent(kind, text, files, set, signal) {
  if (kind === 'magnet') {
    const uri = findMagnet(text) || text; const m = parseMagnet(uri);
    const { title, text: body } = torrentSource(m, { from: 'magnet', magnet: uri });
    return { text: `${infoText(m, 'Magnet bağlantısı')}\n\nMagnet yalnız kimliği taşır; dosya listesi bir torrent istemcisi eşlere bağlanınca görünür. Class torrent indirmez.`, offer: { title, text: body, kind: 'Torrent', origin: 'magnet' } };
  }
  if (kind === 'info') {
    const out = []; let offer = null;
    for (const f of files.filter(isTorrentFile).slice(0, 5)) {
      set(`${f.name} okunuyor…`);
      if (f.size > MAX_TORRENT_BYTES) throw new Error(`${f.name}: torrent dosyası çok büyük.`);
      const info = await parseTorrent(new Uint8Array(await f.arrayBuffer()));
      out.push(infoText(info, 'Torrent dosyası'));
      if (!offer) offer = { ...torrentSource(info, { from: 'file' }), kind: 'Torrent', origin: 'torrent' };
    }
    if (!out.length) throw new Error('Okunacak .torrent dosyası yok.');
    /* birden çok dosyada "Kaynaklara ekle" yalnız ilkini ekler; hepsi için "kaynaklara ekle" yazıp gönder */
    return { text: `${out.join('\n\n---\n\n')}\n\nClass torrent indirmez; dosyayı bilgisayarındaki torrent istemcisinde açabilirsin.${out.length > 1 ? ' Hepsini kaynak yapmak için dosyaları ekleyip “kaynaklara ekle” yaz.' : ''}`, offer: out.length === 1 ? offer : null };
  }
  if (!files?.length) throw new Error('Torrent yapılacak dosya yok: önce dosyaları ekle (📎), sonra “torrent yap” yaz.');
  const { entries, single, folder } = filesToEntries(files);
  const name = single ? undefined : folder || `Paylaşım ${today()}`;
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  set(`${files.length} dosyanın parmak izleri hesaplanıyor… (${fmtSize(total)})`);
  let last = 0;
  const r = await createTorrent(entries, { name, signal, onProgress: (d, t) => { const now = Date.now(); if (now - last > 400) { last = now; set(`Parmak izleri hesaplanıyor… %${t ? Math.floor((d / t) * 100) : 100}`); } } });
  const blob = new Blob([r.torrent], { type: 'application/x-bittorrent' });
  const steps = shareSteps({ multi: r.multi, folder }).map((s, i) => `${i + 1}. ${s}`).join('\n');
  return {
    kind: 'files', files: [{ name: `${r.name}.torrent`, blob, size: blob.size }],
    text: [`**Torrent hazır** · ${md(r.name)} (${fmtSize(r.length)}, ${r.files.length} dosya)`, `- Bilgi kimliği: \`${r.infoHash}\``, `- Magnet: \`${r.magnet}\``, '', '**Paylaşmak için**', steps, '', 'İzleyici, web kaynağı ya da özel torrent için “dönüştür stüdyosunu aç” › Torrent. Yalnız paylaşma hakkın olan dosyaları paylaş.'].join('\n'),
  };
}
