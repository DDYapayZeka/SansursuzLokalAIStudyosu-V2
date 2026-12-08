/* Class Chat M3U Kanal Doğrulayıcı & Temizleyici (yusiqo/m3u-kontrol MIT esinli)
   Doğrudan sohbetten yazıyla, .m3u/.m3u8 dosya ekiyle, ham #EXTM3U yapıştırarak veya
   liste URL'siyle çalışır; çalışan kanalları paralel test edip temiz #EXTM3U çıktısı üretir. */

const el = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const [n, v] of Object.entries(p || {})) {
    if (v == null || v === false) continue;
    if (n === 'html') e.innerHTML = v;
    else if (n.includes('-') || n === 'hidden') {
      if (typeof v === 'boolean') e.toggleAttribute(n, v);
      else e.setAttribute(n, v);
    } else e[n] = v;
  }
  e.append(...k.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
};

const activeControllers = new Map();
const cardRefreshers = new Map();

function attrOf(line, name) {
  const m = String(line || '').match(new RegExp(`${name}="([^"]*)"`, 'i'));
  return m ? m[1].trim() : '';
}

/** Tam #EXTM3U / #EXTINF ayrıştırıcı + tekrar URL temizleyici */
export function parseM3U(rawText) {
  const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
  const channels = [];
  const seen = new Set();
  let duplicates = 0;
  let extinf = '';
  let extras = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.toUpperCase().startsWith('#EXTM3U')) continue;
    if (line.toUpperCase().startsWith('#EXTINF')) {
      extinf = line;
      extras = [];
      continue;
    }
    if (line.startsWith('#')) {
      if (extinf) extras.push(line);
      continue;
    }
    if (/^https?:\/\//i.test(line)) {
      if (seen.has(line)) {
        duplicates++;
        extinf = '';
        extras = [];
        continue;
      }
      seen.add(line);
      const comma = extinf.indexOf(',');
      const title = (comma >= 0 ? extinf.slice(comma + 1).trim() : '') || attrOf(extinf, 'tvg-name') || line.split('/').pop()?.split('?')[0] || `Kanal ${channels.length + 1}`;
      const group = attrOf(extinf, 'group-title') || 'Genel';
      const logo = attrOf(extinf, 'tvg-logo');
      const tvgId = attrOf(extinf, 'tvg-id');
      channels.push({
        id: `ch_${channels.length + 1}`,
        idx: channels.length + 1,
        name: title,
        url: line,
        group,
        logo,
        tvgId,
        extinf: extinf || `#EXTINF:-1,${title}`,
        extras: extras.slice(),
        status: 'pending', /* pending | ok | cors | bad */
        httpStatus: 0,
        latencyMs: 0,
        contentType: '',
        error: '',
      });
      extinf = '';
      extras = [];
    }
  }
  return { channels, duplicates };
}

/** Yalnız çalışan (veya seçili) kanallarla geçerli #EXTM3U çıktısı üretir */
export function buildM3U(channels, { includeCors = false } = {}) {
  const out = ['#EXTM3U'];
  for (const c of channels || []) {
    if (c.status === 'ok' || (includeCors && c.status === 'cors')) {
      out.push(c.extinf || `#EXTINF:-1,${c.name}`);
      for (const ex of c.extras || []) out.push(ex);
      out.push(c.url);
    }
  }
  return out.join('\n') + '\n';
}

export function buildReportMd(st) {
  const chs = st.channels || [];
  const ok = chs.filter((c) => c.status === 'ok');
  const cors = chs.filter((c) => c.status === 'cors');
  const bad = chs.filter((c) => c.status === 'bad');
  const avg = ok.length ? Math.round(ok.reduce((a, b) => a + (b.latencyMs || 0), 0) / ok.length) : 0;
  const topOk = ok.slice(0, 40).map((c) => `- **${c.name}** (${c.group}) — \`${c.httpStatus || 200}\` · ${c.latencyMs} ms · ${c.url}`).join('\n');
  return [
    `# M3U Kanal Kontrol Raporu · ${st.title || 'Liste'}`,
    `- **Toplam benzersiz kanal:** ${chs.length}${st.duplicates ? ` (${st.duplicates} tekrar temizlendi)` : ''}`,
    `- **Çalışan:** ${ok.length}${cors.length ? ` · **CORS kısıtlı erişilen:** ${cors.length}` : ''} · **Çalışmayan:** ${bad.length}`,
    avg ? `- **Ortalama gecikme:** ${avg} ms` : '',
    '',
    ok.length ? `## Çalışan Kanallar (ilk ${Math.min(40, ok.length)})\n${topOk}` : '_Henüz çalışan kanal doğrulanmadı._',
  ].filter(Boolean).join('\n');
}

