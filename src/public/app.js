'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const toastBox = $('toast');
  let toastTimer = null;
  let me = null;

  /* ---------------- 基础工具 ---------------- */

  function toast(message, kind) {
    toastBox.textContent = message;
    toastBox.className = `toast show${kind ? ` is-${kind}` : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBox.className = 'toast';
    }, 2600);
  }

  async function api(path, options) {
    const opts = Object.assign({ method: 'GET' }, options || {});
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const res = await fetch(path, opts);
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* 忽略 */
    }
    if (res.status === 401) {
      location.replace('/login');
      throw new Error('请先登录');
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || '操作失败，请稍后再试');
    }
    return data;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
    return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  }

  function fullDate(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 6) return '凌晨好';
    if (hour < 12) return '上午好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    return '晚上好';
  }

  function todayLabel() {
    return new Intl.DateTimeFormat('zh-CN', {
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }).format(new Date());
  }

  /* ---------------- 渲染当前用户 ---------------- */

  function renderMe() {
    if (!me) return;
    const avatarBox = $('avatar');
    if (avatarBox) {
      if (me.avatar) {
        avatarBox.innerHTML = `<img src="${me.avatar}" alt="头像">`;
      } else {
        avatarBox.textContent = [...me.nickname][0] || '·';
      }
    }
    $('nickname').textContent = me.nickname;
    $('greeting').textContent = `${greeting()}，${me.nickname}`;
    $('hero-sub').textContent = `今天是 ${todayLabel()} · 当前账号 @${me.username}`;

    const badge = $('role-badge');
    badge.textContent = me.role === 'admin' ? '管理员' : '普通用户';
    badge.classList.toggle('is-admin', me.role === 'admin');

    document.querySelector('input[name="nickname"]').value = me.nickname;

    if (me.role === 'admin') {
      $('admin-card').hidden = false;
      loadUsers().catch((err) => toast(err.message, 'error'));
    } else {
      $('admin-card').hidden = true;
    }
  }

  /* ---------------- 头像上传 ---------------- */

  const avatarFile = document.getElementById('avatar-file');
  if (avatarFile) {
    avatarFile.addEventListener('change', async () => {
      const file = avatarFile.files && avatarFile.files[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        toast('只支持 PNG / JPG / WebP 图片');
        avatarFile.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast('头像不要超过 5MB');
        avatarFile.value = '';
        return;
      }
      toast('正在上传头像…');
      try {
        const res = await fetch('/api/me/avatar', {
          method: 'POST',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.ok !== true) {
          throw new Error((data && data.error) || '头像上传失败');
        }
        me.avatar = data.user.avatar;
        renderMe();
        toast('头像已更新', 'ok');
      } catch (err) {
        toast(err.message);
      } finally {
        avatarFile.value = '';
      }
    });
  }
  /* ---------------- 用户管理 ---------------- */

  function roleSelect(user) {
    const select = document.createElement('select');
    select.className = 'select';
    if (user.id === me.id) select.disabled = true;
    for (const [value, label] of [
      ['user', '普通用户'],
      ['admin', '管理员'],
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      option.selected = user.role === value;
      select.appendChild(option);
    }
    select.addEventListener('change', async () => {
      const next = select.value;
      select.disabled = true;
      try {
        await api(`/api/users/${encodeURIComponent(user.id)}/role`, {
          method: 'POST',
          body: JSON.stringify({ role: next }),
        });
        toast(`已把 ${user.nickname} 设为${next === 'admin' ? '管理员' : '普通用户'}`, 'ok');
        await loadUsers();
      } catch (err) {
        toast(err.message, 'error');
        await loadUsers();
      }
    });
    return select;
  }

  async function loadUsers() {
    const { users } = await api('/api/users');
    const tbody = $('user-rows');
    tbody.textContent = '';
    $('user-count').textContent = `共 ${users.length} 位用户`;

    for (const user of users) {
      const tr = document.createElement('tr');

      const tdWho = document.createElement('td');
      const who = document.createElement('div');
      who.className = 'who';
      const name = document.createElement('b');
      name.textContent = user.nickname + (user.id === me.id ? '（你自己）' : '');
      const handle = document.createElement('span');
      handle.textContent = '@' + user.username;
      who.append(name, handle);
      tdWho.appendChild(who);

      const tdRole = document.createElement('td');
      tdRole.appendChild(roleSelect(user));

      const tdCreated = document.createElement('td');
      tdCreated.textContent = formatDate(user.createdAt);

      const tdLast = document.createElement('td');
      tdLast.textContent = user.lastLoginAt ? formatDate(user.lastLoginAt) : '—';

      const tdAction = document.createElement('td');
      tdAction.className = 'ta-right';
      if (user.id === me.id) {
        tdAction.textContent = '—';
      } else {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-danger';
        del.textContent = '删除';
        del.addEventListener('click', async () => {
          if (!confirm(`确定删除用户「${user.nickname}」吗？删除后该账号将无法登录。`)) return;
          del.disabled = true;
          try {
            await api(`/api/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
            toast('已删除用户', 'ok');
            await loadUsers();
          } catch (err) {
            toast(err.message, 'error');
            del.disabled = false;
          }
        });
        tdAction.appendChild(del);
      }

      tr.append(tdWho, tdRole, tdCreated, tdLast, tdAction);
      tbody.appendChild(tr);
    }
  }

  /* ---------------- 事件绑定 ---------------- */

  $('logout-btn').addEventListener('click', async () => {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch {
      /* 后端已经清掉会话也会继续跳转 */
    }
    location.replace('/login');
  });

  $('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const nickname = form.nickname.value.trim();
    if (!nickname) return toast('昵称不能为空', 'error');
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const res = await api('/api/me/profile', {
        method: 'POST',
        body: JSON.stringify({ nickname }),
      });
      me = res.user;
      renderMe();
      toast('昵称已保存', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  $('password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const oldPassword = form.oldPassword.value;
    const newPassword = form.newPassword.value;
    if (newPassword.length < 6) return toast('新密码至少 6 位', 'error');
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api('/api/me/password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      form.reset();
      toast('密码已更新', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------------- 启动 ---------------- */

  (async () => {
    try {
      const res = await api('/api/me');
      me = res.user;
      renderMe();
    } catch (err) {
      toast(err.message, 'error');
    }
  })();
})();
