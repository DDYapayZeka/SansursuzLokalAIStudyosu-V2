/* Komut sözcüklerinde Türkçe karakter onarımı (saf, DOM'suz; Node'da test edilir).
   Telefonda çoğu kişi "gorsel ciz", "fotoyu siyah beyaz yap", "ozet cikar" diye yazar; yönlendirici kuralları ise
   "görsel çiz" bekler. Bu modül yalnız yönlendirmede geçen sözcükleri (kök + bilinen ekler) onarır:
   - Sözlükte olmayan sözcüklere dokunmaz ("dondurma", özel adlar, konu sözcükleri olduğu gibi kalır).
   - Zaten Türkçe karakter içeren sözcüğe dokunmaz (kullanıcı Türkçe klavyeyle yazmış demektir).
   - Sık yazım hatalarını da düzeltir: "deistir" → "değiştir", "olsutur" → "oluştur".
   Ekler ünlü uyumuyla üretilir: I = ı/i/u/ü, A = a/e. */

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u', Ç: 'c', Ğ: 'g', İ: 'i', I: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
export const foldTr = (s) => String(s ?? '').replace(/[çğıöşüâîûÇĞİIÖŞÜ]/g, (c) => FOLD[c]).toLowerCase();

const VOWELS = 'aeıioöuü';
const lastVowel = (w) => { for (let i = w.length - 1; i >= 0; i--) if (VOWELS.includes(w[i])) return w[i]; return 'e'; };
/** Ek kalıbını kökün son ünlüsüne göre yazar: "sInI" + "görsel" → "sini", + "şarkı" → "sını" */
function harmony(stem, tpl) {
  let out = '', v = lastVowel(stem);
  for (const ch of tpl) {
    let c = ch;
    if (ch === 'I') c = 'aı'.includes(v) ? 'ı' : 'ei'.includes(v) ? 'i' : 'ou'.includes(v) ? 'u' : 'ü';
    else if (ch === 'A') c = 'aıou'.includes(v) ? 'a' : 'e';
    out += c;
    if (VOWELS.includes(c)) v = c;
  }
  return out;
}

/* Fiil ekleri: emir, kibar soru, istek, geniş zaman, mastar */
const VERB_SFX = ['', 'Ir', 'Ar', 'r', 'In', 'InIz', 'sAnA', 'sAnIzA', 'yIn', 'AbilIr', 'yAbilIr', 'mAk', 'mAsInI', 'mA', 'Iyor', 'IyorsIn', 'Ayim', 'yAyIm', 'AlIm', 'yAlIm', 'dIm', 'dI', 'sIn', 'AcAk', 'yAcAk', 'ArmIsIn', 'IrmIsIn', 'rmIsIn'];
/* İsim ekleri: belirtme, iyelik, çoğul, yönelme, bulunma */
const NOUN_SFX = ['', 'I', 'yI', 'sI', 'nI', 'sInI', 'InI', 'lAr', 'lArI', 'lArInI', 'A', 'yA', 'sInA', 'dA', 'DA', 'lI', 'sIz', 'ImI', 'Im', 'In', 'mI'];