function downloadM3U(text, filename = 'calisan-kanallar.m3u') {
  const blob = new Blob([text], { type: 'audio/x-mpegurl;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function fetchPlaylistText(url) {
  try {
    const r = await fetch('/api/m3u/fetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (r.ok) {
      const data = await r.json();
      if (data?.ok && typeof data.text === 'string') return { text: data.text, via: 'server' };
    } else if (![404, 405, 502, 503].includes(r.status)) {  /* ağ geçidi yoksa tarayıcı yedeğine düş */
      const data = await r.json().catch(() => ({}));
      throw new Error(data?.message || `HTTP ${r.status}`);
    }
  } catch (e) {
    if (e && !/Failed to fetch|NetworkError|404/i.test(String(e.message || e))) throw e;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Liste indirilemedi (HTTP ${r.status}).`);
  return { text: await r.text(), via: 'browser' };
}

async function checkBrowserOne(ch, timeoutMs, signal) {
  const t0 = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const r = await fetch(ch.url, { method: 'HEAD', mode: 'cors', signal: ctrl.signal });
    const latency = Math.round(performance.now() - t0);
    if (r.ok) return { status: 'ok', httpStatus: r.status, latencyMs: latency, contentType: (r.headers.get('content-type') || '').split(';')[0], error: '' };
    if (r.status === 405 || r.status === 403) {
      const g = await fetch(ch.url, { method: 'GET', mode: 'cors', headers: { Range: 'bytes=0-511' }, signal: ctrl.signal });
      return { status: g.ok ? 'ok' : 'bad', httpStatus: g.status, latencyMs: Math.round(performance.now() - t0), contentType: (g.headers.get('content-type') || '').split(';')[0], error: g.ok ? '' : `HTTP ${g.status}` };
    }
    return { status: 'bad', httpStatus: r.status, latencyMs: latency, contentType: '', error: `HTTP ${r.status}` };
  } catch (err) {
    if (signal?.aborted) return { status: 'pending', httpStatus: 0, latencyMs: 0, contentType: '', error: 'Durduruldu' };
    /* CORS engeli nedeniyle okunamadıysa no-cors ile erişilebilirlik yoklaması */
    try {
      const r2 = await fetch(ch.url, { method: 'GET', mode: 'no-cors', signal: ctrl.signal });
      if (r2.type === 'opaque') {
        return { status: 'cors', httpStatus: 0, latencyMs: Math.round(performance.now() - t0), contentType: 'opaque', error: 'CORS kısıtlı (sunucu moduyla kesin test)' };
      }
    } catch {}
    return { status: 'bad', httpStatus: 0, latencyMs: Math.round(performance.now() - t0), contentType: '', error: err?.name === 'AbortError' ? 'Zaman aşımı' : 'Erişilemedi' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function runCheck(msg, { persistChat, toast } = {}) {
  const st = msg.m3u;
  if (!st || !st.channels?.length) return;
  if (activeControllers.has(msg.id)) activeControllers.get(msg.id).abort();
  const ctrl = new AbortController();
  activeControllers.set(msg.id, ctrl);

  st.running = true;
  st.checked = 0;
  st.channels.forEach((c) => { c.status = 'pending'; c.httpStatus = 0; c.latencyMs = 0; c.error = ''; });
  const refresh = () => cardRefreshers.get(msg.id)?.();
  refresh();

  let serverAvailable = true;
  const batchSize = 25;
  try {
    for (let i = 0; i < st.channels.length; i += batchSize) {
      if (ctrl.signal.aborted) break;
      const slice = st.channels.slice(i, i + batchSize);
      if (serverAvailable) {
        try {
          const res = await fetch('/api/m3u/check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({ urls: slice.map((c) => c.url), timeout: st.timeout || 5, workers: 10 }),
          });
          if ([404, 405, 502, 503].includes(res.status)) {
            serverAvailable = false;
          } else if (res.ok) {
            const data = await res.json();
            if (data?.ok && Array.isArray(data.results)) {
              st.engine = 'server';
              data.results.forEach((r, idx) => {
                const ch = slice[idx];
                if (!ch) return;
                ch.status = r.ok ? 'ok' : 'bad';
                ch.httpStatus = r.status || 0;
                ch.latencyMs = r.latencyMs || 0;
                ch.contentType = r.contentType || '';
                ch.error = r.error || '';
              });
              st.checked = Math.min(st.channels.length, i + slice.length);
              refresh();
              continue;
            }
          }
        } catch (err) {
          if (ctrl.signal.aborted) break;
          serverAvailable = false;
        }
      }

      /* Statik tarayıcı modu (GitHub Pages veya sunucu kapalıyken) */
      st.engine = 'browser';
      const concurrency = 6;
      for (let j = 0; j < slice.length; j += concurrency) {
        if (ctrl.signal.aborted) break;
        const sub = slice.slice(j, j + concurrency);
        await Promise.all(sub.map(async (ch) => {
          const r = await checkBrowserOne(ch, (st.timeout || 5) * 1000, ctrl.signal);
          Object.assign(ch, r);
          st.checked++;
        }));
        refresh();
      }
    }
  } finally {
    activeControllers.delete(msg.id);
    st.running = false;
    const okCount = st.channels.filter((c) => c.status === 'ok').length;
    const corsCount = st.channels.filter((c) => c.status === 'cors').length;
    const badCount = st.channels.filter((c) => c.status === 'bad').length;
    msg.text = `M3U Kontrol (${st.title || 'Liste'}): ${okCount} çalışan${corsCount ? `, ${corsCount} CORS kısıtlı` : ''}, ${badCount} bozuk / ${st.channels.length} kanal.`;
    refresh();
    persistChat?.();
    toast?.(ctrl.signal.aborted ? 'M3U taraması durduruldu.' : `M3U kontrol tamamlandı: ${okCount} çalışan kanal.`);
  }
}

function stopCheck(msgId) {
  const c = activeControllers.get(msgId);
  if (c) c.abort();
}

function lastM3UMsg(chat) {
  for (let i = (chat?.length || 0) - 1; i >= 0; i--) {
    if (chat[i]?.kind === 'm3u' && chat[i]?.m3u) return chat[i];
  }
  return null;
}

const SAMPLE_M3U = `#EXTM3U
#EXTINF:-1 tvg-name="Ornek HLS Test" group-title="Demo",Ornek HLS Yayini
https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8
#EXTINF:-1 tvg-name="Bozuk Kanal" group-title="Demo",Bozuk Kanal (Test)
https://example.invalid/dead-stream.m3u8`;

const M3U_CMD_RX = /\b(?:m3u8?|iptv|yay[ıi]n\s*listesi|kanal\s*listesi)\b/i;
const M3U_URL_RX = /(https?:\/\/[^\s<>"]+?\.(?:m3u8?|txt)(?:\?[^\s<>"]*)?)/i;

/** Sohbet girişinden doğal Türkçe komut, .m3u eki, URL veya ham #EXTM3U yakalar */
export function handleChatSubmit(ctx) {
  const { text = '', pending = [], clearQ, consumePending, chat, renderChat, persistChat, enabledSources, saveNote, addSource, toast, uid } = ctx;
  const t = String(text || '').trim();
  const m3uFiles = (pending || []).filter((f) => /\.(m3u8?)$/i.test(f.name || ''));
  const hasRawM3U = /#EXTM3U|#EXTINF\s*:/i.test(t);
  const urlMatch = t.match(M3U_URL_RX);
  const prev = lastM3UMsg(chat);

  /* 1. Mevcut M3U kartı için doğal dil devam komutları */
  if (prev && !m3uFiles.length && !hasRawM3U && !urlMatch) {
    const low = t.toLocaleLowerCase('tr');
    if (/\b(?:durdur|iptal)\b/.test(low) && /\b(?:m3u|tarama|kontrol)\b/.test(low) && prev.m3u.running) {
      clearQ();
      stopCheck(prev.id);
      return true;
    }
    if (/\b(?:indir|kaydet|d[ıi][sş]a\s*aktar)\b/.test(low) && /\b(?:m3u|[çc]al[ıi][sş]an|kanal|liste)\b/.test(low)) {
      clearQ();
      const out = buildM3U(prev.m3u.channels, { includeCors: true });
      const okN = prev.m3u.channels.filter((c) => c.status === 'ok' || c.status === 'cors').length;
      if (!okN) { toast?.('İndirilecek çalışan kanal yok; önce taramayı çalıştırın.'); return true; }
      downloadM3U(out, 'calisan-kanallar.m3u');
      chat.push({ id: uid(), role: 'user', at: Date.now(), text: t });
      chat.push({ id: uid(), role: 'assistant', via: 'M3U Kontrol', at: Date.now(), text: `**${okN} çalışan kanal** \`calisan-kanallar.m3u\` olarak indirildi.` });
      renderChat(); persistChat();
      return true;
    }
    if (/\bkaynak(?:lara)?\s*ekle\b/.test(low) && /\b(?:m3u|[çc]al[ıi][sş]an|kanal|liste)\b/.test(low)) {
      clearQ();
      const out = buildM3U(prev.m3u.channels, { includeCors: true });
      const okN = prev.m3u.channels.filter((c) => c.status === 'ok' || c.status === 'cors').length;
      if (!okN) { toast?.('Kaynaklara eklenecek çalışan kanal yok.'); return true; }
      addSource?.(`Çalışan Kanallar (${okN}).m3u`, out, 'Metin');
      chat.push({ id: uid(), role: 'user', at: Date.now(), text: t });
      chat.push({ id: uid(), role: 'assistant', via: 'M3U Kontrol', at: Date.now(), text: `Temizlenmiş **${okN} kanallı M3U** defterin Kaynaklar listesine eklendi.` });
      renderChat(); persistChat();
      return true;
    }
    if (/\bnot(?:a)?\s*(?:al|kaydet)\b/.test(low) && /\b(?:m3u|[çc]al[ıi][sş]an|kanal|rapor)\b/.test(low)) {
      clearQ();
      saveNote?.(`M3U Raporu · ${prev.m3u.title || 'Liste'}`, buildReportMd(prev.m3u), '📺');
      chat.push({ id: uid(), role: 'user', at: Date.now(), text: t });
      chat.push({ id: uid(), role: 'assistant', via: 'M3U Kontrol', at: Date.now(), text: 'M3U kontrol raporu Notlar bölümüne kaydedildi.' });
      renderChat(); persistChat();
      return true;
    }
    const filtM = low.match(/\bm3u\b.*\b(bozuk|çalışmayan|[çc]al[ıi][sş]an|t[üu]m[üu])\b/);
    if (filtM) {
      clearQ();
      prev.m3u.filterStatus = /bozuk|çalışmayan/.test(filtM[1]) ? 'bad' : /çalışan|calisan/.test(filtM[1]) ? 'ok' : 'all';
      cardRefreshers.get(prev.id)?.();
      toast?.(`M3U filtresi güncellendi: ${prev.m3u.filterStatus}`);
      return true;
    }
  }

  /* 2. Yeni M3U kontrol isteği mi? */
  const wantsCheck = m3uFiles.length > 0 || hasRawM3U || (urlMatch && (/\.m3u8?(?:\?|$)/i.test(urlMatch[1]) || M3U_CMD_RX.test(t))) || (M3U_CMD_RX.test(t) && /\b(kontrol|test|do[gğ]rula|tara|temizle|ay[ıi]kla|a[çc]|analiz|bak)\b/i.test(t)) || /^m3u8?$/i.test(t);
  if (!wantsCheck) return false;

  clearQ();
  const userMsg = { id: uid(), role: 'user', at: Date.now(), text: t || (m3uFiles.map((f) => f.name).join(', ') + ' — M3U kontrol') };
  const cardMsg = {
    id: uid(),
    role: 'assistant',
    kind: 'm3u',
    via: 'M3U Kontrol',
    at: Date.now(),
    text: 'M3U Kanal Doğrulayıcı hazır.',
    m3u: {
      title: 'M3U Listesi',
      channels: [],
      duplicates: 0,
      checked: 0,
      running: false,
      engine: 'auto',
      timeout: 5,
      filterStatus: 'all',
      filterGroup: '',
      query: '',
      sortBy: 'idx',
      limit: 100,
    },
  };
  chat.push(userMsg, cardMsg);

  const launchRaw = (raw, title) => {
    const parsed = parseM3U(raw);
    cardMsg.m3u.title = title || 'M3U Listesi';
    cardMsg.m3u.channels = parsed.channels;
    cardMsg.m3u.duplicates = parsed.duplicates;
    if (!parsed.channels.length) {
      cardMsg.text = 'Geçerli http/https kanal bağlantısı bulunamadı.';
      renderChat(); persistChat();
      return;
    }
    renderChat(); persistChat();
    runCheck(cardMsg, { persistChat, toast });
  };

  if (m3uFiles.length) {
    const taken = consumePending ? consumePending() : m3uFiles;
    const f = taken.find((x) => /\.(m3u8?)$/i.test(x.name || ''))?.file || m3uFiles[0].file;
    renderChat();
    f.text().then((raw) => launchRaw(raw, f.name)).catch(() => { toast?.('M3U dosyası okunamadı.'); });
    return true;
  }

  if (hasRawM3U) {
    launchRaw(t, 'Yapıştırılan M3U');
    return true;
  }

  if (urlMatch) {
    const url = urlMatch[1];
    cardMsg.m3u.title = url.split('/').pop()?.split('?')[0] || 'Uzak M3U';
    cardMsg.m3u.loadingUrl = url;
    renderChat();
    fetchPlaylistText(url)
      .then(({ text: raw }) => { delete cardMsg.m3u.loadingUrl; launchRaw(raw, cardMsg.m3u.title); })
      .catch((err) => {
        delete cardMsg.m3u.loadingUrl;
        cardMsg.m3u.fetchError = String(err?.message || err);
        cardMsg.text = `M3U indirilemedi: ${cardMsg.m3u.fetchError}`;
        cardRefreshers.get(cardMsg.id)?.();
        persistChat();
      });
    return true;
  }

  /* Defter kaynaklarında .m3u / #EXTM3U varsa otomatik al */
  const srcs = typeof enabledSources === 'function' ? enabledSources() : [];
  const srcM3u = srcs.find((s) => /\.(m3u8?)$/i.test(s.title || '') || /#EXTM3U|#EXTINF:/i.test(s.text || ''));
  if (srcM3u) {
    launchRaw(srcM3u.text, srcM3u.title);
    return true;
  }

  renderChat(); persistChat();
  return true;
}

/** Sohbet mesajı (.mBd) içinde etkileşimli Apple HIG M3U Kontrol Kartı */
export function renderCard(msg, { saveNote, addSource, toast, persistChat } = {}) {
  const st = msg.m3u || (msg.m3u = { title: 'M3U Listesi', channels: [], duplicates: 0, checked: 0, running: false, timeout: 5, filterStatus: 'all', filterGroup: '', query: '', sortBy: 'idx', limit: 100 });
  const root = el('div', { className: 'm3uCard' });
  let previewUrl = '';

  const paint = () => {
    const chs = st.channels || [];
    const okN = chs.filter((c) => c.status === 'ok').length;
    const corsN = chs.filter((c) => c.status === 'cors').length;
    const badN = chs.filter((c) => c.status === 'bad').length;
    const pct = chs.length ? Math.round(((st.checked || (okN + corsN + badN)) / chs.length) * 100) : 0;
    const avgMs = okN ? Math.round(chs.filter((c) => c.status === 'ok').reduce((a, b) => a + (b.latencyMs || 0), 0) / okN) : 0;
    const groups = [...new Set(chs.map((c) => c.group || 'Genel'))].sort((a, b) => a.localeCompare(b, 'tr'));

    const fileInput = el('input', {
      type: 'file',
      accept: '.m3u,.m3u8,.txt',
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const raw = await f.text();
        const parsed = parseM3U(raw);
        st.title = f.name;
        st.channels = parsed.channels;
        st.duplicates = parsed.duplicates;
        st.fetchError = '';
        paint();
        if (parsed.channels.length) runCheck(msg, { persistChat, toast });
      },
    });

    const head = el('div', { className: 'm3uHead' },
      el('div', { className: 'm3uTitleWrap' },
        el('b', { textContent: `📺 ${st.title || 'M3U Kanal Doğrulayıcı'}` }),
        el('span', { className: 'm3uEngBadge', textContent: st.engine === 'server' ? 'Sunucu (CORS’suz)' : st.engine === 'browser' ? 'Tarayıcı Modu' : 'Hazır' })),
      el('div', { className: 'm3uHeadActs' },
        fileInput,
        el('button', { type: 'button', className: 'gmMiniBtn', textContent: '+ .m3u Seç', onclick: () => fileInput.click() }),
        st.running
          ? el('button', { type: 'button', className: 'gmMiniBtn danger', textContent: 'Durdur', onclick: () => stopCheck(msg.id) })
          : chs.length
            ? el('button', { type: 'button', className: 'gmMiniBtn primary', textContent: st.checked ? 'Tekrar Tara' : 'Kontrolü Başlat', onclick: () => runCheck(msg, { persistChat, toast }) })
            : null));

    const stats = chs.length
      ? el('div', { className: 'm3uStats' },
          el('span', { className: 'm3uPill', textContent: `Toplam ${chs.length}` }),
          el('span', { className: 'm3uPill ok', textContent: `✓ ${okN} Çalışan` }),
          corsN ? el('span', { className: 'm3uPill warn', textContent: `⚠ ${corsN} CORS` }) : null,
          el('span', { className: 'm3uPill bad', textContent: `✕ ${badN} Bozuk` }),
          avgMs ? el('span', { className: 'm3uPill', textContent: `⚡ ${avgMs} ms` }) : null,
          st.duplicates ? el('span', { className: 'm3uPill', textContent: `♻ ${st.duplicates} Tekrar` }) : null)
      : null;

    const prog = chs.length
      ? el('div', { className: 'm3uProgWrap', 'aria-label': `İlerleme %${pct}` },
          el('div', { className: 'm3uProgBar' }, el('i', { style: `width:${pct}%` })),
          el('span', { className: 'm3uProgTxt', textContent: st.running ? `Taranıyor… ${st.checked}/${chs.length} (%${pct})` : `%${pct}` }))
      : null;

    const loaderBox = !chs.length
      ? el('div', { className: 'm3uDrop' },
          st.loadingUrl
            ? el('p', { className: 'muted', textContent: `Liste indiriliyor: ${st.loadingUrl}…` })
            : [
                st.fetchError ? el('p', { className: 'm3uErrTxt', textContent: st.fetchError }) : null,
                el('p', { className: 'muted', textContent: 'Sohbete doğrudan .m3u dosyası bırakabilir, #EXTM3U içeriği veya liste URL’si yazabilir ya da aşağıdan yükleyebilirsin.' }),
                (() => {
                  const ta = el('textarea', { className: 'm3uPaste', rows: 3, placeholder: 'https://.../liste.m3u veya #EXTM3U içeriğini buraya yapıştır…', 'aria-label': 'M3U URL veya içerik' });
                  const go = async () => {
                    const v = ta.value.trim();
                    if (!v) return;
                    if (/^https?:\/\/\S+$/i.test(v)) {
                      st.loadingUrl = v; st.fetchError = ''; paint();
                      try {
                        const { text: raw } = await fetchPlaylistText(v);
                        delete st.loadingUrl;
                        const p = parseM3U(raw);
                        st.title = v.split('/').pop()?.split('?')[0] || 'Uzak M3U';
                        st.channels = p.channels; st.duplicates = p.duplicates;
                        paint();
                        if (p.channels.length) runCheck(msg, { persistChat, toast });
                      } catch (e) {
                        delete st.loadingUrl; st.fetchError = String(e?.message || e); paint();
                      }
                    } else {
                      const p = parseM3U(v);
                      st.title = 'Yapıştırılan M3U'; st.channels = p.channels; st.duplicates = p.duplicates;
                      paint();
                      if (p.channels.length) runCheck(msg, { persistChat, toast });
                      else toast?.('Geçerli http/https kanal bağlantısı bulunamadı.');
                    }
                  };
                  return el('div', { className: 'm3uPasteWrap' }, ta,
                    el('div', { className: 'm3uPasteActs' },
                      el('button', { type: 'button', className: 'gmMiniBtn primary', textContent: 'Yükle ve Kontrol Et', onclick: go }),
                      el('button', { type: 'button', className: 'gmMiniBtn', textContent: 'Örnek Liste Dene', onclick: () => { ta.value = SAMPLE_M3U; go(); } })));
                })(),
              ])
      : null;

    let toolbar = null;
    let listEl = null;
    let previewBox = null;
    let foot = null;

    if (chs.length) {
      const qIn = el('input', {
        type: 'search',
        className: 'gmIn m3uQ',
        placeholder: 'Kanal veya URL ara…',
        value: st.query || '',
        oninput: (e) => { st.query = e.target.value; paint(); },
      });
      const grpSel = el('select', {
        className: 'gmSel',
        'aria-label': 'Kategori filtresi',
        onchange: (e) => { st.filterGroup = e.target.value; paint(); },
      }, el('option', { value: '', selected: !st.filterGroup, textContent: `Tüm Gruplar (${groups.length})` }),
        ...groups.map((g) => el('option', { value: g, selected: st.filterGroup === g, textContent: g })));
      const sortSel = el('select', {
        className: 'gmSel',
        'aria-label': 'Sıralama',
        onchange: (e) => { st.sortBy = e.target.value; paint(); },
      },
      el('option', { value: 'idx', selected: st.sortBy !== 'speed', textContent: 'Liste Sırası' }),
      el('option', { value: 'speed', selected: st.sortBy === 'speed', textContent: 'En Hızlı (ms)' }));

      const statusSeg = el('div', { className: 'msGmSeg', role: 'group', 'aria-label': 'Durum filtresi' },
        ...[['all', 'Tümü'], ['ok', 'Çalışan'], ['bad', 'Bozuk']].map(([id, lbl]) => el('button', {
          type: 'button',
          className: 'msGmSegB' + (st.filterStatus === id ? ' on' : ''),
          textContent: lbl,
          onclick: () => { st.filterStatus = id; paint(); },
        })));

      toolbar = el('div', { className: 'm3uBar' }, qIn, grpSel, sortSel, statusSeg);

      const qLow = (st.query || '').trim().toLocaleLowerCase('tr');
      let rows = chs.filter((c) => {
        if (st.filterStatus === 'ok' && c.status !== 'ok' && c.status !== 'cors') return false;
        if (st.filterStatus === 'bad' && c.status !== 'bad') return false;
        if (st.filterGroup && c.group !== st.filterGroup) return false;
        if (qLow && !`${c.name} ${c.group} ${c.url}`.toLocaleLowerCase('tr').includes(qLow)) return false;
        return true;
      });
      if (st.sortBy === 'speed') rows = rows.slice().sort((a, b) => (a.latencyMs || 999999) - (b.latencyMs || 999999));

      const cap = st.limit || 100;
      const visible = rows.slice(0, cap);
      listEl = el('div', { className: 'm3uList', role: 'list' },
        ...visible.map((c) => el('div', { className: `m3uRow is-${c.status}`, role: 'listitem' },
          el('span', { className: 'm3uDot', title: c.error || c.status }),
          el('div', { className: 'm3uMeta' },
            el('div', { className: 'm3uNameLine' },
              el('b', { textContent: c.name }),
              el('span', { className: 'm3uGrp', textContent: c.group })),
            el('code', { className: 'm3uUrl', textContent: c.url })),
          el('div', { className: 'm3uRowEnd' },
            el('span', {
              className: 'm3uLat',
              textContent: c.status === 'pending' ? '…' : c.status === 'ok' ? `${c.httpStatus || 200} · ${c.latencyMs}ms` : c.status === 'cors' ? `CORS · ${c.latencyMs}ms` : (c.error || 'Bozuk'),
            }),
            el('button', {
              type: 'button',
              className: 'gmMiniBtn',
              title: 'URL Kopyala',
              textContent: 'Kopyala',
              onclick: async () => { try { await navigator.clipboard.writeText(c.url); toast?.('Kanal adresi kopyalandı.'); } catch {} },
            }),
            c.status === 'ok' || c.status === 'cors'
              ? el('button', {
                  type: 'button',
                  className: 'gmMiniBtn',
                  title: 'Tarayıcıda Önizle',
                  textContent: previewUrl === c.url ? 'Kapat' : 'Oynat',
                  onclick: () => { previewUrl = previewUrl === c.url ? '' : c.url; paint(); },
                })
              : null))),
        rows.length > cap
          ? el('button', { type: 'button', className: 'gmMiniBtn m3uMore', textContent: `Daha fazla göster (${rows.length - cap} kanal daha)`, onclick: () => { st.limit = cap + 120; paint(); } })
          : null,
        !rows.length ? el('p', { className: 'muted m3uEmpty', textContent: 'Seçili filtreye uyan kanal yok.' }) : null);

      if (previewUrl) {
        previewBox = el('div', { className: 'm3uPlayer' },
          el('video', { src: previewUrl, controls: true, autoplay: true, playsInline: true }),
          el('small', { className: 'muted', textContent: 'Not: Tarayıcılar yerleşik olarak MP4/WebM ve Safari HLS (.m3u8) oynatır; diğer akışlar için çalışan .m3u dosyasını indirip VLC ile açabilirsiniz.' }));
      }

      const usable = okN + corsN;
      foot = el('div', { className: 'm3uFoot' },
        el('button', {
          type: 'button',
          className: 'gmMiniBtn primary',
          disabled: !usable,
          textContent: `Çalışanları İndir (.m3u · ${usable})`,
          onclick: () => { downloadM3U(buildM3U(chs, { includeCors: true }), 'calisan-kanallar.m3u'); toast?.('calisan-kanallar.m3u indirildi.'); },
        }),
        el('button', {
          type: 'button',
          className: 'gmMiniBtn',
          disabled: !usable,
          textContent: 'Temiz M3U Kopyala',
          onclick: async () => { try { await navigator.clipboard.writeText(buildM3U(chs, { includeCors: true })); toast?.('Çalışan M3U panoya kopyalandı.'); } catch {} },
        }),
        typeof addSource === 'function'
          ? el('button', {
              type: 'button',
              className: 'gmMiniBtn',
              disabled: !usable,
              textContent: 'Kaynaklara Ekle',
              onclick: () => addSource(`Çalışan Kanallar (${usable}).m3u`, buildM3U(chs, { includeCors: true }), 'Metin'),
            })
          : null,
        typeof saveNote === 'function'
          ? el('button', {
              type: 'button',
              className: 'gmMiniBtn',
              textContent: 'Raporu Not Al',
              onclick: () => saveNote(`M3U Raporu · ${st.title || 'Liste'}`, buildReportMd(st), '📺'),
            })
          : null);
    }

    root.replaceChildren(head, prog, stats, loaderBox, toolbar, previewBox, listEl, foot);
  };

  cardRefreshers.set(msg.id, paint);
  paint();
  return root;
}

window.defterM3U = { parseM3U, buildM3U, buildReportMd, handleChatSubmit, renderCard, runCheck, stopCheck };
