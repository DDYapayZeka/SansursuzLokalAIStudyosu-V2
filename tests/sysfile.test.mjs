import test from 'node:test';
import assert from 'node:assert/strict';
import { sysSniff, sysText, panorama, sysProbe, peInfo, elfInfo } from '../docs/sysfile.js';

/* Elde kurulmuş küçük başlıklar: gerçek ISO / EXE / paket taşımadan ayrıştırıcıları sınar. */
const put = (u, o, v) => { if (typeof v === 'string') for (let i = 0; i < v.length; i++) u[o + i] = v.charCodeAt(i) & 0xff; else u.set(v, o); };
const le16 = (n) => [n & 255, (n >>> 8) & 255], le32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const be16 = (n) => [(n >>> 8) & 255, n & 255], be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const isoRec = (name, dir, lba = 30) => { const n = [...name].map((c) => c.charCodeAt(0)); const len = 33 + n.length + (n.length % 2 ? 0 : 1); const r = new Uint8Array(len); r[0] = len; put(r, 2, le32(lba)); r[25] = dir ? 2 : 0; r[32] = n.length; put(r, 33, n); return r; };

function makeIso() {
  const u = new Uint8Array(22 * 2048);
  u[510] = 0x55; u[511] = 0xaa; /* isohybrid MBR */
  u[0x8000] = 1; put(u, 0x8001, 'CD001'); put(u, 0x8028, 'Ubuntu 24.04 LTS amd64'.padEnd(32, ' ')); put(u, 0x8050, le32(3000)); put(u, 0x8080, le16(2048));
  put(u, 0x8000 + 156 + 2, le32(21)); put(u, 0x8000 + 156 + 10, le32(2048));
  u[0x8800] = 0; put(u, 0x8801, 'CD001'); put(u, 0x8807, 'EL TORITO SPECIFICATION'); put(u, 0x8800 + 71, le32(20));
  u[0x9000] = 255; put(u, 0x9001, 'CD001');
  const cat = 20 * 2048; u[cat] = 1; u[cat + 1] = 0; u[cat + 64] = 0x91; u[cat + 65] = 0xef;
  let p = 21 * 2048; for (const r of [isoRec('\0', true), isoRec('\x01', true), isoRec('CASPER', true), isoRec('EFI', true), isoRec('MD5SUM.TXT;1', false)]) { u.set(r, p); p += r.length; }
  return u;
}

test('ISO: etiket, boyut, BIOS + UEFI açılış, USB, kök klasör, dağıtım ipucu', () => {
  const u = makeIso();
  const r = sysSniff(u, { name: 'ubuntu.iso', size: u.length });
  assert.equal(r.kind, 'iso'); assert.equal(r.category, 'disk');
  const d = r.details.join(' | ');
  assert.match(d, /etiket: Ubuntu 24\.04 LTS amd64/);
  assert.match(d, /birim boyutu 5\.9 MB/);
  assert.match(d, /açılışlı \(BIOS \+ UEFI\)/);
  assert.match(d, /isohybrid/);
  assert.match(d, /kök klasör: CASPER\/, EFI\/, MD5SUM\.TXT/);
  assert.match(d, /Ubuntu tabanlı/);
});

test('ISO: kök klasör baş tamponda yoksa ikinci turda okunur (sysProbe)', async () => {
  const u = makeIso();
  const head = u.subarray(0, 0x9000); /* katalog ve kök klasör dışarıda */
  const first = sysSniff(head, { name: 'a.iso', size: u.length });
  assert.equal(first.kind, 'iso'); assert.ok(first.wants.length >= 2, 'eksik parçalar istenir');
  const reads = [];
  const read = async (o, n) => { reads.push(o); return u.subarray(o, o + n); };
  const r = await sysProbe(read, u.length, 'a.iso', head);
  assert.match(r.details.join(' '), /kök klasör: CASPER/);
  assert.equal(r.wants, undefined);
});

function makePe({ machine = 0x8664, dll = false, overlay = null } = {}) {
  const sec = 0x200, end = 0x400;
  const u = new Uint8Array(end + (overlay?.length || 0));
  put(u, 0, 'MZ'); put(u, 0x3c, le32(0x40)); put(u, 0x40, 'PE\0\0');
  put(u, 0x44, le16(machine)); put(u, 0x46, le16(1)); put(u, 0x54, le16(240)); put(u, 0x56, le16(dll ? 0x2022 : 0x22));
  const opt = 0x58; put(u, opt, le16(0x20b)); put(u, opt + 68, le16(2)); put(u, opt + 108, le32(16));
  const st = opt + 240; put(u, st, '.text'); put(u, st + 16, le32(sec)); put(u, st + 20, le32(sec));
  if (overlay) u.set(overlay, end);
  return u;
}

