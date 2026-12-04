/* Class: sistem, disk, paket, 3B ve CAD dosyalarını tanır (saf, kütüphanesiz, yalnız okuma; Node'da sınanır: tests/sysfile.test.mjs).
   Önizleyici (probe.js) ve ajan (agents/filekind.js) ikisi de bunu kullanır; ses/video kodekleri probe.js'tedir.
   - Disk görüntüleri: ISO 9660 (etiket, boyut, açılış BIOS/UEFI, kök klasör, USB'ye yazılabilir mi), UDF, DMG, VHD/VHDX, VMDK, VDI,
     qcow2, GPT/MBR bölümleri, ext2/3/4, FAT, exFAT, NTFS, XFS, btrfs, LUKS (şifreli), Linux swap
   - Programlar: Windows EXE/DLL (mimari, pencereli/konsol, .NET, imza, UPX, kendiliğinden açılan arşiv: 7-Zip/RAR/ZIP/CAB SFX,
     NSIS, Inno Setup, WiX, InstallShield, PyInstaller), Linux ELF (mimari, program/kitaplık/çekirdek modülü, glibc/musl/Android,
     statik/dinamik, Go), AppImage, Mach-O, Java sınıfı, DEX, Linux çekirdeği (bzImage), her yerde çalışan APE/llamafile
   - Linux paketleri ve arşivler: deb, rpm, Snap/squashfs, cpio/initramfs, ar, xz/zstd/bzip2/lz4/lzip/gzip (+ .tar.*, Arch paketi),
     makeself .run, Alpine APK, macOS PKG (xar), Windows CAB
   - Gömülü/Android: aygıt ağacı (DTB), U-Boot, Android boot.img / sparse
   - 3B ve CAD: glTF/GLB, STL, OBJ, PLY, FBX, Blender, USD/USDZ, 3MF, COLLADA, DWG, DXF, IFC (BIM), STEP, SketchUp, G-code
   - 360° panorama etiketi (GPano XMP) ve 2:1 oran ipucu
   Hiçbir dosya çalıştırılmaz, açılmaz, çözülmez; yalnız başlık baytları (ve gerekirse birkaç küçük parça) okunur. */

