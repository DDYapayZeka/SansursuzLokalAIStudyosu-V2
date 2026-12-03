import test from 'node:test';
import assert from 'node:assert/strict';
import {
  invertAbstract, normOpenAlex, normEuropePmc, mergePapers, authorYear, authorsShort, verified, citeAPA, citeBibTeX, citeRIS,
  coreQuery, parseQueries, linkCitations, research, openAlexUrl, europePmcUrl, jatsText, paperBlock,
} from '../docs/scholar.js';

/* Örnek kayıtlar OpenAlex ve Europe PMC belgelerindeki yanıt biçimine göre yazıldı (gerçek servis bu makinede erişilemez) */
const OA_WORK = {
  id: 'https://openalex.org/W2741809807',
  doi: 'https://doi.org/10.1038/S41586-020-2649-2',
  title: 'Sleep loss and memory consolidation',
  publication_year: 2020,
  authorships: [{ author: { display_name: 'Matthew P. Walker' } }, { author: { display_name: 'Anna van der Berg' } }, { author: { display_name: 'Kim Lee' } }],
  primary_location: { source: { display_name: 'Nature' }, landing_page_url: 'https://www.nature.com/articles/x', pdf_url: null },
  best_oa_location: { is_oa: true, pdf_url: 'https://www.nature.com/articles/x.pdf', source: { display_name: 'Nature' } },
  open_access: { is_oa: true, oa_url: 'https://www.nature.com/articles/x.pdf' },
  abstract_inverted_index: { Sleep: [0], deprivation: [1], impairs: [2], memory: [3], 'consolidation.': [4] },
  cited_by_count: 412,
  type: 'article',
  ids: { pmid: 'https://pubmed.ncbi.nlm.nih.gov/32939066', pmcid: 'https://www.ncbi.nlm.nih.gov/pmc/articles/7759461' },
};
const EPMC_REC = {
  id: '32939066', source: 'MED', pmid: '32939066', pmcid: 'PMC7759461', doi: '10.1038/s41586-020-2649-2',
  title: 'Sleep loss and memory consolidation.', authorString: 'Walker MP, van der Berg A, Lee K.',
  authorList: { author: [{ fullName: 'Walker MP', firstName: 'Matthew P', lastName: 'Walker' }, { fullName: 'van der Berg A', lastName: 'van der Berg' }, { fullName: 'Lee K', lastName: 'Lee' }] },
  pubYear: '2020', journalInfo: { journal: { title: 'Nature' } },
  abstractText: '<h4>Background</h4>Sleep deprivation impairs memory consolidation in humans and rodents, with a longer explanation here that spans several clauses and adds detail about rodents.',
  isOpenAccess: 'Y', inPMC: 'Y', hasPDF: 'Y', citedByCount: 380,
  fullTextUrlList: { fullTextUrl: [{ availability: 'Open access', documentStyle: 'pdf', site: 'Europe_PMC', url: 'https://europepmc.org/articles/PMC7759461?pdf=render' }] },
};
const EPMC_ONLY = { id: '1', source: 'MED', pmid: '11111111', title: 'Caffeine and sleep onset latency: a meta-analysis', authorString: 'Clark I, Landolt HP.', pubYear: '2017', journalTitle: 'Sleep Med Rev', abstractText: 'Caffeine prolongs sleep latency.', isOpenAccess: 'N' };

test('OpenAlex ters dizinli özet ve kayıt biçimi', () => {
  assert.equal(invertAbstract({ b: [1], a: [0], c: [2] }), 'a b c');
  assert.equal(invertAbstract(null), '');
  const p = normOpenAlex(OA_WORK);
  assert.equal(p.doi, '10.1038/s41586-020-2649-2');
  assert.equal(p.url, 'https://doi.org/10.1038/s41586-020-2649-2');
  assert.deepEqual(p.last, ['Walker', 'van der Berg', 'Lee']);
  assert.equal(p.pmid, '32939066');
  assert.equal(p.pmcid, 'PMC7759461');
  assert.equal(p.pdfUrl, 'https://www.nature.com/articles/x.pdf');
  assert.ok(p.oa && p.fullText);
  assert.equal(p.abstract, 'Sleep deprivation impairs memory consolidation.');
  assert.equal(p.venue, 'Nature');
  assert.equal(normOpenAlex({ title: '' }), null);
});

