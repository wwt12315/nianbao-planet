'use strict';

(function () {
  const TABS = [
    { href: '/reports', key: 'reports', label: '我的星球', icon: '◍' },
    { href: '/space', key: 'space', label: '我的太空', icon: '✦' },
  ];

  const App = {};

  function headerHtml() {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <a class="space-user" href="/account" title="账号设置">
            <span class="avatar" id="top-avatar">·</span>
            <span class="space-user-text">
              <b id="top-nickname">用户</b>
              <span>你的年度星球</span>
            </span>
          </a>
          <div class="topbar-right">
            <a class="btn btn-ghost btn-sm" href="/account">账号</a>
            <button class="btn btn-ghost btn-sm" id="logout-btn" type="button">退出</button>
          </div>
        </div>
      </header>`;
  }

  function tabbarHtml(active) {
    const items = TABS.map(
      (item) =>
        `<a class="tabbar-item${item.key === active ? ' active' : ''}" href="${item.href}">` +
        `<span class="tabbar-icon" aria-hidden="true">${App.navIcon ? App.navIcon(item.key) : item.icon}</span>` +
        `<span class="tabbar-label">${item.label}</span></a>`
    ).join('');
    return `<nav class="tabbar">${items}</nav>`;
  }

  App.toast = function (message, kind) {
    // 弹窗（showModal）在浏览器最顶层，普通 toast 会被它挡住，所以弹窗内直接内联提示
    const modal = document.querySelector('dialog[open]');
    if (modal) {
      let inline = modal.querySelector('.dialog-toast');
      if (!inline) {
        inline = document.createElement('div');
        inline.className = 'dialog-toast';
        const host = modal.querySelector('.dialog-body') || modal;
        host.insertBefore(inline, host.firstChild);
      }
      inline.textContent = message;
      inline.className = `dialog-toast show${kind === 'error' ? ' is-error' : ''}`;
      clearTimeout(inline._timer);
      inline._timer = setTimeout(() => {
        inline.className = 'dialog-toast';
      }, 2600);
      return;
    }

    let box = document.getElementById('toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast';
      box.className = 'toast';
      box.setAttribute('role', 'status');
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.className = `toast show${kind ? ` is-${kind}` : ''}`;
    clearTimeout(box._timer);
    box._timer = setTimeout(() => {
      box.className = 'toast';
    }, 2600);
  };

  App.api = async function api(path, options) {
    const opts = Object.assign({ method: 'GET' }, options || {});
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const res = await fetch(path, opts);
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* 非 JSON，走下面的兜底 */
    }
    if (res.status === 401) {
      location.replace('/login');
      throw new Error('请先登录');
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || `请求失败（${res.status}）`);
    }
    return data;
  };

  App.mount = function (active) {
    if (!document.querySelector('.topbar')) {
      document.body.insertAdjacentHTML('afterbegin', headerHtml());
    }
    if (!document.querySelector('.tabbar')) {
      document.body.insertAdjacentHTML('beforeend', tabbarHtml(active));
    }
    if (!document.getElementById('toast')) {
      const box = document.createElement('div');
      box.id = 'toast';
      box.className = 'toast';
      box.setAttribute('role', 'status');
      document.body.appendChild(box);
    }
    const logout = document.getElementById('logout-btn');
    if (logout) {
      logout.addEventListener('click', async () => {
        try {
          await App.api('/api/logout', { method: 'POST' });
        } catch {
          /* 会话已失效也继续跳转 */
        }
        location.replace('/login');
      });
    }

    // 顶栏头像与昵称
    App.api('/api/me')
      .then((data) => {
        const user = data.user || {};
        const avatar = document.getElementById('top-avatar');
        const nickname = document.getElementById('top-nickname');
        if (avatar) {
          if (user.avatar) {
            avatar.innerHTML = `<img src="${user.avatar}" alt="">`;
          } else {
            avatar.textContent = [...(user.nickname || '用')][0] || '·';
          }
        }
        if (nickname) nickname.textContent = user.nickname || '用户';
      })
      .catch(() => {
        /* 未登录时由接口自行跳转 */
      });
  };

  App.el = function (tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  App.fmtTime = function (iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const now = Date.now();
    const diff = now - date.getTime();
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) {
      return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(date);
    }
    return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(
      date
    );
  };

  App.fmtDay = function (iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  };

  App.escape = function (text) {
    return String(text).replace(/[&<>"']/g, (ch) => {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };

  /** 页面版本号：改完前端记得改这里，方便确认浏览器拿到的是不是新版 */
  App.BUILD = '2026-12-12.22';

  // 把静默失败变成看得见的提示，避免「点了没反应」
  window.addEventListener('error', (event) => {
    if (event && event.message) App.toast(`页面出错：${event.message}`, 'error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason;
    App.toast(`页面出错：${(reason && reason.message) || reason || '未知错误'}`, 'error');
  });

  // 兜底：万一某个页面没引入 doodles.js / hifi.js，也不至于整页崩掉
  App.mountDefs = App.mountDefs || function () {};
  App.miniPlanet = App.miniPlanet || function () { return ''; };
  App.bigPlanet = App.bigPlanet || function () { return ''; };
  App.emptyPlanet = App.emptyPlanet || function () { return ''; };
  App.icon = App.icon || function () { return ''; };
  App.DOODLES = App.DOODLES || [];

  window.App = App;
})();
