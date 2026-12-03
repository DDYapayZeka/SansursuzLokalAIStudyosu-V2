import { BUILTIN_PLUGINS } from './plugins.js';
import { clone, extOf, normalizeText, template, uid } from './util.js';
import { intentPoints } from './intent.js';

const REQUIRED = ['id', 'name', 'workflow'];

export function createAgents(options = {}) {
  const store = options.store;
  const audit = options.audit;
  const harnesses = options.harnesses;
  const tools = options.tools;
  const bridge = options.bridge || null;
  const now = options.now || Date.now;
  const makeId = options.uid || uid;
  const onJob = options.onJob || (() => {});
  const plugins = new Map();
  const controllers = new Map();
  const retryFiles = new Map();

  const validate = (manifest) => {
    for (const key of REQUIRED) if (!manifest?.[key]) throw new Error(`Eklenti eksik alan: ${key}`);
    if (!Array.isArray(manifest.workflow?.nodes) || !manifest.workflow.nodes.length) throw new Error('Eklentide en az bir iş düğümü gerekir.');
    const ids = new Set();
    for (const n of manifest.workflow.nodes) {
      if (!n.id || ids.has(n.id)) throw new Error(`Geçersiz veya yinelenen düğüm: ${n.id}`);
      ids.add(n.id);
      if (!tools.get(n.tool)) throw new Error(`Bilinmeyen araç: ${n.tool}`);
      for (const dep of n.dependsOn || []) if (!ids.has(dep) && !manifest.workflow.nodes.some((x) => x.id === dep)) throw new Error(`Bağımlılık bulunamadı: ${dep}`);
    }
    const output = manifest.workflow.artifactNode || manifest.workflow.output || manifest.workflow.nodes.at(-1).id;
    if (!ids.has(output)) throw new Error(`Çıktı düğümü bulunamadı: ${output}`);
    return manifest;
  };

  const registerPlugin = (manifest, persist = true) => {
    validate(manifest);
    plugins.set(manifest.id, clone(manifest));
    if (persist && store) store.put('plugins', clone(manifest)).catch(() => {});
    return plugins.get(manifest.id);
  };

  const registerBuiltins = () => BUILTIN_PLUGINS.forEach((p) => registerPlugin(p, false));

  const score = (manifest, text, files = []) => {
    const t = normalizeText(text);
    const triggers = manifest.triggers || {};
    let textPoints = 0;
    for (const phrase of triggers.any || []) if (t.includes(normalizeText(phrase))) textPoints += Math.max(6, normalizeText(phrase).length);
    for (const rx of triggers.rx || []) if (new RegExp(rx.source, rx.flags.includes('i') ? rx.flags : rx.flags + 'i').test(String(text))) textPoints += 10;
    /* kurallı niyet çözümleyici (agents/intent.js): kibar biçimleri de tanır, soru cümlelerini eler */
    if (triggers.intent) textPoints += intentPoints(triggers.intent, String(text), files);
    if (triggers.files) {
      if (!files.length) return 0;
      if ((triggers.any?.length || triggers.rx?.length || triggers.intent) && !textPoints) return 0;
      const allowed = triggers.files;
      if (!allowed.includes('*') && !files.some((f) => allowed.includes(extOf(f.name || f.file?.name)))) return 0;
      return textPoints + 12;
    }
    return textPoints;
  };

  const match = (text, { files = [] } = {}) => {
    let best = null;
    for (const manifest of plugins.values()) {
      const points = score(manifest, text, files);
      if (points > (best?.score || 0)) best = { pluginId: manifest.id, score: points, name: manifest.name, icon: manifest.icon };
    }
    return best;
  };

  const save = async (job) => { job.updatedAt = now(); await store.put('jobs', job); return job; };

  const resolveConfig = (node, job, results, files = job.request.files || []) => {
    const ctx = { nodes: Object.fromEntries([...results].map(([id, r]) => [id, { output: r.output }])) };
    const config = Object.fromEntries(Object.entries(node.config || {}).map(([k, v]) => [k, typeof v === 'string' ? template(v, ctx) : clone(v)]));
    if (config.fallbackFrom === 'text') config.fallback = job.request.text;
    delete config.fallbackFrom;
    if (files.length) {
      config.file ??= files[0].file || files[0];
      config.files ??= files.map((f) => f.file || f);
    }
    config.text ??= job.request.text;
    config.query ??= job.request.text;
    config.prompt ??= job.request.text;
    config.jobId = job.id;
    return config;
  };

  const execute = async (job, manifest, { signal, files = [], notify } = {}) => {
    const nodes = manifest.workflow.nodes;
    const done = new Map();
    const pending = new Set(nodes.map((n) => n.id));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let guard = nodes.length * nodes.length + 4;
    while (pending.size) {
      if (--guard < 0) throw new Error('İş akışında döngü var.');
      if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
      const ready = [...pending].filter((id) => (byId.get(id).dependsOn || []).every((dep) => done.has(dep)));
      if (!ready.length) throw new Error('İş akışı ilerleyemedi: bağımlılıklar çözümlenemedi.');
      const settled = await Promise.allSettled(ready.map(async (id) => {
        const n = byId.get(id);
        const config = resolveConfig(n, job, done, files);
        const step = job.steps.find((s) => s.id === id);
        step.status = 'running';
        step.startedAt = now();
        step.harness = n.harness === 'rules' ? 'rules' : (n.harness && n.harness !== 'any' && n.harness !== 'auto' ? n.harness : 'auto');
        await save(job);
        await audit.append('step.started', { step: id, tool: n.tool, agent: n.agent || 'worker' }, { jobId: job.id, actor: n.agent || 'worker' });
        try {
          const output = await tools.run(n.tool, config, {
            bridge, store, audit, harnesses, tools,
            nbId: job.nbId, signal,
            onPhase: (phase) => { if (!signal?.aborted) { step.phase = phase; save(job).catch(() => {}); notify?.(job); } },
          });
          done.set(id, { output, agent: n.agent || 'worker', at: now() });
          step.status = 'done';
          step.endedAt = now();
          await audit.append('step.completed', { step: id, summary: typeof output?.content === 'string' ? output.content.slice(0, 240) : output?.filename || output?.type || '' }, { jobId: job.id, actor: n.agent || 'worker' });
        } catch (err) {
          step.status = signal?.aborted && String(err?.name) === 'AbortError' ? 'cancelled' : 'failed';
          step.error = String(err?.message || err);
          step.endedAt = now();
          await audit.append('step.failed', { step: id, error: step.error }, { jobId: job.id, actor: n.agent || 'worker' });
          throw err;
        } finally {
          await save(job);
        }
        pending.delete(id);
      }));
      const errors = settled.filter((r) => r.status === 'rejected').map((r) => r.reason);
      if (errors.length) throw errors.find((e) => String(e?.name) !== 'AbortError') || errors[0];
    }
    const outputId = manifest.workflow.artifactNode || manifest.workflow.output || nodes.at(-1).id;
    return { artifact: done.get(outputId)?.output, outputs: Object.fromEntries([...done].map(([id, r]) => [id, r.output])) };
  };

  const evaluate = async (job, manifest, artifact) => {
    const rules = manifest.acceptance?.length ? manifest.acceptance : [{ check: 'hasArtifact', text: 'Kullanılabilir bir çıktı üretildi' }];
    const result = await tools.run('review.rules', { value: artifact, rules }, { bridge, harnesses, tools, store, audit });
    return rules.map((rule, i) => ({ id: rule.id || `c${i + 1}`, text: rule.text || rule.check, ok: !result.failures.includes(rule.text || rule.check) }));
  };

  const run = async (route, options = {}) => {
    const plugin = plugins.get(route?.pluginId || options.pluginId);
    if (!plugin) throw new Error('Eklenti bulunamadı.');
    const files = options.files || [];
    if (plugin.triggers?.files && !files.length) throw new Error('Bu ajan için sohbete bir dosya eklemelisin.');

    const existing = options.retryJobId ? await store.get('jobs', options.retryJobId) : null;
    const job = existing || {
      id: makeId('job'), pluginId: plugin.id, title: plugin.name,
      status: 'queued', createdAt: now(), updatedAt: now(),
      request: { text: String(options.text || route.text || ''), files: files.map((f) => ({ name: f.name || f.file?.name || 'dosya', type: f.type || f.file?.type || '', size: f.size || f.file?.size || 0 })), reply: options.reply || null },
      nbId: bridge?.current?.()?.id || '',
      steps: plugin.workflow.nodes.map((n) => ({ id: n.id, status: 'queued', agent: n.agent || 'worker' })),
      criteria: [], review: { status: 'pending' }, artifacts: [], outputs: {},
    };
    if (existing) {
      job.status = 'queued'; job.error = ''; job.criteria = []; job.review = { status: 'pending' };
      job.steps = plugin.workflow.nodes.map((n) => ({ id: n.id, status: 'queued', agent: n.agent || 'worker' }));
    }
    if (files.length) {
      retryFiles.delete(job.id);
      retryFiles.set(job.id, files);
      if (retryFiles.size > 20) retryFiles.delete(retryFiles.keys().next().value);
    }
    await save(job);
    await audit.append(existing ? 'job.retried' : 'job.created', { pluginId: plugin.id, request: job.request.text.slice(0, 500), files: job.request.files }, { jobId: job.id, actor: 'requester' });
    const controller = new AbortController();
    const relayAbort = () => controller.abort(options.signal?.reason ?? 'İptal edildi');
    if (options.signal?.aborted) relayAbort();
    else options.signal?.addEventListener?.('abort', relayAbort, { once: true });
    const notify = (j) => { onJob(j); options.onJob?.(j); };
    controllers.set(job.id, controller);
    try {
      job.status = 'running';
      await save(job);
      const { artifact, outputs } = await execute(job, plugin, { signal: controller.signal, files, notify: options.onJob });
      job.artifacts = [artifact].filter(Boolean);
      job.outputs = outputs;
      job.criteria = await evaluate(job, plugin, artifact);
      job.status = job.criteria.every((c) => c.ok) ? 'awaiting_review' : 'needs_revision';
      await audit.append('job.ready', { criteria: job.criteria, artifact: artifact?.filename || artifact?.type || '' }, { jobId: job.id, actor: plugin.id });
      await save(job);
      notify(job);
      return job;
    } catch (err) {
      if (!controller.signal.aborted) controller.abort(err);
      job.status = String(err?.name) === 'AbortError' ? 'cancelled' : 'failed';
      job.error = String(err?.message || err);
      await audit.append('job.failed', { error: job.error }, { jobId: job.id, actor: plugin.id });
      await save(job);
      notify(job);
      return job;
    } finally {
      options.signal?.removeEventListener?.('abort', relayAbort);
      controllers.delete(job.id);
    }
  };

  const review = async (jobId, decision, note = '') => {
    const job = await store.get('jobs', jobId);
    if (!job) throw new Error('İş bulunamadı.');
    if (!['awaiting_review', 'needs_revision'].includes(job.status)) throw new Error('Bu iş şu anda onaya hazır değil.');
    const accepted = decision === 'accept';
    await store.put('approvals', { id: jobId, jobId, decision: accepted ? 'accepted' : 'rejected', note, at: now(), by: 'requester' });
    job.review = { status: accepted ? 'accepted' : 'rejected', note, at: now(), by: 'requester' };
    job.status = accepted ? 'done' : 'rejected';
    await save(job);
    await audit.append('job.reviewed', { decision: job.review.status, note }, { jobId, actor: 'requester' });
    onJob(job);
    return job;
  };

  const cancel = async (jobId, reason = '') => {
    const job = await store.get('jobs', jobId);
    if (!job) throw new Error('İş bulunamadı.');
    if (['done', 'failed', 'rejected', 'cancelled'].includes(job.status)) return job;
    controllers.get(jobId)?.abort();
    job.status = 'cancelled';
    job.error = reason;
    await save(job);
    await audit.append('job.cancelled', { reason }, { jobId, actor: 'requester' });
    onJob(job);
    return job;
  };

  const retry = async (jobId) => {
    const job = await store.get('jobs', jobId);
    if (!job) throw new Error('İş bulunamadı.');
    if (!['failed', 'needs_revision', 'cancelled', 'rejected'].includes(job.status)) throw new Error('Bu iş yeniden başlatılamaz.');
    const files = retryFiles.get(jobId) || [];
    if (plugins.get(job.pluginId)?.triggers?.files && !files.length) throw new Error('Bu işin dosyası artık bellekte yok; dosyayı sohbete yeniden ekleyip görevi başlatın.');
    return run({ pluginId: job.pluginId }, { text: job.request.text, files, reply: job.request.reply, retryJobId: jobId });
  };

  const listJobs = async ({ nbId, limit = 50 } = {}) => {
    const rows = await store.all('jobs');
    return rows.filter((j) => !nbId || j.nbId === nbId).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  };

  const exportData = async () => {
    const data = { app: 'Class Agents', version: 1, at: new Date(now()).toISOString() };
    for (const name of ['jobs', 'events', 'plugins', 'approvals', 'meta']) data[name] = await store.all(name);
    return data;
  };

  const importData = async (data) => {
    if (!data || data.app !== 'Class Agents') throw new Error('Bu bir Class Ajan yedeği değil.');
    let count = 0;
    for (const name of ['jobs', 'events', 'plugins', 'approvals', 'meta']) {
      for (const row of data[name] || []) { await store.put(name, row); count++; }
    }
    for (const row of data.plugins || []) { try { registerPlugin(row, false); } catch {} }
    return count;
  };

  return {
    registerPlugin, registerBuiltins, match, run, review, cancel, retry, listJobs,
    exportData, importData,
    plugins: () => [...plugins.values()],
    plugin: (id) => plugins.get(id) || null,
    job: (id) => store.get('jobs', id),
    events: (jobId) => audit.list(jobId),
    verifyAudit: () => audit.verify(),
    store, audit, harnesses, tools,
  };
}
