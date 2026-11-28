const foldMap = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export const fold = (value) => String(value ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => foldMap[c] || c);

export const normalizeText = (value) => fold(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

export const uid = (prefix = 'id') => {
  const c = globalThis.crypto;
  if (c?.randomUUID) return `${prefix}_${c.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

export const now = () => Date.now();

export const clone = (value) => {
  if (value === undefined) return undefined;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
};

export const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

export const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && obj[k] !== undefined).map((k) => [k, obj[k]]));

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const truncate = (value, max = 300) => {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

export const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new DOMException('İptal edildi', 'AbortError'));
  const timer = setTimeout(() => { signal?.removeEventListener?.('abort', onAbort); resolve(); }, ms);
  const onAbort = () => { clearTimeout(timer); reject(new DOMException('İptal edildi', 'AbortError')); };
  signal?.addEventListener?.('abort', onAbort, { once: true });
});

const resolvePath = (path, ctx) => {
  let cur = ctx;
  for (const part of String(path).split('.')) cur = cur?.[part];
  return cur;
};

export const template = (value, ctx) => {
  const text = String(value ?? '');
  const full = text.match(/^\{\{\s*([\w.]+)\s*\}\}$/);
  if (full) {
    const found = resolvePath(full[1], ctx);
    return found === undefined || found === null ? '' : found;
  }
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_all, path) => {
    const found = resolvePath(path, ctx);
    return found === undefined || found === null ? '' : typeof found === 'string' ? found : JSON.stringify(found);
  });
};

export const extOf = (name) => String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '';

export const bytes = (value) => {
  if (typeof value === 'string') return new TextEncoder().encode(value).byteLength;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (value?.byteLength) return value.byteLength;
  return 0;
};
