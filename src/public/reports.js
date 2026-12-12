'use strict';

(function () {
  const App = window.App;
  App.mount('reports');
  App.mountDefs();

  const insightDialog = document.getElementById('insight-dialog');
  const allDialog = document.getElementById('all-dialog');
  const importDialog = document.getElementById('import-dialog');
  const importForm = document.getElementById('import-form');
  const importLink = document.getElementById('import-link');
  const importFile = document.getElementById('import-file');
  const importPreview = document.getElementById('import-preview');
  const importPlus = document.getElementById('import-plus');
  let pendingImage = null;

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  document.getElementById('import-open').addEventListener('click', () => {
    importLink.value = '';
    importFile.value = '';
    pendingImage = null;
    importPreview.hidden = true;
    importPreview.removeAttribute('src');
    importPlus.hidden = false;
    openDialog(importDialog);
  });

  document.getElementById('import-skip').addEventListener('click', () => {
    location.href = '/import?manual=1';
  });

  importFile.addEventListener('change', () => {
    const file = importFile.files && importFile.files[0];
    if (!file) return;
    pendingImage = file;
    importPreview.src = URL.createObjectURL(file);
    importPreview.hidden = false;
    importPlus.hidden = true;
  });

  const scanFile = document.getElementById('scan-file');

  async function decodeQrFromImage(file) {
    if (typeof window.jsQR !== 'function') return '';
    const bitmap = await createImageBitmap(file);
    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height);
    const result = window.jsQR(image.data, width, height);
    return result && result.data ? result.data : '';
  }

  // 拍照识别二维码：移动端会直接调起相机
  document.getElementById('import-scan').addEventListener('click', () => {
    scanFile.value = '';
    scanFile.click();
  });

  scanFile.addEventListener('change', async () => {
    const file = scanFile.files && scanFile.files[0];
    if (!file) return;
    App.toast('正在识别二维码…');
    try {
      const text = await decodeQrFromImage(file);
      if (!text) {
        App.toast('没认出二维码，靠近一点重拍一张', 'error');
        return;
      }
      if (!/^https?:\/\//i.test(text)) {
        App.toast('二维码里不是网页链接', 'error');
        return;
      }
      importLink.value = text;
      App.toast('二维码已识别，点「创建」继续', 'ok');
    } catch {
      App.toast('识别失败，换一张再试', 'error');
    }
  });

  importForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const link = importLink.value.trim();

    if (pendingImage) {
      try {
        const dataUrl = await fileToDataUrl(pendingImage);
        sessionStorage.setItem('nianbao_pending_image', dataUrl);
      } catch {
        /* 存不下就让用户在导入页重新选图 */
      }
      location.href = '/import';
      return;
    }

    if (!link) {
      // 没填链接也放行：直接进导入页，用「手动填写」或「粘贴文案」
      location.href = '/import?manual=1';
      return;
    }
    location.href = `/import?link=${encodeURIComponent(link)}`;
  });
  let insights = [];

  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dialog = btn.closest('dialog');
      if (dialog) dialog.close();
    });
  });

  for (const dialog of [insightDialog, allDialog, importDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  function summary(report) {
    const f = report.fields || {};
    const bits = [];
    if (f.topSong) bits.push(`《${f.topSong}》`);
    if (f.topArtist) bits.push(f.topArtist);
    if (f.topFood) bits.push(f.topFood);
    if (f.topLanguage) bits.push(f.topLanguage);
    if (f.topCategory) bits.push(f.topCategory);
    if (f.streakDays) bits.push(`连续 ${f.streakDays} 天`);
    if (f.orderCount) bits.push(`${f.orderCount} 单`);
    return bits.slice(0, 2).join(' · ') || '已确认的报告';
  }

  function fillEvidence(list, evidence) {
    list.textContent = '';
    for (const item of evidence || []) {
      const li = App.el('li');
      li.appendChild(App.el('b', null, `${item.label}：`));
      li.appendChild(document.createTextNode(item.value));
      li.appendChild(document.createTextNode(`（${item.source}）`));
      list.appendChild(li);
    }
    list.hidden = !(evidence && evidence.length);
  }

  function showInsight(insight) {
    document.getElementById('dialog-eyebrow').textContent = insight.kind === 'cross' ? '跨报告洞察' : '个人洞察';
    document.getElementById('dialog-title').textContent = insight.title;
    document.getElementById('dialog-body').textContent = insight.body || '';
    document.getElementById('dialog-body').hidden = !insight.body;
    document.getElementById('dialog-question').textContent = insight.question || '';
    document.getElementById('dialog-question').hidden = !insight.question;
    fillEvidence(document.getElementById('dialog-evidence'), insight.evidence);
    openDialog(insightDialog);
  }

  function showAll() {
    const list = document.getElementById('all-list');
    list.textContent = '';
    insights.forEach((insight, index) => {
      const row = App.el('button', 'all-item');
      row.type = 'button';
      row.appendChild(App.el('span', 'all-index', String(index + 1)));
      row.appendChild(App.el('span', 'all-text', insight.title));
      row.addEventListener('click', () => {
        allDialog.close();
        showInsight(insight);
      });
      list.appendChild(row);
    });
    openDialog(allDialog);
  }

  function renderBubbles() {
    const field = document.getElementById('bubble-field');
    field.textContent = '';

    if (!insights.length) {
      const empty = App.el('div', 'planet-bubble is-empty');
      empty.appendChild(App.el('span', 'planet-bubble-text', '还没有洞察'));
      empty.addEventListener('click', () => {
        location.href = '/import';
      });
      field.appendChild(empty);
      return;
    }

    insights.slice(0, 4).forEach((insight, index) => {
      const bubble = App.el('button', `planet-bubble pos-${index + 1}`);
      bubble.type = 'button';
      bubble.appendChild(App.el('span', 'planet-bubble-text', insight.title));
      bubble.addEventListener('click', () => showInsight(insight));
      field.appendChild(bubble);
    });

    if (insights.length > 4) {
      const more = App.el('button', 'planet-bubble is-more');
      more.type = 'button';
      more.textContent = `+${insights.length - 4}`;
      more.addEventListener('click', showAll);
      field.appendChild(more);
    }
  }

  function renderReports(reports) {
    const list = document.getElementById('report-list');
    list.textContent = '';
    document.getElementById('reports-empty').hidden = reports.length > 0;

    for (const report of reports) {
      const card = App.el('a', 'report-card');
      card.href = `/report?id=${encodeURIComponent(report.id)}`;

      const icon = App.el('span');
      icon.innerHTML = App.platformIcon(report.platform);
      card.appendChild(icon.firstElementChild);

      const body = App.el('span', 'report-row-body');
      body.appendChild(App.el('span', 'report-row-title', `${report.platformLabel}年度报告`));
      const shareText = report.shares.length
        ? `已分享到 ${report.shares.map((s) => s.planetName).join('、')}`
        : '仅自己可见';
      body.appendChild(App.el('span', 'report-row-sub', `${report.year} · ${shareText}`));
      card.appendChild(body);

      card.appendChild(App.el('span', 'report-row-cta', '查看'));
      list.appendChild(card);
    }
  }

  async function load() {
    const [spaceData, reportData, insightData] = await Promise.all([
      App.api('/api/space'),
      App.api('/api/reports'),
      App.api('/api/insights/personal'),
    ]);

    const me = spaceData.space.me;

    insights = insightData.insights || [];
    const reports = reportData.reports || [];

    document.getElementById('my-planet').innerHTML = App.hifiMoon();
    document.getElementById('my-count').textContent = `${reports.length} 份 · ${insights.length} 条洞察`;
    document.getElementById('my-hint').textContent = reports.length
      ? `点气泡看证据 · ${me.nickname}，再导入一份，跨报告的线索会更多`
      : '还没有报告 · 点右上角「导入报告」开始';

    renderBubbles();
    renderReports(reports);
  }

  load().catch((err) => App.toast(err.message, 'error'));
})();