test('Europe PMC kaydı: yazarlar, HTML temizliği, açık erişim PDF', () => {
  const p = normEuropePmc(EPMC_REC);
  assert.equal(p.title, 'Sleep loss and memory consolidation');
  assert.deepEqual(p.last, ['Walker', 'van der Berg', 'Lee']);
  assert.ok(!/</.test(p.abstract));
  assert.equal(p.pdfUrl, 'https://europepmc.org/articles/PMC7759461?pdf=render');
  const q = normEuropePmc(EPMC_ONLY);
  assert.deepEqual(q.last, ['Clark', 'Landolt']);
  assert.equal(q.oa, false); assert.equal(q.pdfUrl, '');
  assert.equal(q.url, 'https://europepmc.org/article/MED/11111111');
});

test('birleştirme: aynı makale (DOI) tek kayıt, iki veri tabanı işaretli; sıra alakaya göre dönüşümlü', () => {
  const a = normOpenAlex(OA_WORK), b = normEuropePmc(EPMC_REC), c = normEuropePmc(EPMC_ONLY);
  const m = mergePapers([[a], [b, c]]);
  assert.equal(m.length, 2);
  assert.deepEqual(m[0].dbs, ['OpenAlex', 'Europe PMC']);
  assert.ok(m[0].abstract.length > 60, 'daha uzun özet alınır');
  assert.equal(m[1].title, c.title);
  /* DOI'siz ama aynı başlıklı kayıtlar da birleşir */
  const t1 = { ...c, pmid: '', dbs: ['X'] }, t2 = { ...c, pmid: '', title: 'Caffeine and Sleep Onset Latency: A Meta-Analysis.', dbs: ['Y'] };
  assert.equal(mergePapers([[t1], [t2]]).length, 1);
  assert.ok(verified(m[0]) && verified(m[1]));
  assert.equal(verified({ title: 'x' }), false);
});

