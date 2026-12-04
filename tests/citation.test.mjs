import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseName, parseAuthors, authorsText, normalizeCite, validateCite, hasCite, citeText, citeHtml, inText, citeShort,
  toBibTeX, toRIS, bibliography, fromCrossref, fromOpenAlex, fromPaper, extractDoi, lookupDoi, crossrefUrl, citeSourceText,
} from '../docs/citation.js';
import { srcMatch, srcMeta, srcLink, srcClass } from '../docs/srcmeta.js';

const ART = normalizeCite({ type: 'article', authors: 'Harris, Charles R.\nMillman, K. Jarrod\nvan der Walt, Stéfan J.', year: '2020', title: 'Array programming with NumPy', container: 'Nature', volume: '585', issue: '7825', pages: '357-362', doi: 'https://doi.org/10.1038/S41586-020-2649-2' });
const TWO = normalizeCite({ type: 'article', authors: 'Smith, John; Kim Lee', year: '2019', title: 'Two authors?', container: 'Science', volume: '3', pages: '12' });
const BOOK = normalizeCite({ type: 'book', authors: 'Kahneman, Daniel', year: '2011', title: 'Thinking, fast and slow', publisher: 'Farrar, Straus and Giroux' });
const CHAP = normalizeCite({ type: 'chapter', authors: 'Yılmaz, Ayşe', year: '2018', title: 'Bellek ve uyku', container: 'Bilişsel Psikoloji', pages: '101–130', publisher: 'Nobel' });
const WEB = normalizeCite({ type: 'web', authors: '{World Health Organization}', year: '2023', title: 'Sleep health', container: 'WHO', url: 'https://www.who.int/news/sleep', accessed: '2026-12-04' });
const THESIS = normalizeCite({ type: 'thesis', genre: 'phd', authors: 'Demir, Ali Rıza', year: '2021', title: 'Uyku ve öğrenme', publisher: 'Hacettepe Üniversitesi' });
const NOAU = normalizeCite({ type: 'article', title: 'Anonymous findings', container: 'J. Test', doi: '10.1000/xyz' });

test('yazar adları: "Soyad, Ad", "Ad Soyad", ön ekli soyad, {kurum}', () => {
  assert.deepEqual(parseName('Harris, Charles R.'), { family: 'Harris', given: 'Charles R.' });
  assert.deepEqual(parseName('Anna van der Berg'), { family: 'van der Berg', given: 'Anna' });
  assert.deepEqual(parseName('{Dünya Sağlık Örgütü}'), { literal: 'Dünya Sağlık Örgütü' });
  assert.deepEqual(parseName('Platon'), { family: 'Platon', given: '' });
  assert.equal(parseName('   '), null);
  assert.equal(parseAuthors('A, B\n\n; C D').length, 2);
  assert.equal(authorsText(parseAuthors('Harris, Charles\n{WHO}')), 'Harris, Charles\n{WHO}');
});

test('künye temizleme: DOI küçük harf ve öneksiz, sayfa aralığı uzun tire, boş künye null', () => {
  assert.equal(ART.doi, '10.1038/s41586-020-2649-2');
  assert.equal(ART.pages, '357–362');
  assert.equal(normalizeCite({ title: 'Yalnız başlık' }), null);
  assert.equal(normalizeCite({ type: 'yok', year: '2020' }).type, 'article');
  assert.ok(hasCite(ART)); assert.ok(!hasCite(null));
});

test('doğrulama: yıl, DOI, adres (yalnız http/https), sayfa, erişim tarihi, başlık', () => {
  const now = Date.UTC(2026, 11, 4);
  assert.deepEqual(validateCite(ART, { now, title: 'x' }), {});
  const e = validateCite({ year: '20', doi: '10.12/x', url: 'javascript:alert(1)', pages: '12 ila 30', accessed: '2027-01-30' }, { now, title: '' });
  assert.deepEqual(Object.keys(e).sort(), ['accessed', 'doi', 'pages', 'title', 'url', 'year']);
  assert.match(validateCite({ year: '2999' }, { now, title: 'x' }).year, /1000 ile 2027/);
  assert.deepEqual(validateCite({ pages: 'e0123' }, { now, title: 'x' }), {});
  assert.match(validateCite(null, { title: 'a'.repeat(501) }).title, /500/);
});

