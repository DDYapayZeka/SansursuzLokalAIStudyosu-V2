import { createAudit } from './audit.js';
import { createAgents } from './core.js';
import { createHarnesses } from './harness.js';
import { createStore } from './store.js';
import { registerCoreTools, createTools } from './tools.js';
import { uid } from './util.js';
import { createUI } from './ui.js';

const LABELS = {
  queued: 'Sırada', running: 'Çalışıyor', awaiting_review: 'Onay bekliyor', needs_revision: 'Düzeltme gerekli',
  done: 'Tamamlandı', rejected: 'Reddedildi', failed: 'Hata', cancelled: 'İptal edildi',
};

const waitBridge = (limit = 10000) => new Promise((resolve) => {
  const start = Date.now();
  const tick = () => {
    if (globalThis.defterApp) return resolve(globalThis.defterApp);
    if (Date.now() - start > limit) return resolve(null);
    setTimeout(tick, 50);
  };
  tick();
});

const dataUrlToBlob = async (dataUrl, mime = 'application/octet-stream') => {
  if (typeof fetch === 'function') return fetch(dataUrl).then((r) => r.blob());
  const [head, body] = String(dataUrl).split(',');
  const binary = atob(body || '');
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: head.match(/data:([^;]+)/)?.[1] || mime });
};

const contentText = (artifact) => {
  const value = artifact?.content;
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(artifact?.text || artifact?.dataUrl || '');
};

const progress = (job) => {
  const done = (job.steps || []).filter((s) => s.status === 'done').length;
  const total = (job.steps || []).length;
  return `${job.title} · ${LABELS[job.status] || job.status} · ${done}/${total} adım`;
};

async function boot() {
  const bridge = await waitBridge();
  if (!bridge) { console.warn('Class Ajanlar: defterApp köprüsü bulunamadı.'); return; }
  const store = await createStore();
  const audit = createAudit(store);
  const harnesses = createHarnesses({ bridge });
  const tools = registerCoreTools(createTools());
  let ui = null;
  const agents = createAgents({ store, audit, harnesses, tools, bridge, onJob: (job) => ui?.updateJob(job) });
  agents.registerBuiltins();

  const present = async (job) => {
    const artifact = job.artifacts?.[0];
    if (!artifact) return { text: `**${job.title}**\n\n${job.error || 'Ajan bir çıktı üretemedi.'}`, err: true };
    if (artifact.type === 'web') return { text: artifact.text || 'Web araması tamamlandı.', kind: 'web', web: artifact.content || [] };
    if (artifact.type === 'blob') {
      await bridge.chatFiles(`${job.title} · dosya hazır`, [{ name: artifact.filename, blob: artifact.blob, size: artifact.size }], 'Ajan');
      return { text: `**${job.title}**\n\nDosya hazır: ${artifact.filename} (${Math.round((artifact.size || 0) / 1024)} KB)` };
    }
    if (artifact.type === 'data') {
      const blob = await dataUrlToBlob(artifact.dataUrl || artifact.content, artifact.mime);
      await bridge.chatFiles(`${job.title} · görsel hazır`, [{ name: artifact.filename, blob, size: blob.size }], 'Ajan');
      return { text: `**${job.title}**\n\nGörsel hazır: ${artifact.filename}` };
    }
    if (artifact.type === 'url') {
      await bridge.chatFiles(`${job.title} · dosya hazır`, [{ name: artifact.filename, url: artifact.url, size: artifact.size }], 'Ajan');
      return { text: `**${job.title}**\n\nDönüştürülen dosya: ${artifact.filename}` };
    }
    if (artifact.mime === 'image/svg+xml' || String(artifact.filename || '').endsWith('.svg')) {
      const blob = new Blob([contentText(artifact)], { type: 'image/svg+xml' });
      await bridge.chatFiles(`${job.title} · görsel hazır`, [{ name: artifact.filename, blob, size: blob.size }], 'Ajan');
      return { text: `**${job.title}**\n\nÇevrimdışı poster hazır: ${artifact.filename}` };
    }
    const text = contentText(artifact);
    if (artifact.content?.questions && bridge.addOutput) {
      const out = await bridge.addOutput({ id: uid('ajout'), nbId: bridge.current?.()?.id || '', type: 'quiz', title: `${job.title} · ${artifact.content.questions.length} soru`, text: '', data: artifact.content, addedAt: Date.now(), agentJobId: job.id });
      return { text: `**${job.title}**\n\nQuiz hazır: ${artifact.content.questions.length} soru.`, kind: 'slides', outId: out.id };
    }
    if (text.length > 5000 || /\.(csv|json|html|txt|md)$/i.test(artifact.filename || '')) {
      const blob = new Blob([text], { type: artifact.mime || 'text/plain' });
      await bridge.chatFiles(`${job.title} · çıktı`, [{ name: artifact.filename || 'class-output.txt', blob, size: blob.size }], 'Ajan');
      return { text: `**${job.title}**\n\nÇıktı hazır: ${artifact.filename || 'class-output.txt'}` };
    }
    return { text: `**${job.title}**\n\n${text}` };
  };

  let running = false;
  const run = async (route, options = {}) => {
    if (running) { bridge.toast?.('Bir ajan zaten çalışıyor.'); return null; }
    const match = route?.pluginId ? route : agents.match(String(options.text || ''), { files: options.files || [] });
    if (!match) { bridge.toast?.('Bu görev için bir ajan bulunamadı.'); return null; }
    running = true;
    try {
      return await bridge.chatTask({
        cmd: options.text ? `/ajan ${match.name}: ${options.text.slice(0, 120)}` : '',
        via: 'Ajan',
        label: `${match.name} çalışıyor…`,
        run: async (set) => {
          const job = await agents.run(match, { ...options, onJob: (j) => set(progress(j)) });
          set(progress(job));
          return present(job);
        },
      });
    } catch (err) {
      bridge.toast?.(`Ajan hatası: ${err.message || err}`);
      return null;
    } finally {
      running = false;
      ui?.updateJob();
    }
  };

  ui = createUI({ agents, bridge, harnesses, store, toast: bridge.toast });
  ui.attach();
  globalThis.defterAgents = {
    match: (text, opts) => agents.match(text, opts),
    run,
    review: (jobId, decision, note) => agents.review(jobId, decision, note),
    cancel: (jobId) => agents.cancel(jobId),
    retry: (jobId) => agents.retry(jobId),
    jobs: (opts) => agents.listJobs(opts),
    plugins: () => agents.plugins(),
    registerPlugin: (manifest) => agents.registerPlugin(manifest),
    tools: () => tools.names(),
    harnesses: () => harnesses.describe(),
    verifyAudit: () => agents.verifyAudit(),
    exportData: () => agents.exportData(),
    importData: (data) => agents.importData(data),
    open: () => ui.open(),
    store, audit, agents,
  };
  document.dispatchEvent(new Event('defter-agents-ready'));
}

boot().catch((err) => console.error('Class Ajanlar başlatılamadı:', err));
