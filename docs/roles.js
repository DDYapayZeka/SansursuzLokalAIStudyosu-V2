/* Yerel sohbet şablonları için rol düzeni.
   Gemma gibi modellerin Jinja şablonları rolleri sıkı ister: kullanıcı / asistan / kullanıcı / asistan…
   Sıra bozulunca "Conversation roles must alternate user/assistant/user/assistant/..." hatası verir;
   Gemma 2 gibi bazıları "system" rolünü hiç kabul etmez.
   Class ise bazen art arda iki asistan mesajı (stüdyo sonucu + cevap), asistanla başlayan bir geçmiş ya da
   ortada ikinci bir system mesajı (web araması sonuçları) gönderebiliyor. Bu modül iletiyi her şablonun
   kabul edeceği biçime getirir:
   - system mesajlarının metni ilk kullanıcı mesajının başına eklenir (foldSystem açıksa; kapalıysa başta tek system kalır),
   - "tool" ve bilinmeyen roller kullanıcı mesajı sayılır,
   - boş mesajlar atılır, art arda gelen aynı rol mesajları birleştirilir,
   - ileti her zaman kullanıcıyla başlar ve kullanıcıyla biter. */
const asText = (c) => (Array.isArray(c) ? c.filter((p) => p && p.type === 'text').map((p) => p.text || '').join('\n') : c == null ? '' : String(c));
const join = (a, b) => {
  if (Array.isArray(a) || Array.isArray(b)) {
    const parts = (x) => (Array.isArray(x) ? x : x ? [{ type: 'text', text: String(x) }] : []);
    return [...parts(a), ...parts(b)];
  }
  return a && b ? `${a}\n\n${b}` : a || b || '';
};
const isEmpty = (c) => (Array.isArray(c) ? !c.length : !String(c ?? '').trim());

export function alternateRoles(messages, { foldSystem = true } = {}) {
  const sys = []; const out = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m) continue;
    const content = m.content ?? '';
    if (m.role === 'system') { const t = asText(content).trim(); if (t) sys.push(t); continue; }
    if (isEmpty(content)) continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = join(last.content, content);
    else out.push({ role, content });
  }
  if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', content: 'Merhaba.' });
  if (out[out.length - 1].role !== 'user') out.push({ role: 'user', content: 'Devam et.' });
  if (sys.length) {
    const s = sys.join('\n\n');
    if (foldSystem) out[0] = { role: 'user', content: join(s, out[0].content) };
    else out.unshift({ role: 'system', content: s });
  }
  return out;
}

/* Yerel bir OpenAI uyumlu sunucu mu (LM Studio, Ollama, llama-server)? Bunlar da şablonu yerelde uygular. */
export const isLocalBase = (base) => /^https?:\/\/(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?(\/|$)/i.test(String(base || ''));

if (typeof window !== 'undefined') window.ClassRoles = { alternateRoles, isLocalBase };