/* Doğru yazımlar. f: fiil kökü, n: isim kökü, w: yalnız bu biçim (ek almaz). Yumuşama gereken kökler iki biçimle yazılır. */
const LEX = {
  f: ['çiz', 'oluştur', 'üret', 'hazırla', 'göster', 'değiştir', 'dönüştür', 'çevir', 'kaldır', 'çıkar', 'genişlet', 'büyüt', 'küçült', 'döndür', 'kırp', 'düzelt', 'düzenle', 'aydınlat', 'karart', 'netleştir', 'bulanıklaştır', 'gülümset', 'yaşlandır', 'gençleştir', 'seslendir', 'özetle', 'araştır', 'listele', 'başlat', 'aç', 'yükle', 'indir', 'dök', 'çek', 'canlandır', 'tasarla', 'bestele', 'söyle', 'öğret', 'ölçekle', 'aktar', 'gönder', 'sıkıştır', 'say', 'temizle', 'tara', 'öner', 'getir', 'düşür', 'uzat', 'tamamla', 'yaz'],
  n: ['görsel', 'görüntü', 'plan', 'fotoğraf', 'çizim', 'illüstrasyon', 'afiş', 'şarkı', 'müzik', 'müziğ', 'özet', 'zihin', 'haritas', 'harita', 'kart', 'çalışma', 'rehber', 'sınav', 'seçmeli', 'soru', 'yazı', 'metin', 'metn', 'nesne', 'arka', 'kenar', 'köşe', 'çöp', 'gölge', 'leke', 'kağıt', 'kağıd', 'kapak', 'stüdyo', 'dönüştürücü', 'araç', 'makale', 'literatür', 'kaynak', 'kaynağ', 'bilimsel', 'yayın', 'çalışmalar', 'güncelleme', 'önbellek', 'önbelleğ', 'donanım', 'bilgisayar', 'özellik', 'sürüm', 'diski', 'beyaz', 'siyah', 'ışık', 'parlaklık', 'boyut', 'piksel', 'yüzde', 'sesli', 'kısa', 'çoktan', 'sık', 'kişi', 'çocuğ', 'çocuk', 'adam', 'kadın', 'araç', 'direk', 'direğ', 'şey', 'öndeki', 'sağ', 'sol', 'üst', 'alt', 'ortadaki', 'soldaki', 'sağdaki', 'köşedeki', 'yandaki', 'arkadaki', 'istenmeyen', 'fazlalık', 'filigran', 'altyazı', 'transkripsiyon', 'yazıya', 'dosya', 'bağlantı', 'mükerrer', 'defter', 'bağlam', 'hızlı', 'derin', 'kapsamlı', 'ayrıntılı', 'sistematik', 'akademik', 'kanıt', 'çeviri', 'dil', 'ayar', 'ses', 'şablon', 'tablo', 'çizelge', 'grafik', 'hikâye', 'sayfa', 'görev', 'kod'],
  w: ['lütfen', 'şimdi', 'şöyle', 'lazım', 'detaylı', 'derinlemesine', 'kapsamlıca', 'ayrıntılıca', 'için', 'üstüne', 'üzerine', 'yüzünden', 'çünkü', 'değil', 'güzel', 'büyük', 'küçük', 'çok', 'öyle', 'böyle', 'nasıl', 'niçin', 'kaç', 'gibi', 'olarak', 'diye', 'şeklinde', 'biçiminde', 'formatında', 'Türkçe', 'yukarıdaki', 'aşağıdaki', 'aşağı', 'yukarı', 'önceki', 'sonraki', 'şarkısı', 'bilgi', 'grafiği', 'infografik', 'sss', 'stüdyosu', 'stüdyosunu', 'paneli', 'sesimi', 'kaydı', 'sohbeti', 'cevabı', 'son', 'hepsini', 'tümünü', 'yazıyı', 'metni', 'görseli', 'resmi', 'fotoyu', 'fotoğrafı', 'videoyu', 'klibi', 'müziği', 'müziğini', 'şarkıyı', 'özeti', 'özetini', 'ağaç', 'gökyüzü', 'güneş', 'deniz'],
};
/* Sık yazım hataları ve kısaltmalar: hatalı biçim (katlanmış) → doğru kök */
const TYPO = { deistir: 'değiştir', degsitir: 'değiştir', degistr: 'değiştir', olsutur: 'oluştur', olustr: 'oluştur', olusur: 'oluştur', fotogrf: 'fotoğraf', fotgraf: 'fotoğraf', gorse: 'görsel', gorsl: 'görsel', cizz: 'çiz', ozt: 'özet', kaldr: 'kaldır', cikr: 'çıkar', genislet: 'genişlet', genislt: 'genişlet', seslndir: 'seslendir', arastr: 'araştır', donustur: 'dönüştür', donstur: 'dönüştür' };

let DICT = null;
function dict() {
  if (DICT) return DICT;
  DICT = new Map();
  const put = (proper) => { const k = foldTr(proper); if (!DICT.has(k)) DICT.set(k, proper); };
  for (const s of LEX.f) for (const x of VERB_SFX) put(s + harmony(s, x.replace(/^D/, 'd')));
  for (const s of LEX.n) for (const x of NOUN_SFX) put(s + harmony(s, x.replace(/^D/, /[çfhkpsşt]$/.test(s) ? 't' : 'd')));
  for (const w of LEX.w) put(w);
  for (const [bad, good] of Object.entries(TYPO)) {
    const isVerb = LEX.f.includes(good);
    for (const x of isVerb ? VERB_SFX : NOUN_SFX) { const k = bad + foldTr(harmony(good, x.replace(/^D/, 'd'))); if (!DICT.has(k)) DICT.set(k, good + harmony(good, x.replace(/^D/, 'd'))); }
  }
  return DICT;
}

const TR_CHARS = /[çğıöşüÇĞİÖŞÜ]/;
/** "gorseli cizer misin" → "görseli çizer misin"; tanınmayan sözcükler ve Türkçe karakterli sözcükler değişmez. */
export function trRestore(text) {
  const s = String(text ?? '');
  if (!s) return s;
  const D = dict();
  return s.replace(/[A-Za-zçğıöşüÇĞİÖŞÜâîû]+/g, (w) => {
    if (TR_CHARS.test(w)) return w;
    const hit = D.get(foldTr(w));
    if (!hit || hit === w) return w;
    /* baş harf büyükse korunur */
    return /^[A-Z]/.test(w) ? hit.charAt(0).toLocaleUpperCase('tr') + hit.slice(1) : hit;
  });
}