test('APA 7 (İngilizce ve Türkçe terimler)', () => {
  assert.equal(citeText(ART, 'apa', { lang: 'en' }), 'Harris, C. R., Millman, K. J., & van der Walt, S. J. (2020). Array programming with NumPy. Nature, 585(7825), 357–362. https://doi.org/10.1038/s41586-020-2649-2');
  assert.equal(citeText(ART, 'apa'), 'Harris, C. R., Millman, K. J. ve van der Walt, S. J. (2020). Array programming with NumPy. Nature, 585(7825), 357–362. https://doi.org/10.1038/s41586-020-2649-2');
  assert.equal(citeText(TWO, 'apa', { lang: 'en' }), 'Smith, J., & Lee, K. (2019). Two authors? Science, 3, 12.');
  assert.equal(citeText(BOOK, 'apa', { lang: 'en' }), 'Kahneman, D. (2011). Thinking, fast and slow. Farrar, Straus and Giroux.');
  assert.equal(citeText(CHAP, 'apa'), 'Yılmaz, A. (2018). Bellek ve uyku. Bilişsel Psikoloji içinde (ss. 101–130). Nobel.');
  assert.equal(citeText(CHAP, 'apa', { lang: 'en' }), 'Yılmaz, A. (2018). Bellek ve uyku. In Bilişsel Psikoloji (pp. 101–130). Nobel.');
  assert.equal(citeText(THESIS, 'apa'), 'Demir, A. R. (2021). Uyku ve öğrenme [Doktora tezi, Hacettepe Üniversitesi].');
  assert.equal(citeText(NOAU, 'apa'), 'Anonymous findings. (t.y.). J. Test. https://doi.org/10.1000/xyz');
  /* 21+ yazar: ilk 19, üç nokta, son yazar */
  const many = normalizeCite({ type: 'article', year: '2020', title: 'T', authors: Array.from({ length: 23 }, (_, i) => `A${i}, B`).join('\n') });
  assert.match(citeText(many, 'apa'), /A18, B\., … A22, B\. \(2020\)/);
});

test('MLA 9, Chicago (yazar-tarih), Harvard, IEEE', () => {
  assert.equal(citeText(ART, 'mla', { lang: 'en' }), 'Harris, Charles R., et al. “Array programming with NumPy.” Nature, vol. 585, no. 7825, 2020, pp. 357–362, https://doi.org/10.1038/s41586-020-2649-2.');
  assert.equal(citeText(TWO, 'mla', { lang: 'en' }), 'Smith, John, and Kim Lee. “Two authors?” Science, vol. 3, 2019, p. 12.');
  assert.equal(citeText(WEB, 'mla', { lang: 'en' }), 'World Health Organization. “Sleep health.” WHO, 2023, www.who.int/news/sleep. Accessed 4 Dec. 2026.');
  assert.equal(citeText(ART, 'chicago', { lang: 'en' }), 'Harris, Charles R., K. Jarrod Millman, and Stéfan J. van der Walt. 2020. “Array programming with NumPy.” Nature 585 (7825): 357–362. https://doi.org/10.1038/s41586-020-2649-2.');
  assert.equal(citeText(BOOK, 'chicago', { lang: 'en' }), 'Kahneman, Daniel. 2011. Thinking, fast and slow. Farrar, Straus and Giroux.');
  assert.equal(citeText(ART, 'harvard', { lang: 'en' }), 'Harris, C. R., Millman, K. J. and van der Walt, S. J. (2020) ‘Array programming with NumPy’, Nature, 585(7825), pp. 357–362. Available at: https://doi.org/10.1038/s41586-020-2649-2.');
  assert.equal(citeText(WEB, 'harvard', { lang: 'en' }), 'World Health Organization (2023) Sleep health. WHO. Available at: https://www.who.int/news/sleep (Accessed: 4 December 2026).');
  assert.equal(citeText(ART, 'ieee', { lang: 'en' }), 'C. R. Harris, K. J. Millman, and S. J. van der Walt, “Array programming with NumPy,” Nature, vol. 585, no. 7825, pp. 357–362, 2020, doi: 10.1038/s41586-020-2649-2.');
  assert.equal(citeText(TWO, 'ieee', { lang: 'en' }), 'J. Smith and K. Lee, “Two authors?” Science, vol. 3, p. 12, 2019.');
  assert.equal(citeText(WEB, 'ieee', { lang: 'en' }), 'World Health Organization. “Sleep health.” WHO. https://www.who.int/news/sleep (accessed Dec. 4, 2026).');
  assert.equal(citeText(ART, 'ieee'), 'C. R. Harris, K. J. Millman ve S. J. van der Walt, “Array programming with NumPy,” Nature, c. 585, sy. 7825, ss. 357–362, 2020, doi: 10.1038/s41586-020-2649-2.');
});

