'use strict';

/**
 * 年报链接读取。
 *
 * 现实情况：手机端生成的年报，分享链接大多有三种：
 *   1. 服务端渲染的 H5，正文在 HTML 里           → 能读
 *   2. 前端 JS 渲染，数据藏在页面内嵌 JSON 里      → 试一试：把内嵌 JSON 的字符串也捞出来
 *   3. 纯图片长图（或视频）                        → 读不到，得走「上传图片」OCR
 *
 * 所以这里的策略是「两轮 UA + 内嵌数据兜底 + 明确的失败原因」，而不是假装什么都能读。
 */

const schema = require('./schema');

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1 MicroMessenger/8.0.50';
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function htmlToText(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    // 块级标签先换行，否则「年度歌手」会把下一段文字一起吞掉
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|dd|dt)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** 页面里可能以 JSON / JS 变量形式内嵌了报告数据 */
function extractScripts(html) {
  const scripts = [];
  const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html))) scripts.push(match[1]);
  return scripts;
}

function looksRelevant(blob) {
  return /年度|报告|听歌|歌手|歌曲|关键词|外卖|学习|观看|星球/.test(blob);
}

/** 只挖「像数据」的脚本，避免把普通业务脚本的文字也当成报告内容 */
function looksLikeData(blob) {
  return /__INITIAL_STATE__|__NEXT_DATA__|__NUXT__|window\.__|application\/ld\+json|JSON\.parse|"@type"/.test(blob);
}

/** 把 JSON/JS 里的字符串值抽出来当文本用 */
function jsonBlobToText(blob) {
  const out = [];
  const re = /"((?:[^"\\]|\\.){2,80})"/g;
  let match;
  while ((match = re.exec(blob))) {
    const value = match[1];
    if (/^[0-9a-f]{16,}$/i.test(value)) continue; // token / 哈希
    if (!/[^\x00-\x7F]/.test(value) && value.length < 4) continue; // 纯英文短语太碎
    out.push(value);
  }
  return out.join(' ');
}

function pageToText(html) {
  const visible = htmlToText(html);
  const embedded = extractScripts(html)
    .filter((blob) => looksLikeData(blob) && looksRelevant(blob))
    .map(jsonBlobToText)
    .join(' ');
  return `${visible}\n${embedded}`.replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

const BLOCK_PATTERNS = [
  { re: /请在微信(客户端)?(中)?打开|微信客户端打开|请在微信内打开|使用微信扫一扫/, message: '这个链接需要在微信里打开，服务器读不到' },
  { re: /环境异常|安全验证|访问验证|请完成验证|人机验证|滑动验证/, message: '平台要求人工验证，服务器读不到' },
  { re: /页面不存在|内容已删除|已过期|链接失效|分享已过期/, message: '链接可能已经失效了' },
];

function detectBlock(text) {
  for (const item of BLOCK_PATTERNS) {
    if (item.re.test(text)) return item.message;
  }
  return null;
}

function makeError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function fetchPage(url, ua, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': ua,
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    });
    if (!response.ok) throw makeError(`链接打不开（HTTP ${response.status}）`, 502);
    const type = response.headers.get('content-type') || '';
    if (!/text\/html|text\/plain|application\/json/i.test(type)) {
      throw makeError('这个链接不是网页内容', 415);
    }
    return (await response.text()).slice(0, 500000);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @returns {{ text: string, parsed: object, attempts: Array }}
 */
async function fetchReportText(rawUrl, options = {}) {
  const timeoutMs = options.timeoutMs || 7000;
  const attempts = [];
  let best = null;
  let blockedMessage = null;

  for (const ua of [MOBILE_UA, DESKTOP_UA]) {
    const label = ua === MOBILE_UA ? '手机 UA' : '电脑 UA';
    try {
      const html = await fetchPage(rawUrl, ua, timeoutMs);
      const text = pageToText(html);
      const blocked = detectBlock(`${text} ${html.slice(0, 40000)}`);
      if (blocked) {
        blockedMessage = blockedMessage || blocked;
        attempts.push({ ua: label, blocked });
        continue;
      }

      const parsed = schema.parseReportText(text, null, null);
      attempts.push({ ua: label, chars: text.length, matched: parsed.matched.length });

      if (!best || (best.parsed && parsed.matched.length > best.parsed.matched.length) || !best.parsed) {
        best = { text, parsed };
      }
      if (parsed.matched.length >= 2) break;
    } catch (err) {
      attempts.push({ ua: label, error: err.message });
      if (!best) best = { error: err };
    }
  }

  if (best && best.text && best.parsed && (best.parsed.matched.length > 0 || best.text.replace(/\s/g, '').length >= 40)) {
    return { text: best.text, parsed: best.parsed, attempts };
  }

  if (blockedMessage) {
    throw makeError(`${blockedMessage}。请改用「上传图片」或「粘贴文案」。`, 422);
  }
  if (best && best.error) {
    throw makeError(best.error.message, best.error.status || 502);
  }
  throw makeError('页面里没有可读的正文，多半是脚本渲染或需要登录。请改用「上传图片」或「粘贴文案」。', 422);
}

module.exports = { fetchReportText, pageToText, htmlToText, extractScripts, jsonBlobToText, detectBlock };
