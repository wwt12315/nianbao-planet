'use strict';

/**
 * 图片导入的端到端测试：上传 → OCR → 解析 → 入库 → 取图 → 权限 → 删除。
 * 用法：node tools/test-image.js [baseUrl]
 * 依赖：Windows（系统自带 OCR），样例图在 tools/fixtures/sample-report.png
 */

const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:3299';
const FIXTURE = path.join(__dirname, 'fixtures', 'sample-report.png');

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

async function main() {
  if (!fs.existsSync(FIXTURE)) {
    console.error('缺少样例图：', FIXTURE);
    process.exit(1);
  }

  const stamp = Date.now().toString(36);
  const username = `img_${stamp}`;
  const register = await fetch(`${BASE}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, nickname: '图片测试', password: 'test123456' }),
  });
  const cookie = register.headers.getSetCookie()[0].split(';')[0];
  check('注册测试账号', register.status === 201, String(register.status));

  const bytes = fs.readFileSync(FIXTURE);
  const started = Date.now();
  const upload = await fetch(`${BASE}/api/import/image`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png', Cookie: cookie },
    body: bytes,
  });
  const data = await upload.json();
  const elapsed = Date.now() - started;

  check('图片上传成功', upload.status === 201 && data.ok === true, JSON.stringify(data).slice(0, 200));
  check('OCR 没有报错', !data.ocrError, data.ocrError);
  check('识别出了文字', typeof data.text === 'string' && data.text.length > 10, JSON.stringify(data.text));
  check('解析出年度歌手', data.parsed && data.parsed.fields.topArtist === '周杰伦', JSON.stringify(data.parsed && data.parsed.fields));
  check('解析出年度歌曲', data.parsed && data.parsed.fields.topSong === '晴天', JSON.stringify(data.parsed && data.parsed.fields));
  check('解析出关键词', Boolean(data.parsed && Array.isArray(data.parsed.fields.topTags) && data.parsed.fields.topTags.length >= 2));
  check('识别耗时在可接受范围', elapsed < 15000, `${elapsed}ms`);

  const save = await fetch(`${BASE}/api/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      platform: data.parsed ? data.parsed.platform : 'netease',
      year: data.parsed && data.parsed.year ? data.parsed.year : 2025,
      sourceType: 'image',
      imageId: data.imageId,
      fields: data.parsed ? data.parsed.fields : { topArtist: '周杰伦' },
    }),
  });
  const saved = await save.json();
  check('报告带图片入库', save.status === 201 && Boolean(saved.report.imageUrl), JSON.stringify(saved).slice(0, 200));
  check('报告来源标记为图片', saved.report && saved.report.sourceType === 'image');

  const imageRes = await fetch(BASE + saved.report.imageUrl, { headers: { Cookie: cookie } });
  check('取回图片内容', imageRes.status === 200 && imageRes.headers.get('content-type') === 'image/png');
  const imageBytes = await imageRes.arrayBuffer();
  check('图片字节完整', imageBytes.byteLength === bytes.length, `${imageBytes.byteLength} vs ${bytes.length}`);

  const anonymous = await fetch(BASE + saved.report.imageUrl);
  check('未登录不能取图', anonymous.status === 401 || anonymous.status === 403, String(anonymous.status));

  const detail = await (await fetch(`${BASE}/api/reports/${saved.report.id}`, { headers: { Cookie: cookie } })).json();
  check('图片报告也有个人洞察', (detail.insights || []).length > 0, String((detail.insights || []).length));

  const del = await fetch(`${BASE}/api/reports/${saved.report.id}`, { method: 'DELETE', headers: { Cookie: cookie } });
  check('删除报告成功', del.status === 200);
  const afterDelete = await fetch(BASE + saved.report.imageUrl, { headers: { Cookie: cookie } });
  check('删除后图片一并清掉', afterDelete.status === 404, String(afterDelete.status));

  console.log(`\n结果：${passed} 项通过，${failed} 项失败`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('测试脚本崩溃：', err);
  process.exit(1);
});
