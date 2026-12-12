'use strict';

/**
 * 链接读取的单元测试：不联网也能跑前 6 项，最后一项会真的访问 example.com。
 * 用法：node tools/test-link.js
 */

const schema = require('../lib/schema');
const linkImport = require('../lib/linkimport');

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  ✅ ${name}`);
  } else {
    failed += 1;
    console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. 服务端渲染的页面
const ssrHtml = `<html><head><title>网易云音乐 2025 年度听歌报告</title></head>
<body><h1>我的年度听歌报告</h1>
<p>年度歌手：周杰伦</p><p>年度歌曲：《晴天》</p><p>年度关键词：深夜、粤语</p>
<p>深夜听歌占比 42%</p></body></html>`;

// 2. 前端渲染的页面：正文为空，数据在 script 里的 JSON
const spaHtml = `<html><head><title>多邻国 2025 年度报告</title></head>
<body><div id="root"></div>
<script>window.__INITIAL_STATE__ = {"report":{"year":2025,"count":87,"desc":"连续学习 87 天","lang":"在学的语言：粤语","tags":["坚持","粤语"]},"share":{"text":"年度关键词：坚持、粤语"}};</script>
<script>console.log("无关脚本，不含报告字段")</script>
</body></html>`;

// 3. 微信拦截页
const wechatBlockHtml = `<html><body><div class="tip">请在微信客户端打开链接</div></body></html>`;

// 4. 失效页
const expiredHtml = `<html><body><div>该内容已删除</div></body></html>`;

console.log('\n[1] 页面文本提取');
const ssrText = linkImport.pageToText(ssrHtml);
check('去掉标签后保留正文', ssrText.includes('年度歌手：周杰伦'), ssrText.slice(0, 80));
check('不会把 script 当正文', !ssrText.includes('function'), ssrText.slice(0, 80));

console.log('\n[2] 内嵌 JSON 兜底');
const spaText = linkImport.pageToText(spaHtml);
check('从 script 里捞到了报告文案', spaText.includes('连续学习 87 天'), spaText.slice(0, 120));
check('无关 script 被过滤', !spaText.includes('无关脚本'));

console.log('\n[3] 字段解析');
const ssrParsed = schema.parseReportText(ssrText, null, null);
check('服务端渲染页认出年度歌手', ssrParsed.fields.topArtist === '周杰伦', JSON.stringify(ssrParsed.fields));
check('服务端渲染页认出年度歌曲', ssrParsed.fields.topSong === '晴天', JSON.stringify(ssrParsed.fields));
check('服务端渲染页认出占比', ssrParsed.fields.lateNightPercent === 42, JSON.stringify(ssrParsed.fields));

const spaParsed = schema.parseReportText(spaText, null, null);
check('内嵌 JSON 页认出连续学习天数', spaParsed.fields.streakDays === 87, JSON.stringify(spaParsed.fields));
check('内嵌 JSON 页认出关键词', Array.isArray(spaParsed.fields.topTags) && spaParsed.fields.topTags.includes('粤语'), JSON.stringify(spaParsed.fields));

console.log('\n[4] 拦截页识别');
check('识别微信拦截', Boolean(linkImport.detectBlock(linkImport.pageToText(wechatBlockHtml))));
check('识别失效链接', Boolean(linkImport.detectBlock(linkImport.pageToText(expiredHtml))));
check('正常页面不误判', linkImport.detectBlock(linkImport.pageToText(ssrHtml)) === null);

(async () => {
  console.log('\n[5] 真实网页读取（example.com）');
  try {
    const result = await linkImport.fetchReportText('https://example.com', { timeoutMs: 8000 });
    check('能读到真实网页正文', result.text.includes('Example Domain'), result.text.slice(0, 80));
    check('返回了尝试记录', Array.isArray(result.attempts) && result.attempts.length > 0, JSON.stringify(result.attempts));
  } catch (err) {
    check('能读到真实网页正文（可能无外网）', false, err.message);
  }

  console.log(`\n结果：${passed} 项通过，${failed} 项失败`);
  if (failed > 0) process.exit(1);
})();