test('EXE: mimari, GUI, DLL; sonuna eklenmiş 7-Zip arşivi = SFX', () => {
  const plain = sysSniff(makePe(), { name: 'oyun.exe' });
  assert.equal(plain.label, 'Windows programı (EXE)'); assert.match(plain.details[0], /x64 \(64 bit\), pencereli \(GUI\)/);
  assert.equal(sysSniff(makePe({ dll: true, machine: 0xaa64 }), { name: 'a.dll' }).label, 'Windows kitaplığı (DLL)');
  const ov = new Uint8Array(3000); put(ov, 0, '7z\xbc\xaf\x27\x1c');
  const u = makePe({ overlay: ov });
  assert.equal(peInfo(u, u.length).overlaySize, 3000);
  const r = sysSniff(u, { name: 'kur.exe', size: u.length });
  assert.equal(r.sfx, '7-Zip'); assert.match(r.label, /Kendiliğinden açılan 7-Zip arşivi \(SFX/);
  assert.match(r.details.join(' '), /3 KB veri/);
  const nsis = new Uint8Array(600); put(nsis, 4, [0xef, 0xbe, 0xad, 0xde]); put(nsis, 8, 'NullsoftInst');
  assert.match(sysSniff(makePe({ overlay: nsis }), { name: 'setup.exe' }).label, /kurulum programı \(NSIS\)/);
});

test('ELF: mimari, PIE/dinamik bağlayıcı, kitaplık, AppImage, çekirdek modülü', () => {
  const elf = (type, interp = '', extra = null) => {
    const u = new Uint8Array(512); put(u, 0, [0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]); put(u, 16, le16(type)); put(u, 18, le16(0x3e));
    put(u, 32, le32(64)); put(u, 54, le16(56)); put(u, 56, le16(interp ? 1 : 0));
    if (interp) { put(u, 64, le32(3)); put(u, 72, le32(200)); put(u, 96, le32(interp.length + 1)); put(u, 200, interp); }
    if (extra) extra(u);
    return u;
  };
  const prog = sysSniff(elf(3, '/lib64/ld-linux-x86-64.so.2'), { name: 'ls' });
  assert.equal(prog.label, 'Linux programı (ELF)'); assert.match(prog.details[0], /x86-64 \(64 bit\), dinamik bağlı \(\/lib64\/ld-linux-x86-64\.so\.2\), glibc/);
  assert.equal(elfInfo(elf(2)).interp, '');
  assert.match(sysSniff(elf(2), { name: 'busybox' }).details[0], /statik bağlı/);
  assert.equal(sysSniff(elf(3), { name: 'libz.so.1' }).label, 'Linux paylaşımlı kitaplığı (.so)');
  assert.match(sysSniff(elf(3, '/lib/ld-musl-x86_64.so.1'), { name: 'a' }).details[0], /musl/);
  assert.equal(sysSniff(elf(2, '/lib64/ld-linux-x86-64.so.2', (u) => put(u, 8, 'AI\x02')), { name: 'Krita.AppImage' }).kind, 'appimage');
  const ko = sysSniff(elf(1, '', (u) => put(u, 300, 'vermagic=6.8.0-45-generic SMP preempt mod_unload\0')), { name: 'nvidia.ko' });
  assert.equal(ko.label, 'Linux çekirdek modülü (.ko)'); assert.match(ko.details[0], /çekirdek 6\.8\.0-45-generic/);
});

test('Linux paketleri: deb, rpm, Snap, initramfs, .tar.zst, Arch paketi', () => {
  const ar = new Uint8Array(400); put(ar, 0, '!<arch>\n');
  const mem = (o, name, size) => { put(ar, o, name.padEnd(16, ' ')); put(ar, o + 48, String(size).padEnd(10, ' ')); put(ar, o + 58, '`\n'); return o + 60 + size + (size & 1); };
  let o = mem(8, 'debian-binary', 4); o = mem(o, 'control.tar.zst', 10); mem(o, 'data.tar.zst', 20);
  const deb = sysSniff(ar, { name: 'paket.deb' });
  assert.equal(deb.kind, 'deb'); assert.match(deb.details[0], /debian-binary, control\.tar\.zst, data\.tar\.zst/);
  const rpm = new Uint8Array(96); put(rpm, 0, [0xed, 0xab, 0xee, 0xdb, 3, 0]); put(rpm, 10, 'firefox-128.0-1.fc40\0');
  const rr = sysSniff(rpm, { name: 'firefox.rpm' }); assert.equal(rr.kind, 'rpm'); assert.match(rr.details[0], /paket: firefox-128\.0-1\.fc40/);
  const sq = new Uint8Array(96); put(sq, 0, 'hsqs'); put(sq, 4, le32(1234)); put(sq, 20, le16(6)); put(sq, 28, le16(4)); put(sq, 30, le16(0));
  const snap = sysSniff(sq, { name: 'code_150.snap' }); assert.equal(snap.label, 'Snap paketi (Ubuntu, squashfs)'); assert.match(snap.details[0], /squashfs 4\.0, zstd ile sıkıştırılmış, 1234 dosya/);
  const cp = new Uint8Array(200); put(cp, 0, '070701'); put(cp, 94, '0000001A'); put(cp, 110, 'kernel/x86/microcode/a.bin\0');
  assert.match(sysSniff(cp, { name: 'initrd.img-6.8' }).label, /initramfs/);
  const zst = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0, 0]);
  assert.equal(sysSniff(zst, { name: 'yedek.tar.zst' }).details[0], 'içinde TAR arşivi var (birden çok dosya)');
  assert.equal(sysSniff(zst, { name: 'firefox-128.0-1-x86_64.pkg.tar.zst' }).label, 'Arch Linux paketi (.pkg.tar)');
  const gz = new Uint8Array([0x1f, 0x8b, 8, 8, 0, 0, 0, 0, 0, 3, ...[...'yedek.tar'].map((c) => c.charCodeAt(0)), 0, 1, 2]);
  const g = sysSniff(gz, { name: 'yedek.gz' }); assert.match(g.details.join(' '), /önceki adı: yedek\.tar.*içinde TAR/);
  assert.equal(sysSniff(new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3]), { name: 'musl-1.2.apk' }).label, 'Alpine Linux paketi (APK)');
});

