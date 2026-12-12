'use strict';

/**
 * 手绘涂鸦图标。
 * 全部是内联 SVG：粗黑描边 + 高饱和填充 + 抖动手绘滤镜（feTurbulence + feDisplacementMap）。
 * 不引用任何图片文件，所以离线可用、也不会因为缺图变白块。
 */

(function () {
  const App = window.App || (window.App = {});

  const DEFS = `
    <svg class="svg-defs" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="doodle-rough" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="2" seed="7" result="noise"/>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
        <filter id="doodle-rough-soft" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" result="noise"/>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.4" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </defs>
    </svg>`;

  const INK = '#14151f';

  function wrap(content) {
    return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
      <g filter="url(#doodle-rough)" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        ${content}
      </g>
    </svg>`;
  }

  const ICONS = {
    import: wrap(`
      <path d="M16 37v10c0 5 3 7 7 7h18c4 0 7-2 7-7V37" fill="#ffd166"/>
      <path d="M32 11v23" fill="none"/>
      <path d="M22.5 26.5L32 36l9.5-9.5" fill="none"/>
      <circle cx="48" cy="13" r="2" fill="${INK}" stroke="none"/>
      <circle cx="15" cy="17" r="1.5" fill="${INK}" stroke="none"/>
    `),
    reports: wrap(`
      <path d="M12 17c6.5-4.5 13.5-4.5 20 0v33c-6.5-4.5-13.5-4.5-20 0z" fill="#f7f3e8"/>
      <path d="M52 17c-6.5-4.5-13.5-4.5-20 0v33c6.5-4.5 13.5-4.5 20 0z" fill="#bfe3ff"/>
      <path d="M32 17v33" fill="none"/>
      <path d="M18 26h8M18 33h7M38 26h8M39 33h7" stroke-width="2" fill="none"/>
    `),
    create: wrap(`
      <circle cx="29" cy="34" r="15.5" fill="#a5d8ff"/>
      <ellipse cx="29" cy="34" rx="25" ry="7.5" transform="rotate(-16 29 34)" fill="none"/>
      <circle cx="21" cy="28" r="4.2" fill="#fdfbf3"/>
      <circle cx="34" cy="42" r="3" fill="#fdfbf3"/>
      <path d="M50 11v12M44 17h12" fill="none" stroke-width="3.6"/>
    `),
    join: wrap(`
      <rect x="10" y="21" width="44" height="29" rx="5" fill="#d8f3c9"/>
      <path d="M10 25l22 15 22-15" fill="none"/>
      <path d="M32 31.5l2.1 4.5 4.9.5-3.7 3.2 1.1 4.8-4.4-2.5-4.4 2.5 1.1-4.8-3.7-3.2 4.9-.5z" fill="#fffdf6" stroke-width="2.2"/>
    `),
    account: wrap(`
      <circle cx="32" cy="35" r="17" fill="#ffd6e0"/>
      <circle cx="25.5" cy="32" r="2.3" fill="${INK}" stroke="none"/>
      <circle cx="38.5" cy="32" r="2.3" fill="${INK}" stroke="none"/>
      <path d="M25.5 40.5c3.8 3.2 9.2 3.2 13 0" fill="none" stroke-width="2.6"/>
      <path d="M32 18v-7" fill="none"/>
      <circle cx="32" cy="8.5" r="3.2" fill="#ffd166"/>
    `),
    log: wrap(`
      <path d="M14 26c8-4 28-4 36 0v14c-8 4-28 4-36 0z" fill="#ffe9a8"/>
      <path d="M14 26c8 4 28 4 36 0" fill="none"/>
      <path d="M14 33c8-4 28-4 36 0" fill="none" stroke-width="2"/>
    `),
  };

  const DOODLES = [
    { key: 'import', label: '导入年报', hint: '链接 / 文案都行', href: '/import' },
    { key: 'reports', label: '我的报告', hint: '全部年度报告', href: '/reports' },
    { key: 'create', label: '创建星球', hint: '给朋友一个入口', action: 'create' },
    { key: 'join', label: '加入星球', hint: '输入 6 位邀请码', action: 'join' },
    { key: 'account', label: '账号', hint: '昵称与密码', href: '/account' },
  ];

  App.DOODLES = DOODLES;
  App.icon = function (name) {
    return ICONS[name] || ICONS.create;
  };

  /** 大星球：首页那颗带环形虚线和卫星的涂鸦星球 */
  App.bigPlanet = function (nickname) {
    const name = (nickname || '').slice(0, 8);
    return `<svg viewBox="0 0 320 300" class="planet-art" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <g filter="url(#doodle-rough)" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <ellipse cx="160" cy="152" rx="150" ry="150" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2" stroke-dasharray="2 12"/>
        <circle cx="160" cy="162" r="92" fill="#fdfbf3"/>
        <circle cx="120" cy="130" r="11" fill="#efe9d8"/>
        <circle cx="192" cy="112" r="7" fill="#efe9d8"/>
        <circle cx="186" cy="204" r="15" fill="#efe9d8"/>
        <circle cx="126" cy="200" r="6" fill="#efe9d8"/>
        <path d="M78 118c-14 22-16 46-6 70" fill="none" stroke-width="2.4" stroke-dasharray="6 8"/>
        <path d="M244 130c12 20 14 42 6 64" fill="none" stroke-width="2.4" stroke-dasharray="6 8"/>
        <path d="M268 74c6-2 12-2 17 1" fill="none" stroke="#ffd166" stroke-width="3"/>
      </g>
      <g filter="url(#doodle-rough-soft)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round">
        <path d="M52 88c4-10 14-16 24-16 8 0 15 4 19 11 0 0-2 9-12 12-9 3-24 1-31-7z" fill="#b8f2b0"/>
        <path d="M248 210c-6 8-6 18 1 24 6 5 15 5 21-1 5-6 4-15-2-20-6-5-14-5-20-3z" fill="#ffd6e0"/>
      </g>
    </svg>`;
  };

  /** 小星球：星球列表里每个星球一个，颜色轮换 */
  App.miniPlanet = function (seed) {
    const colors = ['#b8f2b0', '#ffd6e0', '#a5d8ff', '#ffe9a8', '#cdb4db', '#ffc9a3'];
    const color = colors[Math.abs(Number(seed) || 0) % colors.length];
    return `<svg viewBox="0 0 96 96" class="mini-planet" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <g filter="url(#doodle-rough)" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="50" cy="50" r="28" fill="${color}"/>
        <circle cx="39" cy="41" r="6" fill="#fdfbf3"/>
        <circle cx="60" cy="60" r="8" fill="#fdfbf3"/>
        <path d="M22 38c-8 12-7 28 3 38" fill="none" stroke-width="2.2" stroke-dasharray="5 7"/>
      </g>
    </svg>`;
  };

  App.mountDefs = function () {
    if (document.querySelector('.svg-defs')) return;
    document.body.insertAdjacentHTML('afterbegin', DEFS);
  };

  App.emptyPlanet = function () {
    return `<svg viewBox="0 0 120 120" width="96" height="96" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <g filter="url(#doodle-rough)" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="60" cy="64" r="34" fill="none" stroke-dasharray="6 9" stroke-width="2.4"/>
        <path d="M60 48v32M44 64h32" fill="none"/>
      </g>
    </svg>`;
  };
})();
