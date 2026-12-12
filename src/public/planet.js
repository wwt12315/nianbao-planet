'use strict';

(function () {
  const App = window.App;
  App.mount('space');
  App.mountDefs();

  const planetId = new URLSearchParams(location.search).get('id');
  if (!planetId) {
    location.replace('/space');
    return;
  }

  const chatList = document.getElementById('chat-list');
  const chatInput = document.getElementById('chat-input');
  const composerCard = document.getElementById('composer-card');
  const bubbleField = document.getElementById('bubble-field');
  const insightDialog = document.getElementById('insight-dialog');
  const allDialog = document.getElementById('all-dialog');
  const shareDialog = document.getElementById('share-dialog');
  const reportsDialog = document.getElementById('reports-dialog');
  const inviteDialog = document.getElementById('invite-dialog');
  const obsDialog = document.getElementById('obs-dialog');

  let planet = null;
  let meId = null;
  let insights = [];
  let personalInsights = [];
  let sharedReports = [];
  let myReports = [];
  let shareDraft = new Map();
  let pendingInsight = null;
  let lastMessageAt = '';
  let messagesLoaded = false;
  let pollTimer = null;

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

  for (const dialog of [insightDialog, allDialog, shareDialog, reportsDialog, inviteDialog, obsDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  /* ---------------- 星球舞台 ---------------- */

  function renderHeader() {
    const circle = document.getElementById('planet-circle');
    circle.textContent = '';
    const art = App.el('div', 'stage-planet-art');
    art.innerHTML = App.hifiMoon();
    circle.appendChild(art);
    circle.appendChild(App.el('span', 'stage-planet-label', planet.name));

    const avatars = document.getElementById('planet-avatars');
    avatars.textContent = '';
    const allMembers = planet.members || [];
    // 先放其他居民，最后放自己（和高保真里 友B 友A 用 的顺序一致）
    const ordered = [
      ...allMembers.filter((m) => !m.isMe).slice(0, 3),
      ...allMembers.filter((m) => m.isMe),
    ];
    for (const member of ordered) {
      const chip = App.el('span', 'avatar-chip');
      if (member.avatar) {
        chip.innerHTML = `<img src="${member.avatar}" alt="${member.nickname}">`;
      } else {
        chip.textContent = [...member.nickname][0] || '友';
      }
      chip.title = member.nickname;
      avatars.appendChild(chip);
    }

    const platformPart = planet.platform && planet.platform !== 'other' ? `${planet.platformLabel} · ` : '';
    document.getElementById('planet-hint').textContent = `${platformPart}${planet.memberCount} 位居民 · ${planet.reportCount} 份报告`;
    document.getElementById('invite-btn').hidden = !planet.isOwner;

    const keywords = document.getElementById('planet-keywords');
    keywords.textContent = '';
    for (const item of planet.keywords || []) {
      keywords.appendChild(App.el('span', 'keyword-pill', `# ${item.tag}`));
    }

    const params = new URLSearchParams({ planet: planet.id });
    if (planet.platform) params.set('platform', planet.platform);
    document.getElementById('upload-btn').href = `/import?${params.toString()}`;
  }

  /* ---------------- 洞察气泡 ---------------- */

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
    const eyebrow = insight.kind === 'cross' ? '跨报告洞察' : insight.kind === 'planet' ? '星球洞察' : '我的洞察';
    document.getElementById('dialog-eyebrow').textContent = eyebrow;
    document.getElementById('dialog-title').textContent = insight.title;
    document.getElementById('dialog-body').textContent = insight.body || '';
    document.getElementById('dialog-body').hidden = !insight.body;
    document.getElementById('dialog-question').textContent = insight.question || '';
    document.getElementById('dialog-question').hidden = !insight.question;
    fillEvidence(document.getElementById('dialog-evidence'), insight.evidence);
    document.getElementById('dialog-chat').onclick = () => {
      insightDialog.close();
      startChatWith(insight);
    };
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

  function baseHintText() {
    const platformPart = planet && planet.platform && planet.platform !== 'other' ? `${planet.platformLabel} · ` : '';
    return `${platformPart}${planet.memberCount} 位居民 · ${planet.reportCount} 份报告`;
  }

  function renderBubbles() {
    bubbleField.textContent = '';
    const owners = new Set(sharedReports.map((item) => item.owner.id));
    const hintEl = document.getElementById('planet-hint');

    // 共同洞察还没凑齐时，先展示「我的洞察」，别让页面空着
    const mineMode = !insights.length && personalInsights.length > 0;
    const list = insights.length ? insights : personalInsights;

    if (!list.length) {
      // 先把四个洞察位置占住，让人知道这里是要出东西的
      for (const pos of ['pos-1', 'pos-3', 'pos-4']) {
        bubbleField.appendChild(App.el('div', `planet-bubble is-slot ${pos}`));
      }

      const empty = App.el('div', 'planet-bubble is-empty pos-2');
      empty.appendChild(App.el('span', 'planet-bubble-text', '洞察会从这冒出来'));
      empty.addEventListener('click', () => {
        if (sharedReports.length) openSharedReports();
        else openInvite();
      });
      bubbleField.appendChild(empty);

      hintEl.textContent = !sharedReports.length
        ? `${baseHintText()} · 上传一份报告就能开始`
        : owners.size < 2
          ? `${baseHintText()} · 再邀请一位朋友，就能算出共同点`
          : `${baseHintText()} · 报告够了，但没撞上共同点`;
      return;
    }

    list.slice(0, 4).forEach((insight, index) => {
      const bubble = App.el('button', `planet-bubble pos-${index + 1}`);
      bubble.type = 'button';
      bubble.appendChild(App.el('span', 'planet-bubble-text', insight.title));
      bubble.addEventListener('click', () => showInsight(insight));
      bubbleField.appendChild(bubble);
    });

    if (list.length > 4) {
      const more = App.el('button', 'planet-bubble is-more');
      more.type = 'button';
      more.textContent = `+${list.length - 4}`;
      more.addEventListener('click', () => {
        if (mineMode) {
          location.href = '/reports';
        } else {
          showAll();
        }
      });
      bubbleField.appendChild(more);
    }

    hintEl.textContent = mineMode
      ? `${baseHintText()} · 这些是你自己的洞察，再邀请一位朋友就能算出共同点`
      : baseHintText();
  }

  async function loadInsights() {
    const [insightData, reportData] = await Promise.all([
      App.api(`/api/planets/${planetId}/insights`),
      App.api(`/api/planets/${planetId}/reports`),
    ]);
    insights = insightData.insights || [];
    personalInsights = insightData.personal || [];
    sharedReports = reportData.reports || [];
    renderBubbles();
  }

  /* ---------------- 聊天 ---------------- */

  function renderMessage(message) {
    const mine = message.user.id === meId;
    const wrap = App.el('div', `msg${mine ? ' me' : ''}`);
    wrap.dataset.mid = message.id;

    // 稳定分配头像底色：同一个人每次进来颜色一致
    let hash = 0;
    for (const ch of String(message.user.id || message.user.nickname)) hash = (hash * 31 + ch.charCodeAt(0)) % 97;
    const palette = ['c1', 'c2', 'c3', 'c4'];
    const chip = App.el('span', `msg-avatar ${palette[hash % palette.length]}`);
    if (message.user.avatar) {
      chip.innerHTML = `<img src="${message.user.avatar}" alt="${message.user.nickname}">`;
    } else {
      chip.textContent = [...message.user.nickname][0] || '友';
    }
    chip.title = message.user.nickname;
    wrap.appendChild(chip);

    const body = App.el('div', 'msg-body');
    body.appendChild(App.el('div', 'msg-meta', `${message.user.nickname} · ${App.fmtTime(message.createdAt)}`));

    const bubble = App.el('div', 'bubble-msg');
    if (message.card) {
      const quote = App.el('div', 'quote-card');
      quote.appendChild(App.el('div', 'quote-title', message.card.title));
      if (message.card.question) quote.appendChild(App.el('div', 'quote-question', message.card.question));
      bubble.appendChild(quote);
    }
    if (message.text) bubble.appendChild(document.createTextNode(message.text));

    body.appendChild(bubble);
    wrap.appendChild(body);
    return wrap;
  }

  async function loadMessages(initial) {
    const query = lastMessageAt && !initial ? `?after=${encodeURIComponent(lastMessageAt)}` : '';
    const data = await App.api(`/api/planets/${planetId}/messages${query}`);
    const messages = data.messages || [];

    if (initial) {
      chatList.textContent = '';
      if (!messages.length) {
        chatList.appendChild(App.el('p', 'empty', '还没有人说话。点一张洞察卡，从「聊聊这个」开始。'));
      }
    }

    for (const message of messages) {
      if (chatList.querySelector(`[data-mid="${message.id}"]`)) continue;
      chatList.appendChild(renderMessage(message));
      lastMessageAt = message.createdAt;
    }

    if (messages.length) chatList.scrollTop = chatList.scrollHeight;
    messagesLoaded = true;
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => {
      if (document.hidden) return;
      loadMessages(false).catch(() => {});
    }, 5000);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startChatWith(insight) {
    pendingInsight = insight;
    composerCard.hidden = false;
    document.getElementById('composer-card-title').textContent = insight.title;
    document.getElementById('composer-card-question').textContent = insight.question || '';
    chatInput.placeholder = '接着这个话题说点什么…';
    chatInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    chatInput.focus();
  }

  function clearPending() {
    pendingInsight = null;
    composerCard.hidden = true;
    chatInput.placeholder = '说点什么…';
  }

  async function sendMessage(event) {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text && !pendingInsight) {
      App.toast('说点什么再发吧', 'error');
      return;
    }

    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const payload = { text };
      if (pendingInsight) payload.insightId = pendingInsight.id;
      const res = await App.api(`/api/planets/${planetId}/messages`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const empty = chatList.querySelector('.empty');
      if (empty) empty.remove();
      if (!chatList.querySelector(`[data-mid="${res.message.id}"]`)) {
        chatList.appendChild(renderMessage(res.message));
      }
      lastMessageAt = res.message.createdAt;
      chatList.scrollTop = chatList.scrollHeight;

      chatInput.value = '';
      clearPending();
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      button.disabled = false;
      chatInput.focus();
    }
  }

  /* ---------------- 共享设置 ---------------- */

  function summarizeReport(report) {
    const f = report.fields || {};
    const bits = [];
    if (f.topSong) bits.push(`《${f.topSong}》`);
    if (f.topArtist) bits.push(f.topArtist);
    if (f.topFood) bits.push(f.topFood);
    if (f.topLanguage) bits.push(f.topLanguage);
    if (f.topCategory) bits.push(f.topCategory);
    if (f.streakDays) bits.push(`连续 ${f.streakDays} 天`);
    return bits.slice(0, 2).join(' · ') || '已确认的报告';
  }

  async function openShareDialog() {
    const list = document.getElementById('share-list');
    const saveBtn = document.getElementById('share-save');
    list.textContent = '';
    shareDraft.clear();
    saveBtn.disabled = false;

    try {
      const data = await App.api('/api/reports');
      myReports = data.reports || [];

      if (!myReports.length) {
        list.appendChild(App.el('p', 'muted', '你还没有导入报告，先去导入一份。'));
        const go = App.el('a', 'btn btn-ghost btn-sm', '去导入年报');
        go.href = `/import?planet=${planet.id}${planet.platform ? `&platform=${planet.platform}` : ''}`;
        list.appendChild(go);
        saveBtn.disabled = true;
        openDialog(shareDialog);
        return;
      }

      for (const report of myReports) {
        const share = (report.shares || []).find((s) => s.planetId === planetId);
        shareDraft.set(report.id, Boolean(share));

        const row = App.el('label', 'share-pick');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = Boolean(share);
        checkbox.addEventListener('change', () => shareDraft.set(report.id, checkbox.checked));

        const text = App.el('span', 'share-pick-text');
        text.appendChild(App.el('b', null, `${report.platformShort} · ${report.year}`));
        text.appendChild(App.el('span', null, summarizeReport(report)));

        row.appendChild(checkbox);
        row.appendChild(text);
        list.appendChild(row);
      }

      openDialog(shareDialog);
    } catch (err) {
      App.toast(err.message, 'error');
    }
  }

  async function saveShares() {
    const saveBtn = document.getElementById('share-save');
    saveBtn.disabled = true;
    try {
      for (const [reportId, checked] of shareDraft) {
        const report = myReports.find((r) => r.id === reportId);
        if (!report) continue;
        const wasShared = Boolean((report.shares || []).find((s) => s.planetId === planetId));

        if (checked && !wasShared) {
          await App.api(`/api/reports/${reportId}/share`, {
            method: 'POST',
            body: JSON.stringify({ planetId }),
          });
        } else if (!checked && wasShared) {
          await App.api(`/api/reports/${reportId}/share/${planetId}`, { method: 'DELETE' });
        }
      }
      shareDialog.close();
      App.toast('共享设置已更新', 'ok');
      await refresh();
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  }

  async function openSharedReports() {
    const list = document.getElementById('shared-list');
    list.textContent = '';
    try {
      const data = await App.api(`/api/planets/${planetId}/reports`);
      const reports = data.reports || [];
      document.getElementById('shared-empty').hidden = reports.length > 0;

      for (const item of reports) {
        const card = App.el('div', 'report-card');

        const icon = App.el('span');
        icon.innerHTML = App.platformIcon(item.platform);
        card.appendChild(icon.firstElementChild);

        const body = App.el('span', 'report-row-body');
        body.appendChild(App.el('span', 'report-row-title', `${item.platformLabel}年度报告`));
        body.appendChild(App.el('span', 'report-row-sub', `${item.owner.nickname} · ${App.fmtDay(item.sharedAt)}${item.hiddenCount ? ` · 隐藏 ${item.hiddenCount} 项` : ''}`));
        card.appendChild(body);

        if (item.isMine) card.appendChild(App.el('span', 'report-row-cta is-muted', '我的'));
        list.appendChild(card);
      }
      openDialog(reportsDialog);
    } catch (err) {
      App.toast(err.message, 'error');
    }
  }

  /* ---------------- 邀请 ---------------- */

  /* ---------------- 星球观察 ---------------- */

  let observations = [];
  let obsExpanded = false;

  function renderObservations() {
    const box = document.getElementById('obs-list');
    box.textContent = '';
    document.getElementById('obs-empty').hidden = observations.length > 0;
    box.classList.toggle('is-expanded', obsExpanded);

    // 默认只露 3 条，其余折叠，避免把聊天区挤下去
    const visible = obsExpanded ? observations : observations.slice(0, 3);

    for (const item of visible) {
      const card = App.el('article', 'obs-card');
      const head = App.el('div', 'obs-head');
      head.appendChild(App.el('span', 'obs-author', item.author.nickname));
      head.appendChild(App.el('span', 'obs-time', App.fmtDay(item.createdAt)));
      card.appendChild(head);
      card.appendChild(App.el('p', 'obs-text', item.text));
      box.appendChild(card);
    }

    if (observations.length > 3) {
      const hiddenCount = observations.length - 3;
      const toggle = App.el(
        'button',
        'obs-toggle',
        obsExpanded ? '收起' : `展开全部 ${observations.length} 条（还有 ${hiddenCount} 条）`
      );
      toggle.type = 'button';
      toggle.addEventListener('click', () => {
        obsExpanded = !obsExpanded;
        renderObservations();
      });
      box.appendChild(toggle);
    }
  }

  async function loadObservations() {
    const data = await App.api(`/api/planets/${planetId}/observations`);
    observations = data.observations || [];
    renderObservations();
  }

  async function submitObservation(event) {
    event.preventDefault();
    const text = document.getElementById('obs-text').value.trim();
    if (!text) {
      App.toast('写一句观察再发吧', 'error');
      return;
    }
    const btn = event.currentTarget.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await App.api(`/api/planets/${planetId}/observations`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      document.getElementById('obs-text').value = '';
      obsDialog.close();
      App.toast('观察已发布', 'ok');
      await Promise.all([loadObservations(), loadInsights()]);
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- 邀请 ---------------- */

  function openInvite() {
    document.getElementById('invite-code').textContent = planet.inviteCode || '······';
    openDialog(inviteDialog);
  }

  async function copyInvite() {
    const link = `${location.origin}/space?join=${planet.inviteCode || ''}`;
    try {
      await navigator.clipboard.writeText(link);
      App.toast('邀请链接已复制，发给朋友吧', 'ok');
    } catch {
      App.toast(`邀请码：${planet.inviteCode}`);
    }
  }

  /* ---------------- 启动 ---------------- */

  async function refresh() {
    const detail = await App.api(`/api/planets/${planetId}`);
    planet = detail.planet;
    renderHeader();
    await loadInsights();
  }

  async function boot() {
    const [detail, me] = await Promise.all([App.api(`/api/planets/${planetId}`), App.api('/api/me')]);
    planet = detail.planet;
    meId = me.user.id;
    document.title = `${planet.name} · 年报星球`;
    renderHeader();

    await Promise.all([loadInsights(), loadMessages(true), loadObservations()]);
    startPolling();
  }

  document.getElementById('share-btn').addEventListener('click', openShareDialog);
  document.getElementById('share-save').addEventListener('click', saveShares);
  document.getElementById('reports-btn').addEventListener('click', openSharedReports);
  document.getElementById('obs-btn').addEventListener('click', () => {
    document.getElementById('obs-text').value = '';
    openDialog(obsDialog);
    setTimeout(() => document.getElementById('obs-text').focus(), 50);
  });
  document.getElementById('obs-form').addEventListener('submit', submitObservation);
  document.getElementById('invite-btn').addEventListener('click', openInvite);
  document.getElementById('copy-invite').addEventListener('click', copyInvite);
  document.getElementById('composer').addEventListener('submit', sendMessage);
  document.getElementById('cancel-card').addEventListener('click', () => {
    clearPending();
    chatInput.focus();
  });

  window.addEventListener('beforeunload', stopPolling);

  boot().catch((err) => App.toast(err.message, 'error'));
})();