test('Disk görüntüleri: GPT bölümleri, MBR, ext4, qcow2, LUKS, VHD (sondan)', () => {
  const g = new Uint8Array(1024 + 128 * 4); g[510] = 0x55; g[511] = 0xaa; g[446 + 4] = 0xee; put(g, 446 + 12, le32(100000));
  put(g, 512, 'EFI PART'); put(g, 512 + 72, le32(2)); put(g, 512 + 80, le32(4)); put(g, 512 + 84, le32(128));
  const entry = (i, typeHex, first, last, name) => { const o = 1024 + i * 128; put(g, o, typeHex.match(/../g).map((h) => parseInt(h, 16))); put(g, o + 32, le32(first)); put(g, o + 40, le32(last)); for (let k = 0; k < name.length; k++) put(g, o + 56 + k * 2, le16(name.charCodeAt(k))); };
  entry(0, '28732ac11ff8d211ba4b00a0c93ec93b', 2048, 1050623, 'EFI System Partition');
  entry(1, 'af3dc60f838472478e793d69d8477de4', 1050624, 3147775, '');
  const gr = sysSniff(g, { name: 'disk.img', size: 2 ** 31 });
  assert.equal(gr.kind, 'gpt'); assert.match(gr.details[0], /2 bölüm: EFI System Partition \(EFI sistem\) 512\.0 MB, Linux 1\.0 GB/);
  const m = new Uint8Array(512); m[510] = 0x55; m[511] = 0xaa; m[446] = 0x80; m[446 + 4] = 0x0c; put(m, 446 + 12, le32(2048 * 1024)); m[462 + 4] = 0x83; put(m, 462 + 12, le32(4096));
  assert.match(sysSniff(m, { name: 'sd.img' }).details[0], /2 bölüm: FAT32 1\.0 GB, Linux 2\.0 MB/);
  const e = new Uint8Array(2048); put(e, 1024, le32(65536)); put(e, 1024 + 4, le32(262144)); put(e, 1024 + 24, le32(2)); e[1080] = 0x53; e[1081] = 0xef; put(e, 1024 + 0x60, le32(0x2c0)); put(e, 1024 + 0x78, 'rootfs');
  const ex = sysSniff(e, { name: 'rootfs.img' }); assert.equal(ex.kind, 'ext4'); assert.match(ex.details[0], /etiket: rootfs, boyut 1\.0 GB/);
  const q = new Uint8Array(64); put(q, 0, 'QFI\xfb'); put(q, 4, be32(3)); put(q, 24, [0, 0, 0, 5, 0, 0, 0, 0]);
  assert.match(sysSniff(q, { name: 'win.qcow2' }).details[0], /sürüm 3, sanal boyut 20\.0 GB/);
  const l = new Uint8Array(128); put(l, 0, 'LUKS\xba\xbe'); put(l, 6, be16(2));
  assert.equal(sysSniff(l, {}).label, 'Şifreli disk bölümü (LUKS2)');
  const tail = new Uint8Array(1024); put(tail, 512, 'conectix'); put(tail, 512 + 48, [0, 0, 0, 2, 0, 0, 0, 0]); put(tail, 512 + 60, be32(2));
  const v = sysSniff(new Uint8Array(4096), { name: 'a.vhd', size: 1 << 30, tail });
  assert.equal(v.kind, 'vhd'); assert.match(v.details[0], /sabit boyutlu, sanal boyut 8\.0 GB/);
});

