/* İçerikle doldurmayı ayrı iş parçacığında çalıştırır: sayfa donmaz, ilerleme bildirilir */
import { fillRegion, outpaint } from './inpaint.js';

self.onmessage = (e) => {
  const { id, job, rgba, w, h, mask, spec, opts } = e.data || {};
  const onProgress = (p) => self.postMessage({ id, progress: p });
  try {
    if (job === 'outpaint') {
      const r = outpaint(new Uint8ClampedArray(rgba), w, h, spec, { ...opts, onProgress });
      self.postMessage({ id, out: r.rgba, W: r.W, H: r.H, box: r.box }, [r.rgba.buffer]);
    } else {
      const out = fillRegion(new Uint8ClampedArray(rgba), w, h, new Uint8Array(mask), { ...opts, onProgress });
      self.postMessage({ id, out, W: w, H: h }, [out.buffer]);
    }
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
