const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rxEscape = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const make = (id, label, ext, keywords, decl, options = {}) => ({ id, label, ext, keywords, decl, hash: !!options.hash, slash: options.slash !== false });

export const LANGUAGES = [
  make('ruby', 'Ruby', ['rb', 'rake', 'gemspec'], ['BEGIN', 'END', 'alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else', 'elsif', 'end', 'ensure', 'false', 'for', 'if', 'in', 'module', 'next', 'nil', 'not', 'or', 'redo', 'rescue', 'retry', 'return', 'self', 'super', 'then', 'true', 'undef', 'unless', 'until', 'when', 'while', 'yield', 'attr_accessor', 'require', 'puts'], /^\s*(?:class|module|def|attr_accessor|require|private|protected|public)\b/, { hash: true, slash: false }),
  make('python', 'Python', ['py', 'pyw'], ['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield', 'print', 'self'], /^\s*(?:class|def|async\s+def|import|from|@)\b/, { hash: true, slash: false }),
  make('java', 'Java', ['java'], ['abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'record', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'System', 'String'], /^\s*(?:package|import|(?:public|private|protected|abstract|final|static|sealed)?\s*(?:class|interface|enum|record)\b|(?:public|private|protected|static|final|abstract|synchronized|native|default)\b.*\()/),
  make('javascript', 'JavaScript', ['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'], ['async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield', 'console', 'window', 'document'], /^\s*(?:(?:export|default|async|declare)\s+)*(?:function|class|const|let|var|import|interface|type|enum)\b/),
  make('go', 'Go', ['go'], ['append', 'break', 'case', 'chan', 'close', 'const', 'continue', 'copy', 'default', 'defer', 'delete', 'else', 'fallthrough', 'false', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'iota', 'len', 'make', 'map', 'new', 'nil', 'package', 'panic', 'print', 'println', 'range', 'recover', 'return', 'select', 'struct', 'switch', 'true', 'type', 'var'], /^\s*(?:package|import|func|type|var|const)\b/),
];

const byId = (id) => LANGUAGES.find((l) => l.id === id) || null;

export function detectLanguage(name = '', text = '') {
  const ext = String(name).split('.').pop().toLowerCase();
  const match = LANGUAGES.find((l) => l.ext.includes(ext));
  if (match) return match;
  const head = String(text).slice(0, 1200);
  if (/^\s*#!\s*\/usr\/bin\/env\s+python/i.test(head) || /^\s*#!\s*.*python\d*\s*$/im.test(head)) return byId('python');
  if (/^\s*#!\s*\/usr\/bin\/env\s+ruby/i.test(head) || /^\s*#!\s*.*ruby\s*$/im.test(head)) return byId('ruby');
  if (/^\s*package\s+\w+\s*$/m.test(head) && /\bfunc\b/.test(head)) return byId('go');
  if (/\b(?:public\s+)?(?:final\s+)?class\s+\w+/.test(head) && /\b(?:public|private|static|void|int)\b/.test(head)) return byId('java');
  if (/\b(?:function|const|let|import|export|class)\b/.test(head) && /[;{}]/.test(head)) return byId('javascript');
  return null;
}

const braceDelta = (line) => {
  let n = 0, quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{' || ch === '(' || ch === '[') n++;
    else if (ch === '}' || ch === ')' || ch === ']') n--;
  }
  return n;
};

const splitBlock = (block, max) => {
  if (block.length <= max) return [block];
  const out = [];
  let cur = '';
  for (const line of block.split('\n')) {
    if (cur && cur.length + line.length + 1 > max) { out.push(cur.trimEnd()); cur = ''; }
    cur += (cur ? '\n' : '') + line;
  }
  if (cur.trim()) out.push(cur.trimEnd());
  return out;
};

export function chunkCode(text, max = 900, language) {
  const lang = typeof language === 'string' ? byId(language) : language;
  const src = String(text ?? '').replace(/\r/g, '');
  if (!lang) return src.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean);
  const blocks = [];
  let cur = [], depth = 0;
  const flush = () => { if (cur.length) blocks.push(cur.join('\n')); cur = []; };
  for (const line of src.split('\n')) {
    const atTop = depth <= 0;
    if (atTop && cur.length && lang.decl.test(line)) flush();
    cur.push(line);
    depth = Math.max(0, depth + braceDelta(line));
    if (atTop && cur.join('\n').length >= max) flush();
  }
  flush();
  return blocks.flatMap((b) => splitBlock(b, max)).filter((b) => b.trim());
}

const tokenPattern = (lang) => {
  const strings = '(`(?:\\\\.|[^`\\\\])*`|"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\')';
  const comments = [...(lang.hash ? ['#[^\\n]*'] : []), ...(lang.slash ? ['\\/\\/[^\\n]*', '\\/\\*[\\s\\S]*?\\*\\/'] : [])];
  const keyword = lang.keywords.map(rxEscape).join('|');
  return new RegExp(`${strings}|(${comments.join('|') || '(?!)'})|(\\b(?:${keyword})\\b)|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b[A-Za-z_$][\\w$]*(?=\\s*\\())`, 'g');
};

export function highlightCode(text, language) {
  const lang = typeof language === 'string' ? byId(language) : language;
  const src = String(text ?? '');
  if (!lang) return escapeHtml(src);
  const rx = tokenPattern(lang);
  let out = '', last = 0;
  for (const m of src.matchAll(rx)) {
    out += escapeHtml(src.slice(last, m.index));
    const cls = m[1] ? 'tkStr' : m[2] ? 'tkCom' : m[3] ? 'tkKey' : m[4] ? 'tkNum' : 'tkFn';
    out += `<span class="${cls}">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(src.slice(last));
}

export function codeHtml(text, language, filename = '') {
  const lang = typeof language === 'string' ? byId(language) : language;
  const label = lang?.label || 'Kod';
  return `<section class="codeBlock" data-lang="${escapeHtml(label)}"><div class="codeHead"><b>${escapeHtml(label)}</b><span>${escapeHtml(filename)}</span></div><pre><code>${highlightCode(text, lang)}</code></pre></section>`;
}

export function codeStats(text, language) {
  const lang = typeof language === 'string' ? byId(language) : language;
  const lines = String(text ?? '').split('\n');
  return {
    lines: lines.length,
    chars: String(text ?? '').length,
    declarations: lang ? lines.filter((l) => lang.decl.test(l)).map((l) => l.trim().slice(0, 120)).slice(0, 30) : [],
  };
}
