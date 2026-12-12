'use strict';

/**
 * 单个链接诊断工具：
 *   node tools/try-link.js "https://..."
 *
 * 输出：每一步抓取的状态、返回长度、是否撞上登录/验证页、提取到的文字和解析出的字段。
 * 用来判断某个平台年报链接到底卡在「要登录」还是「前端渲染」。
 */

const link = require('../lib/linkimport');

(async () => {
  const url = process.argv[2];
  if (!url) {
    console.log('用法: node tools/try-link.js "https://..."');
    process.exit(1);
  }

  console.log(`\n链接: ${url}\n`);

  // 1. 原始抓取：分别用手机 / 电脑 UA 看服务端到底拿到什么
  const agents = {
    手机: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    电脑:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
  };

  for (const [label, ua] of Object.entries(agents)) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': ua, Accept: 'text/html,application/xhtml+xml' },
      });
      const html = await res.text();
      const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
      const flags = [];
      if (/登录|登陆|扫码登录/.test(html)) flags.push('登录字样');
      if (/环境异常|安全验证|访问验证|人机验证/.test(html)) flags.push('验证页');
      if (/页面不存在|内容已删除|已过期|链接失效/.test(html)) flags.push('失效字样');
      if (/__INITIAL_STATE__|__NEXT_DATA__|__NUXT__|__APOLLO_STATE__/.test(html)) flags.push('内嵌 JSON');
      console.log(
        `${label} UA: HTTP ${res.status} | ${(html.length / 1024).toFixed(1)}KB | 标题「${title.trim().slice(0, 40)}」${
          flags.length ? ' | ' + flags.join(' / ') : ''
        }`
      );
    } catch (err) {
      console.log(`${label} UA: 抓取失败 - ${err.message}`);
    }
  }

  // 2. 走真实解析流程
  console.log('');
  try {
    const result = await link.fetchReportText(url);
    console.log(`解析结果: 提取到 ${result.text.length} 字`);
    if (result.text) {
      console.log('--- 正文前 300 字 ---');
      console.log(result.text.slice(0, 300).replace(/\n/g, ' / '));
      console.log('---');
    }
    if (result.parsed && Object.keys(result.parsed.fields || {}).length) {
      console.log('识别到的字段:', JSON.stringify(result.parsed.fields, null, 2));
    } else {
      console.log('没有识别出可用的字段（报告字段名没出现）');
    }
  } catch (err) {
    console.log(`解析失败: ${err.message}`);
  }

  console.log('');
})();
