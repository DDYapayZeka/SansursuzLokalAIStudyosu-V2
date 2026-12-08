import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
test('serve.cjs içindeki yerel require yolları gerçekten var (".cjs" uzantısı kendiliğinden eklenmez)', async () => {
  const src = await fs.readFile(new URL('../scripts/server/serve.cjs', import.meta.url), 'utf8');
  const dir = path.dirname(fileURLToPath(new URL('../scripts/server/serve.cjs', import.meta.url)));
  const reqs = [...src.matchAll(/require\("(\.{1,2}\/[^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(reqs.length >= 2);
  for (const r of reqs) {
    const base = path.resolve(dir, r);
    const ok = await Promise.any([base, base + '.js', base + '.json', path.join(base, 'index.js')].map((p) => fs.stat(p).then((s) => s.isFile() || Promise.reject()))).then(() => true, () => false);
    assert.ok(ok, `require("${r}") çözülemiyor`);
  }
});
