'use strict';

(function () {
  const App = window.App;
  App.mountDefs();

  const actionDialog = document.getElementById('action-dialog');
  const createDialog = document.getElementById('create-dialog');
  const joinDialog = document.getElementById('join-dialog');
  const createForm = document.getElementById('create-form');
  const joinForm = document.getElementById('join-form');
  const stage = document.getElementById('stage');
  const stagePlanet = document.getElementById('stage-planet');
  const stageFriends = document.getElementById('stage-friends');
  const switcher = document.getElementById('switcher');
  const enterBtn = document.getElementById('enter-btn');
  const title = document.getElementById('planet-name');
  const caption = document.getElementById('stage-caption');

  let planets = [];
  let meta = null;
  let selected = 0;

  function openDialog(dialog, focusName) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    if (focusName) {
      const input = dialog.querySelector(`input[name="${focusName}"]`);
      if (input) setTimeout(() => input.focus(), 30);
    }
  }

  function closeDialog(dialog) {
    if (dialog) dialog.close();
  }

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeDialog(btn.closest('dialog')));
  });

  for (const dialog of [actionDialog, createDialog, joinDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  document.getElementById('action-create').addEventListener('click', () => {
    closeDialog(actionDialog);
    openDialog(createDialog, 'name');
  });

  document.getElementById('action-join').addEventListener('click', () => {
    closeDialog(actionDialog);
    openDialog(joinDialog, 'code');
  });

  const scanJoinFile = document.getElementById('scan-join-file');

  async function decodeQrImage(file) {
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

  function extractInviteCode(text) {
    const raw = String(text || '');
    const fromLink = raw.match(/[?&]join=([A-Za-z0-9]+)/);
    if (fromLink) return fromLink[1].toUpperCase().slice(0, 6);
    const plain = raw.trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(plain)) return plain;
    return '';
  }

  async function joinByCode(code) {
    const res = await App.api('/api/planets/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    location.href = `/planet?id=${encodeURIComponent(res.planet.id)}`;
  }

  document.getElementById('action-scan').addEventListener('click', () => {
    scanJoinFile.value = '';
    scanJoinFile.click();
  });

  scanJoinFile.addEventListener('change', async () => {
    const file = scanJoinFile.files && scanJoinFile.files[0];
    if (!file) return;
    App.toast('正在识别二维码…');
    try {
      const text = await decodeQrImage(file);
      if (!text) {
        App.toast('没认出二维码，靠近一点重拍', 'error');
        return;
      }
      const code = extractInviteCode(text);
      if (!code) {
        App.toast('二维码里没有星球邀请码', 'error');
        return;
      }
      await joinByCode(code);
    } catch (err) {
      App.toast(err.message || '识别失败，重拍一张', 'error');
    }
  });

  function current() {
    return planets[selected] || null;
  }

  // 星球名就叫「qq音乐」「网易云」时，即使没选平台也显示对应 logo
  const NAME_HINTS = [
    [/qq\s*音乐/i, 'qqmusic'],
    [/网易云|云音乐/, 'netease'],
    [/酷狗/, 'kugou'],
    [/汽水/, 'qishui'],
    [/抖音/, 'douyin'],
    [/b站|bilibili|哔哩/i, 'bilibili'],
    [/小红书/, 'xiaohongshu'],
    [/多邻国|duolingo/i, 'duolingo'],
    [/微信读书|weread/i, 'weread'],
    [/spotify/i, 'spotify'],
    [/apple\s*music|苹果音乐/i, 'applemusic'],
    [/美团/, 'meituan'],
    [/豆包/, 'doubao'],
  ];

  function guessPlatform(item) {
    if (item.platform && item.platform !== 'other') return item.platform;
    const name = String(item.name || '');
    for (const [re, key] of NAME_HINTS) {
      if (re.test(name)) return key;
    }
    return '';
  }

  function renderStage() {
    const planet = current();
    stageFriends.textContent = '';
    stagePlanet.textContent = '';

    if (!planet) {
      title.textContent = '我的太空';
      const empty = App.el('div', 'stage-empty');
      empty.innerHTML = App.emptyPlanet();
      empty.appendChild(App.el('span', null, '还没有星球'));
      empty.addEventListener('click', () => openDialog(actionDialog));
      stagePlanet.appendChild(empty);
      caption.textContent = '点中间的 + 创建第一颗星球，比如「我的网易云」';
      enterBtn.hidden = true;
      switcher.textContent = '';
      return;
    }

    title.textContent = planet.name;

    const art = App.el('div', 'stage-planet-art');
    art.innerHTML = App.hifiMoon();
    stagePlanet.appendChild(art);
    stagePlanet.appendChild(App.el('span', 'stage-planet-label', planet.name));

    (planet.memberNames || []).slice(0, 4).forEach((member, index) => {
      const friend = App.el('span', `stage-friend pos-${index + 1}`);
      friend.appendChild(App.el('span', 'stage-friend-initial', [...member.nickname][0] || '友'));
      friend.title = member.nickname;
      stageFriends.appendChild(friend);
    });

    const platformPart = planet.platform && planet.platform !== 'other' ? `${planet.platformLabel} · ` : '';
    caption.textContent = `${platformPart}${planet.memberCount} 位居民 · ${planet.reportCount} 份报告`;
    enterBtn.hidden = false;
    enterBtn.textContent = `进入「${planet.name}」`;

    switcher.textContent = '';
    const add = App.el('button', 'switcher-disc switcher-add');
    add.type = 'button';
    const addThumb = App.el('span', 'disc-thumb');
    addThumb.textContent = '+';
    add.appendChild(addThumb);
    add.appendChild(App.el('span', 'switcher-label', '新增'));
    add.addEventListener('click', () => openDialog(actionDialog));
    switcher.appendChild(add);

    planets.forEach((item, index) => {
      const disc = App.el('button', 'switcher-disc');
      disc.type = 'button';
      if (index === selected) disc.classList.add('active');
      const thumb = App.el('span', 'disc-thumb');
      thumb.innerHTML = App.hifiDisc(index + item.name.length);
      disc.appendChild(thumb);
      disc.appendChild(App.el('span', 'switcher-label', index === selected ? '当前星球' : item.name));
      disc.addEventListener('click', () => selectIndex(index));
      switcher.appendChild(disc);
    });

    discIntoView();
  }

  function discIntoView() {
    const active = switcher.querySelector('.switcher-disc.active');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  function selectIndex(index) {
    if (!planets.length) return;
    selected = (index + planets.length) % planets.length;
    renderStage();
  }

  enterBtn.addEventListener('click', () => {
    const planet = current();
    if (planet) location.href = `/planet?id=${encodeURIComponent(planet.id)}`;
  });

  stage.addEventListener('click', (event) => {
    if (event.target.closest('.stage-friend')) return;
    const planet = current();
    if (planet) location.href = `/planet?id=${encodeURIComponent(planet.id)}`;
  });

  let touchStartX = 0;
  stage.addEventListener(
    'touchstart',
    (event) => {
      touchStartX = event.touches[0].clientX;
    },
    { passive: true }
  );

  stage.addEventListener(
    'touchend',
    (event) => {
      const deltaX = event.changedTouches[0].clientX - touchStartX;
      if (Math.abs(deltaX) < 42) return;
      selectIndex(selected + (deltaX < 0 ? 1 : -1));
    },
    { passive: true }
  );

  function fillPlatforms() {
    const select = document.getElementById('platform-select');
    select.textContent = '';
    for (const platform of meta.platforms) {
      const option = document.createElement('option');
      option.value = platform.key;
      option.textContent = platform.label;
      select.appendChild(option);
    }
    select.value = 'netease';
  }

  async function load() {
    const [spaceData, metaData] = await Promise.all([App.api('/api/space'), App.api('/api/meta')]);
    meta = metaData;
    planets = spaceData.space.planets || [];

    const me = spaceData.space.me;
    const avatarBox = document.getElementById('avatar');
    if (me.avatar) {
      avatarBox.innerHTML = `<img src="${me.avatar}" alt="">`;
    } else {
      avatarBox.textContent = [...me.nickname][0] || '·';
    }
    document.getElementById('user-nickname').textContent = me.nickname;

    fillPlatforms();
    renderStage();
  }

  createForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const btn = createForm.querySelector('button[type="submit"]');
    const name = createForm.elements.name.value.trim();
    if (!name) {
      createForm.elements.name.focus();
      App.toast('给星球起个名字吧', 'error');
      return;
    }
    btn.disabled = true;
    try {
      const res = await App.api('/api/planets', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: createForm.elements.description.value.trim(),
          platform: createForm.elements.platform.value,
        }),
      });
      location.href = `/planet?id=${encodeURIComponent(res.planet.id)}`;
    } catch (err) {
      App.toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  joinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const btn = joinForm.querySelector('button[type="submit"]');
    const code = joinForm.elements.code.value.trim().toUpperCase();
    if (code.length !== 6) {
      joinForm.elements.code.focus();
      App.toast('邀请码是 6 位', 'error');
      return;
    }
    btn.disabled = true;
    try {
      const res = await App.api('/api/planets/join', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      location.href = `/planet?id=${encodeURIComponent(res.planet.id)}`;
    } catch (err) {
      App.toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  // 从邀请链接进入：/space?join=ABC123
  const joinCode = new URLSearchParams(location.search).get('join');
  if (joinCode) {
    const code = joinCode.trim().toUpperCase().slice(0, 6);
    if (code.length === 6) {
      joinForm.elements.code.value = code;
      setTimeout(() => openDialog(joinDialog, 'code'), 300);
      App.toast('从邀请链接进入，确认后就能加入', 'ok');
    }
  }

  load().catch((err) => App.toast(err.message, 'error'));
})();
