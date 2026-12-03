/* Bilimsel araştırma çekirdeği (DOM'suz, Node'da test edilir).
   Açık akademik veri tabanları: OpenAlex (genel, her alan) ve Europe PMC (biyomedikal, tam metin).
   İkisi de anahtarsız ve tarayıcıdan çağrılabilir (CORS). Kişisel bilgi (e-posta vb.) hiçbir isteğe eklenmez.
   Dürüstlük kuralları:
   - Cevaptaki her atıf, gerçekten bulunan bir makaleye bağlanır; listede olmayan numara silinir ve sayılır.
   - Modelin kendi yazdığı kaynakça atılır (uydurma kaynak riski); kaynaklar veri tabanı kayıtlarından gösterilir.
   - "Doğrulandı" işareti yalnız veri tabanı kaydı olan (DOI ya da PubMed kimliği bulunan) makaleye konur. */

export const OPENALEX = 'https://api.openalex.org/works';
export const EUROPEPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';

export const MODES = {
  fast: { label: 'Hızlı', queries: 2, perQuery: 6, dbs: ['openalex'], papers: 8, fullText: 0 },
  deep: { label: 'Derin', queries: 3, perQuery: 8, dbs: ['openalex', 'europepmc'], papers: 14, fullText: 3 },
};

const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
export const cleanDoi = (d) => String(d || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').toLowerCase();
/* dış kayıtlardan gelen adresler yalnız http(s) ise kullanılır (javascript: vb. bağlantıya giremez) */
const safeHttp = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
const normTitle = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 90);

/** OpenAlex'in ters dizinli özetini düz metne çevirir */
export function invertAbstract(inv) {
  if (!inv || typeof inv !== 'object') return '';
  const words = [];
  for (const [w, pos] of Object.entries(inv)) for (const p of pos || []) if (Number.isInteger(p) && p >= 0 && p < 20000) words[p] = w;
  return words.filter((w) => w != null).join(' ');
}

const lastName = (full) => {
  const s = String(full || '').replace(/\s+/g, ' ').trim(); if (!s) return '';
  if (s.includes(',')) return s.split(',')[0].trim(); /* "Smith, John" */
  const parts = s.split(' ');
  /* "van der Berg" gibi ekleri soyadına kat */
  let i = parts.length - 1; while (i > 0 && /^(?:van|von|der|den|de|del|della|da|di|du|la|le|bin|al|el|ter)$/i.test(parts[i - 1])) i--;
  return parts.slice(i).join(' ');
};

