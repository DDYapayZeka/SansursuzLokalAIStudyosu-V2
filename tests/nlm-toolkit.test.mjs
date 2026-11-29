import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { parseRss, extractLinks, parseVtt, safeUrl, status, handleApi } from '../scripts/server/nlm-toolkit.cjs';

const runner = (script) => (cmd, args, opts, cb) => {
  const key = `${cmd} ${args.join(' ')}`;
  const out = script(key, cmd, args) || '';
  process.nextTick(() => cb(null, out, ''));
};

test('RSS ve Atom girdilerini ayrıştırır', () => {
  const rss = `<?xml version="1.0"?><rss><channel>
    <item><title>Önce &amp; Sonra</title><link>https://example.com/a?x=1&amp;y=2</link><description>Merhaba &lt;b&gt;dünya&lt;/b&gt;</description><pubDate>Tue, 01 Jan 2026 00:00:00 GMT</pubDate></item>
    <entry><title>Atom</title><link href="https://example.org/b"/><summary>Özet</summary></entry>
  </channel></rss>`;
  const items = parseRss(rss);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Önce & Sonra');
  assert.equal(items[0].url, 'https://example.com/a?x=1&y=2');
  assert.match(items[0].description, /Merhaba dünya/);
  assert.equal(items[1].url, 'https://example.org/b');
});

test('bağlantı çıkarır, filtreler ve tekrarı önler', () => {
  const text = 'A https://a.example/p?x=1 B https://a.example/p?x=1 C https://cdn.example/x.png D https://b.example/y.';
  const links = extractLinks(text, { limit: 10 });
  assert.deepEqual(links, ['https://a.example/p?x=1', 'https://b.example/y']);
  assert.deepEqual(extractLinks(text, { filter: 'b\\.example' }), ['https://b.example/y']);
});

test('VTT metnini zaman damgasıyla ve tekrarsız çevirir', () => {
  const vtt = `WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nMerhaba <i>dünya</i>\n\n00:00:04.000 --> 00:00:06.000\nMerhaba dünya\n\n00:00:07.000 --> 00:00:09.000\nİyi günler`;
  assert.equal(parseVtt(vtt), 'Merhaba dünya İyi günler');
  assert.equal(parseVtt(vtt, { timestamps: true }), '00:00:01 Merhaba dünya\n00:00:07 İyi günler');
});

test('güvenli URL yalnızca http/https kabul eder', () => {
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.throws(() => safeUrl('file:///etc/passwd'), /http\/https/);
  assert.throws(() => safeUrl('notaurl'), /Invalid URL|Geçersiz URL/);
});

test('durum yerel araçları bildirir', async () => {
  const s = await status({ runner: runner(() => 'tool 1.0') });
  assert.deepEqual({ notebooklm: s.notebooklm, ytDlp: s.ytDlp, ready: s.ready }, { notebooklm: true, ytDlp: true, ready: true });
});

test('playlist videolarını listeler ve deftere aktarır', async () => {
  const calls = [];
  const r = await handleApi('/api/nlm/youtube', { action: 'playlist', url: 'https://youtube.com/playlist?list=U1', limit: 2, notebook: 'nb1' }, {
    runner: runner((key, cmd, args) => {
      calls.push({ cmd, args });
      if (cmd === 'yt-dlp') return 'https://www.youtube.com/watch?v=a\nhttps://www.youtube.com/watch?v=b\n';
      return '{"source_id":"s1"}';
    }),
  });
  assert.equal(r.count, 2);
  assert.equal(r.imported.added, 2);
  assert.equal(r.imported.failed, 0);
  assert.ok(calls.some((c) => c.cmd === 'notebooklm' && c.args.includes('--notebook') && c.args.includes('nb1')));
});

test('YouTube arama sonuçlarını JSON satırlarından okur', async () => {
  const r = await handleApi('/api/nlm/yt-search', { query: 'fizik', limit: 2 }, {
    runner: runner(() => '{"id":"v1","title":"Fizik 1","duration_string":"3:20","view_count":42}\nnot-json\n{"id":"v2","title":"Fizik 2"}'),
  });
  assert.equal(r.count, 2);
  assert.equal(r.rows[0].url, 'https://www.youtube.com/watch?v=v1');
  assert.equal(r.rows[0].views, 42);
});

test('defterler arası mükerrerleri bulur', async () => {
  const r = await handleApi('/api/nlm/notebooks', { mode: 'duplicates' }, {
    runner: runner((key) => {
      if (key.startsWith('notebooklm list')) return '{"notebooks":[{"id":"a","title":"A"},{"id":"b","title":"B"}]}';
      return '{"sources":[{"id":"s1","title":"Ortak"}]}';
    }),
  });
  assert.equal(r.count, 1);
  assert.deepEqual(r.duplicates[0].notebooks, ['A', 'B']);
});

test('yerel dosya ve yedek yolları izinli köklerle sınırlıdır', async () => {
  await assert.rejects(
    handleApi('/api/nlm/web-links', { mode: 'import-file', target: '/etc/passwd' }),
    /altında/,
  );
  await assert.rejects(
    handleApi('/api/nlm/notebooks', { mode: 'backup', output: '/etc/class-backup' }, {
      backupRoot: path.join(os.tmpdir(), 'class-test-backup'),
      runner: runner(() => '{"notebooks":[]}'),
    }),
    /altında/,
  );
});
