import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguage, chunkCode, highlightCode, codeHtml, codeStats } from '../docs/code.js';

test('beş dil dosya uzantısından algılanır', () => {
  assert.equal(detectLanguage('ogrenci.rb')?.id, 'ruby');
  assert.equal(detectLanguage('main.py')?.id, 'python');
  assert.equal(detectLanguage('Main.java')?.id, 'java');
  assert.equal(detectLanguage('app.js')?.id, 'javascript');
  assert.equal(detectLanguage('server.mjs')?.id, 'javascript');
  assert.equal(detectLanguage('main.go')?.id, 'go');
});

test('uzantı yoksa içerikten dil tahmin edilir', () => {
  assert.equal(detectLanguage('kod', '#!/usr/bin/env python3\nprint("merhaba")')?.id, 'python');
  assert.equal(detectLanguage('kod', '#!/usr/bin/env ruby\nputs "merhaba"')?.id, 'ruby');
  assert.equal(detectLanguage('kod', 'package main\n\nfunc main() {}')?.id, 'go');
});

test('kod parçalama tanımları parça sınırı yapar', () => {
  const src = [
    'def topla(a, b):',
    '    return a + b',
    '',
    'def cikar(a, b):',
    '    return a - b',
  ].join('\n');
  const chunks = chunkCode(src, 400, 'python');
  assert.equal(chunks.length, 2);
  assert.match(chunks[0], /def topla/);
  assert.match(chunks[1], /def cikar/);
});

test('renklendirme kaçış karakterlerini güvenli tutar', () => {
  const html = highlightCode('<script>alert("x")</script>', 'javascript');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(highlightCode('def selam(): return 1', 'python'), /tkKey/);
  assert.match(highlightCode('func main() {}', 'go'), /tkKey/);
  assert.match(highlightCode('public class Main {}', 'java'), /tkKey/);
  assert.match(highlightCode('puts "merhaba"', 'ruby'), /tkStr/);
});

test('kod HTML ve istatistikleri dil etiketiyle üretilir', () => {
  const html = codeHtml('package main\n\nfunc main() {}', 'go', 'main.go');
  assert.match(html, /data-lang="Go"/);
  assert.match(html, /class="tkKey"/);
  const stats = codeStats('class Ada {\n  void calis() {}\n}', 'java');
  assert.equal(stats.lines, 3);
  assert.ok(stats.declarations.some((d) => d.includes('class Ada')));
});
