'use strict';

/**
 * 不依赖浏览器的前端静态校验：
 * 1) JS 语法检查（vm 编译）
 * 2) HTML 中引用的 id / class 是否与 JS 一致
 * 3) HTML 引用的静态资源是否真实存在
 * 4) CSS 中定义的类是否覆盖页面用到的类
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');

const problems = [];
const notes = [];

function read(file) {
  return fs.readFileSync(path.join(PUBLIC, file), 'utf8');
}

const htmlFiles = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.html'));
const jsFiles = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.js'));
const cssFiles = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.css'));
const css = cssFiles.map((f) => read(f)).join('\n');
const html = Object.fromEntries(htmlFiles.map((f) => [f, read(f)]));

/* ---------- 1. JS 语法 ---------- */
for (const file of jsFiles) {
  const source = read(file);
  try {
    new vm.Script(source, { filename: file });
    notes.push(`语法正常: ${file}`);
  } catch (err) {
    problems.push(`JS 语法错误 ${file}: ${err.message}`);
  }
}

/* ---------- 1.5 脚本依赖：用了涂鸦 API 就必须引入 doodles.js ---------- */
const DOODLE_API = /App\.(mountDefs|miniPlanet|bigPlanet|emptyPlanet|icon)\s*\(/;
for (const file of htmlFiles) {
  const scripts = [...html[file].matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  const usesDoodles = scripts.some((src) => {
    const name = src.replace(/^\//, '');
    return jsFiles.includes(name) && DOODLE_API.test(read(name));
  });
  if (usesDoodles && !scripts.includes('/doodles.js')) {
    problems.push(`${file} 的脚本用了涂鸦图标 API，但没有引入 /doodles.js`);
  }
}

/* ---------- 2. id 对应关系 ---------- */
// JS 文件与它所属页面
const pageOf = {
  'app.js': 'account.html',
  'space.js': 'space.html',
  'reports.js': 'reports.html',
  'report.js': 'report.html',
  'import.js': 'import.html',
  'planet.js': 'planet.html',
  'auth.js': null, // 同时服务登录 / 注册
  'shared.js': null, // 公共库，自己创建节点
  'doodles.js': null, // 图标库，不直接操作页面节点
};

function idsIn(file) {
  const set = new Set();
  const re = /\bid="([^"]+)"/g;
  let m;
  while ((m = re.exec(html[file]))) set.add(m[1]);
  return set;
}

const idSets = Object.fromEntries(htmlFiles.map((f) => [f, idsIn(f)]));

for (const file of jsFiles) {
  const source = read(file);
  const referenced = new Set();
  // 同时识别 getElementById('x') 和项目里的简写 $('x')
  const re = /(?:\bgetElementById\(\s*|(?<![\w$])\$\(\s*)['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(source))) referenced.add(m[1]);

  if (file === 'shared.js') {
    notes.push('shared.js 为公共库，跳过 id 核对');
    continue;
  }

  const targets = pageOf[file]
    ? [pageOf[file]]
    : htmlFiles.filter((f) => f === 'login.html' || f === 'register.html');
  for (const id of referenced) {
    if (!targets.some((t) => idSets[t].has(id))) {
      problems.push(`${file} 引用了不存在的 id: #${id}`);
    }
  }
  notes.push(`${file} 引用 ${referenced.size} 个 id，全部核对完毕`);
}

/* ---------- 3. 静态资源 ---------- */
// 只检查真正加载的文件：src="..." 与 <link href="...">；页面跳转链接（<a href>）不算资源
const assetPatterns = [/\bsrc="(\/[^"]+)"/g, /<link\b[^>]*\bhref="(\/[^"]+)"/g];
for (const file of htmlFiles) {
  for (const pattern of assetPatterns) {
    let m;
    while ((m = pattern.exec(html[file]))) {
      const urlPath = m[1].split('?')[0];
      const diskPath = path.join(PUBLIC, urlPath.replace(/^\//, ''));
      if (!fs.existsSync(diskPath)) problems.push(`${file} 引用了不存在的资源: ${urlPath}`);
    }
  }
}

/* ---------- 4. class 覆盖（找出页面用了但 CSS 没定义的类） ---------- */
const cssClasses = new Set();
{
  const re = /\.([A-Za-z][\w-]*)/g;
  let m;
  while ((m = re.exec(css))) cssClasses.add(m[1]);
}
const usedClasses = new Set();
for (const file of htmlFiles) {
  const re = /class="([^"]+)"/g;
  let m;
  while ((m = re.exec(html[file]))) {
    for (const cls of m[1].split(/\s+/)) if (cls) usedClasses.add(cls);
  }
}
// JS 里动态添加的类
for (const file of jsFiles) {
  const re = /(?:className\s*=\s*|classList\.(?:add|toggle)\(\s*)['"`]([^'"`]+)['"`]/g;
  let m;
  while ((m = re.exec(read(file)))) {
    if (m[1].includes('$') || m[1].includes('{')) continue; // 跳过模板字符串片段
    for (const cls of m[1].split(/\s+/)) if (cls) usedClasses.add(cls);
  }
}
for (const cls of usedClasses) {
  if (!cssClasses.has(cls)) problems.push(`页面使用了 CSS 未定义的类: .${cls}`);
}

/* ---------- 输出 ---------- */
console.log(notes.join('\n'));
console.log('');
if (problems.length) {
  console.log(`发现 ${problems.length} 个问题:`);
  for (const p of problems) console.log(' - ' + p);
  process.exit(1);
}
console.log(`全部检查通过（${htmlFiles.length} 个页面 / ${jsFiles.length} 个脚本 / ${usedClasses.size} 个类）。`);