test('HTML çıktısı: dergi ve cilt italik, kullanıcı metni kaçışlı (betik çalışmaz)', () => {
  assert.match(citeHtml(ART, 'apa', { lang: 'en' }), /<i>Nature<\/i>, <i>585<\/i>\(7825\)/);
  const evil = normalizeCite({ type: 'book', year: '2020', title: '<img src=x onerror=alert(1)>', publisher: 'A & B "C"' });
  const h = citeHtml({ ...evil, title: '<img src=x onerror=alert(1)>' }, 'apa');
  assert.ok(!h.includes('<img')); assert.match(h, /&lt;img src=x/); assert.match(h, /A &amp; B &quot;C&quot;/);
});

test('metin içi atıf ve kart satırı', () => {
  assert.equal(inText(ART, 'apa'), '(Harris vd., 2020)');
  assert.equal(inText(TWO, 'apa', { lang: 'en' }), '(Smith & Lee, 2019)');
  assert.equal(inText(ART, 'chicago', { lang: 'en' }), '(Harris et al. 2020)');
  assert.equal(inText(WEB, 'mla'), '(World Health Organization)');
  assert.equal(citeShort(TWO), 'Smith ve Lee, 2019');
  assert.equal(citeShort(null), '');
});

test('BibTeX ve RIS: türler, kaçış, sayfa, kurum yazarı, benzersiz anahtar', () => {
  const b = toBibTeX(ART);
  assert.match(b, /^@article\{harris2020array,/); assert.match(b, /author = \{Harris, Charles R\. and Millman, K\. Jarrod and van der Walt, Stéfan J\.\}/);
  assert.match(b, /pages = \{357--362\}/); assert.match(b, /doi = \{10\.1038\/s41586-020-2649-2\}/);
  assert.match(toBibTeX(WEB), /author = \{\{World Health Organization\}\}/);
  assert.match(toBibTeX(THESIS), /^@phdthesis\{demir2021uyku,[\s\S]*school = \{Hacettepe Üniversitesi\}/);
  assert.match(toBibTeX(normalizeCite({ type: 'book', year: '2020', title: 'R&D 50% {x}', publisher: 'p' }) && { ...normalizeCite({ type: 'book', year: '2020', publisher: 'p' }), title: 'R&D 50% {x}_y' }), /title = \{R\\&D 50\\% \\\{x\\\}\\_y\}/);
  assert.equal(toRIS(ART).split('\n').filter((l) => l.startsWith('AU')).length, 3);
  assert.match(toRIS(ART), /TY {2}- JOUR[\s\S]*SP {2}- 357\nEP {2}- 362[\s\S]*ER {2}- $/);
  assert.match(toRIS(WEB), /TY {2}- ELEC[\s\S]*Y2 {2}- 2026\/12\/04/);
  const bib = bibliography([{ c: ART }, { c: { ...ART } }], 'bibtex');
  assert.match(bib[0].text, /\{harris2020array,/); assert.match(bib[1].text, /\{harris2020arraya,/);
});

test('kaynakça: APA alfabetik, IEEE sırayı korur ve numaralar', () => {
  const items = [{ id: 1, c: TWO }, { id: 2, c: BOOK }, { id: 3, c: ART }];
  assert.deepEqual(bibliography(items, 'apa').map((x) => x.id), [3, 2, 1]);
  const ie = bibliography(items, 'ieee', { lang: 'en' });
  assert.deepEqual(ie.map((x) => x.id), [1, 2, 3]); assert.match(ie[0].text, /^\[1\] J\. Smith/);
  assert.match(bibliography([{ c: ART }], 'apa')[0].html, /<i>Nature<\/i>/);
});

/* Crossref /works/{doi} yanıtı: Crossref REST API belgesindeki "work" biçimi (NumPy makalesinin gerçek künyesiyle) */
const CR = { status: 'ok', 'message-type': 'work', message: {
  DOI: '10.1038/s41586-020-2649-2', type: 'journal-article', title: ['Array programming with NumPy'],
  author: [{ given: 'Charles R.', family: 'Harris', sequence: 'first' }, { given: 'K. Jarrod', family: 'Millman', sequence: 'additional' }, { name: 'NumPy Developers' }],
  'container-title': ['Nature'], volume: '585', issue: '7825', page: '357-362', publisher: 'Springer Science and Business Media LLC',
  issued: { 'date-parts': [[2020, 9, 16]] }, abstract: '<jats:p>Array programming provides a powerful syntax.</jats:p>',
} };
/* OpenAlex work kaydı (belgelerdeki biçim) */
const OA = { id: 'https://openalex.org/W1', doi: 'https://doi.org/10.5555/oa.1', title: 'Open data in practice', publication_year: 2022, type: 'article',
  authorships: [{ author: { display_name: 'Ayşe Yılmaz' } }], primary_location: { source: { display_name: 'PLOS ONE', host_organization_name: 'PLOS' } },
  biblio: { volume: '17', issue: '4', first_page: 'e0123', last_page: 'e0123' }, abstract_inverted_index: { Open: [0], data: [1] } };

test('Crossref ve OpenAlex kayıtlarından künye; araştırma kaydından künye', () => {
  const { cite, abstract } = fromCrossref(CR.message);
  assert.equal(cite.type, 'article'); assert.equal(cite.year, '2020'); assert.equal(cite.pages, '357–362'); assert.equal(cite.origin, 'Crossref');
  assert.deepEqual(cite.authors[2], { literal: 'NumPy Developers' });
  assert.equal(abstract, 'Array programming provides a powerful syntax.');
  const o = fromOpenAlex(OA);
  assert.equal(o.cite.container, 'PLOS ONE'); assert.equal(o.cite.pages, 'e0123'); assert.equal(o.cite.doi, '10.5555/oa.1'); assert.equal(o.abstract, 'Open data');
  assert.deepEqual(o.cite.authors[0], { family: 'Yılmaz', given: 'Ayşe' });
  const p = fromPaper({ title: 'T', authors: ['Kim Lee'], year: 2021, venue: 'J', doi: '10.1/x', dbs: ['OpenAlex'] });
  assert.equal(p.origin, 'OpenAlex'); assert.equal(p.authors[0].family, 'Lee'); assert.equal(p.url, undefined);
  assert.equal(fromCrossref({}), null);
});

test('DOI ayıklama: adres, "doi:" ve düz yazım; sondaki noktalama atılır', () => {
  assert.equal(extractDoi('bkz. https://doi.org/10.1038/S41586-020-2649-2.'), '10.1038/s41586-020-2649-2');
  assert.equal(extractDoi('DOI: 10.1000/xyz123)'), '10.1000/xyz123');
  assert.equal(extractDoi('doi yok'), '');
});

const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
test('DOI ile künye getirme: Crossref başarılı; e-posta gönderilmez', async () => {
  const urls = [];
  const out = await lookupDoi('https://doi.org/10.1038/s41586-020-2649-2', { fetchFn: async (u) => { urls.push(u); return res(200, CR); } });
  assert.equal(out.origin, 'Crossref'); assert.equal(out.cite.title, 'Array programming with NumPy'); assert.ok(out.cite.fetchedAt);
  assert.deepEqual(urls, [crossrefUrl('10.1038/s41586-020-2649-2')]); assert.ok(!/mailto|@/.test(urls[0]));
});
test('DOI ile künye getirme: Crossref 404 → OpenAlex; ikisinde de yoksa NOT_FOUND', async () => {
  const seen = [];
  const out = await lookupDoi('10.5555/oa.1', { fetchFn: async (u) => { seen.push(u); return /crossref/.test(u) ? res(404, {}) : res(200, OA); } });
  assert.equal(out.origin, 'OpenAlex'); assert.equal(seen.length, 2);
  await assert.rejects(lookupDoi('10.5555/none', { fetchFn: async () => res(404, {}) }), (e) => e.code === 'NOT_FOUND' && /bulunamadı/.test(e.message));
});
test('DOI ile künye getirme: hatalı DOI, sunucu hatası, ağ hatası, zaman aşımı, iptal', async () => {
  await assert.rejects(lookupDoi('10.12/x', { fetchFn: async () => res(200, CR) }), (e) => e.code === 'BAD_DOI');
  await assert.rejects(lookupDoi('10.1000/xyz', { fetchFn: async () => res(503, {}) }), (e) => e.code === 'NETWORK' && /HTTP 503/.test(e.message));
  await assert.rejects(lookupDoi('10.1000/xyz', { fetchFn: async () => { throw new TypeError('Failed to fetch'); } }), (e) => e.code === 'NETWORK' && /ulaşılamadı/.test(e.message));
  const hang = (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
  await assert.rejects(lookupDoi('10.1000/xyz', { fetchFn: hang, timeout: 30 }), (e) => e.code === 'TIMEOUT');
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 10);
  await assert.rejects(lookupDoi('10.1000/xyz', { fetchFn: hang, signal: ctl.signal, timeout: 5000 }), (e) => e.code === 'ABORT');
});

test('künyeli kaynak metni tam metin olmadığını açıkça yazar', () => {
  const t = citeSourceText(ART, '<p>Özet metni.</p>');
  assert.match(t, /^Harris, C\. R\./); assert.match(t, /Özet: Özet metni\./); assert.match(t, /tam metin değildir/);
  assert.doesNotMatch(citeSourceText(BOOK), /Özet:/);
});

test('kaynak paneli: künyeli kart satırı, arama (yazar, yıl, DOI; Türkçe harf duyarsız), bağlantı, simge', () => {
  const s = { title: 'numpy.pdf', kind: 'PDF', text: 'x'.repeat(1200), cite: ART };
  assert.equal(srcMeta(s), 'Harris vd., 2020 · PDF · 1,2 bin karakter');
  assert.ok(srcMatch(s, 'harris 2020')); assert.ok(srcMatch(s, 'S41586')); assert.ok(srcMatch(s, 'nature')); assert.ok(!srcMatch(s, 'harris 2019'));
  assert.ok(srcMatch({ title: 'Işık ve Gölge', kind: 'Metin', text: '' }, 'isik golge'));
  assert.ok(srcMatch(s, '   '));
  assert.equal(srcLink(s), 'https://doi.org/10.1038/s41586-020-2649-2');
  assert.equal(srcLink({ text: 'Kaynak: https://a.org/x\n\nmetin' }), 'https://a.org/x');
  assert.equal(srcLink({ text: 'x', cite: { url: 'javascript:alert(1)' } }), '');
  assert.equal(srcClass({ kind: 'Kitap' }), 'book'); assert.equal(srcClass({ kind: 'Tez' }), 'paper');
});

test('kaynakça künyesi: kayıtlı künye; web kaynağında yalnız bilinenler; dosyada uydurulmaz (null)', async () => {
  const { effectiveCite } = await import('../docs/srcmeta.js');
  assert.equal(effectiveCite({ title: 'not.pdf', kind: 'PDF', text: 'x' }), null);
  const w = effectiveCite({ title: 'Sayfa', kind: 'Web', text: 'Kaynak: https://www.ornek.org/a\n\nmetin', addedAt: new Date(2026, 11, 4, 10).getTime() });
  assert.deepEqual(w, { type: 'web', title: 'Sayfa', url: 'https://www.ornek.org/a', container: 'ornek.org', derived: true, accessed: '2026-12-04' });
  assert.equal(w.authors, undefined); assert.equal(w.year, undefined);
  assert.equal(effectiveCite({ title: 'Görünen', cite: { type: 'book', year: '2020' } }).title, 'Görünen');
});
