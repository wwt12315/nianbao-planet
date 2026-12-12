'use strict';

(function () {
  const App = window.App;
  App.mount('reports');

  const platformSelect = document.getElementById('platform');
  const yearInput = document.getElementById('year');
  const fieldsCard = document.getElementById('fields-card');
  const fieldsBox = document.getElementById('fields');
  const notice = document.getElementById('notice');

  let meta = null;
  let sourceType = 'link';
  let sourceUrl = '';
  let rawText = '';
  let imageId = null;
  let targetPlanetId = null;
  let editReportId = null;

  function showNotice(message, kind) {
    notice.hidden = false;
    notice.textContent = message;
    notice.className = `notice${kind === 'ok' ? ' ok' : ''}`;
  }

  function setSource(next) {
    sourceType = next;
    async function loadEditList() {
    const list = document.getElementById('edit-report-list');
    if (!list) return;
    list.textContent = '';
    try {
      const data = await App.api('/api/reports');
      const reports = data.reports || [];
      document.getElementById('edit-report-empty').hidden = reports.length > 0;
      for (const report of reports) {
        const card = App.el('a', 'report-card');
        card.href = `/import?edit=${encodeURIComponent(report.id)}`;
        const icon = App.el('span');
        icon.innerHTML = App.platformIcon(report.platform);
        card.appendChild(icon.firstElementChild);
        const body = App.el('span', 'report-row-body');
        body.appendChild(App.el('span', 'report-row-title', `${report.platformLabel}年度报告`));
        body.appendChild(App.el('span', 'report-row-sub', `${report.year}`));
        card.appendChild(body);
        card.appendChild(App.el('span', 'report-row-cta', '编辑'));
        list.appendChild(card);
      }
    } catch (err) {
      showNotice(err.message);
    }
  }
  for (const tab of document.querySelectorAll('.source-tab')) {
      tab.classList.toggle('active', tab.dataset.source === next);
    }
    document.getElementById('source-link').hidden = next !== 'link';
    document.getElementById('source-image').hidden = next !== 'image';
    document.getElementById('source-text').hidden = next !== 'text';
    document.getElementById('source-edit').hidden = next !== 'edit';
    if (next === 'manual') fieldsCard.hidden = false;
    if (next === 'edit') {
      if (editReportId) {
        document.getElementById('source-edit').hidden = true;
        fieldsCard.hidden = false;
      } else {
        fieldsCard.hidden = true;
        loadEditList();
      }
    }
  }

  async function loadEditList() {
    const list = document.getElementById('edit-report-list');
    if (!list) return;
    list.textContent = '';
    try {
      const data = await App.api('/api/reports');
      const reports = data.reports || [];
      document.getElementById('edit-report-empty').hidden = reports.length > 0;
      for (const report of reports) {
        const card = App.el('a', 'report-card');
        card.href = `/import?edit=${encodeURIComponent(report.id)}`;
        const icon = App.el('span');
        icon.innerHTML = App.platformIcon(report.platform);
        card.appendChild(icon.firstElementChild);
        const body = App.el('span', 'report-row-body');
        body.appendChild(App.el('span', 'report-row-title', `${report.platformLabel}年度报告`));
        body.appendChild(App.el('span', 'report-row-sub', `${report.year}`));
        card.appendChild(body);
        card.appendChild(App.el('span', 'report-row-cta', '编辑'));
        list.appendChild(card);
      }
    } catch (err) {
      showNotice(err.message);
    }
  }
  for (const tab of document.querySelectorAll('.source-tab')) {
    tab.addEventListener('click', () => setSource(tab.dataset.source));
  }

  /** 读取表单里当前填了什么，切换平台时不丢 */
  function collectFields() {
    const values = {};
    for (const input of fieldsBox.querySelectorAll('input[data-key]')) {
      const value = input.value.trim();
      if (!value) continue;
      values[input.dataset.key] = value;
    }
    return values;
  }

  function renderFields(values) {
    fieldsBox.textContent = '';
    const platform = platformSelect.value;
    const defs = meta.fields.filter((f) => f.platforms.includes(platform));

    for (const def of defs) {
      const wrap = App.el('label', 'field');
      wrap.appendChild(App.el('span', 'field-label', def.label));

      const input = document.createElement('input');
      input.className = 'input';
      input.dataset.key = def.key;
      input.type = def.type === 'number' ? 'number' : 'text';
      if (def.type === 'number') {
        input.min = '0';
        input.step = def.key.endsWith('Percent') ? '1' : '1';
        if (def.key.endsWith('Percent')) input.max = '100';
      }
      if (def.type === 'list') input.placeholder = '用顿号分隔，例如：深夜、粤语、live';

      const current = values[def.key];
      if (current != null) {
        input.value = Array.isArray(current) ? current.join('、') : String(current);
      }
      wrap.appendChild(input);
      fieldsBox.appendChild(wrap);
    }
  }

  function applyParsed(parsed, hint) {
    if (parsed.platform && parsed.platform !== 'other') {
      platformSelect.value = parsed.platform;
    }
    if (parsed.year) yearInput.value = parsed.year;
    renderFields(parsed.fields || {});
    fieldsCard.hidden = false;

    const matched = (parsed.matched || []).length;
    const missing = (parsed.missing || []).length;
    showNotice(
      `${hint}：识别到 ${matched} 个字段${missing ? `，还有 ${missing} 项可以补` : ''}。核对后再保存。`,
      'ok'
    );
    fieldsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.getElementById('link-btn').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const url = document.getElementById('link-input').value.trim();
    if (!url) {
      showNotice('先把年报分享链接粘贴进来。');
      return;
    }
    button.disabled = true;
    showNotice('正在读取链接…');
    try {
      const res = await App.api('/api/import/link', {
        method: 'POST',
        body: JSON.stringify({ url }),
      });
      sourceUrl = res.sourceUrl || url;
      rawText = res.text || '';
      sourceType = 'link';
      applyParsed(res.parsed, '链接读取成功');
    } catch (err) {
      showNotice(`${err.message} 也可以直接截图，用「上传图片」识别。`);
      setSource('image');
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('parse-btn').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const text = document.getElementById('text-input').value.trim();
    if (!text) {
      showNotice('先把年报里的文字粘贴进来。');
      return;
    }
    button.disabled = true;
    try {
      const res = await App.api('/api/import/parse', {
        method: 'POST',
        body: JSON.stringify({
          text,
          platform: platformSelect.value,
          year: yearInput.value,
        }),
      });
      rawText = text;
      sourceUrl = '';
      sourceType = 'text';
      applyParsed(res.result, '识别完成');
    } catch (err) {
      showNotice(err.message);
    } finally {
      button.disabled = false;
    }
  });

  platformSelect.addEventListener('change', () => {
    renderFields(collectFields());
    fieldsCard.hidden = false;
  });

  const imageInput = document.getElementById('image-input');
  const imagePreview = document.getElementById('image-preview');
  const previewImg = document.getElementById('preview-img');

  /**
   * 手机拍的长图动辄十几 MB，iPhone 还可能是 HEIC。
   * 先在浏览器里缩到最长边 2400 并转成 JPEG，既绕开 8MB 限制，也顺手解决格式问题。
   */
  async function prepareImage(file) {
    const isSimple = /image\/(png|jpeg|webp)/.test(file.type) && file.size <= 1.5 * 1024 * 1024;
    if (isSimple) return file;

    try {
      const bitmap = await createImageBitmap(file);
      const maxSide = 2400;
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!blob) return file;
      return new File([blob], 'report.jpg', { type: 'image/jpeg' });
    } catch {
      // 浏览器解不了（比如某些 HEIC），原样上传，让服务端给出明确提示
      return file;
    }
  }

  async function handleImageFile(file) {

    showNotice('正在处理图片…');
    const prepared = await prepareImage(file);

    if (prepared.size > 8 * 1024 * 1024) {
      showNotice('图片处理后仍超过 8MB，截短一些或分成两张上传。');
      imageInput.value = '';
      return;
    }

    showNotice(`正在识别图片里的文字（${(prepared.size / 1024 / 1024).toFixed(1)}MB），长图可能要等几秒…`);
    try {
      const res = await fetch('/api/import/image', {
        method: 'POST',
        headers: { 'Content-Type': prepared.type || 'image/jpeg' },
        body: prepared,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        /* 非 JSON 走兜底 */
      }
      if (!res.ok || !data || data.ok !== true) {
        throw new Error((data && data.error) || '上传失败，换一张图试试');
      }

      imageId = data.imageId;
      sourceType = 'image';
      rawText = data.text || '';
      sourceUrl = '';

      previewImg.src = data.imageUrl;
      imagePreview.hidden = false;

      if (data.parsed) {
        applyParsed(data.parsed, '图片识别完成');
        if (data.ocrError) {
          showNotice(`有些内容没认出来（${data.ocrError}），请对着图片补充。`, 'ok');
        }
      } else {
        fieldsCard.hidden = false;
        showNotice(
          data.ocrError ? `没读出文字（${data.ocrError}），请对着图片手动填写。` : '没读出文字，请对着图片手动填写。'
        );
        fieldsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      showNotice(err.message);
    }
  }

  imageInput.addEventListener('change', () => {
    const file = imageInput.files && imageInput.files[0];
    if (file) handleImageFile(file);
  });

  document.getElementById('fields-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const values = collectFields();
    if (!Object.keys(values).length) {
      showNotice('至少填一项内容再保存。');
      return;
    }

    const fields = {};
    for (const [key, value] of Object.entries(values)) {
      const def = meta.fields.find((f) => f.key === key);
      if (!def) continue;
      if (def.type === 'list') {
        fields[key] = value.split(/[、,，;；\/|\s]+/).filter(Boolean);
      } else if (def.type === 'number') {
        fields[key] = Number(value);
      } else {
        fields[key] = value;
      }
    }

    button.disabled = true;
    try {
      if (editReportId) {
        await App.api(`/api/reports/${editReportId}`, {
          method: 'PUT',
          body: JSON.stringify({
            platform: platformSelect.value,
            year: Number(yearInput.value),
            fields,
          }),
        });
        location.href = `/report?id=${encodeURIComponent(editReportId)}`;
        return;
      }

      const res = await App.api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          platform: platformSelect.value,
          year: Number(yearInput.value),
          sourceType,
          sourceUrl: sourceUrl || null,
          rawText: rawText || null,
          imageId,
          fields,
        }),
      });

      // 从某颗星球点「上传报告」进来的，保存后直接共享过去
      if (targetPlanetId) {
        try {
          await App.api(`/api/reports/${res.report.id}/share`, {
            method: 'POST',
            body: JSON.stringify({ planetId: targetPlanetId }),
          });
        } catch (shareErr) {
          showNotice(`报告已保存，但共享到星球失败：${shareErr.message}`);
          button.disabled = false;
          return;
        }
        location.href = `/planet?id=${encodeURIComponent(targetPlanetId)}`;
        return;
      }

      location.href = `/report?id=${encodeURIComponent(res.report.id)}`;
    } catch (err) {
      showNotice(err.message);
      button.disabled = false;
    }
  });

  async function boot() {
    meta = await App.api('/api/meta');
    for (const platform of meta.platforms) {
      const option = document.createElement('option');
      option.value = platform.key;
      option.textContent = platform.label;
      platformSelect.appendChild(option);
    }

    const params = new URLSearchParams(location.search);
    const platformKey = params.get('platform');
    targetPlanetId = params.get('planet');

    if (platformKey && meta.platforms.some((item) => item.key === platformKey)) {
      platformSelect.value = platformKey;
    } else {
      platformSelect.value = 'netease';
    }

    yearInput.value = new Date().getFullYear() - 1;
    renderFields({});

    if (targetPlanetId) {
      showNotice('确认保存后，会自动共享到这颗星球。', 'ok');
    }

    // 编辑已有报告：/import?edit=<id>
    editReportId = params.get('edit');
    if (editReportId) {
      const data = await App.api(`/api/reports/${editReportId}`);
      const report = data.report;
      platformSelect.value = report.platform;
      yearInput.value = report.year;
      renderFields(report.fields || {});
      setSource('edit');
      document.title = '编辑报告 · 年报星球';
      const submitBtn = document.querySelector('#fields-form button[type="submit"]');
      if (submitBtn) submitBtn.textContent = '保存修改';
      showNotice('改完点「保存修改」，原报告会被更新。', 'ok');
    }

    // 从弹窗直接进「手动填写」
    if (params.get('manual')) {
      setSource('manual');
      showNotice('直接填字段就行，填完点保存。', 'ok');
    }

    // 从「导入报告」弹窗带过来的链接
    const prefillLink = params.get('link');
    if (prefillLink) {
      setSource('link');
      document.getElementById('link-input').value = prefillLink;
      showNotice('链接已填好，点「尝试读取链接」试试。', 'ok');
    }

    // 弹窗里选的图片先存成 dataURL，这里还原成文件直接走识别
    const pendingImage = sessionStorage.getItem('nianbao_pending_image');
    if (pendingImage) {
      sessionStorage.removeItem('nianbao_pending_image');
      try {
        const blob = await (await fetch(pendingImage)).blob();
        const file = new File([blob], 'report.jpg', { type: blob.type || 'image/jpeg' });
        setSource('image');
        await handleImageFile(file);
      } catch {
        showNotice('图片没能带过来，请重新选择一张。');
      }
    }
  }

  boot().catch((err) => App.toast(err.message, 'error'));
})();