/** OpenAlex "work" kaydı → ortak makale biçimi */
export function normOpenAlex(w) {
  if (!w || typeof w !== 'object') return null;
  const title = stripTags(w.title || w.display_name);
  if (!title) return null;
  const authors = (w.authorships || []).map((a) => a?.author?.display_name).filter(Boolean);
  const best = w.best_oa_location || {}, prim = w.primary_location || {};
  const oaUrl = w.open_access?.oa_url || '';
  const pdfUrl = safeHttp(best.pdf_url || prim.pdf_url || (/\.pdf(?:$|[?#])/i.test(oaUrl) ? oaUrl : ''));
  const pmcRaw = String(w.ids?.pmcid || ''), pmcNum = pmcRaw.match(/(\d{4,})\/?$/)?.[1];
  const pmcid = (pmcRaw.match(/PMC\d+/i)?.[0] || (pmcNum ? 'PMC' + pmcNum : '')).toUpperCase();
  const pmid = String(w.ids?.pmid || '').match(/(\d{4,})\/?$/)?.[1] || '';
  const doi = cleanDoi(w.doi || w.ids?.doi);
  return {
    title,
    authors,
    last: authors.map(lastName),
    year: Number(w.publication_year) || null,
    venue: stripTags(prim.source?.display_name || best.source?.display_name || w.host_venue?.display_name || ''),
    doi,
    pmid,
    pmcid,
    url: doi ? `https://doi.org/${encodeURI(doi)}` : safeHttp(prim.landing_page_url) || safeHttp(best.landing_page_url) || safeHttp(w.id),
    pdfUrl,
    oa: Boolean(w.open_access?.is_oa || best.is_oa || pdfUrl),
    fullText: Boolean(pdfUrl || pmcid),
    abstract: invertAbstract(w.abstract_inverted_index),
    cited: Number(w.cited_by_count) || 0,
    type: w.type || '',
    dbs: ['OpenAlex'],
  };
}

/** Europe PMC "core" kaydı → ortak makale biçimi */
export function normEuropePmc(r) {
  if (!r || typeof r !== 'object') return null;
  const title = stripTags(r.title).replace(/\.$/, '');
  if (!title) return null;
  const list = r.authorList?.author || [];
  let authors = list.map((a) => a.fullName || [a.firstName, a.lastName].filter(Boolean).join(' ') || a.collectiveName).filter(Boolean);
  let last = list.map((a) => a.lastName || lastName(a.fullName || a.collectiveName)).filter(Boolean);
  if (!authors.length && r.authorString) { authors = String(r.authorString).replace(/\.$/, '').split(/,\s*/).filter(Boolean); last = authors.map((a) => a.split(' ')[0]); }
  const urls = r.fullTextUrlList?.fullTextUrl || [];
  const oaPdf = urls.find((u) => /pdf/i.test(u.documentStyle) && /open|free/i.test(u.availability || ''));
  const pmcid = String(r.pmcid || '').toUpperCase();
  const doi = cleanDoi(r.doi);
  const pdfUrl = safeHttp(oaPdf?.url) || (/^PMC\d+$/.test(pmcid) && r.hasPDF === 'Y' ? `https://europepmc.org/articles/${pmcid}?pdf=render` : '');
  return {
    title,
    authors,
    last,
    year: Number(r.pubYear) || null,
    venue: stripTags(r.journalInfo?.journal?.title || r.journalTitle || r.bookOrReportDetails?.publisher || ''),
    doi,
    pmid: r.pmid ? String(r.pmid) : '',
    pmcid,
    url: doi ? `https://doi.org/${encodeURI(doi)}` : /^PMC\d+$/.test(pmcid) ? `https://europepmc.org/article/PMC/${pmcid}` : /^\d+$/.test(String(r.pmid || '')) ? `https://europepmc.org/article/MED/${r.pmid}` : '',
    pdfUrl,
    oa: r.isOpenAccess === 'Y' || Boolean(oaPdf),
    fullText: Boolean(pdfUrl || (pmcid && r.inPMC === 'Y')),
    abstract: stripTags(r.abstractText),
    cited: Number(r.citedByCount) || 0,
    type: (r.pubTypeList?.pubType || [])[0] || '',
    dbs: ['Europe PMC'],
  };
}

const keyOf = (p) => (p.doi ? 'doi:' + p.doi : p.pmid ? 'pmid:' + p.pmid : 'title:' + normTitle(p.title));

/** Listeleri sıra sıra (her listenin en alakalısı önce) birleştirir; aynı makale tek kayıt olur, alanlar tamamlanır */
export function mergePapers(lists) {
  const out = [], seen = new Map();
  const tkey = new Map();
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) {
    const p = l[i]; if (!p) continue;
    const k = keyOf(p), tk = 'title:' + normTitle(p.title);
    const prev = seen.get(k) || tkey.get(tk);
    if (prev) {
      for (const f of ['doi', 'pmid', 'pmcid', 'venue', 'pdfUrl', 'abstract', 'year', 'type']) if (!prev[f] && p[f]) prev[f] = p[f];
      if ((p.abstract || '').length > (prev.abstract || '').length + 80) prev.abstract = p.abstract;
      if (!prev.authors.length && p.authors.length) { prev.authors = p.authors; prev.last = p.last; }
      prev.oa = prev.oa || p.oa; prev.fullText = prev.fullText || p.fullText; prev.cited = Math.max(prev.cited, p.cited);
      for (const d of p.dbs) if (!prev.dbs.includes(d)) prev.dbs.push(d);
      if (!prev.url.includes('doi.org') && prev.doi) prev.url = `https://doi.org/${prev.doi}`;
      seen.set(keyOf(prev), prev);
      continue;
    }
    const c = { ...p, authors: [...p.authors], last: [...p.last], dbs: [...p.dbs] };
    out.push(c); seen.set(k, c); tkey.set(tk, c);
  }
  return out;
}

/** Doğrulanmış kayıt: veri tabanında kimliği (DOI ya da PubMed) olan makale */
export const verified = (p) => Boolean(p && (p.doi || p.pmid));

/** "Smith, 2020" · "Smith ve Lee, 2020" · "Smith ve ark., 2020" */
export function authorYear(p) {
  const L = (p?.last || []).filter(Boolean), y = p?.year || 't.y.';
  if (!L.length) return `${clip(p?.title || 'Anonim', 28)}, ${y}`;
  if (L.length === 1) return `${L[0]}, ${y}`;
  if (L.length === 2) return `${L[0]} ve ${L[1]}, ${y}`;
  return `${L[0]} ve ark., ${y}`;
}
/** Kart için kısa yazar satırı: "Smith ve ark." */
export function authorsShort(p) {
  const A = p?.authors || [];
  if (!A.length) return 'Yazar bilgisi yok';
  if (A.length === 1) return A[0];
  if (A.length === 2) return `${A[0]} ve ${A[1]}`;
  return `${A[0]} ve ark.`;
}

/* ------------ Atıf biçimleri ------------ */
const initials = (full) => {
  const s = String(full || '').trim(); if (!s) return '';
  const ln = lastName(s); const first = s.includes(',') ? s.split(',').slice(1).join(' ') : s.slice(0, s.length - ln.length);
  const ini = first.trim().split(/[\s.-]+/).filter(Boolean).map((x) => x[0].toUpperCase() + '.').join(' ');
  return ini ? `${ln}, ${ini}` : ln;
};
/** APA 7 (yaklaşık; 20'den çok yazarda ilk 19 + … + son) */
export function citeAPA(p) {
  const A = (p.authors || []).map(initials);
  let au = '';
  if (A.length === 1) au = A[0];
  else if (A.length > 1 && A.length <= 20) au = A.slice(0, -1).join(', ') + ', & ' + A[A.length - 1];
  else if (A.length > 20) au = A.slice(0, 19).join(', ') + ', … ' + A[A.length - 1];
  const t = p.title.replace(/\.$/, '');
  return `${au ? au + ' ' : ''}(${p.year || 't.y.'}). ${t}.${p.venue ? ` ${p.venue}.` : ''}${p.doi ? ` https://doi.org/${p.doi}` : p.url ? ` ${p.url}` : ''}`.replace(/\s+/g, ' ').trim();
}
const bibKey = (p) => `${(p.last?.[0] || 'anon').normalize('NFKD').replace(/[^A-Za-z]/g, '').toLowerCase() || 'anon'}${p.year || ''}${(normTitle(p.title).split(' ').find((w) => w.length > 3) || '').replace(/[^a-z]/g, '')}`;
const bibEsc = (s) => String(s || '').replace(/[{}\\]/g, '').replace(/([&%$#_])/g, '\\$1');
export function citeBibTeX(p) {
  const f = [
    ['title', `{${bibEsc(p.title)}}`],
    ['author', `{${(p.authors || []).map((a) => bibEsc(a.includes(',') ? a : `${lastName(a)}, ${a.slice(0, a.length - lastName(a).length).trim()}`.replace(/,\s*$/, ''))).join(' and ')}}`],
    p.venue && ['journal', `{${bibEsc(p.venue)}}`],
    p.year && ['year', `{${p.year}}`],
    p.doi && ['doi', `{${p.doi}}`],
    p.url && ['url', `{${p.url}}`],
  ].filter(Boolean);
  return `@article{${bibKey(p)},\n${f.map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`;
}
export function citeRIS(p) {
  return ['TY  - JOUR', `TI  - ${p.title}`, ...(p.authors || []).map((a) => `AU  - ${a}`), p.year && `PY  - ${p.year}`, p.venue && `JO  - ${p.venue}`, p.doi && `DO  - ${p.doi}`, p.url && `UR  - ${p.url}`, 'ER  - '].filter(Boolean).join('\n');
}

/* ------------ Sorgu planı ------------ */
const FILLER = /(?<![\p{L}\p{N}])(?:bilimsel(?:\s+olarak)?|akademik|makale(?:ler)?(?:i|ini|leri)?|literatür(?:ü)?|tarama(?:sı)?|araştırma(?:lar)?|araştır(?:ır)?\s*(?:mısın|mısın)?|çalışma(?:lar)?|kaynak(?:lar)?|bul(?:ur)?(?:\s*musun)?|ara(?:r)?(?:\s*mısın)?|hakkında(?:ki)?|ile\s+ilgili|konusunda(?:ki)?|bana|lütfen|bir|neler|nedir|ne\s+diyor|ne\s+söylüyor|söyle|anlat|özetle|göster|ver|paper(?:s)?|studies|research|literature|find|search|about|on)(?![\p{L}\p{N}])/giu;
/** Modelsiz yedek: sorudan anahtar kelime sorgusu (yönlendirme sözcükleri atılır) */
export function coreQuery(text) {
  const s = String(text || '').replace(/[?!.;:"“”'’()[\]{}]/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  return s.split(' ').filter((w) => w.length > 1 || /\d/.test(w)).slice(0, 12).join(' ') || String(text || '').trim().slice(0, 120);
}
/** Modelin döndürdüğü sorgu listesini ayıklar (JSON dizi ya da satır satır); geçersizse [] */
export function parseQueries(raw, n) {
  const s = String(raw || '');
  let arr = [];
  const m = s.match(/\[[\s\S]*?\]/);
  if (m) { try { const j = JSON.parse(m[0]); if (Array.isArray(j)) arr = j; } catch {} }
  /* JSON yoksa yalnız liste biçimindeki satırlar (madde, numara ya da tırnak): "Üzgünüm…" gibi sohbet cümlesi sorgu olmaz */
  if (!arr.length) arr = s.split('\n').filter((l) => /^\s*(?:[-*•]|\d+[.)]|["“])/.test(l)).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^["'“]|["'”]$/g, '').trim());
  const out = [];
  for (const q of arr) {
    const t = String(q || '').replace(/\s+/g, ' ').trim();
    if (t.length < 3 || t.length > 160 || /[{}<>]/.test(t)) continue;
    if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= n) break;
  }
  return out;
}
export function queryPrompt(question, n, context = '') {
  return [
    { role: 'system', content: `Akademik veri tabanında (OpenAlex) arama için ${n} kısa İngilizce anahtar kelime sorgusu üret. Her sorgu 2-6 kelime olsun; biri sorunun doğrudan karşılığı, diğerleri eş anlamlı ya da daha dar/genel ifade (ör. "review" ya da "meta-analysis" ekli). YALNIZCA JSON dizi yaz, açıklama yazma. Örnek: ["sleep deprivation memory", "sleep loss memory consolidation meta-analysis"]` },
    { role: 'user', content: (context ? `Önceki konu: ${clip(context, 300)}\n` : '') + `Soru: ${clip(question, 400)}` },
  ];
}

/* ------------ Arama ------------ */
async function getJson(fetchFn, url, signal) {
  const r = await fetchFn(url, { signal, headers: { Accept: 'application/json' } });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  return r.json();
}
export function openAlexUrl(q, n) {
  const u = new URL(OPENALEX);
  u.searchParams.set('search', q);
  u.searchParams.set('per-page', String(n));
  u.searchParams.set('filter', 'type:article|review|preprint|book-chapter');
  u.searchParams.set('select', 'id,doi,title,display_name,publication_year,authorships,primary_location,best_oa_location,open_access,abstract_inverted_index,cited_by_count,type,ids');
  return u.toString();
}
export function europePmcUrl(q, n) {
  const u = new URL(EUROPEPMC + '/search');
  u.searchParams.set('query', q);
  u.searchParams.set('format', 'json');
  u.searchParams.set('resultType', 'core');
  u.searchParams.set('pageSize', String(n));
  return u.toString();
}
export async function searchOpenAlex(q, { n = 6, signal, fetchFn = fetch } = {}) {
  const j = await getJson(fetchFn, openAlexUrl(q, n), signal);
  return { count: Number(j?.meta?.count) || 0, papers: (j?.results || []).map(normOpenAlex).filter(Boolean) };
}
export async function searchEuropePmc(q, { n = 6, signal, fetchFn = fetch } = {}) {
  const j = await getJson(fetchFn, europePmcUrl(q, n), signal);
  return { count: Number(j?.hitCount) || 0, papers: (j?.resultList?.result || []).map(normEuropePmc).filter(Boolean) };
}
/** Europe PMC açık erişim tam metni (JATS XML) → düz metin; başlık ve kaynakça hariç gövde */
export function jatsText(xml, max = 4000) {
  const s = String(xml || '');
  const body = s.match(/<body[\s>][\s\S]*<\/body>/i)?.[0] || '';
  return clip(stripTags(body.replace(/<(?:table-wrap|fig|disp-formula|ref-list)[\s\S]*?<\/(?:table-wrap|fig|disp-formula|ref-list)>/gi, ' ').replace(/<\/(?:p|title|sec)>/gi, '. ')), max);
}
export async function fullTextEuropePmc(pmcid, { signal, fetchFn = fetch, max = 4000 } = {}) {
  const r = await fetchFn(`${EUROPEPMC}/${encodeURIComponent(pmcid)}/fullTextXML`, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return jatsText(await r.text(), max);
}

/* ------------ Cevap ------------ */
/** Modele giden makale listesi; bütçeye sığacak kadar özet kırpılır */
export function paperBlock(papers, { budget = 9000, full = {} } = {}) {
  const per = Math.max(240, Math.floor(budget / Math.max(1, papers.length)) - 160);
  return papers.map((p, i) => {
    const head = `[${i + 1}] ${authorYear(p)}. ${p.title}.${p.venue ? ` ${p.venue}.` : ''}${p.type ? ` (${p.type})` : ''}`;
    const ft = full[i] ? `\nTam metinden: ${clip(full[i], Math.round(per * 1.6))}` : '';
    return `${head}\nÖzet: ${p.abstract ? clip(p.abstract, per) : '(özet yok; yalnız başlığa dayanabilirsin)'}${ft}`;
  }).join('\n\n');
}
export const ANSWER_RULES = 'Sen titiz bir bilimsel araştırma yardımcısısın. YALNIZCA aşağıdaki makale bilgilerine dayanarak Türkçe cevap ver.\n'
  + 'Biçim: önce soruya 1-2 cümlelik doğrudan cevap; sonra "## " ile başlayan 2-4 kısa bölüm (ör. ## Bulgular, ## Nasıl açıklanıyor, ## Sınırlılıklar), bölümlerde kısa maddeler.\n'
  + 'Her iddianın sonuna dayandığı makalenin numarasını köşeli parantezle yaz: [1] ya da [2][5]. Listede olmayan numara, yazar ya da çalışma uydurma.\n'
  + 'Özetlerde olmayan sayı ya da sonucu yazma. Kanıt zayıf, az ya da çelişkiliyse bunu açıkça söyle. Kaynakça bölümü yazma; kaynakları Class kendisi gösterir.';
export function answerPrompt(question, papers, opts = {}) {
  return [
    { role: 'system', content: `${ANSWER_RULES}\n\nMAKALELER:\n${paperBlock(papers, opts)}` },
    ...(opts.history || []),
    { role: 'user', content: question },
  ];
}

/** Atıfları denetler: [1, 3] → [1][3], [2-4] → [2][3][4]; listede olmayan numaralar silinir; modelin kaynakçası atılır */
export function linkCitations(text, n) {
  let s = String(text || '');
  let refsDropped = false;
  const cut = s.search(/^\s*(?:#{1,4}\s*)?(?:\*\*)?\s*(?:kaynakça|kaynaklar|referanslar|references|bibliography)\s*(?:\*\*)?\s*:?\s*$/im);
  if (cut > 0) { s = s.slice(0, cut).trimEnd(); refsDropped = true; }
  let bad = 0; const used = new Set();
  s = s.replace(/\[(\d{1,3}(?:\s*(?:[,;]|[-–])\s*\d{1,3})*)\]/g, (all, inner) => {
    const nums = [];
    for (const part of inner.split(/\s*[,;]\s*/)) {
      const r = part.split(/\s*[-–]\s*/).map(Number);
      if (r.length === 2 && r[1] >= r[0] && r[1] - r[0] < 12) for (let k = r[0]; k <= r[1]; k++) nums.push(k);
      else nums.push(r[0]);
    }
    const ok = nums.filter((k) => k >= 1 && k <= n); bad += nums.length - ok.length;
    ok.forEach((k) => used.add(k));
    return [...new Set(ok)].map((k) => `[${k}]`).join('');
  });
  return { text: s.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' '), bad, used: [...used].sort((a, b) => a - b), refsDropped };
}

/** Modelsiz özet: yalnız bulunan makaleler (sentez yazılmaz, uydurma olmaz) */
export function noModelText(papers, question) {
  if (!papers.length) return `“${clip(question, 120)}” için makale bulunamadı. Daha genel ya da İngilizce anahtar kelimelerle yeniden dene.`;
  return `Model bağlı olmadığı için sentez yazılmadı; bulunan makaleler aşağıda. Bir model seçip “Devam sorusu” sorarsan bu makalelere dayanarak özetlerim.\n\n${papers.slice(0, 6).map((p, i) => `- ${p.title} [${i + 1}]`).join('\n')}`;
}

/**
 * Araştırmanın tamamı. Ağ ve model çağrıları enjekte edilir (test edilebilir).
 * complete(messages, {signal}) → metin; yoksa sentez yazılmaz.
 * onStep(step) her arama başlayınca/bitince çağrılır (arayüz canlı gösterir).
 */
export async function research(question, { mode = 'fast', fetchFn = fetch, complete = null, stream = null, signal, onStep = () => {}, onPhase = () => {}, onPapers = () => {}, budget = 9000, context = '', history = [] } = {}) {
  const M = MODES[mode] || MODES.fast;
  const steps = [];
  onPhase('plan');
  let queries = [];
  if (complete) {
    try { queries = parseQueries(await complete(queryPrompt(question, M.queries, context), { signal, maxTokens: 160, temperature: 0.2 }), M.queries); } catch (e) { if (signal?.aborted) throw e; }
  }
  /* modelin İngilizce sorguları önce (veri tabanları çoğunlukla İngilizce); sorudan çıkan anahtar kelimeler yalnız yer kalırsa */
  const core = coreQuery(question);
  if (queries.length < M.queries && !queries.some((q) => q.toLowerCase() === core.toLowerCase())) queries.push(core);
  queries = queries.slice(0, M.queries);
  if (!complete && mode === 'deep' && queries.length < 2) queries.push(`${core} review`);
  onPhase('search');
  const jobs = [];
  for (const q of queries) for (const db of M.dbs) {
    const st = { db: db === 'openalex' ? 'OpenAlex' : 'Europe PMC', q, count: null, got: 0, err: '' };
    steps.push(st); onStep(st, steps);
    const t0 = Date.now();
    const fn = db === 'openalex' ? searchOpenAlex : searchEuropePmc;
    jobs.push(fn(q, { n: M.perQuery, signal, fetchFn }).then((r) => { st.count = r.count; st.got = r.papers.length; st.ms = Date.now() - t0; onStep(st, steps); return r.papers; })
      .catch((e) => { if (signal?.aborted) throw e; st.err = e?.status ? `HTTP ${e.status}` : /fetch|network|load/i.test(String(e?.message)) ? 'bağlantı yok' : String(e?.message || e).slice(0, 60); st.ms = Date.now() - t0; onStep(st, steps); return []; }));
  }
  const lists = await Promise.all(jobs);
  const papers = mergePapers(lists).slice(0, M.papers);
  onPapers(papers);
  const allFailed = steps.length && steps.every((s) => s.err);
  const full = {};
  if (M.fullText && papers.length) {
    onPhase('fulltext');
    const want = papers.map((p, i) => [p, i]).filter(([p]) => p.pmcid && p.oa).slice(0, M.fullText);
    await Promise.all(want.map(async ([p, i]) => {
      const st = { db: 'Europe PMC', q: `${p.pmcid} tam metin`, count: null, got: 0, err: '', full: true };
      steps.push(st); onStep(st, steps);
      try { const t = await fullTextEuropePmc(p.pmcid, { signal, fetchFn }); if (t) { full[i] = t; st.count = 1; st.got = 1; } else st.err = 'gövde yok'; }
      catch (e) { if (signal?.aborted) throw e; st.err = 'alınamadı'; }
      onStep(st, steps);
    }));
  }
  let answer = '', bad = 0, refsDropped = false, wrote = false, used = [];
  if (allFailed) answer = 'Akademik veri tabanlarına ulaşılamadı (internet yok ya da servis yanıt vermedi). Bağlantı gelince yeniden dene.';
  else if (!papers.length) answer = noModelText(papers, question);
  else if (complete || stream) {
    onPhase('write');
    const msgs = answerPrompt(question, papers, { budget, full, history });
    const raw = stream ? await stream(msgs, { signal }) : await complete(msgs, { signal });
    const l = linkCitations(raw, papers.length);
    answer = l.text; bad = l.bad; refsDropped = l.refsDropped; wrote = true; used = l.used;
  } else answer = noModelText(papers, question);
  return { mode, question, queries, steps, papers, answer, bad, refsDropped, wrote, used, fullTextUsed: Object.keys(full).length };
}

/* ------------ Niyet ------------ */
const SCI_RX = /(?:bilimsel(?:\s+olarak)?\s+(?:araştır|incele|kanıt)|(?:makale|literatür|akademik\s+(?:yayın|kaynak|çalışma)|bilimsel\s+(?:kaynak|çalışma|makale|yayın|kanıt|araştırma))(?:lar|ler)?(?:[ıiuü]|y[ıiuü]|n[ıiuü])?\s+(?:ara|bul|tara|araştır|getir|göster|listele|öner)|literatür\s+tarama(?:sı)?|(?:makaleler|araştırmalar|çalışmalar|bilim|literatür)\s+(?:ne\s+diyor|ne\s+söylüyor|neler\s+söylüyor)|(?:pubmed|openalex|europe\s*pmc|google\s+scholar)['’]?(?:da|de|ta|te)?\s+(?:\S+\s+){0,6}?(?:ara|bul|tara)\s*[.!?]*$)/i;
const DEEP_RX = /(?<![\p{L}])(?:derin(?:lemesine)?|kapsamlı|ayrıntılı|detaylı|sistematik)(?![\p{L}])/iu;
/** Yazılan cümle bilimsel araştırma istiyorsa 'fast' | 'deep', değilse null */
export function sciIntent(t) {
  const s = String(t || '').trim();
  if (!s || s.length > 400 || !SCI_RX.test(s)) return null;
  return DEEP_RX.test(s) ? 'deep' : 'fast';
}
