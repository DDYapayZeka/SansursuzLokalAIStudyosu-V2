/*
 * GitHub Pages COOP/COEP başlığı gönderemez. Çok iş parçacıklı WASM (SharedArrayBuffer) için gereken
 * başlıkları bu service worker ekler. Sayfa ilk açılışta bir kez yenilenir.
 */
if (typeof window === 'undefined') {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (e) => e.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).catch(() => {}),
  ])));
  self.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'deregister') {
      self.registration.unregister().then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)));
    }
  });
  const CACHE = 'defter-shell-v11';
  /* Chromium ve Firefox'ta COEP "credentialless": başka sitelerin resimleri (yazar avatarları, alt bilgi fotoğrafı,
     site simgeleri) CORP başlığı olmadan da yüklenir, sayfa yine çapraz köken yalıtımlı kalır (SharedArrayBuffer çalışır).
     Safari bunu desteklemez; orada require-corp kalır ve resimler CORS ile istenir. */
  const UA = self.navigator.userAgent || '';
  const SAFARI = /Safari\//.test(UA) && !/(Chrome|Chromium|CriOS|EdgiOS|FxiOS|Android)/.test(UA);
  const CRED = /(Chrome|Chromium|Firefox)\//.test(UA) && !/(CriOS|FxiOS|EdgiOS)/.test(UA);
  const COEP = SAFARI ? '' : (CRED ? 'credentialless' : 'require-corp');
  self.addEventListener('fetch', (e) => {
    let r = e.request;
    if (r.cache === 'only-if-cached' && r.mode !== 'same-origin') return;
    const same = r.method === 'GET' && new URL(r.url).origin === self.location.origin;
    if (!same && r.mode === 'no-cors') {
      if (CRED) r = new Request(r, { credentials: 'omit' });
      else if (!SAFARI && r.destination === 'image') {
        const orig = r;
        e.respondWith(fetch(r.url, { mode: 'cors', credentials: 'omit' }).then((res) => (res.ok ? wrap(res) : fetch(orig))).catch(() => fetch(orig)));
        return;
      }
    }
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (same && res.ok && !/\.(wasm|gguf|bin)$/i.test(new URL(r.url).pathname) && !new URL(r.url).pathname.startsWith('/api/')) {
            const c = res.clone(); caches.open(CACHE).then((k) => k.put(r, c)).catch(() => {});
          }
          return wrap(res);
        })
        .catch(async (err) => { if (same) { const m = await caches.match(r); if (m) return wrap(m); } throw err; })
    );
  });
  function wrap(res) {
      if (!COEP || res.status === 0) return res;
      const h = new Headers(res.headers);
      h.set('Cross-Origin-Embedder-Policy', COEP);
      h.set('Cross-Origin-Opener-Policy', 'same-origin');
      h.set('Cross-Origin-Resource-Policy', 'cross-origin');
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  }
} else {
  (() => {
    const p = window.HTMLDialogElement ? window.HTMLDialogElement.prototype : HTMLElement.prototype;
    if (p.showModal) return;
    p.showModal = function () {
      if (this.open) return;
      this.setAttribute('open', ''); this.classList.add('dlgFallback'); this.__dlgFocus = document.activeElement;
      const f = this.querySelector('input:not([type=hidden]),textarea,button'); if (f) f.focus();
    };
    p.close = function (v) {
      if (!this.open) return;
      this.removeAttribute('open'); this.classList.remove('dlgFallback');
      this.returnValue = v == null ? '' : String(v);
      if (this.__dlgFocus && this.__dlgFocus.focus) this.__dlgFocus.focus();
      this.dispatchEvent(new Event('close'));
    };
  })();
  (() => {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    if (new URLSearchParams(location.search).has('nocoi')) return;
    const ua = navigator.userAgent || '';
    if (/Safari\//.test(ua) && !/(Chrome|Chromium|CriOS|EdgiOS|FxiOS|Android)/.test(ua)) return;
    const seen = () => { try { return sessionStorage.getItem('class-coi-reload') === '1'; } catch { return false; } };
    const mark = () => { try { sessionStorage.setItem('class-coi-reload', '1'); } catch {} };
    navigator.serviceWorker
      .register(document.currentScript ? document.currentScript.src : 'coi-sw.js')
      .then(() => {
        if (window.crossOriginIsolated !== false || seen()) return;
        const once = () => { if (navigator.serviceWorker.controller) { mark(); location.reload(); } };
        if (navigator.serviceWorker.controller) once();
        else navigator.serviceWorker.addEventListener('controllerchange', once, { once: true });
      })
      .catch((e) => console.warn('coi-sw kaydedilemedi', e));
  })();
}