test('3B ve CAD: GLB sayıları, ikili STL, PLY, DWG; metin: OBJ, STL, glTF, IFC, DXF', () => {
  const json = JSON.stringify({ asset: { version: '2.0', generator: 'Blender 4.2' }, meshes: [{}, {}], materials: [{}], animations: [{}] });
  const jb = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, ' '));
  const glb = new Uint8Array(20 + jb.length); put(glb, 0, 'glTF'); put(glb, 4, le32(2)); put(glb, 8, le32(glb.length)); put(glb, 12, le32(jb.length)); put(glb, 16, 'JSON'); glb.set(jb, 20);
  const g = sysSniff(glb, { name: 'ev.glb' }); assert.equal(g.category, 'model3d'); assert.equal(g.details[0], 'glTF 2, 2 mesh, 1 malzeme, 1 animasyon, üreten: Blender 4.2');
  const stl = new Uint8Array(84 + 50 * 12); put(stl, 0, 'solid binary header'); put(stl, 80, le32(12));
  const s = sysSniff(stl, { name: 'parca.stl', size: stl.length }); assert.equal(s.kind, 'stl'); assert.equal(s.details[0], '12 üçgen');
  const ply = new TextEncoder().encode('ply\nformat binary_little_endian 1.0\nelement vertex 8\nelement face 6\nend_header\n');
  assert.equal(sysSniff(ply, {}).details[0], 'ikili, 8 nokta, 6 yüz');
  assert.match(sysSniff(new TextEncoder().encode('AC1032\0\0\0\0'), {}).details[0], /AutoCAD 2018/);
  assert.equal(sysText('# Blender\nmtllib kup.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n').kind, 'obj');
  assert.match(sysText('solid kup\n facet normal 0 0 1\n outer loop\n').details[0], /1 üçgen/);
  assert.equal(sysText(json).kind, 'gltf');
  const ifc = sysText("ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCWALL('x');\n#2=IFCWALL('y');\n");
  assert.equal(ifc.kind, 'ifc'); assert.match(ifc.details.join(', '), /şema IFC4, 2 duvar/);
  assert.equal(sysText("ISO-10303-21;\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));").kind, 'step');
  assert.equal(sysText('  0\nSECTION\n  2\nHEADER\n  9\n$ACADVER\n  1\nAC1027\n').details[0], 'AutoCAD 2013 biçimi');
});

test('metin tabanlı Linux dosyaları: betik, .desktop, systemd, gizli anahtar, makeself, PKGBUILD', () => {
  assert.equal(sysText('#!/usr/bin/env python3\nprint(1)\n').label, 'Python betiği');
  assert.equal(sysText('#!/bin/bash\necho a\n').label, 'Kabuk betiği (bash)');
  const d = sysText('[Desktop Entry]\nName=Krita\nExec=krita %U\nType=Application\n');
  assert.equal(d.kind, 'desktop'); assert.deepEqual(d.details, ['ad: Krita', 'çalıştırır: krita %U']);
  assert.equal(sysText('[Unit]\nDescription=Class sunucusu\n[Service]\nExecStart=/usr/bin/node s.cjs\n').kind, 'systemd');
  const k = sysText('-----BEGIN OPENSSH PRIVATE KEY-----\nb3Blbn...\n');
  assert.equal(k.label, 'Gizli anahtar (PEM)'); assert.match(k.details[0], /kimseyle/);
  assert.equal(sysText('#!/bin/sh\n# This script was generated using Makeself 2.4.5\n').kind, 'makeself');
  assert.equal(sysText('pkgname=class\npkgver=1.0\n').kind, 'pkgbuild');
  assert.equal(sysText('Merhaba dünya'), null);
});

test('360° panorama: GPano etiketi kesin, 2:1 oran yalnız olasılık', () => {
  const x = new TextEncoder().encode('\xff\xd8 <x:xmpmeta><rdf:Description GPano:ProjectionType="equirectangular" GPano:FullPanoWidthPixels="8000"/>');
  assert.deepEqual(panorama(x, 8000, 4000), { pano: 'xmp', detail: '360° panorama (GPano etiketi, tam genişlik 8000 piksel)' });
  assert.equal(panorama(new Uint8Array(10), 6000, 3000).pano, 'ratio');
  assert.equal(panorama(new Uint8Array(10), 4000, 3000), null);
});

test('tanımadığı dosyada null döner (diğer tanıyıcılara bırakır)', () => {
  assert.equal(sysSniff(new TextEncoder().encode('%PDF-1.7\n'), { name: 'a.pdf' }), null);
  assert.equal(sysSniff(new TextEncoder().encode('Merhaba dünya, bu düz bir metin.'), { name: 'a.txt' }), null);
});
