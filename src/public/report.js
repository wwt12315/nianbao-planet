'use strict';

(function () {
  const App = window.App;
  App.mount('reports');

  const reportId = new URLSearchParams(location.search).get('id');
  if (!reportId) {
    location.replace('/reports');
    return;
  }

  let meta = null;
  let planets = [];
  let report = null;

  function formatMinutes(minutes) {
    const value = Number(minutes);
    if (!Number.isFinite(value)) return String(minutes);
    if (value >= 120) return `${Math.round((value / 60) * 10) / 10} 小时`;
    return `${value} 分钟`;
  }

  function fieldValue(def, value) {
    if (Array.isArray(value)) return value.join('、');
    if (def && def.type === 'number') {
      return def.key.endsWith('Minutes') ? formatMinutes(value) : Number(value).toLocaleString('zh-CN');
    }
    return String(value);
  }

  function renderFields() {
    const box = document.getElementById('fields');
    box.textContent = '';
    const defs = meta.fields.filter((f) => report.fields[f.key] != null);
    if (!defs.length) {
      box.appendChild(App.el('p', 'muted', '这份报告还没有填写内容'));
      return;
    }
    for (const def of defs) {
      const wrap = App.el('div', 'field');
      wrap.appendChild(App.el('span', 'field-label', def.label.replace(/（.*?）/, '')));
      wrap.appendChild(App.el('div', 'field-value', fieldValue(def, report.fields[def.key])));
      box.appendChild(wrap);
    }
  }

  function renderInsights(insights) {
    const box = document.getElementById('insights');
    box.textContent = '';
    document.getElementById('insights-empty').hidden = insights.length > 0;

    for (const insight of insights) {
      const card = App.el('article', 'insight-card');
      card.appendChild(App.el('div', 'insight-eyebrow', insight.kind === 'cross' ? '跨报告' : '个人洞察'));
      card.appendChild(App.el('div', 'insight-title', insight.title));
      if (insight.body) card.appendChild(App.el('p', 'insight-body', insight.body));
      if (insight.question) card.appendChild(App.el('div', 'insight-q', insight.question));

      if (insight.evidence && insight.evidence.length) {
        const list = App.el('ul', 'evidence');
        for (const item of insight.evidence) {
          const li = App.el('li');
          li.appendChild(App.el('b', null, `${item.label}：`));
          li.appendChild(document.createTextNode(item.value));
          li.appendChild(document.createTextNode(`（${item.source}）`));
          list.appendChild(li);
        }
        card.appendChild(list);
      }
      box.appendChild(card);
    }
  }

  async function saveShare(planetId, hiddenFields) {
    try {
      await App.api(`/api/reports/${reportId}/share`, {
        method: 'POST',
        body: JSON.stringify({ planetId, hiddenFields }),
      });
      App.toast('分享设置已更新', 'ok');
    } catch (err) {
      App.toast(err.message, 'error');
    }
    await reloadReport();
  }

  async function reloadReport() {
    const data = await App.api(`/api/reports/${reportId}`);
    report = data.report;
    renderShares();
  }

  function renderShares() {
    const box = document.getElementById('share-rows');
    box.textContent = '';
    document.getElementById('share-empty').hidden = planets.length > 0;

    const shareMap = new Map(report.shares.map((s) => [s.planetId, s]));
    const presentFields = meta.fields.filter((f) => report.fields[f.key] != null);

    for (const planet of planets) {
      const share = shareMap.get(planet.id);
      const row = App.el('div', 'share-row');

      const label = App.el('label', 'share-toggle');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(share);
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(planet.name));
      row.appendChild(label);

      const side = App.el('div', 'meta-row');
      if (share) {
        const hidden = new Set(share.hiddenFields || []);
        for (const field of presentFields) {
          const fieldLabel = App.el('label', 'field-check');
          const fieldCheck = document.createElement('input');
          fieldCheck.type = 'checkbox';
          fieldCheck.checked = hidden.has(field.key);
          fieldCheck.addEventListener('change', async () => {
            if (fieldCheck.checked) hidden.add(field.key);
            else hidden.delete(field.key);
            await saveShare(planet.id, [...hidden]);
          });
          fieldLabel.appendChild(fieldCheck);
          fieldLabel.appendChild(document.createTextNode(`隐藏${field.label.replace(/（.*?）/, '')}`));
          side.appendChild(fieldLabel);
        }
        if (!presentFields.length) side.appendChild(App.el('span', 'muted', '这份报告没有可隐藏的字段'));
      } else {
        side.appendChild(App.el('span', 'muted', '未分享'));
      }
      row.appendChild(side);

      checkbox.addEventListener('change', async () => {
        if (checkbox.checked) {
          await saveShare(planet.id, []);
        } else {
          try {
            await App.api(`/api/reports/${reportId}/share/${planet.id}`, { method: 'DELETE' });
            App.toast('已取消分享', 'ok');
          } catch (err) {
            App.toast(err.message, 'error');
          }
          await reloadReport();
        }
      });

      box.appendChild(row);
    }
  }

  async function boot() {
    const [reportData, metaData, spaceData] = await Promise.all([
      App.api(`/api/reports/${reportId}`),
      App.api('/api/meta'),
      App.api('/api/space'),
    ]);

    report = reportData.report;
    meta = metaData;
    planets = spaceData.space.planets;

    document.getElementById('title').textContent = `${report.platformLabel} · ${report.year} 年度报告`;
    document.getElementById('sub').textContent = `导入于 ${App.fmtDay(report.createdAt)} · ${
      report.shares.length ? `已分享到 ${report.shares.length} 个星球` : '仅自己可见'
    }`;
    document.getElementById('source-hint').textContent =
      report.sourceType === 'link'
        ? '从链接读取'
        : report.sourceType === 'text'
          ? '从粘贴文案识别'
          : report.sourceType === 'image'
            ? '从图片识别'
            : '手动填写';

    if (report.imageUrl) {
      document.getElementById('image-card').hidden = false;
      document.getElementById('report-image').src = report.imageUrl;
      document.getElementById('image-link').href = report.imageUrl;
    }

    renderFields();
    renderInsights(reportData.insights);
    renderShares();
  }

  const editLink = document.getElementById('edit-link');
  if (editLink) editLink.href = `/import?edit=${encodeURIComponent(reportId)}`;

  document.getElementById('delete-btn').addEventListener('click', async () => {
    if (!confirm('删除后无法恢复，确定删除这份报告吗？')) return;
    try {
      await App.api(`/api/reports/${reportId}`, { method: 'DELETE' });
      location.replace('/reports');
    } catch (err) {
      App.toast(err.message, 'error');
    }
  });

  boot().catch((err) => App.toast(err.message, 'error'));
})();
