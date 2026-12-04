import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverQuery, normUrl, existingUrls, mergeResults, wikiPage, cleanWikiText, wikiFullText, wikiDiscover, sourceBody, domainOf } from '../docs/discover.js';

test('konu cümlesinden arama sözcükleri', () => {
  assert.equal(discoverQuery('fotosentez'), 'fotosentez');
  assert.equal(discoverQuery('Fotosentez hakkında kaynak bul'), 'Fotosentez');
  assert.equal(discoverQuery('bana Osmanlı mimarisi ile ilgili kaynaklar getir'), 'Osmanlı mimarisi');
  assert.equal(discoverQuery('kara delikler hakkında makale bulur musun?'), 'kara delikler');
  assert.equal(discoverQuery('webde iklim değişikliği ara'), 'iklim değişikliği');
  assert.equal(discoverQuery('  kuantum   dolanıklık  '), 'kuantum dolanıklık');
  assert.equal(discoverQuery(''), '');
});

test('aynı sayfa farklı yazılsa da tanınır', () => {
  assert.equal(normUrl('https://www.Example.com/a/b/?utm_source=x#top'), 'example.com/a/b');
  assert.equal(normUrl('http://example.com/a/b'), 'example.com/a/b');
  assert.equal(normUrl('https://tr.m.wikipedia.org/wiki/Fotosentez'), normUrl('https://tr.wikipedia.org/wiki/Fotosentez'));
  assert.equal(normUrl('https://tr.wikipedia.org/wiki/I%C5%9F%C4%B1k'), 'tr.wikipedia.org/wiki/Işık');
  assert.equal(normUrl('https://ex.com/s?q=1&utm_medium=y'), 'ex.com/s?q=1');
  assert.equal(domainOf('https://www.nature.com/articles/x'), 'nature.com');
});

test('defterdeki kaynaklar ve birleştirme', () => {
  const have = existingUrls([{ text: 'Kaynak: https://tr.wikipedia.org/wiki/Fotosentez\n\nmetin' }, { text: 'düz not' }]);
  assert.equal(have.size, 1);
  const rows = mergeResults([[
    { title: 'Fotosentez', url: 'https://tr.m.wikipedia.org/wiki/Fotosentez', snippet: 'a' },
    { title: 'Klorofil', url: 'https://tr.wikipedia.org/wiki/Klorofil', snippet: 'b', content: 'c' },
    { title: 'Klorofil (kopya)', url: 'https://tr.wikipedia.org/wiki/Klorofil/', snippet: 'b' },
    { title: 'kötü', url: 'javascript:alert(1)' },
    { title: '', url: 'https://ex.com/p' },
  ]], have);
  assert.deepEqual(rows.map((r) => [r.title, r.added, r.checked]), [['Fotosentez', true, false], ['Klorofil', false, true], ['ex.com', false, true]]);
  assert.equal(mergeResults([[{ url: 'https://a.com/1' }, { url: 'https://a.com/2' }, { url: 'https://a.com/3' }]], new Set(), 2).length, 2);
});

test('Vikipedi adresi ve tam metin temizliği', () => {
  assert.deepEqual(wikiPage('https://tr.wikipedia.org/wiki/Kara_delik'), { lang: 'tr', title: 'Kara delik' });
  assert.deepEqual(wikiPage('https://en.m.wikipedia.org/wiki/Black%20hole'), { lang: 'en', title: 'Black hole' });
  assert.equal(wikiPage('https://example.com/wiki/X'), null);
  const t = cleanWikiText('Giriş paragrafı.\n\n== Tarihçe ==\nEski.\n\n=== Boş alt ===\n\n== Yapı ==\nYapı metni.\n\n== Kaynakça ==\n1. bir kitap\n\n== Dış bağlantılar ==\nx');
  assert.equal(t, 'Giriş paragrafı.\n\n## Tarihçe\nEski.\n\n## Yapı\nYapı metni.');
  assert.ok(cleanWikiText('a '.repeat(100), 50).length <= 51);
});

const fakeFetch = (pages) => async (url) => {
  const u = new URL(url); const lang = u.hostname.split('.')[0];
  if (u.searchParams.get('generator') === 'search') {
    const list = pages[lang] || [];
    return { ok: true, json: async () => ({ query: { pages: Object.fromEntries(list.map((p, i) => [i, { index: i, title: p, fullurl: `https://${lang}.wikipedia.org/wiki/${p}`, extract: `${p} hakkında yeterince uzun bir giriş paragrafı burada yer alıyor.` }])) } }) };
  }
  const title = u.searchParams.get('titles');
  return { ok: true, json: async () => ({ query: { pages: { 1: { title, extract: `${title} tam metin.\n\n== Bölüm ==\nAyrıntı.\n\n== Kaynakça ==\nx` } } } }) };
};

test('sunucusuz arama: Türkçe az ise İngilizce eklenir; tam metin alınır', async () => {
  const many = await wikiDiscover('x', { fetch: fakeFetch({ tr: ['A', 'B', 'C', 'D', 'E'], en: ['Z'] }) });
  assert.deepEqual(many.map((r) => r.title), ['A', 'B', 'C', 'D', 'E']);
  const few = await wikiDiscover('x', { fetch: fakeFetch({ tr: ['A'], en: ['Y', 'Z'] }) });
  assert.deepEqual(few.map((r) => [r.title, r.via]), [['A', 'Vikipedi (tr)'], ['Y', 'Vikipedi (en)'], ['Z', 'Vikipedi (en)']]);
  const full = await wikiFullText({ lang: 'tr', title: 'Kara delik' }, { fetch: fakeFetch({}) });
  assert.equal(full, 'Kara delik tam metin.\n\n## Bölüm\nAyrıntı.');
});

test('kaynak metni: adres satırı ve dürüst not', () => {
  assert.equal(sourceBody({ url: 'https://a.com' }, ' metin '), 'Kaynak: https://a.com\n\nmetin');
  assert.equal(sourceBody({ url: 'https://a.com' }, 'özet', 'yalnız arama özeti'), 'Kaynak: https://a.com\n\nözet\n\n(Not: yalnız arama özeti)');
});
test('rica biçimleri de atılır', () => {
  for (const [t, q] of [['kara delikler hakkında makale bulur musun?', 'kara delikler'], ['Mitoz bölünme kaynakları getirir misin', 'Mitoz bölünme'], ['Yapay zekâ etiği hakkında kaynak ekler misiniz', 'Yapay zekâ etiği'], ['enerji kaynakları', 'enerji kaynakları']]) assert.equal(discoverQuery(t), q, t);
});