export const HEAD = 0x11000; /* btrfs süper bloğu 0x10040'ta */
const ascii = (b, o, n) => { let s = ''; for (let i = o; i < o + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
const cstr = (b, o, n) => ascii(b, o, n).replace(/\0[\s\S]*$/, '').trim();
const u16le = (b, o) => (b[o] | (b[o + 1] << 8)) >>> 0;
const u16be = (b, o) => ((b[o] << 8) | b[o + 1]) >>> 0;
const u32le = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const u32be = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u64le = (b, o) => u32le(b, o) + u32le(b, o + 4) * 2 ** 32;
const u64be = (b, o) => u32be(b, o) * 2 ** 32 + u32be(b, o + 4);
const has = (b, o, s) => ascii(b, o, s.length) === s;
const bytesEq = (b, o, arr) => arr.every((v, i) => b[o + i] === v);
const hexOf = (b, o, n) => { let s = ''; for (let i = 0; i < n; i++) s += (b[o + i] ?? 0).toString(16).padStart(2, '0'); return s; };
const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(b.length, i + 8192))); return s; };
const utf16le = (b, o, n) => { let s = ''; for (let i = o; i + 1 < o + n && i + 1 < b.length; i += 2) { const c = u16le(b, i); if (!c) break; s += String.fromCharCode(c); } return s; };
export const fmtBytes = (n) => (n >= 2 ** 40 ? `${(n / 2 ** 40).toFixed(1)} TB` : n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bayt`);
const fileExt = (name) => (String(name || '').match(/\.([a-z0-9]{1,12})$/i)?.[1] || '').toLowerCase();

/** Baş, son ve sonradan okunmuş parçalardan bayt verir; elde yoksa null döner ve istek listesine ekler. */
function reader(b, tail, size, chunks, wants) {
  const at = (off, len) => {
    len = Math.max(0, Math.min(len, size - off));
    if (off < 0 || !len) return null;
    if (off + len <= b.length) return b.subarray(off, off + len);
    if (tail && off >= size - tail.length) { const s = off - (size - tail.length); return tail.subarray(s, s + len); }
    for (const c of chunks) if (off >= c.offset && off + len <= c.offset + c.bytes.length) return c.bytes.subarray(off - c.offset, off - c.offset + len);
    return null;
  };
  return { at, need: (off, len) => { const r = at(off, len); if (!r && !wants.some((w) => w.offset === off)) wants.push({ offset: off, length: Math.min(len, 1 << 20) }); return r; } };
}

/* ================= tanıma ================= */
/** head: dosyanın ilk baytları (en az 64 KB önerilir). ctx: { name, size, tail (son ~64 KB), chunks: [{offset, bytes}] }
 *  Dönen: { kind, label, category, mime, sub, details[], wants[], entries?, sfx?, pano? } ya da null (bu modülün türü değil). */
export function sysSniff(head, { name = '', size = 0, tail = null, chunks = [] } = {}) {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
  if (b.length < 4) return null;
  size = Math.max(size || 0, b.length);
  const tl = tail instanceof Uint8Array && tail.length ? tail : b.length >= size ? b : null;
  const wants = [];
  const r = reader(b, tl, size, chunks, wants);
  const x = { name, ext: fileExt(name), size, tl, r, _t: null, _tt: null, text() { return (this._t ??= latin1(b)); }, tailText() { return (this._tt ??= tl ? latin1(tl) : ''); } };
  for (const [test, fn] of DETECT) {
    let ok = false; try { ok = test(b, x); } catch { ok = false; }
    if (!ok) continue;
    const out = { kind: '', label: '', category: '', mime: 'application/octet-stream', sub: '', details: [] };
    try { if (fn(b, x, out) === false) continue; } catch (e) { if (!out.kind) continue; out.details.push(`ayrıntılar tam okunamadı (${e?.message || e})`); }
    if (wants.length) out.wants = wants;
    return out;
  }
  return null;
}
const set = (out, kind, label, category, mime, sub = '') => Object.assign(out, { kind, label, category, mime: mime || out.mime, sub });

/* ---------- ISO 9660 / UDF ---------- */
function isoDir(d) {
  const names = []; let p = 0;
  while (p < d.length && names.length < 200) {
    const len = d[p];
    if (!len) { p = (Math.floor(p / 2048) + 1) * 2048; continue; }
    if (p + 33 > d.length) break;
    const nl = d[p + 32], flags = d[p + 25];
    if (!(nl === 1 && d[p + 33] <= 1)) {
      let nm = ascii(d, p + 33, nl).replace(/;\d+$/, '').replace(/\.$/, '');
      /* Rock Ridge "NM": Linux ISO'larında gerçek (küçük harfli, uzun) ad */
      let su = p + 33 + nl + (nl % 2 ? 0 : 1);
      while (su + 4 <= p + len) { const sig = ascii(d, su, 2), l = d[su + 2]; if (l < 4) break; if (sig === 'NM' && l > 5) { nm = new TextDecoder().decode(d.subarray(su + 5, su + l)); break; } su += l; }
      names.push(flags & 2 ? `${nm}/` : nm);
    }
    p += len;
  }
  return names;
}
function isoHint(names) {
  const n = new Set(names.map((v) => v.toLowerCase().replace(/\/$/, '')));
  if (n.has('casper')) return 'Ubuntu tabanlı canlı sistem görünüyor (casper klasörü)';
  if (n.has('arch')) return 'Arch Linux kurulum ortamı görünüyor';
  if (n.has('liveos')) return 'Fedora / RHEL tabanlı canlı sistem görünüyor (LiveOS)';
  if (n.has('live') && (n.has('isolinux') || n.has('boot'))) return 'Debian tabanlı canlı sistem görünüyor';
  if (n.has('sources') && (n.has('setup.exe') || n.has('bootmgr'))) return 'Windows kurulum medyası görünüyor';
  if (n.has('video_ts')) return 'DVD video görünüyor (VIDEO_TS)';
  if (n.has('bdmv')) return 'Blu-ray video görünüyor (BDMV)';
  return '';
}
function iso(b, x, out) {
  const pvd = 0x8000;
  const hasIso = has(b, pvd + 1, 'CD001');
  let bootLba = 0, udf = false;
  for (let s = 16; s < 40; s++) {
    const o = s * 2048; if (o + 8 > b.length) break;
    const id = ascii(b, o + 1, 5);
    if (id === 'CD001' && b[o] === 0 && /EL TORITO/.test(ascii(b, o + 7, 32))) bootLba = u32le(b, o + 71);
    else if (/^(BEA01|NSR0[23]|TEA01)$/.test(id)) udf = true;
  }
  if (!hasIso) { set(out, 'udf', 'UDF disk görüntüsü (DVD / Blu-ray)', 'disk', 'application/x-iso9660-image', 'iso'); return; }
  set(out, 'iso', 'ISO disk görüntüsü', 'disk', 'application/x-iso9660-image', 'iso');
  const label = cstr(b, pvd + 40, 32), bs = u16le(b, pvd + 128) || 2048, blocks = u32le(b, pvd + 80);
  if (label) out.details.push(`etiket: ${label}`);
  if (blocks) out.details.push(`birim boyutu ${fmtBytes(blocks * bs)}`);
  if (udf) out.details.push('UDF de var');
  if (bootLba) {
    const cat = x.r.need(bootLba * 2048, 2048);
    const plats = new Set();
    if (cat) { if (cat[0] === 1) plats.add(cat[1]); for (let p = 32; p + 32 <= cat.length; p += 32) if (cat[p] === 0x90 || cat[p] === 0x91) plats.add(cat[p + 1]); }
    const PL = { 0: 'BIOS', 0xef: 'UEFI', 1: 'PowerPC', 2: 'Mac' };
    const ps = [...new Set([...plats].map((p) => PL[p]).filter(Boolean))];
    out.details.push(`açılışlı${ps.length ? ` (${ps.join(' + ')})` : ''}`);
  } else out.details.push('açılışsız (yalnız veri)');
  if (b[510] === 0x55 && b[511] === 0xaa) out.details.push("USB belleğe doğrudan yazılabilir (isohybrid)");
  const rl = u32le(b, pvd + 156 + 2), rs = u32le(b, pvd + 156 + 10);
  if (rl && rs) {
    const d = x.r.need(rl * bs, Math.min(rs, 32768));
    if (d) {
      const names = isoDir(d); out.entries = names;
      if (names.length) out.details.push(`kök klasör: ${names.slice(0, 14).join(', ')}${names.length > 14 ? '…' : ''}`);
      const h = isoHint(names); if (h) out.details.push(h);
    }
  }
}

/* ---------- Windows PE (EXE / DLL / EFI) ve kendiliğinden açılan arşivler ---------- */
const PE_MACH = { 0x14c: 'x86 (32 bit)', 0x8664: 'x64 (64 bit)', 0xaa64: 'ARM64', 0x1c4: 'ARM (32 bit)', 0xebc: 'EFI bayt kodu', 0x200: 'Itanium', 0x5064: 'RISC-V 64' };
/** PE başlığı: mimari, alt sistem, bölümler, eklenti (overlay) yeri */
export function peInfo(b, size = b.length) {
  if (b.length < 0x40 || !has(b, 0, 'MZ')) return null;
  const pe = u32le(b, 0x3c);
  if (pe + 24 > b.length || !has(b, pe, 'PE\0\0')) return null;
  const machine = u16le(b, pe + 4), nsec = u16le(b, pe + 6), optSize = u16le(b, pe + 20), ch = u16le(b, pe + 22);
  const opt = pe + 24, plus = u16le(b, opt) === 0x20b;
  const subsystem = opt + 70 <= b.length ? u16le(b, opt + 68) : 0;
  const nDdOff = opt + (plus ? 108 : 92), ddOff = opt + (plus ? 112 : 96);
  const nDd = nDdOff + 4 <= b.length ? u32le(b, nDdOff) : 0;
  const dd = (i) => (i < nDd && ddOff + i * 8 + 8 <= b.length ? [u32le(b, ddOff + i * 8), u32le(b, ddOff + i * 8 + 4)] : [0, 0]);
  const [certOff, certSize] = dd(4), [clr] = dd(14);
  const sections = []; let end = 0;
  const st = opt + optSize;
  for (let i = 0; i < nsec && i < 96 && st + i * 40 + 40 <= b.length; i++) {
    const o = st + i * 40;
    sections.push(cstr(b, o, 8));
    const rawSize = u32le(b, o + 16), rawPtr = u32le(b, o + 20);
    if (rawPtr && rawSize) end = Math.max(end, rawPtr + rawSize);
  }
  let ovEnd = size; if (certOff && certOff >= end && certOff < size) ovEnd = certOff;
  const overlaySize = end && size > end ? Math.max(0, ovEnd - end) : 0;
  return { machine, plus, dll: !!(ch & 0x2000), subsystem, dotnet: !!clr, sections, end, certOff, certSize, overlaySize };
}
function pe(b, x, out) {
  const p = peInfo(b, x.size);
  /* "MZ" ile başlayan düz metin program sanılmasın: PE başlığı yoksa yalnız program uzantısında kabul */
  if (!p && !/^(exe|com|dll|sys|scr|efi)$/.test(x.ext)) return false;
  set(out, 'exe', 'Windows programı (EXE)', 'program', 'application/vnd.microsoft.portable-executable', 'exe');
  if (!p) { out.label = 'DOS / Windows programı (MZ)'; return; }
  if (p.subsystem >= 10 && p.subsystem <= 13) out.label = 'UEFI programı (EFI)';
  else if (p.dll) out.label = 'Windows kitaplığı (DLL)';
  else if (p.subsystem === 1) out.label = 'Windows sürücüsü (SYS)';
  const SUB = { 1: 'çekirdek sürücüsü', 2: 'pencereli (GUI)', 3: 'konsol', 9: 'Windows CE', 10: 'UEFI uygulaması', 11: 'UEFI sürücüsü', 12: 'UEFI sürücüsü', 14: 'Xbox' };
  out.details.push([PE_MACH[p.machine] || `makine 0x${p.machine.toString(16)}`, SUB[p.subsystem], p.dotnet && '.NET'].filter(Boolean).join(', '));
  if (p.sections.some((s) => /^UPX\d$/.test(s))) out.details.push('UPX ile sıkıştırılmış');
  if (p.certSize) out.details.push('dijital imzası var (imza doğrulanmadı)');
  const ov = p.overlaySize > 0 ? x.r.need(p.end, 4096) : null;
  const ot = ov ? latin1(ov) : '', ht = x.text(), tt = x.tailText();
  const zipTail = tl(x) && findEocd(x.tl);
  let inst = '', sfx = '';
  if (p.sections.includes('.wixburn')) inst = 'WiX (Burn) kurulum paketi';
  else if (/NullsoftInst/.test(ot) || /Nullsoft Install System|NullsoftInst/.test(ht)) inst = 'NSIS kurulum programı';
  else if (/Inno Setup Setup Data|InnoSetupLdrWindow|Inno Setup/.test(ht + ot + tt)) inst = 'Inno Setup kurulum programı';
  else if (/InstallShield/.test(ht + ot)) inst = 'InstallShield kurulum programı';
  if (ov) {
    if (ot.includes('7z\xbc\xaf\x27\x1c')) sfx = '7-Zip';
    else if (ot.includes('Rar!\x1a\x07')) sfx = 'RAR';
    else if (ot.startsWith('MSCF')) sfx = 'CAB';
  }
  if (!sfx && !inst && zipTail && p.overlaySize > 0) sfx = 'ZIP';
  if (!sfx && /7z\xbc\xaf\x27\x1c/.test(ht) && /7-Zip|7z SFX|;!@Install@!/.test(ht)) sfx = '7-Zip';
  if (inst) { out.label = `Windows kurulum programı (${inst.replace(/ kurulum (programı|paketi)$/, '')})`; out.installer = inst; out.details.unshift(inst); }
  else if (sfx) { out.sfx = sfx; out.label = `Kendiliğinden açılan ${sfx} arşivi (SFX, Windows)`; out.details.unshift(`içinde ${sfx} arşivi var: 7-Zip ya da WinRAR ile programı çalıştırmadan açılabilir`); }
  if (/MEI\x0c\x0b\x0a\x0b\x0e/.test(tt)) out.details.push('Python uygulaması (PyInstaller ile paketlenmiş)');
  if (p.overlaySize > 0) out.details.push(`programın sonuna eklenmiş ${fmtBytes(p.overlaySize)} veri`);
}
const tl = (x) => x.tl && x.tl.length >= 22;
function findEocd(t) { for (let i = t.length - 22; i >= Math.max(0, t.length - 65557); i--) if (t[i] === 0x50 && t[i + 1] === 0x4b && t[i + 2] === 5 && t[i + 3] === 6) return true; return false; }

/* ---------- Linux ELF ---------- */
const ELF_MACH = { 2: 'SPARC', 3: 'x86 (32 bit)', 8: 'MIPS', 0x14: 'PowerPC', 0x15: 'PowerPC 64', 0x16: 'IBM Z (s390x)', 0x28: 'ARM (32 bit)', 0x2b: 'SPARC 64', 0x3e: 'x86-64 (64 bit)', 0xb7: 'ARM64 (aarch64, 64 bit)', 0xf3: 'RISC-V', 0xf7: 'eBPF', 0x102: 'LoongArch' };
export function elfInfo(b) {
  if (!bytesEq(b, 0, [0x7f, 0x45, 0x4c, 0x46])) return null;
  const c64 = b[4] === 2, le = b[5] !== 2;
  const r16 = (o) => (le ? u16le(b, o) : u16be(b, o)), r32 = (o) => (le ? u32le(b, o) : u32be(b, o));
  const rw = (o) => (c64 ? (le ? r32(o) : r32(o + 4)) : r32(o)); /* 64 bitte alt 32 bit yeter (baş tampon) */
  const type = r16(16), machine = r16(18);
  const phoff = rw(c64 ? 32 : 28), phent = r16(c64 ? 54 : 42), phnum = r16(c64 ? 56 : 44);
  let interp = '';
  for (let i = 0; i < phnum && i < 128 && phent; i++) {
    const o = phoff + i * phent; if (o + phent > b.length) break;
    if (r32(o) === 3) { const off = rw(o + (c64 ? 8 : 4)), sz = rw(o + (c64 ? 32 : 16)); interp = cstr(b, off, Math.min(sz, 256)); break; }
  }
  const ai = has(b, 8, 'AI') && (b[10] === 1 || b[10] === 2) ? b[10] : 0;
  return { c64, le, type, machine, interp, appimage: ai };
}
function elf(b, x, out) {
  const e = elfInfo(b);
  set(out, 'elf', 'Linux programı (ELF)', 'program', 'application/x-elf', 'exe');
  const arch = ELF_MACH[e.machine] || `makine ${e.machine}`;
  const parts = [/bit\)/.test(arch) ? arch : `${arch}, ${e.c64 ? '64' : '32'} bit`];
  const ht = x.text();
  if (e.appimage) { set(out, 'appimage', `AppImage uygulaması (Linux${e.appimage === 1 ? ', tür 1' : ''})`, 'program', 'application/vnd.appimage', 'exe'); parts.push('kurulum gerekmez: çalıştırma izni verilip açılır'); }
  else if (e.type === 1) {
    const vm = ht.match(/vermagic=([^\0]{1,120})/);
    if (vm || x.ext === 'ko') { out.label = 'Linux çekirdek modülü (.ko)'; if (vm) parts.push(`çekirdek ${vm[1].trim()}`); }
    else out.label = 'Nesne dosyası (ELF .o)';
  } else if (e.type === 4) out.label = 'Çekirdek dökümü (core dump, ELF)';
  else if (e.type === 3 && !e.interp) out.label = 'Linux paylaşımlı kitaplığı (.so)';
  if (e.type === 2 || (e.type === 3 && e.interp)) {
    if (/\/system\/bin\/linker/.test(e.interp)) out.label = 'Android programı (ELF)';
    parts.push(e.interp ? `dinamik bağlı (${e.interp})` : 'statik bağlı (bağımsız)');
    if (/ld-musl/.test(e.interp)) parts.push('musl libc: Alpine gibi dağıtımlar için');
    else if (/ld-linux/.test(e.interp)) parts.push('glibc');
  }
  out.details.push(parts.join(', '));
  if (/Go build(?:inf:| ID: ")/.test(ht)) out.details.push('Go ile derlenmiş');
  if (/MEI\x0c\x0b\x0a\x0b\x0e/.test(x.tailText())) out.details.push('Python uygulaması (PyInstaller ile paketlenmiş)');
}

/* ---------- Mach-O / Java / DEX ---------- */
const MACHO_CPU = { 7: 'x86', 0x01000007: 'x86-64', 12: 'ARM', 0x0100000c: 'ARM64 (Apple Silicon)', 0x0200000c: 'ARM64_32', 18: 'PowerPC', 0x01000012: 'PowerPC 64' };
function machoOrJava(b, x, out) {
  if (u32be(b, 0) === 0xcafebabe) {
    const n = u32be(b, 4);
    if (n >= 40) { /* Java: sürüm baytları */ const major = u16be(b, 6); set(out, 'class', 'Java sınıf dosyası (.class)', 'program', 'application/java-vm', 'exe'); out.details.push(`Java ${major >= 49 ? major - 44 : `1.${major - 44}`} için derlenmiş`); return; }
    const arch = []; for (let i = 0; i < n && 8 + i * 20 + 4 <= b.length; i++) arch.push(MACHO_CPU[u32be(b, 8 + i * 20)] || 'bilinmeyen');
    set(out, 'macho', 'macOS evrensel programı (Mach-O)', 'program', 'application/x-mach-binary', 'exe');
    out.details.push(`mimariler: ${[...new Set(arch)].join(' + ')}`); return;
  }
  set(out, 'macho', 'macOS programı (Mach-O)', 'program', 'application/x-mach-binary', 'exe');
  const ft = { 1: 'nesne dosyası', 2: 'program', 6: 'kitaplık (dylib)', 8: 'eklenti (bundle)', 4: 'çekirdek dökümü', 0xb: 'kext' }[u32le(b, 12)];
  out.details.push([MACHO_CPU[u32le(b, 4)] || 'bilinmeyen mimari', ft].filter(Boolean).join(', '));
}

/* ---------- Linux paketleri, sıkıştırılmış dosyalar ---------- */
function arMembers(b) { const out = []; let p = 8; while (p + 60 <= b.length && out.length < 12) { const nm = ascii(b, p, 16).trim().replace(/\/$/, ''); const sz = parseInt(ascii(b, p + 48, 10), 10); if (!Number.isFinite(sz) || !nm) break; out.push(nm); p += 60 + sz + (sz & 1); } return out; }
function ar(b, x, out) {
  const m = arMembers(b);
  if (m[0] === 'debian-binary') {
    set(out, 'deb', 'Debian / Ubuntu paketi (.deb)', 'package', 'application/vnd.debian.binary-package', 'deb');
    out.details.push(`içerik: ${m.join(', ')}`);
    out.details.push('kurulumda betik çalıştırabilir: yalnız güvendiğin kaynaktan kur');
    return;
  }
  set(out, 'ar', x.ext === 'a' || m.some((v) => /\.o$/.test(v)) ? 'Statik kitaplık (.a)' : 'ar arşivi', 'archive', 'application/x-archive', 'ar');
  if (m.length) out.details.push(`${m.length}${m.length >= 12 ? '+' : ''} öğe: ${m.slice(0, 8).join(', ')}`);
}
function rpm(b, x, out) {
  set(out, 'rpm', b.length > 7 && u16be(b, 6) === 1 ? 'RPM kaynak paketi (SRPM)' : 'RPM paketi (Fedora / RHEL / openSUSE)', 'package', 'application/x-rpm', 'rpm');
  const nm = cstr(b, 10, 66); if (nm) out.details.push(`paket: ${nm}`);
  out.details.push('kurulumda betik çalıştırabilir: yalnız güvendiğin kaynaktan kur');
}
const SQ_COMP = { 1: 'gzip', 2: 'lzma', 3: 'lzo', 4: 'xz', 5: 'lz4', 6: 'zstd' };
function squash(b, x, out) {
  const le = has(b, 0, 'hsqs'); const r16 = (o) => (le ? u16le(b, o) : u16be(b, o)), r32 = (o) => (le ? u32le(b, o) : u32be(b, o));
  const snap = x.ext === 'snap';
  set(out, snap ? 'snap' : 'squashfs', snap ? 'Snap paketi (Ubuntu, squashfs)' : 'squashfs dosya sistemi görüntüsü', snap ? 'package' : 'disk', 'application/vnd.squashfs', 'squashfs');
  out.details.push([`squashfs ${r16(28)}.${r16(30)}`, SQ_COMP[r16(20)] && `${SQ_COMP[r16(20)]} ile sıkıştırılmış`, `${r32(4)} dosya/klasör`].filter(Boolean).join(', '));
}
const TARZ = /\.(?:tar\.(?:gz|xz|zst|bz2|lz4|lz|lzma)|tgz|txz|tbz2?|tzst)$/i;
function compHints(x, out, inner = '') {
  const nm = x.name;
  if (/\.pkg\.tar\.(?:zst|xz|gz)$/i.test(nm)) { out.label = 'Arch Linux paketi (.pkg.tar)'; out.category = 'package'; }
  else if (TARZ.test(nm) || /\.tar$/i.test(inner)) out.details.push('içinde TAR arşivi var (birden çok dosya)');
  if (/^(?:initrd|initramfs)/i.test(nm.split('/').pop())) out.details.push('Linux açılış ramdiski (initramfs) görünüyor');
  if (/\.blend$/i.test(nm)) { out.label = `Blender sahnesi (sıkıştırılmış)`; out.category = 'model3d'; }
}
function gz(b, x, out) {
  set(out, 'gz', 'GZIP ile sıkıştırılmış dosya', 'archive', 'application/gzip', 'gz');
  let inner = '';
  const fl = b[3]; let p = 10; if (fl & 4) p += 2 + u16le(b, 10); if (fl & 8) inner = cstr(b, p, 256);
  if (inner) out.details.push(`sıkıştırılmadan önceki adı: ${inner}`);
  if (x.ext === 'apk') { set(out, 'apk-alpine', 'Alpine Linux paketi (APK)', 'package', 'application/gzip', 'gz'); return; }
  compHints(x, out, inner);
  if (x.tl && x.tl.length >= 4 && x.tl !== b) { const isz = u32le(x.tl, x.tl.length - 4); if (isz > 0) out.details.push(`açılınca ${fmtBytes(isz)} (gzip kaydına göre; 4 GB üstünde yanlış olabilir)`); }
}
function comp(kind, label, mime) {
  return (b, x, out) => { set(out, kind, label, 'archive', mime, kind); compHints(x, out); };
}
function cpio(b, x, out) {
  set(out, 'cpio', 'cpio arşivi', 'archive', 'application/x-cpio', 'cpio');
  const ns = parseInt(ascii(b, 94, 8), 16); const first = Number.isFinite(ns) ? cstr(b, 110, Math.min(ns, 256)) : '';
  if (first) out.details.push(`ilk öğe: ${first}`);
  if (/^kernel\/x86\/microcode/.test(first) || /^(?:initrd|initramfs)/i.test(x.name.split('/').pop())) out.label = 'Linux açılış ramdiski (initramfs, cpio)';
}

/* ---------- disk görüntüleri ve dosya sistemleri ---------- */
const MBR_T = { 0x01: 'FAT12', 0x04: 'FAT16', 0x05: 'genişletilmiş', 0x06: 'FAT16', 0x07: 'NTFS / exFAT', 0x0b: 'FAT32', 0x0c: 'FAT32', 0x0e: 'FAT16', 0x0f: 'genişletilmiş', 0x27: 'Windows kurtarma', 0x82: 'Linux takas (swap)', 0x83: 'Linux', 0x8e: 'Linux LVM', 0xa5: 'FreeBSD', 0xaf: 'macOS HFS+', 0xee: 'GPT koruyucu', 0xef: 'EFI sistem', 0xfd: 'Linux RAID' };
function mbrParts(b) {
  const parts = [];
  for (let i = 0; i < 4; i++) { const o = 446 + i * 16; const st = b[o], ty = b[o + 4], n = u32le(b, o + 12); if (st !== 0 && st !== 0x80) return null; if (ty && n) parts.push({ type: ty, sectors: n }); }
  return parts;
}
const GPT_T = { '28732ac11ff8d211ba4b00a0c93ec93b': 'EFI sistem', af3dc60f838472478e793d69d8477de4: 'Linux', '6dfd5706aba4c44384e50933c84b4f4f': 'Linux takas (swap)', a2a0d0ebe5b9334487c068b6b72699c7: 'Windows veri (NTFS / FAT)', '16e3c9e35c0bb84d817df92df00215ae': 'Microsoft ayrılmış', a4bb94ded106404da16abfd50179d6ac: 'Windows kurtarma', '79d3d6e607f5c244a23c238f2a3df928': 'Linux LVM', e3bc684fcde8b14d96e7fbcaf984b709: 'Linux kök (x86-64)', ef57347c0000aa11aa1100306543ecac: 'Apple APFS', '4861682149646f6e744e656564454649': 'BIOS açılış' };
function gpt(b, x, out) {
  set(out, 'gpt', 'Disk görüntüsü (GPT bölümlü)', 'disk', 'application/octet-stream', 'disk');
  const lba = u32le(b, 512 + 72), n = u32le(b, 512 + 80), es = u32le(b, 512 + 84) || 128;
  const tab = x.r.need(lba * 512, Math.min(n, 128) * es);
  if (!tab) return;
  const parts = [];
  for (let i = 0; i < Math.min(n, 128); i++) {
    const o = i * es; if (o + 128 > tab.length) break;
    const ty = hexOf(tab, o, 16); if (/^0+$/.test(ty)) continue;
    const nm = utf16le(tab, o + 56, 72).trim(); const first = u64le(tab, o + 32), last = u64le(tab, o + 40);
    parts.push(`${nm || GPT_T[ty] || 'bilinmeyen tür'}${GPT_T[ty] && nm && nm !== GPT_T[ty] ? ` (${GPT_T[ty]})` : ''} ${fmtBytes((last - first + 1) * 512)}`);
  }
  if (parts.length) out.details.push(`${parts.length} bölüm: ${parts.slice(0, 8).join(', ')}`);
}
function mbr(b, x, out) {
  const parts = mbrParts(b) || [];
  set(out, 'mbr', 'Disk görüntüsü (MBR bölümlü)', 'disk', 'application/octet-stream', 'disk');
  out.details.push(`${parts.length} bölüm: ${parts.map((p) => `${MBR_T[p.type] || `tür 0x${p.type.toString(16)}`} ${fmtBytes(p.sectors * 512)}`).join(', ')}`);
}
function extfs(b, x, out) {
  const sb = 1024, inc = u32le(b, sb + 0x60), compat = u32le(b, sb + 0x5c);
  const fs = inc & 0x40 ? 'ext4' : compat & 4 ? 'ext3' : 'ext2';
  set(out, fs, `Linux dosya sistemi görüntüsü (${fs})`, 'disk', 'application/octet-stream', 'disk');
  const label = cstr(b, sb + 0x78, 16), blocks = u32le(b, sb + 4), bsz = 1024 << u32le(b, sb + 24);
  out.details.push([label && `etiket: ${label}`, `boyut ${fmtBytes(blocks * bsz)}`].filter(Boolean).join(', '));
}
function fat(b, x, out) {
  const f32 = has(b, 82, 'FAT32');
  set(out, 'fat', f32 ? 'FAT32 dosya sistemi görüntüsü' : 'FAT dosya sistemi görüntüsü', 'disk', 'application/octet-stream', 'disk');
  const label = cstr(b, f32 ? 71 : 43, 11); if (label && label !== 'NO NAME') out.details.push(`etiket: ${label}`);
}
function qcow(b, x, out) { set(out, 'qcow2', 'Sanal disk (QEMU qcow2)', 'disk', 'application/x-qemu-disk', 'disk'); out.details.push(`sürüm ${u32be(b, 4)}, sanal boyut ${fmtBytes(u64be(b, 24))}`); }
function vhdFooter(f, out) { const t = { 2: 'sabit boyutlu', 3: 'dinamik', 4: 'fark diski' }[u32be(f, 60)]; out.details.push([t, `sanal boyut ${fmtBytes(u64be(f, 48))}`].filter(Boolean).join(', ')); }
function luks(b, x, out) {
  const v = u16be(b, 6);
  set(out, 'luks', `Şifreli disk bölümü (LUKS${v})`, 'disk', 'application/octet-stream', 'disk');
  if (v === 1) out.details.push(`şifre: ${cstr(b, 8, 32)}-${cstr(b, 40, 32)}`);
  out.details.push('içeriği parola olmadan okunamaz');
}

/* ---------- 3B modeller ve CAD ---------- */
function gltfSummary(j) {
  const n = (k) => (Array.isArray(j?.[k]) ? j[k].length : 0); const p = [];
  if (n('meshes')) p.push(`${n('meshes')} mesh`); if (n('materials')) p.push(`${n('materials')} malzeme`); if (n('textures')) p.push(`${n('textures')} doku`);
  if (n('animations')) p.push(`${n('animations')} animasyon`); if (n('skins')) p.push('iskelet (rig) var');
  if (j?.asset?.generator) p.push(`üreten: ${String(j.asset.generator).slice(0, 60)}`);
  return p.join(', ');
}
function glb(b, x, out) {
  set(out, 'glb', 'glTF 3B model (GLB)', 'model3d', 'model/gltf-binary', 'glb');
  const ver = u32le(b, 4), jl = u32le(b, 12);
  const parts = [`glTF ${ver}`];
  if (has(b, 16, 'JSON')) { const js = x.r.need(20, jl); if (js) { try { const s = gltfSummary(JSON.parse(new TextDecoder().decode(js))); if (s) parts.push(s); } catch { /* yarım */ } } }
  out.details.push(parts.join(', '));
}
function ply(b, x, out) {
  set(out, 'ply', 'PLY 3B model / nokta bulutu', 'model3d', 'application/x-ply', 'ply');
  const h = ascii(b, 0, 4096).split('end_header')[0];
  const fmt = h.match(/format\s+(\w+)/)?.[1], v = h.match(/element\s+vertex\s+(\d+)/)?.[1], f = h.match(/element\s+face\s+(\d+)/)?.[1];
  out.details.push([fmt && (fmt === 'ascii' ? 'metin' : 'ikili'), v && `${v} nokta`, f && `${f} yüz`].filter(Boolean).join(', '));
}
const DWG_V = { AC1009: 'R12', AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
const dwg = (b, x, out) => { set(out, 'dwg', 'AutoCAD çizimi (DWG)', 'cad', 'image/vnd.dwg', 'dwg'); const v = ascii(b, 0, 6); out.details.push(`AutoCAD ${DWG_V[v] || v} biçimi`); };

/* ---------- algılayıcı tablosu: [test, ayrıntı] (sıra önemli: ilk eşleşen kazanır) ---------- */
const DETECT = [
  [(b) => b.length > 0x8006 && (has(b, 0x8001, 'CD001') || /^(BEA01|NSR0[23])$/.test(ascii(b, 0x8001, 5)) || /^(BEA01|NSR0[23])$/.test(ascii(b, 0x8801, 5))), iso],
  [(b, x) => x.tl && x.tl.length >= 512 && has(x.tl, x.tl.length - 512, 'koly'), (b, x, out) => set(out, 'dmg', 'macOS disk görüntüsü (DMG)', 'disk', 'application/x-apple-diskimage', 'disk')],
  [(b, x) => x.tl && x.tl.length >= 512 && has(x.tl, x.tl.length - 512, 'conectix'), (b, x, out) => { set(out, 'vhd', 'Sanal disk (VHD)', 'disk', 'application/x-vhd', 'disk'); vhdFooter(x.tl.subarray(x.tl.length - 512), out); }],
  [(b) => has(b, 0, 'conectix'), (b, x, out) => { set(out, 'vhd', 'Sanal disk (VHD)', 'disk', 'application/x-vhd', 'disk'); vhdFooter(b, out); }],
  [(b) => b.length > 0x210 && has(b, 0x202, 'HdrS'), (b, x, out) => {
    set(out, 'kernel', 'Linux çekirdeği (bzImage / vmlinuz)', 'system', 'application/octet-stream', 'exe');
    const o = u16le(b, 0x20e); const v = o ? cstr(b, o + 0x200, 160).split(' ')[0] : ''; if (v) out.details.push(`sürüm ${v}`);
  }],
  [(b) => has(b, 0, 'MZqFpD') || has(b, 0, 'jartsr='), (b, x, out) => { set(out, 'ape', 'Her sistemde çalışan program (APE / Cosmopolitan, llamafile olabilir)', 'program', 'application/octet-stream', 'exe'); out.details.push('aynı dosya Windows, Linux ve macOS’ta çalışır'); }],
  [(b) => has(b, 0, 'MZ'), pe],
  [(b) => bytesEq(b, 0, [0x7f, 0x45, 0x4c, 0x46]), elf],
  [(b) => [0xcafebabe].includes(u32be(b, 0)) || [0xfeedfacf, 0xfeedface].includes(u32le(b, 0)), machoOrJava],
  [(b) => has(b, 0, 'dex\n'), (b, x, out) => { set(out, 'dex', 'Android Dalvik kodu (DEX)', 'program', 'application/x-dex', 'exe'); out.details.push(`DEX sürüm ${cstr(b, 4, 3)}`); }],
  [(b) => bytesEq(b, 0, [0x4c, 0, 0, 0, 1, 0x14, 2, 0]), (b, x, out) => set(out, 'lnk', 'Windows kısayolu (LNK)', 'system', 'application/x-ms-shortcut', 'lnk')],
  [(b) => has(b, 0, '!<arch>\n'), ar],
  [(b) => bytesEq(b, 0, [0xed, 0xab, 0xee, 0xdb]), rpm],
  [(b) => has(b, 0, 'hsqs') || has(b, 0, 'sqsh'), squash],
  [(b) => /^07070[127]$/.test(ascii(b, 0, 6)), cpio],
  [(b) => b[0] === 0x1f && b[1] === 0x8b, gz],
  [(b) => bytesEq(b, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0]), comp('xz', 'XZ ile sıkıştırılmış dosya', 'application/x-xz')],
  [(b) => u32le(b, 0) === 0xfd2fb528, comp('zst', 'Zstandard ile sıkıştırılmış dosya', 'application/zstd')],
  [(b) => has(b, 0, 'BZh') && b[3] >= 0x31 && b[3] <= 0x39, comp('bz2', 'BZIP2 ile sıkıştırılmış dosya', 'application/x-bzip2')],
  [(b) => u32le(b, 0) === 0x184d2204, comp('lz4', 'LZ4 ile sıkıştırılmış dosya', 'application/x-lz4')],
  [(b) => has(b, 0, 'LZIP'), comp('lzip', 'lzip ile sıkıştırılmış dosya', 'application/x-lzip')],
  [(b) => has(b, 0, 'MSCF'), (b, x, out) => set(out, 'cab', 'Windows kabin arşivi (CAB)', 'archive', 'application/vnd.ms-cab-compressed', 'cab')],
  [(b) => has(b, 0, 'xar!'), (b, x, out) => set(out, 'xar', 'macOS kurulum paketi (PKG / XAR)', 'package', 'application/x-xar', 'xar')],
  [(b) => has(b, 0, 'QFI\xfb'), qcow],
  [(b) => has(b, 0, 'vhdxfile'), (b, x, out) => set(out, 'vhdx', 'Sanal disk (Hyper-V VHDX)', 'disk', 'application/octet-stream', 'disk')],
  [(b) => has(b, 0, 'KDMV'), (b, x, out) => { set(out, 'vmdk', 'Sanal disk (VMware VMDK)', 'disk', 'application/octet-stream', 'disk'); out.details.push(`sanal boyut ${fmtBytes(u64le(b, 12) * 512)}`); }],
  [(b) => /^<<< .*(VirtualBox|innotek).* Disk Image >>>/.test(ascii(b, 0, 64)), (b, x, out) => set(out, 'vdi', 'Sanal disk (VirtualBox VDI)', 'disk', 'application/octet-stream', 'disk')],
  [(b) => has(b, 0, 'LUKS\xba\xbe'), luks],
  [(b) => has(b, 0, 'XFSB'), (b, x, out) => { set(out, 'xfs', 'Linux dosya sistemi görüntüsü (XFS)', 'disk', 'application/octet-stream', 'disk'); const l = cstr(b, 108, 12); if (l) out.details.push(`etiket: ${l}`); }],
  [(b) => b.length > 0x10048 && has(b, 0x10040, '_BHRfS_M'), (b, x, out) => { set(out, 'btrfs', 'Linux dosya sistemi görüntüsü (btrfs)', 'disk', 'application/octet-stream', 'disk'); const l = cstr(b, 0x10000 + 0x12b, 64); if (l) out.details.push(`etiket: ${l}`); }],
  [(b) => b.length > 1084 && b[1080] === 0x53 && b[1081] === 0xef && u32le(b, 1024 + 24) <= 6 && u32le(b, 1024) > 0, extfs],
  [(b) => b.length >= 4096 && /^SWAP(?:SPACE2|-SPACE)$/.test(ascii(b, 4086, 10)), (b, x, out) => set(out, 'swap', 'Linux takas alanı (swap)', 'disk', 'application/octet-stream', 'disk')],
  [(b) => has(b, 3, 'NTFS    '), (b, x, out) => set(out, 'ntfs', 'Windows dosya sistemi görüntüsü (NTFS)', 'disk', 'application/octet-stream', 'disk')],
  [(b) => has(b, 3, 'EXFAT   '), (b, x, out) => set(out, 'exfat', 'exFAT dosya sistemi görüntüsü', 'disk', 'application/octet-stream', 'disk')],
  [(b) => b[510] === 0x55 && b[511] === 0xaa && (/^FAT1[26]/.test(ascii(b, 54, 5)) || has(b, 82, 'FAT32')), fat],
  [(b) => b.length >= 600 && has(b, 512, 'EFI PART'), gpt],
  [(b) => b.length >= 512 && b[510] === 0x55 && b[511] === 0xaa && (mbrParts(b) || []).length > 0, mbr],
  [(b) => u32be(b, 0) === 0xd00dfeed, (b, x, out) => { set(out, 'dtb', 'Aygıt ağacı (DTB, gömülü Linux)', 'system', 'application/octet-stream', 'dtb'); out.details.push(`sürüm ${u32be(b, 20)}`); }],
  [(b) => u32be(b, 0) === 0x27051956, (b, x, out) => { set(out, 'uimage', 'U-Boot görüntüsü (gömülü Linux)', 'system', 'application/octet-stream', 'uimage'); const n = cstr(b, 32, 32); if (n) out.details.push(`ad: ${n}`); }],
  [(b) => has(b, 0, 'ANDROID!'), (b, x, out) => set(out, 'androidboot', 'Android açılış görüntüsü (boot.img)', 'system', 'application/octet-stream', 'img')],
  [(b) => u32le(b, 0) === 0xed26ff3a, (b, x, out) => set(out, 'sparse', 'Android sparse disk görüntüsü', 'disk', 'application/octet-stream', 'img')],
  [(b) => has(b, 0, 'glTF') && u32le(b, 4) >= 1 && u32le(b, 4) <= 3, glb],
  [(b) => /^ply\r?\n/.test(ascii(b, 0, 5)), ply],
  [(b) => has(b, 0, 'Kaydara FBX Binary'), (b, x, out) => { set(out, 'fbx', 'FBX 3B model', 'model3d', 'application/octet-stream', 'fbx'); const v = u32le(b, 23); out.details.push(`FBX ${Math.floor(v / 1000)}.${Math.floor((v % 1000) / 100)}`); }],
  [(b) => has(b, 0, 'BLENDER'), (b, x, out) => set(out, 'blend', 'Blender sahnesi (.blend)', 'model3d', 'application/x-blender', 'blend')],
  [(b) => has(b, 0, 'PXR-USDC'), (b, x, out) => set(out, 'usd', 'USD 3B sahne (USDC)', 'model3d', 'model/vnd.usd', 'usd')],
  [(b) => bytesEq(b, 0, [0xff, 0xfe, 0xff, 0x0e]) && utf16le(b, 4, 16) === 'SketchUp', (b, x, out) => set(out, 'skp', 'SketchUp modeli (SKP)', 'cad', 'application/vnd.sketchup.skp', 'skp')],
  [(b) => /^AC10[0-3]\d$/.test(ascii(b, 0, 6)), dwg],
  [(b, x) => b.length >= 84 && u32le(b, 80) > 0 && x.size === 84 + 50 * u32le(b, 80), (b, x, out) => { set(out, 'stl', 'STL 3B model (ikili)', 'model3d', 'model/stl', 'stl'); out.details.push(`${u32le(b, 80)} üçgen`); }],
];

/* ================= metin tabanlı türler ================= */
/** Metin olarak çözülmüş dosya başı → { kind, label, category, details[] } ya da null */
export function sysText(text, name = '') {
  const t = String(text || ''); const s = t.replace(/^﻿/, '').trimStart(); const ext = fileExt(name);
  const R = (kind, label, category, details = []) => ({ kind, label, category, details: details.filter(Boolean) });
  const sb = s.match(/^#!\s*(\S+)(?:[ \t]+(\S+))?/);
  if (sb && !/^#!AMR/.test(s)) {
    if (/makeself/i.test(t)) return R('makeself', 'Kendiliğinden açılan Linux kurulum arşivi (makeself .run)', 'archive', ['kabuk betiği + içine gömülü arşiv: çalıştırınca kendini açar ve kurulum yapar', 'yalnız güvendiğin kaynaktan çalıştır']);
    let ip = sb[1].split('/').pop(); if (ip === 'env') ip = (sb[2] || '').replace(/^-.*/, '') || 'env';
    const label = /^(?:ba|z|da|k|fi|c|tc|a)?sh$/.test(ip) ? `Kabuk betiği (${ip})` : /^python/.test(ip) ? 'Python betiği' : /^(?:node|deno|bun)/.test(ip) ? 'JavaScript betiği' : /^perl/.test(ip) ? 'Perl betiği' : /^ruby/.test(ip) ? 'Ruby betiği' : /^php/.test(ip) ? 'PHP betiği' : `Betik (${ip})`;
    return R('code', label, 'code', [`yorumlayıcı: ${sb[1]}${sb[2] && ip !== 'env' && sb[1].endsWith('env') ? ` ${sb[2]}` : ''}`]);
  }
  if (/^\[Desktop Entry\]/m.test(s)) return R('desktop', 'Linux masaüstü kısayolu (.desktop)', 'text', [s.match(/^Name=(.+)$/m)?.[1] && `ad: ${s.match(/^Name=(.+)$/m)[1].trim()}`, s.match(/^Exec=(.+)$/m)?.[1] && `çalıştırır: ${s.match(/^Exec=(.+)$/m)[1].trim().slice(0, 120)}`]);
  if (/^\[Unit\]/m.test(s) && /^\[(?:Service|Install|Timer|Socket|Mount|Path)\]/m.test(s)) return R('systemd', 'systemd birim dosyası (Linux hizmeti)', 'code', [s.match(/^Description=(.+)$/m)?.[1] && `açıklama: ${s.match(/^Description=(.+)$/m)[1].trim()}`]);
  const pem = s.match(/^-----BEGIN ([A-Z0-9 ]+)-----/);
  if (pem) return /PRIVATE KEY/.test(pem[1]) ? R('pem', 'Gizli anahtar (PEM)', 'data', ['GİZLİ: bu dosyayı kimseyle ve hiçbir yapay zekâyla paylaşma']) : R('pem', /CERTIFICATE/.test(pem[1]) ? 'Sertifika (PEM)' : /PGP/.test(pem[1]) ? 'PGP anahtarı / imzası' : 'Açık anahtar (PEM)', 'data', [pem[1].toLowerCase()]);
  if (/^(?:ssh-(?:rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-ssh-ed25519@openssh\.com) AAAA/.test(s)) return R('sshpub', 'SSH açık anahtarı', 'data');
  if (/^\[Script Info\]/.test(s)) return R('ass', 'Altyazı (ASS / SSA)', 'text');
  if (/^#EXTM3U/.test(s)) return R('m3u', /#EXT-X-/.test(s) ? 'HLS canlı yayın listesi (M3U8)' : 'Oynatma listesi (M3U)', 'text', [`${(s.match(/^#EXTINF/gm) || []).length} öğe`]);
  if (/^(?:REM .*\r?\n)*FILE\s+".+"\s+(?:BINARY|WAVE|MP3|MOTOROLA|AIFF)/m.test(s)) return R('cue', 'CD görüntüsü tanımı (CUE)', 'disk', [`${(s.match(/^\s*TRACK\s/gm) || []).length} iz`]);
  if (/^# Disk DescriptorFile/.test(s)) return R('vmdk', 'VMware disk tanımı (VMDK)', 'disk');
  if (/^pkgname=/m.test(s) && /^pkgver=/m.test(s)) return R('pkgbuild', 'Arch Linux paket tarifi (PKGBUILD)', 'code', [`paket: ${s.match(/^pkgname=\(?['"]?([^'"\s)]+)/m)?.[1] || '?'}`]);
  if (/^Name:\s+\S+/m.test(s) && /^Version:\s+\S+/m.test(s) && /^%(?:description|prep|build|install|files)\b/m.test(s)) return R('rpmspec', 'RPM paket tarifi (.spec)', 'code');
  if (/^Package:\s+\S+/m.test(s) && /^(?:Version|Architecture|Depends):/m.test(s)) return R('debcontrol', 'Debian paket bilgisi (control)', 'text', [`paket: ${s.match(/^Package:\s+(\S+)/m)[1]}`]);
  if (/^(?:#.*\r?\n|\s*\r?\n)*FROM\s+\S+/i.test(s) && /^(?:RUN|COPY|ADD|CMD|ENTRYPOINT|WORKDIR)\s/m.test(s)) return R('dockerfile', 'Dockerfile (konteyner tarifi)', 'code');
  if (/^ISO-10303-21;/.test(s)) { const ifc = s.match(/FILE_SCHEMA\s*\(\s*\(\s*'(IFC[\w]*)/i); return ifc ? R('ifc', 'IFC yapı bilgi modeli (BIM)', 'cad', [`şema ${ifc[1].toUpperCase()}`, `${(s.match(/IFCWALL/gi) || []).length || '?'} duvar kaydı (dosya başında)`]) : R('step', 'STEP 3B CAD modeli', 'cad'); }
  if (/^\s*0\s*\r?\n\s*SECTION\s*\r?\n/.test(s)) return R('dxf', 'DXF çizimi (AutoCAD)', 'cad', [s.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/)?.[1] && `AutoCAD ${DWG_V[s.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/)[1]] || ''} biçimi`]);
  if (/^solid\b/.test(s) && /\bfacet\s+normal\b/.test(s)) return R('stl', 'STL 3B model (metin)', 'model3d', [`${(s.match(/\bfacet\s+normal\b/g) || []).length} üçgen${t.length >= 4000 ? '+' : ''}`]);
  const vN = (s.match(/^v\s+-?[\d.]/gm) || []).length, fN = (s.match(/^f\s+-?\d/gm) || []).length;
  if (vN >= 3 && fN >= 1) return R('obj', 'OBJ 3B model', 'model3d', [`${vN} köşe, ${fN} yüz${t.length >= 4000 ? ' (dosya başında)' : ''}`, /^mtllib\s+(\S+)/m.test(s) && `malzeme dosyası: ${s.match(/^mtllib\s+(\S+)/m)[1]}`]);
  if ((s.match(/^G[0-3]\s/gm) || []).length >= 5) return R('gcode', '3B yazıcı / CNC komutları (G-code)', 'code');
  if (/^[{[]/.test(s)) {
    try { const j = JSON.parse(t); if (j && typeof j === 'object' && j.asset?.version && (j.meshes || j.scenes || j.nodes)) return R('gltf', 'glTF 3B model (JSON)', 'model3d', [`glTF ${j.asset.version}`, gltfSummary(j)]); } catch { /* JSON değil ya da yarım */ }
  }
  if (/^<\?xml|^</.test(s)) {
    if (/<COLLADA\b/.test(s)) return R('dae', 'COLLADA 3B model (DAE)', 'model3d');
    if (/<kml\b/.test(s)) return R('kml', 'Harita verisi (KML)', 'data');
    if (/<gpx\b/.test(s)) return R('gpx', 'GPS izi (GPX)', 'data', [`${(s.match(/<trkpt\b/g) || []).length} nokta (dosya başında)`]);
    if (/<FictionBook\b/.test(s)) return R('fb2', 'FB2 e-kitap', 'doc');
    if (/<model\b[^>]*xmlns="http:\/\/schemas\.microsoft\.com\/3dmanufacturing/.test(s)) return R('3mfmodel', '3MF model verisi', 'model3d');
  }
  void ext;
  return null;
}

/* ================= 360° panorama ================= */
/** JPEG/PNG/WebP başı + boyut → { pano: 'xmp'|'ratio', detail } ya da null.
 *  "xmp": dosyada GPano:ProjectionType=equirectangular etiketi var (telefon / 360 kamera yazar).
 *  "ratio": etiket yok ama oran tam 2:1 ve geniş; yalnız olasılık olarak söylenir. */
export function panorama(head, width = 0, height = 0) {
  const t = head instanceof Uint8Array ? latin1(head.subarray(0, Math.min(head.length, 262144))) : String(head || '');
  if (/GPano:ProjectionType\s*(?:=\s*["']|>)\s*equirectangular/i.test(t) || /GPano:UsePanoramaViewer\s*(?:=\s*["']|>)\s*(?:true|1)/i.test(t)) {
    const full = t.match(/GPano:FullPanoWidthPixels\s*(?:=\s*["']|>)\s*(\d+)/i)?.[1];
    return { pano: 'xmp', detail: `360° panorama (GPano etiketi${full ? `, tam genişlik ${full} piksel` : ''})` };
  }
  if (/GCamera:MotionPhoto\s*(?:=\s*["']|>)\s*1|GCamera:MicroVideo\s*(?:=\s*["']|>)\s*1/i.test(t)) return { pano: '', motion: true, detail: 'hareketli fotoğraf (içinde kısa video var)' };
  if (width >= 2000 && width === height * 2) return { pano: 'ratio', detail: 'oranı tam 2:1: 360° panorama olabilir (etiketi yok)' };
  return null;
}

/* ================= tarayıcıda: parça parça okuyarak ================= */
/** read(offset, length) → Promise<Uint8Array>. İki tura kadar ek parça (ISO kök klasörü, GPT tablosu, kurulum programı eki) okur. */
export async function sysProbe(read, size, name = '', head = null) {
  head = head && head.length >= Math.min(size, HEAD) ? head : await read(0, Math.min(size, HEAD));
  const tail = size > head.length ? await read(Math.max(0, size - 65536), Math.min(size, 65536)) : head;
  const chunks = [];
  let res = sysSniff(head, { name, size, tail, chunks });
  for (let round = 0; round < 2 && res?.wants?.length; round++) {
    for (const w of res.wants.slice(0, 4)) chunks.push({ offset: w.offset, bytes: await read(w.offset, w.length) });
    res = sysSniff(head, { name, size, tail, chunks });
  }
  if (res) delete res.wants;
  return res;
}
