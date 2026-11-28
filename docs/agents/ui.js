import { escapeHtml, truncate } from './util.js';

const STATUS = {
  queued: ['Sırada', 'wait'], running: ['Çalışıyor', 'run'], awaiting_review: ['Onay bekliyor', 'review'],
  needs_revision: ['Düzeltme gerekli', 'warn'], done: ['Tamamlandı', 'ok'], rejected: ['Reddedildi', 'bad'],
  failed: ['Hata', 'bad'], cancelled: ['İptal edildi', 'wait'],
};

const css = `
#agentsBtn{position:relative}
#agentsBtn .agentsBadge{position:absolute;right:1px;top:1px;min-width:14px;height:14px;padding:0 3px;border-radius:9px;background:#f59e0b;color:#111827;font-size:10px;font-weight:800;line-height:14px;text-align:center}
dialog#agentsDlg{width:min(820px,95vw);max-height:86vh;padding:0;border:1px solid #334155;border-radius:16px;background:#0f172a;color:#e2e8f0;box-shadow:0 24px 80px rgba(0,0,0,.55)}
dialog#agentsDlg::backdrop{background:rgba(2,6,23,.68);backdrop-filter:blur(3px)}
#agentsDlg .agWrap{display:flex;flex-direction:column;max-height:86vh}
#agentsDlg .agHead{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #1e293b}
#agentsDlg .agHead h3{margin:0;font-size:16px;flex:1}
#agentsDlg .agHead small{color:#94a3b8}
#agentsDlg .agBody{overflow:auto;padding:14px 16px;display:grid;gap:16px}
#agentsDlg .agSec h4{margin:0 0 8px;font-size:13px;color:#94a3b8;letter-spacing:.06em;text-transform:uppercase}
#agentsDlg .agRow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#agentsDlg textarea,#agentsDlg select{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:9px;padding:9px;font:inherit}
#agentsDlg textarea{flex:1;min-height:64px;resize:vertical}
#agentsDlg select{min-width:190px}
#agentsDlg button,.agJob button{background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:7px 11px;cursor:pointer;font:inherit}
#agentsDlg button:hover,.agJob button:hover{border-color:#64748b}
#agentsDlg button.primary{background:#2563eb;border-color:#3b82f6;color:#fff}
#agentsDlg .agChips{display:flex;gap:6px;flex-wrap:wrap}
#agentsDlg .agChip{border:1px solid #334155;border-radius:999px;padding:4px 9px;font-size:12px;color:#cbd5e1}
#agentsDlg .agChip.off{opacity:.5}
#agentsDlg .agPlug{display:grid;grid-template-columns:36px 1fr auto;gap:10px;align-items:center;border:1px solid #1e293b;border-radius:11px;padding:9px;margin-bottom:7px;background:#111827}
#agentsDlg .agIco{width:36px;height:36px;border-radius:9px;background:#1d4ed8;color:#fff;display:grid;place-items:center;font-weight:800;font-size:12px}
#agentsDlg .agPlug b{display:block;font-size:13px}
#agentsDlg .agPlug small{color:#94a3b8;font-size:11px}
#agentsDlg .agJob{border:1px solid #1e293b;border-left:3px solid #475569;border-radius:10px;padding:10px;margin-bottom:8px;background:#111827}
#agentsDlg .agJob.ok{border-left-color:#22c55e}
#agentsDlg .agJob.bad{border-left-color:#ef4444}
#agentsDlg .agJob.review{border-left-color:#f59e0b}
#agentsDlg .agJob .agTop{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#agentsDlg .agJob .agTop b{font-size:13px}
#agentsDlg .agJob .agTop time{color:#64748b;font-size:11px;margin-left:auto}
#agentsDlg .agBadge{border-radius:999px;padding:2px 8px;font-size:11px;background:#334155}
#agentsDlg .agBadge.ok{background:#14532d;color:#86efac}
#agentsDlg .agBadge.bad{background:#450a0a;color:#fca5a5}
#agentsDlg .agBadge.review{background:#451a03;color:#fcd34d}
#agentsDlg .agSteps{color:#94a3b8;font-size:11px;margin-top:6px}
#agentsDlg .agCrit{margin:6px 0 0;padding-left:18px;color:#cbd5e1;font-size:12px}
#agentsDlg .agCrit .no{color:#fca5a5}
#agentsDlg .agAudit{white-space:pre-wrap;word-break:break-word;max-height:320px;overflow:auto;background:#020617;border:1px solid #334155;border-radius:9px;padding:10px;font-size:11px;color:#cbd5e1}
#agentsDlg .agEmpty{color:#64748b;font-size:12px}
#agentsDlg .agFoot{padding:10px 16px;border-top:1px solid #1e293b;display:flex;gap:8px;justify-content:flex-end}
`;

