'use strict';

(function () {
  const mode = (document.currentScript && document.currentScript.dataset.mode) || 'login';
  const form = document.getElementById(mode === 'register' ? 'register-form' : 'login-form');
  const errorBox = document.getElementById('form-error');
  const submitBtn = document.getElementById('submit-btn');
  const idleLabel = submitBtn ? submitBtn.textContent : '';

  function showError(message) {
    if (errorBox) errorBox.textContent = message || '';
  }

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? '请稍候…' : idleLabel;
  }

  async function post(path, payload) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* 非 JSON 响应，走下面的兜底错误 */
    }
    if (!res.ok || !data || data.ok !== true) {
      throw new Error((data && data.error) || '网络异常，请稍后再试');
    }
    return data;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitBtn.disabled) return;
    showError('');

    const data = new FormData(form);
    const username = String(data.get('username') || '').trim();
    const password = String(data.get('password') || '');

    if (!username) return showError('请输入账号');
    if (!password) return showError('请输入密码');

    if (mode === 'register') {
      const nickname = String(data.get('nickname') || '').trim();
      const confirm = String(data.get('confirm') || '');
      if (!nickname) return showError('请输入昵称');
      if (password !== confirm) return showError('两次输入的密码不一致');
      if (password.length < 6) return showError('密码至少 6 位');
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await post('/api/register', {
          username,
          nickname: String(data.get('nickname') || '').trim(),
          password,
        });
      } else {
        await post('/api/login', {
          username,
          password,
          remember: data.get('remember') === '1',
        });
      }
      location.replace('/space');
    } catch (err) {
      showError(err.message);
      setBusy(false);
    }
  });
})();
