'use strict';

/**
 * 高保真视觉资源：手绘月球、星球缩略图、平台图标、底部导航图标。
 * 全部是内联 SVG，不依赖外部图片。
 */

(function () {
  const App = window.App || (window.App = {});
  const INK = '#111111';

  function hatchDefs(id) {
    return `<defs>
      <pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
        <line x1="0" y1="0" x2="0" y2="9" stroke="${INK}" stroke-width="1.3" opacity="0.55"/>
      </pattern>
      <clipPath id="${id}-clip"><circle cx="150" cy="150" r="116"/></clipPath>
    </defs>`;
  }

  /** 大月球：白底、手绘边、右下斜线阴影、陨石坑 */
  App.hifiMoon = function () {
    return `<svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      ${hatchDefs('moonHatch')}
      <g clip-path="url(#moonHatch-clip)">
        <circle cx="150" cy="150" r="116" fill="#ffffff"/>
        <path d="M150 34 C 216 58 258 104 262 152 C 266 206 224 250 156 268 L 300 268 L 300 34 Z" fill="url(#moonHatch)"/>
        <ellipse cx="96" cy="112" rx="20" ry="13" fill="#f5f5f0" stroke="${INK}" stroke-width="2" transform="rotate(-12 96 112)"/>
        <ellipse cx="206" cy="150" rx="15" ry="10" fill="#f5f5f0" stroke="${INK}" stroke-width="1.8" transform="rotate(8 206 150)"/>
        <ellipse cx="168" cy="220" rx="12" ry="8" fill="#efefe9" stroke="${INK}" stroke-width="1.6"/>
        <path d="M52 168 c 14 -10 30 -8 42 4" fill="none" stroke="${INK}" stroke-width="1.4" opacity="0.5"/>
        <path d="M60 196 c 12 -8 26 -6 36 4" fill="none" stroke="${INK}" stroke-width="1.4" opacity="0.35"/>
      </g>
      <circle cx="150" cy="150" r="116" fill="none" stroke="${INK}" stroke-width="3"/>
      <path d="M70 74 c 18 -22 44 -36 70 -40" fill="none" stroke="${INK}" stroke-width="1.6" opacity="0.45" stroke-dasharray="5 7"/>
    </svg>`;
  };

  /** 星球缩略图：6 种外观，按序号轮换；big=true 时给大星球用（线条更细） */
  App.hifiDisc = function (index, big) {
    const kind = ((index % 6) + 6) % 6;
    const sw = big ? 1.1 : 2.6;
    const swThin = big ? 0.9 : 1.4;

    if (kind === 1) {
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="38" fill="#5aa9e6" stroke="${INK}" stroke-width="${sw}"/>
        <path d="M30 34 c 10 -8 22 -4 24 6 c 2 8 -6 12 -2 18 c 5 8 16 6 18 14 c 2 9 -10 14 -20 12 c -12 -2 -14 -14 -22 -22 c -8 -8 -8 -20 2 -28 Z" fill="#7ec96f" stroke="${INK}" stroke-width="${swThin}"/>
        <circle cx="64" cy="30" r="7" fill="#ffffff" opacity="0.85"/>
        <path d="M22 60 c 8 6 18 8 28 6" fill="none" stroke="#ffffff" stroke-width="${swThin}" opacity="0.5"/>
      </svg>`;
    }

    if (kind === 2) {
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <ellipse cx="50" cy="52" rx="45" ry="12" fill="none" stroke="#e0a23c" stroke-width="${sw + 1.4}" transform="rotate(-18 50 52)"/>
        <circle cx="50" cy="50" r="30" fill="#f0b451" stroke="${INK}" stroke-width="${sw}"/>
        <path d="M36 62 c 8 -4 16 -2 20 4" fill="none" stroke="#c98a26" stroke-width="${sw + 0.6}" stroke-linecap="round"/>
        <path d="M50 22 c 8 4 14 10 16 18" fill="none" stroke="#fff3d0" stroke-width="${sw + 0.6}" stroke-linecap="round"/>
      </svg>`;
    }

    if (kind === 3) {
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="36" fill="#e2705b" stroke="${INK}" stroke-width="${sw}"/>
        <path d="M28 40 c 10 -6 20 -2 22 8 c 2 10 -10 14 -6 22 c 5 10 18 6 18 16" fill="none" stroke="#b74b3a" stroke-width="${sw + 1}" opacity="0.8"/>
        <ellipse cx="40" cy="38" rx="10" ry="7" fill="#f0a08f" stroke="${INK}" stroke-width="${swThin}" transform="rotate(-12 40 38)"/>
        <ellipse cx="62" cy="64" rx="8" ry="6" fill="#f0a08f" stroke="${INK}" stroke-width="${swThin}"/>
        <circle cx="64" cy="34" r="4" fill="#b74b3a" opacity="0.8"/>
      </svg>`;
    }

    if (kind === 4) {
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="37" fill="#6fc7bd" stroke="${INK}" stroke-width="${sw}"/>
        <path d="M18 42 c 12 -6 24 4 36 0 c 12 -4 22 2 30 0" fill="none" stroke="#2f8f86" stroke-width="${sw + 1.6}"/>
        <path d="M20 56 c 12 6 24 -4 36 0 c 12 4 22 -2 28 2" fill="none" stroke="#2f8f86" stroke-width="${sw + 1.6}"/>
        <path d="M26 70 c 10 4 22 -4 32 0" fill="none" stroke="#a8e6df" stroke-width="${swThin + 0.4}"/>
        <circle cx="66" cy="30" r="5" fill="#ffffff" opacity="0.7"/>
      </svg>`;
    }

    if (kind === 5) {
      return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <ellipse cx="50" cy="52" rx="42" ry="11" fill="none" stroke="#8fd3e8" stroke-width="${sw + 1.2}" transform="rotate(14 50 52)"/>
        <circle cx="50" cy="50" r="31" fill="#cfeaf5" stroke="${INK}" stroke-width="${sw}"/>
        <path d="M34 36 c 10 8 -4 18 6 26 c 6 5 14 2 18 -4" fill="none" stroke="#7fb8cc" stroke-width="${swThin + 0.4}"/>
        <path d="M44 68 c 8 -6 18 -4 22 4" fill="none" stroke="#7fb8cc" stroke-width="${swThin + 0.4}"/>
        <circle cx="62" cy="34" r="4" fill="#ffffff" opacity="0.9"/>
      </svg>`;
    }

    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="38" fill="#ffffff" stroke="${INK}" stroke-width="${sw}"/>
      <g stroke="${INK}" stroke-width="${swThin}" opacity="0.45">
        <path d="M58 16 L92 54"/><path d="M52 16 L92 62"/><path d="M46 18 L90 70"/><path d="M40 22 L86 76"/><path d="M34 28 L80 82"/><path d="M30 36 L72 88"/>
      </g>
      <ellipse cx="38" cy="42" rx="9" ry="6" fill="#f4f4ef" stroke="${INK}" stroke-width="${swThin}" transform="rotate(-10 38 42)"/>
    </svg>`;
  };
  /** 平台图标：真实彩色 logo；少数拿不到原图的用品牌色 + 白色图形 */
  const LOGO_SRC = {
    netease: '/logos/netease.png',
    qqmusic: '/logos/qqmusic.png',
    applemusic: '/logos/applemusic.svg',
    spotify: '/logos/spotify.png',
    kugou: '/logos/kugou.svg',
    qishui: '/logos/qishui.png',
    douyin: '/logos/douyin.png',
    bilibili: '/logos/bilibili.png',
    xiaohongshu: '/logos/xiaohongshu-mono.svg',
    duolingo: '/logos/duolingo.png',
    weread: '/logos/weread.svg',
    doubao: '/logos/doubao.png',
    meituan: '/logos/meituan.png',
    other: '/logos/other.svg',
  };
  // 单色图形：黑色需要反白，白色保持原样
  const MONO_BLACK = ['applemusic', 'xiaohongshu'];
  const MONO_WHITE = ['kugou', 'weread', 'other'];

  App.platformIcon = function (platform) {
    const key = LOGO_SRC[platform] ? platform : 'other';
    if (MONO_BLACK.includes(key)) {
      return `<span class="platform-icon is-mono is-black is-${key}"><img src="${LOGO_SRC[key]}" alt=""></span>`;
    }
    if (MONO_WHITE.includes(key)) {
      return `<span class="platform-icon is-mono is-white is-${key}"><img src="${LOGO_SRC[key]}" alt=""></span>`;
    }
    return `<span class="platform-icon is-logo"><img src="${LOGO_SRC[key]}" alt=""></span>`;
  };
  /** 底部导航图标（用 currentColor，选中的由 CSS 变荧光绿） */
  App.navIcon = function (key) {
    if (key === 'reports') {
      // 胶片：两格底片 + 齿孔，对应「我的星球」
      return `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none">
        <rect x="4.5" y="6.5" width="10" height="19" rx="3" stroke="currentColor" stroke-width="2"/>
        <rect x="17.5" y="6.5" width="10" height="19" rx="3" stroke="currentColor" stroke-width="2"/>
        <circle cx="9.5" cy="11.5" r="1.3" fill="currentColor"/>
        <circle cx="9.5" cy="20.5" r="1.3" fill="currentColor"/>
        <circle cx="22.5" cy="11.5" r="1.3" fill="currentColor"/>
        <circle cx="22.5" cy="20.5" r="1.3" fill="currentColor"/>
      </svg>`;
    }
    // 带环行星，对应「我的太空」
    return `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <circle cx="16" cy="16" r="7.5" fill="currentColor"/>
      <ellipse cx="16" cy="16" rx="14.5" ry="4.6" stroke="currentColor" stroke-width="2" transform="rotate(-20 16 16)"/>
    </svg>`;
  };
})();