export function createUI({ agents, bridge, harnesses, store, toast = () => {} }) {
  let dialog = null;
  let req = null;
  let select = null;
  let jobsBox = null;
  let harnessBox = null;

  const statusOf = (job) => STATUS[job.status] || [job.status, 'wait'];

  const ensure = () => {
    if (dialog) return dialog;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    dialog = document.createElement('dialog');
    dialog.id = 'agentsDlg';
    dialog.innerHTML = `<div class="agWrap"><div class="agHead"><h3>Ajanlar</h3><small>SoduWork esintili, tarayıcı içi altyapı</small><button type="button" id="agClose" aria-label="Kapat">Kapat</button></div><div class="agBody"><section class="agSec"><h4>Motorlar</h4><div class="agChips" id="agHarness"></div></section><section class="agSec"><h4>Ajan görevi</h4><div class="agRow"><select id="agPlugin"></select><button type="button" class="primary" id="agRun">Çalıştır</button></div><textarea id="agReq" placeholder="Örn: gün batımında kağıt kayık görseli üret / bu dosyayı JSON yap / kaynaklardan quiz hazırla"></textarea></section><section class="agSec"><h4>Eklentiler</h4><div id="agPlugins"></div></section><section class="agSec"><h4>İşler</h4><div id="agJobs"></div></section></div><div class="agFoot"><button type="button" id="agExport">Yedeği indir</button><button type="button" id="agImport">Yedeği yükle</button><input type="file" id="agImportFile" accept="application/json" hidden></div></div>`;
    document.body.append(dialog);
    req = dialog.querySelector('#agReq');
    select = dialog.querySelector('#agPlugin');
    jobsBox = dialog.querySelector('#agJobs');
    harnessBox = dialog.querySelector('#agHarness');
    dialog.querySelector('#agClose').onclick = () => dialog.close();
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.querySelector('#agRun').onclick = async () => {
      const text = req.value.trim();
      if (!text) { toast('Ajan için bir görev yazın.'); return; }
      const pluginId = select.value;
      req.value = '';
      await agents.run({ pluginId }, { text });
      render();
    };
    dialog.querySelector('#agExport').onclick = async () => {
      const data = await agents.exportData();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `class-ajanlar-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    const fileInput = dialog.querySelector('#agImportFile');
    dialog.querySelector('#agImport').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0]; fileInput.value = '';
      if (!file) return;
      try { toast(`${await agents.importData(JSON.parse(await file.text()))} kayıt geri yüklendi.`); await render(); }
      catch (err) { toast(`Yedek yüklenemedi: ${err.message || err}`); }
    };
    return dialog;
  };

  const renderHarness = async () => {
    const list = await harnesses.describe();
    harnessBox.replaceChildren(...list.map((h) => {
      const chip = document.createElement('span');
      chip.className = 'agChip' + (h.offline ? '' : ' off');
      chip.textContent = `${h.label} · ${h.offline ? 'çevrimdışı' : 'internet gerekli'}`;
      chip.title = h.id;
      return chip;
    }));
    if (!list.length) harnessBox.textContent = 'Motor bilgisi alınamadı.';
  };

  const renderPlugins = () => {
    const box = dialog.querySelector('#agPlugins');
    const all = agents.plugins();
    box.replaceChildren(...all.map((p) => {
      const row = document.createElement('div'); row.className = 'agPlug';
      const icon = document.createElement('span'); icon.className = 'agIco'; icon.textContent = p.icon || 'AJ';
      const meta = document.createElement('div');
      const name = document.createElement('b'); name.textContent = p.name;
      const desc = document.createElement('small'); desc.textContent = p.description || '';
      meta.append(name, desc);
      const run = document.createElement('button'); run.type = 'button'; run.textContent = 'Çalıştır';
      run.onclick = () => { select.value = p.id; req.value = p.triggers?.any?.[0] || p.name; req.focus(); };
      row.append(icon, meta, run);
      return row;
    }));
    const current = select.value;
    select.replaceChildren(...all.map((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = `${p.icon || 'AJ'} · ${p.name}`; return o; }));
    if (current && all.some((p) => p.id === current)) select.value = current;
  };

  const auditFor = async (jobId) => {
    const events = await agents.events(jobId);
    const box = document.createElement('div'); box.className = 'agAudit';
    box.textContent = events.map((e) => `${new Date(e.at).toLocaleString('tr-TR')} · ${e.actor || 'sistem'} · ${e.type} · ${e.summary || JSON.stringify(e.payload || {})}`).join('\n') || 'Kayıt yok.';
    const dlg = document.createElement('dialog');
    dlg.innerHTML = '<div class="agWrap"><div class="agHead"><h3>Denetim kaydı</h3><button type="button" id="agAuditClose">Kapat</button></div><div class="agBody"></div></div>';
    document.body.append(dlg);
    dlg.querySelector('.agBody').append(box);
    dlg.querySelector('#agAuditClose').onclick = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
  };

  const renderJobs = async () => {
    const jobs = await agents.listJobs({ limit: 40 });
    const badge = document.querySelector('#agentsBtn .agentsBadge');
    const waiting = jobs.filter((j) => ['awaiting_review', 'needs_revision'].includes(j.status)).length;
    if (badge) { badge.hidden = !waiting; badge.textContent = String(waiting); }
    if (!jobs.length) { jobsBox.innerHTML = '<p class="agEmpty">Henüz ajan işi yok. Sohbete “görsel üret” ya da “dosya dönüştür” yazabilirsin.</p>'; return; }
    const nodes = await Promise.all(jobs.map(async (job) => {
      const [label, cls] = statusOf(job);
      const row = document.createElement('div'); row.className = `agJob ${cls}`;
      const top = document.createElement('div'); top.className = 'agTop';
      const title = document.createElement('b'); title.textContent = `${job.title} · ${truncate(job.request?.text || job.pluginId, 70)}`;
      const badgeEl = document.createElement('span'); badgeEl.className = `agBadge ${cls}`; badgeEl.textContent = label;
      const time = document.createElement('time'); time.textContent = new Date(job.createdAt).toLocaleString('tr-TR');
      top.append(title, badgeEl, time);
      const steps = document.createElement('div'); steps.className = 'agSteps';
      steps.textContent = job.steps.map((s) => `${s.id}:${s.status}`).join(' · ') + (job.harness ? ` · ${job.harness}` : '');
      row.append(top, steps);
      if (job.error) { const err = document.createElement('div'); err.className = 'agCrit no'; err.textContent = job.error; row.append(err); }
      if (job.criteria?.length) {
        const ul = document.createElement('ul'); ul.className = 'agCrit';
        for (const c of job.criteria) { const li = document.createElement('li'); li.className = c.ok ? '' : 'no'; li.textContent = `${c.ok ? '✓' : '×'} ${c.text}`; ul.append(li); }
        row.append(ul);
      }
      const actions = document.createElement('div'); actions.className = 'agRow'; actions.style.marginTop = '8px';
      const add = (text, fn, primary = false) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (primary) b.className = 'primary'; b.onclick = async () => { try { await fn(); await renderJobs(); } catch (err) { toast(err.message || String(err)); } }; actions.append(b); };
      if (['awaiting_review', 'needs_revision'].includes(job.status)) {
        add('Onayla', () => agents.review(job.id, 'accept'), true);
        add('Reddet', () => agents.review(job.id, 'reject'));
        add('Yeniden dene', () => agents.retry(job.id));
      }
      if (['running', 'queued'].includes(job.status)) add('İptal', () => agents.cancel(job.id));
      add('Denetim', () => auditFor(job.id));
      row.append(actions);
      return row;
    }));
    jobsBox.replaceChildren(...nodes);
  };

  const render = async () => {
    if (!dialog?.open) return;
    await Promise.all([renderHarness(), renderPlugins(), renderJobs()]);
  };

  const open = async () => {
    ensure();
    if (!select.options.length) renderPlugins();
    await render();
    if (!dialog.open) dialog.showModal();
  };

  const attach = () => {
    const btn = document.querySelector('#agentsBtn');
    if (!btn) return;
    const badge = document.createElement('span'); badge.className = 'agentsBadge'; badge.hidden = true; btn.append(badge);
    btn.onclick = open;
  };

  return { attach, open, render, updateJob: () => { if (dialog?.open) renderJobs(); else renderJobs(); } };
}