test('yazar-yıl etiketi ve atıf biçimleri', () => {
  const p = normOpenAlex(OA_WORK);
  assert.equal(authorYear(p), 'Walker ve ark., 2020');
  assert.equal(authorYear({ ...p, last: ['Walker', 'Lee'] }), 'Walker ve Lee, 2020');
  assert.equal(authorYear({ ...p, last: ['Walker'], year: null }), 'Walker, t.y.');
  assert.equal(authorsShort(p), 'Matthew P. Walker ve ark.');
  assert.match(citeAPA(p), /^Walker, M\. P\., van der Berg, A\., & Lee, K\. \(2020\)\. Sleep loss and memory consolidation\. Nature\. https:\/\/doi\.org\/10\.1038/);
  const bib = citeBibTeX(p);
  assert.match(bib, /^@article\{walker2020sleep,/);
  assert.match(bib, /author = \{Walker, Matthew P\. and van der Berg, Anna and Lee, Kim\}/);
  assert.match(bib, /doi = \{10\.1038\/s41586-020-2649-2\}/);
  assert.match(citeRIS(p), /^TY {2}- JOUR\nTI {2}- Sleep loss[\s\S]*AU {2}- Kim Lee[\s\S]*ER {2}- $/);
});

test('sorgu: yönlendirme sözcükleri atılır; modelin sorgu listesi ayıklanır', () => {
  assert.equal(coreQuery('Uyku yoksunluğu hafızayı nasıl etkiler? bilimsel makale bul'), 'Uyku yoksunluğu hafızayı nasıl etkiler');
  assert.equal(coreQuery('kahve ile ilgili çalışmalar neler'), 'kahve');
  assert.deepEqual(parseQueries('Tabii: ["sleep loss memory", "sleep deprivation memory meta-analysis", "sleep loss memory"]', 3), ['sleep loss memory', 'sleep deprivation memory meta-analysis']);
  assert.deepEqual(parseQueries('1. caffeine sleep latency\n2. "coffee insomnia"\n', 2), ['caffeine sleep latency', 'coffee insomnia']);
  assert.deepEqual(parseQueries('<script>x</script>', 2), []);
  assert.match(openAlexUrl('a b', 6), /^https:\/\/api\.openalex\.org\/works\?search=a\+b&per-page=6/);
  assert.doesNotMatch(openAlexUrl('a', 6), /mailto|@/, 'kişisel bilgi gönderilmez');
  assert.match(europePmcUrl('a', 5), /resultType=core&pageSize=5/);
});

test('atıf denetimi: aralık ve virgül açılır, uydurma numara silinir, modelin kaynakçası atılır', () => {
  const r = linkCitations('Uyku kaybı belleği bozar [1, 3]. Etki büyüktür [2-4]. Yanlış [9].\n\n## Kaynakça\n1. Uydurma, 2099', 3);
  assert.equal(r.text, 'Uyku kaybı belleği bozar [1][3]. Etki büyüktür [2][3]. Yanlış .');
  assert.equal(r.bad, 2); /* [4] ve [9] */
  assert.deepEqual(r.used, [1, 2, 3]);
  assert.ok(r.refsDropped);
});

test('JATS tam metni: gövde alınır, kaynakça ve tablolar atılır', () => {
  const x = '<article><front><title>Başlık</title></front><body><sec><title>Giriş</title><p>Birinci paragraf.</p><table-wrap><table><tr><td>99</td></tr></table></table-wrap></sec></body><back><ref-list><ref>Ref</ref></ref-list></back></article>';
  const t = jatsText(x);
  assert.match(t, /Giriş\. Birinci paragraf\./);
  assert.doesNotMatch(t, /99|Ref|Başlık/);
});

test('model listesine giden blok bütçeye sığar; özeti olmayan makale açıkça belirtilir', () => {
  const ps = Array.from({ length: 10 }, (_, i) => ({ ...normOpenAlex(OA_WORK), title: 'T' + i, abstract: 'x '.repeat(3000) }));
  ps[3].abstract = '';
  const b = paperBlock(ps, { budget: 6000 });
  assert.ok(b.length < 6000 * 1.25, `blok ${b.length}`);
  assert.match(b, /\[4\][^\n]*\nÖzet: \(özet yok/);
});

const fakeFetch = (routes) => async (url) => {
  for (const [rx, body] of routes) if (rx.test(url)) return typeof body === 'function' ? body(url) : { ok: true, status: 200, json: async () => body, text: async () => String(body) };
  return { ok: false, status: 404, json: async () => ({}) };
};

test('araştırma akışı: sorgu planı, iki arama, birleştirme, atıflı cevap', async () => {
  const seen = [];
  const fetchFn = fakeFetch([[/openalex/, (u) => { seen.push(decodeURIComponent(new URL(u).searchParams.get('search'))); return { ok: true, status: 200, json: async () => ({ meta: { count: 1234 }, results: [OA_WORK] }) }; }]]);
  const calls = [];
  const complete = async (msgs) => { calls.push(msgs); return calls.length === 1 ? '["sleep loss memory", "sleep deprivation memory review"]' : 'Uyku kaybı belleği bozar [1]. Uydurma [7].\n\nReferences\n[1] Fake'; };
  const steps = [];
  const r = await research('uyku kaybı hafızayı bozar mı', { mode: 'fast', fetchFn, complete, onStep: (s) => steps.push({ ...s }) });
  assert.equal(r.steps.length, 2);
  assert.deepEqual(seen.sort(), ['sleep deprivation memory review', 'sleep loss memory'], 'modelin İngilizce sorguları kullanıldı');
  assert.ok(r.steps.every((s) => s.count === 1234 && s.got === 1));
  assert.equal(r.papers.length, 1);
  assert.equal(r.answer, 'Uyku kaybı belleği bozar [1]. Uydurma .');
  assert.equal(r.bad, 1); assert.ok(r.refsDropped); assert.ok(r.wrote);
  assert.match(calls[1][0].content, /\[1\] Walker ve ark\., 2020\. Sleep loss and memory consolidation/);
  assert.ok(steps.some((s) => s.count === null), 'arama başlarken adım canlı gösterilir');
});

test('derin kip: iki veri tabanı, açık erişim tam metin; servis hatası dürüstçe adımda görünür', async () => {
  const fetchFn = fakeFetch([
    [/openalex/, { meta: { count: 50 }, results: [OA_WORK] }],
    [/fullTextXML/, '<article><body><p>Full text body sentence.</p></body></article>'],
    [/europepmc.*search/, () => ({ ok: false, status: 503, json: async () => ({}) })],
  ]);
  const r = await research('sleep memory', { mode: 'deep', fetchFn, complete: null });
  assert.ok(r.steps.some((s) => s.db === 'Europe PMC' && s.err === 'HTTP 503'));
  assert.ok(r.steps.some((s) => s.full && s.got === 1), 'PMC tam metni alındı');
  assert.equal(r.fullTextUsed, 1);
  assert.equal(r.wrote, false);
  assert.match(r.answer, /Model bağlı olmadığı için sentez yazılmadı/);
});

test('model sorgu üretemezse sorudaki anahtar kelimelerle aranır', async () => {
  const seen = [];
  const fetchFn = fakeFetch([[/openalex/, (u) => { seen.push(new URL(u).searchParams.get('search')); return { ok: true, status: 200, json: async () => ({ meta: { count: 0 }, results: [] }) }; }]]);
  await research('kahve ile ilgili çalışmalar neler', { mode: 'fast', fetchFn, complete: async () => 'Üzgünüm, yardımcı olamam.' });
  assert.deepEqual(seen, ['kahve']);
});

test('hiçbir veri tabanına ulaşılamazsa uydurma cevap yok', async () => {
  const fetchFn = async () => { throw new TypeError('Failed to fetch'); };
  let asked = 0;
  const r = await research('x y', { mode: 'fast', fetchFn, complete: async () => { asked++; return '[]'; } });
  assert.match(r.answer, /ulaşılamadı/);
  assert.ok(r.steps.every((s) => s.err === 'bağlantı yok'));
  assert.equal(r.papers.length, 0);
  assert.equal(asked, 1, 'yalnız sorgu planı istendi; cevap yazdırılmadı');
});

test('niyet: bilimsel araştırma cümleleri tanınır, sıradan sohbet tanınmaz', async () => {
  const { sciIntent } = await import('../docs/scholar.js');
  for (const t of ['uyku ve hafıza hakkında makale bul', 'kahvenin kalbe etkisi üzerine literatür taraması yap', 'bu konuda bilimsel kaynak ara', 'aralıklı oruç için makaleler ne diyor', 'pubmed\'de metformin ara', 'D vitamini bilimsel olarak araştır'])
    assert.equal(sciIntent(t), 'fast', t);
  assert.equal(sciIntent('kapsamlı literatür taraması: egzersiz ve depresyon'), 'deep');
  assert.equal(sciIntent('derinlemesine makale ara: mikrobiyota'), 'deep');
  for (const t of ['merhaba nasılsın', 'bu makaleyi özetle', 'web\'de hava durumu ara', 'görsel oluştur', 'makale yaz'])
    assert.equal(sciIntent(t), null, t);
});

test('güvenlik: dış kayıttaki http(s) olmayan adresler bağlantıya girmez', () => {
  const p = normOpenAlex({ ...OA_WORK, doi: null, primary_location: { landing_page_url: 'javascript:alert(1)' }, best_oa_location: { pdf_url: 'javascript:alert(2)' }, open_access: {}, id: 'data:text/html,x', ids: {} });
  assert.equal(p.url, ''); assert.equal(p.pdfUrl, '');
  const q = normEuropePmc({ ...EPMC_ONLY, pmid: '1 OR x', fullTextUrlList: { fullTextUrl: [{ availability: 'Open access', documentStyle: 'pdf', url: 'javascript:alert(3)' }] } });
  assert.equal(q.url, ''); assert.equal(q.pdfUrl, '');
});
