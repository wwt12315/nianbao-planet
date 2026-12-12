'use strict';

/**
 * 轻应用 · 多用户 Web 应用骨架
 * 依赖：仅 Node.js 内置模块（无需 npm install）
 * 启动：node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const store = require('./lib/store');
const auth = require('./lib/auth');
const schema = require('./lib/schema');
const ocr = require('./lib/ocr');
const linkImport = require('./lib/linkimport');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3210);
const PUBLIC_DIR = path.join(__dirname, 'public');

const COOKIE_NAME = 'sid';
const MAX_BODY = 64 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const UPLOAD_DIR = path.join(store.DATA_DIR, 'uploads');
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000; // 普通登录 7 天
const REMEMBER_TTL = 30 * 24 * 60 * 60 * 1000; // 记住我 30 天

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* 通用响应工具                                                        */
/* ------------------------------------------------------------------ */

function baseHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
  };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...baseHeaders(),
  });
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function sendFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new HttpError(404, '文件不存在');
  }
  if (!stat.isFile()) throw new HttpError(404, '文件不存在');

  const ext = path.extname(filePath).toLowerCase();
  // 页面和脚本一律不缓存：改完刷新就能拿到新版，避免新旧文件混用导致「按钮没反应」
  const noStore = ['.html', '.js', '.css'].includes(ext);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': noStore ? 'no-store, must-revalidate' : 'no-cache',
    ...baseHeaders(),
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

/* ------------------------------------------------------------------ */
/* Cookie / 会话                                                       */
/* ------------------------------------------------------------------ */

function cookieValue(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function setSessionCookie(res, token, ttl) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(ttl / 1000)}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

function createSession(userId, remember) {
  const db = store.load();
  const token = auth.newToken();
  const ttl = remember ? REMEMBER_TTL : SESSION_TTL;
  const now = Date.now();
  db.sessions[token] = { userId, createdAt: now, expiresAt: now + ttl };
  store.save();
  return { token, ttl };
}

function currentUser(req) {
  const db = store.load();
  const token = cookieValue(req, COOKIE_NAME);
  if (!token) return null;
  const session = db.sessions[token];
  if (!session) return null;
  if (!session.expiresAt || session.expiresAt < Date.now()) {
    delete db.sessions[token];
    store.save();
    return null;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    delete db.sessions[token];
    store.save();
    return null;
  }
  return user;
}

function requireUser(req) {
  const user = currentUser(req);
  if (!user) throw new HttpError(401, '请先登录');
  return user;
}

function requireAdmin(user) {
  if (user.role !== 'admin') throw new HttpError(403, '只有管理员可以执行此操作');
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    role: user.role,
    avatar: user.avatar || null,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
  };
}

/* ------------------------------------------------------------------ */
/* 星球 / 报告 / 分享 辅助函数                                          */
/* ------------------------------------------------------------------ */

function getPlanet(db, id) {
  const planet = db.planets.find((p) => p.id === id);
  if (!planet) throw new HttpError(404, '星球不存在');
  return planet;
}

function requireMember(db, planetId, userId) {
  const membership = db.members.find((m) => m.planetId === planetId && m.userId === userId);
  if (!membership) throw new HttpError(403, '你还不是这个星球的居民');
  return membership;
}

function newInviteCode(db) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) code += alphabet[crypto.randomInt(alphabet.length)];
    if (!db.planets.some((p) => p.inviteCode === code)) return code;
  }
  throw new HttpError(500, '邀请码生成失败，请重试');
}

function normalizePlanetName(value) {
  const s = String(value == null ? '' : value).trim();
  if ([...s].length < 2) throw new HttpError(400, '星球名至少 2 个字');
  if ([...s].length > 20) throw new HttpError(400, '星球名最多 20 个字');
  return s;
}

function normalizeDescription(value) {
  const s = String(value == null ? '' : value).trim();
  return s ? [...s].slice(0, 60).join('') : '';
}

/** 一颗星球代表一个软件的空间；空字符串表示「不限平台」 */
function normalizePlanetPlatform(value) {
  const key = String(value == null ? '' : value).trim();
  if (!key) return '';
  if (!schema.PLATFORMS.some((p) => p.key === key)) {
    throw new HttpError(400, '不认识的平台');
  }
  return key;
}

/** 星球在「我的太空」里的样子 */
function planetView(db, planet, user) {
  const members = db.members.filter((m) => m.planetId === planet.id);
  const shares = db.shares.filter((s) => s.planetId === planet.id);
  const membership = members.find((m) => m.userId === user.id);
  const memberNames = members
    .map((m) => db.users.find((u) => u.id === m.userId))
    .filter(Boolean)
    .slice(0, 4)
    .map((u) => ({ id: u.id, nickname: u.nickname }));
  return {
    id: planet.id,
    name: planet.name,
    description: planet.description || '',
    platform: planet.platform || '',
    platformLabel: planet.platform ? schema.platformInfo(planet.platform).label : '不限平台',
    platformShort: planet.platform ? schema.platformInfo(planet.platform).short : '不限',
    memberNames,
    ownerId: planet.ownerId,
    isOwner: planet.ownerId === user.id,
    inviteCode: planet.ownerId === user.id ? planet.inviteCode : null,
    memberCount: members.length,
    reportCount: shares.length,
    role: membership ? membership.role : null,
    createdAt: planet.createdAt,
  };
}

/** 星球关键词：聚合居民共享报告里的年度关键词，取前 4 个 */
function planetKeywords(db, planet) {
  const counts = new Map();
  for (const share of db.shares.filter((s) => s.planetId === planet.id)) {
    const report = db.reports.find((r) => r.id === share.reportId);
    if (!report) continue;
    if (planet.platform && planet.platform !== 'other' && report.platform !== planet.platform) continue;
    if ((share.hiddenFields || []).includes('topTags')) continue;
    for (const tag of report.fields.topTags || []) {
      const key = String(tag).trim();
      if (!key || key.length > 12) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([tag, count]) => ({ tag, count }));
}

function observationList(db, planetId) {
  return db.observations
    .filter((o) => o.planetId === planetId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 20)
    .map((o) => {
      const author = db.users.find((u) => u.id === o.userId);
      return {
        id: o.id,
        text: o.text,
        createdAt: o.createdAt,
        author: { id: o.userId, nickname: author ? author.nickname : '已注销用户' },
      };
    });
}

function planetDetail(db, planet, user) {
  const members = db.members
    .filter((m) => m.planetId === planet.id)
    .map((m) => {
      const member = db.users.find((u) => u.id === m.userId);
      if (!member) return null;
      return {
        id: member.id,
        nickname: member.nickname,
        avatar: member.avatar || null,
        role: m.role,
        joinedAt: m.joinedAt,
        isMe: member.id === user.id,
        shareCount: db.shares.filter((s) => s.planetId === planet.id && s.userId === member.id).length,
      };
    })
    .filter(Boolean);
  return {
    ...planetView(db, planet, user),
    members,
    keywords: planetKeywords(db, planet),
    observationCount: db.observations.filter((o) => o.planetId === planet.id).length,
  };
}

function spaceView(db, user) {
  const planets = db.members
    .filter((m) => m.userId === user.id)
    .map((m) => {
      const planet = db.planets.find((p) => p.id === m.planetId);
      return planet ? planetView(db, planet, user) : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const myReports = db.reports.filter((r) => r.userId === user.id);
  return {
    me: publicUser(user),
    planets,
    reports: {
      count: myReports.length,
      platforms: [...new Set(myReports.map((r) => r.platform))].map((key) => schema.platformInfo(key).short),
    },
  };
}

/** 本星球可见的报告（字段已按授权裁剪） */
function planetReportList(db, planet, viewer) {
  return db.shares
    .filter((s) => s.planetId === planet.id)
    .map((share) => {
      const report = db.reports.find((r) => r.id === share.reportId);
      const owner = db.users.find((u) => u.id === share.userId);
      if (!report || !owner) return null;
      const fields = { ...report.fields };
      for (const key of share.hiddenFields || []) delete fields[key];
      const platform = schema.platformInfo(report.platform);
      return {
        shareId: share.id,
        reportId: report.id,
        owner: { id: owner.id, nickname: owner.nickname },
        platform: report.platform,
        platformLabel: platform.label,
        platformShort: platform.short,
        year: report.year,
        fields,
        hiddenCount: (share.hiddenFields || []).length,
        sharedAt: share.createdAt,
        isMine: viewer ? owner.id === viewer.id : false,
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(b.sharedAt).localeCompare(String(a.sharedAt)));
}

function planetInsightList(db, planet) {
  const entries = [];
  for (const share of db.shares.filter((s) => s.planetId === planet.id)) {
    const report = db.reports.find((r) => r.id === share.reportId);
    const owner = db.users.find((u) => u.id === share.userId);
    if (!report || !owner) continue;
    // 星球限定了平台时，只比较该平台的报告；「其他」视为未指定，不参与过滤
    if (planet.platform && planet.platform !== 'other' && report.platform !== planet.platform) continue;
    const fields = { ...report.fields };
    for (const key of share.hiddenFields || []) delete fields[key];
    entries.push({
      user: { id: owner.id, nickname: owner.nickname },
      report: { id: report.id, platform: report.platform, year: report.year, fields },
    });
  }
  return schema.planetInsights(entries);
}

function personalInsightList(db, report, user) {
  const mine = db.reports.filter((r) => r.userId === user.id);
  return [...schema.personalInsights(report), ...schema.crossReportInsights(user.id, mine)];
}

function reportView(db, report, user) {
  const platform = schema.platformInfo(report.platform);
  const shares = db.shares.filter((s) => s.reportId === report.id && s.userId === user.id);
  return {
    id: report.id,
    platform: report.platform,
    platformLabel: platform.label,
    platformShort: platform.short,
    year: report.year,
    fields: report.fields,
    sourceType: report.sourceType,
    sourceUrl: report.sourceUrl,
    imageUrl: report.imageId ? `/api/uploads/${report.imageId}` : null,
    createdAt: report.createdAt,
    shares: shares.map((s) => {
      const planet = db.planets.find((p) => p.id === s.planetId);
      return { planetId: s.planetId, planetName: planet ? planet.name : '已解散的星球', hiddenFields: s.hiddenFields || [] };
    }),
  };
}

function normalizeReportInput(body) {
  const platform = String(body.platform || '');
  if (!schema.PLATFORMS.some((p) => p.key === platform)) throw new HttpError(400, '请选择报告来自哪个平台');

  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new HttpError(400, '请填写 2000–2100 之间的报告年份');
  }

  const allowed = schema.fieldKeysFor(platform);
  const fields = {};
  for (const [key, raw] of Object.entries(body.fields || {})) {
    if (!allowed.has(key)) continue;
    const def = schema.FIELD_MAP.get(key);
    if (!def) continue;

    if (def.type === 'number') {
      const value = Number(String(raw).replace(/[,，\s]/g, ''));
      if (!Number.isFinite(value) || value < 0) continue;
      if (def.key.endsWith('Percent') && value > 100) throw new HttpError(400, '百分比不能超过 100');
      fields[key] = Math.round(value * 100) / 100;
    } else if (def.type === 'list') {
      const list = Array.isArray(raw) ? raw : String(raw).split(/[、,，;；\/|\s]+/);
      const cleaned = list
        .map((item) => String(item).trim())
        .filter((item) => item && item.length <= 12)
        .slice(0, 8);
      if (cleaned.length) fields[key] = cleaned;
    } else {
      const value = String(raw == null ? '' : raw).trim();
      if (value) fields[key] = [...value].slice(0, 40).join('');
    }
  }

  if (!Object.keys(fields).length) throw new HttpError(400, '至少填写一项报告内容');

  const sourceType = ['link', 'text', 'manual', 'image'].includes(body.sourceType) ? body.sourceType : 'manual';
  const sourceUrl =
    typeof body.sourceUrl === 'string' && /^https?:\/\//i.test(body.sourceUrl)
      ? body.sourceUrl.slice(0, 500)
      : null;
  const rawText = typeof body.rawText === 'string' ? body.rawText.slice(0, 20000) : null;

  return { platform, year, fields, sourceType, sourceUrl, rawText };
}

function messageList(db, planetId, after) {
  return db.messages
    .filter((m) => m.planetId === planetId)
    .filter((m) => !after || String(m.createdAt) > after)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .slice(-80)
    .map((m) => {
      const author = db.users.find((u) => u.id === m.userId);
      return {
        id: m.id,
        text: m.text,
        card: m.card || null,
        createdAt: m.createdAt,
        user: { id: m.userId, nickname: author ? author.nickname : '已注销用户', avatar: (author && author.avatar) || null },
      };
    });
}

async function apiSendMessage(req, res, db, planet, user) {
  const body = await readJsonBody(req);
  const text = String(body.text || '').trim().slice(0, 500);

  let card = null;
  if (body.insightId) {
    const insight = planetInsightList(db, planet).find((i) => i.id === String(body.insightId));
    if (insight) {
      card = { insightId: insight.id, title: insight.title, question: insight.question };
    }
  }

  if (!text && !card) throw new HttpError(400, '说点什么再发吧');

  const message = {
    id: auth.newId('m'),
    planetId: planet.id,
    userId: user.id,
    text,
    card,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(message);
  store.save();
  return sendJson(res, 201, { ok: true, message: messageList(db, planet.id, '').find((m) => m.id === message.id) });
}

function isPrivateHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || host.endsWith('.local')) return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  return false;
}

async function apiImportLink(req, res, rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl || '').trim());
  } catch {
    throw new HttpError(400, '链接格式不正确，请粘贴完整的 http/https 地址');
  }
  if (!/^https?:$/.test(url.protocol)) throw new HttpError(400, '只支持 http/https 链接');
  if (isPrivateHost(url.hostname)) throw new HttpError(400, '这个地址不允许访问');

  try {
    const result = await linkImport.fetchReportText(url.toString());
    return sendJson(res, 200, {
      ok: true,
      sourceUrl: url.toString(),
      text: result.text.slice(0, 20000),
      parsed: { ...result.parsed, fieldsForPlatform: schema.fieldsFor(result.parsed.platform) },
      attempts: result.attempts,
    });
  } catch (err) {
    throw new HttpError(err.status || 502, err.message || '读取链接失败');
  }
}

/* ------------------------------------------------------------------ */
/* 请求体与校验                                                        */
/* ------------------------------------------------------------------ */

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers['content-type'] || '');
    if (!type.includes('application/json')) {
      return reject(new HttpError(415, '请求内容格式不正确'));
    }
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, '请求内容过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new HttpError(400, '请求内容格式不正确'));
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, '请求内容格式不正确'));
      }
    });
    req.on('error', reject);
  });
}

function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, '图片太大了，请控制在 8MB 以内'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function normalizeUsername(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s) throw new HttpError(400, '请输入账号');
  if (s.length < 3) throw new HttpError(400, '账号至少 3 位');
  if (s.length > 48) throw new HttpError(400, '账号最多 48 位');
  if (!/^[A-Za-z0-9_.@-]+$/.test(s)) {
    throw new HttpError(400, '账号只能用字母、数字、下划线、点、@ 或减号');
  }
  if (!/^[A-Za-z0-9]/.test(s) || !/[A-Za-z0-9]$/.test(s)) {
    throw new HttpError(400, '账号要以字母或数字开头和结尾');
  }
  return s;
}

function normalizeNickname(value) {
  const s = String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!s) throw new HttpError(400, '请输入昵称');
  if ([...s].length > 20) throw new HttpError(400, '昵称最多 20 个字');
  return s;
}

function normalizePassword(value) {
  const s = String(value == null ? '' : value);
  if (s.length < 6) throw new HttpError(400, '密码至少 6 位');
  if (s.length > 72) throw new HttpError(400, '密码最多 72 位');
  return s;
}

/* ------------------------------------------------------------------ */
/* 登录限流（内存计数，防止暴力破解）                                   */
/* ------------------------------------------------------------------ */

const loginAttempts = new Map();
const ATTEMPT_WINDOW = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function clientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkRateLimit(key) {
  const rec = loginAttempts.get(key);
  if (rec && rec.until > Date.now() && rec.count >= MAX_ATTEMPTS) {
    throw new HttpError(429, '尝试次数过多，请 10 分钟后再试');
  }
}

function noteFailure(key) {
  const now = Date.now();
  let rec = loginAttempts.get(key);
  if (!rec || rec.until <= now) rec = { count: 0, until: now + ATTEMPT_WINDOW };
  rec.count += 1;
  loginAttempts.set(key, rec);
}

function clearFailures(key) {
  loginAttempts.delete(key);
}

/* ------------------------------------------------------------------ */
/* 页面路由                                                            */
/* ------------------------------------------------------------------ */

const PAGE_FILES = {
  '/login': 'login.html',
  '/register': 'register.html',
  '/space': 'space.html',
  '/reports': 'reports.html',
  '/report': 'report.html',
  '/import': 'import.html',
  '/planet': 'planet.html',
  '/app': 'account.html',
  '/account': 'account.html',
};

const PUBLIC_PAGES = new Set(['/login', '/register']);
const AUTH_PAGES = new Set(['/space', '/reports', '/report', '/import', '/planet', '/app', '/account']);

function resolvePublic(pathname) {
  const rel = pathname.replace(/^\/+/, '');
  const full = path.normalize(path.join(PUBLIC_DIR, rel));
  if (full !== PUBLIC_DIR && !full.startsWith(PUBLIC_DIR + path.sep)) return null;
  return full;
}

function handlePage(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    throw new HttpError(405, '不支持的请求方法');
  }

  const user = currentUser(req);

  if (pathname === '/') return redirect(res, user ? '/space' : '/login');

  if (PUBLIC_PAGES.has(pathname)) {
    if (user) return redirect(res, '/space');
    return sendFile(req, res, path.join(PUBLIC_DIR, PAGE_FILES[pathname]));
  }

  if (AUTH_PAGES.has(pathname)) {
    if (!user) return redirect(res, '/login');
    return sendFile(req, res, path.join(PUBLIC_DIR, PAGE_FILES[pathname]));
  }

  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }

  const filePath = resolvePublic(pathname);
  if (!filePath) throw new HttpError(404, '页面不存在');
  return sendFile(req, res, filePath);
}

/* ------------------------------------------------------------------ */
/* API 路由                                                            */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, pathname) {
  const method = req.method;
  const db = store.load();

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      time: new Date().toISOString(),
      users: db.users.length,
      uptime: Math.round(process.uptime()),
    });
  }

  if (pathname === '/api/register' && method === 'POST') return apiRegister(req, res);
  if (pathname === '/api/login' && method === 'POST') return apiLogin(req, res);
  if (pathname === '/api/logout' && method === 'POST') return apiLogout(req, res);

  const user = requireUser(req);

  if (pathname === '/api/me' && method === 'GET') {
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  if (pathname === '/api/me/profile' && method === 'POST') {
    const body = await readJsonBody(req);
    user.nickname = normalizeNickname(body.nickname);
    store.save();
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  if (pathname === '/api/me/password' && method === 'POST') {
    const body = await readJsonBody(req);
    const oldPassword = String(body.oldPassword || '');
    const newPassword = normalizePassword(body.newPassword);
    if (!auth.verifyPassword(oldPassword, user.passwordHash)) {
      throw new HttpError(400, '原密码不正确');
    }
    user.passwordHash = auth.hashPassword(newPassword);
    // 新密码生效后，踢掉该账号其他设备上的登录，只保留当前会话
    const keepToken = cookieValue(req, COOKIE_NAME);
    for (const [token, session] of Object.entries(db.sessions)) {
      if (session.userId === user.id && token !== keepToken) delete db.sessions[token];
    }
    store.save();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/users' && method === 'GET') {
    requireAdmin(user);
    return sendJson(res, 200, { ok: true, users: db.users.map(publicUser) });
  }

  const roleMatch = pathname.match(/^\/api\/users\/([A-Za-z0-9_-]+)\/role$/);
  if (roleMatch && method === 'POST') {
    requireAdmin(user);
    const target = db.users.find((u) => u.id === roleMatch[1]);
    if (!target) throw new HttpError(404, '用户不存在');
    if (target.id === user.id) throw new HttpError(400, '不能修改自己的角色');
    const body = await readJsonBody(req);
    if (body.role !== 'admin' && body.role !== 'user') throw new HttpError(400, '角色只能是 admin 或 user');
    target.role = body.role;
    store.save();
    return sendJson(res, 200, { ok: true, user: publicUser(target) });
  }

  const userMatch = pathname.match(/^\/api\/users\/([A-Za-z0-9_-]+)$/);
  if (userMatch && method === 'DELETE') {
    requireAdmin(user);
    const index = db.users.findIndex((u) => u.id === userMatch[1]);
    if (index < 0) throw new HttpError(404, '用户不存在');
    if (db.users[index].id === user.id) throw new HttpError(400, '不能删除自己');
    const [removed] = db.users.splice(index, 1);
    for (const [token, session] of Object.entries(db.sessions)) {
      if (session.userId === removed.id) delete db.sessions[token];
    }
    store.save();
    return sendJson(res, 200, { ok: true });
  }

  /* ---------------- 太空与星球 ---------------- */

  if (pathname === '/api/space' && method === 'GET') {
    return sendJson(res, 200, { ok: true, space: spaceView(db, user) });
  }

  if (pathname === '/api/planets' && method === 'POST') {
    const body = await readJsonBody(req);
    const now = new Date().toISOString();
    const planet = {
      id: auth.newId('p'),
      name: normalizePlanetName(body.name),
      description: normalizeDescription(body.description),
      platform: normalizePlanetPlatform(body.platform),
      ownerId: user.id,
      inviteCode: newInviteCode(db),
      createdAt: now,
    };
    db.planets.push(planet);
    db.members.push({ planetId: planet.id, userId: user.id, role: 'owner', joinedAt: now });
    store.save();
    return sendJson(res, 201, { ok: true, planet: planetView(db, planet, user) });
  }

  if (pathname === '/api/planets/join' && method === 'POST') {
    const body = await readJsonBody(req);
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) throw new HttpError(400, '请输入邀请码');
    const planet = db.planets.find((p) => p.inviteCode === code);
    if (!planet) throw new HttpError(404, '邀请码无效，确认一下有没有输错');
    const already = db.members.some((m) => m.planetId === planet.id && m.userId === user.id);
    if (!already) {
      db.members.push({
        planetId: planet.id,
        userId: user.id,
        role: 'member',
        joinedAt: new Date().toISOString(),
      });
      store.save();
    }
    return sendJson(res, 200, { ok: true, already, planet: planetView(db, planet, user) });
  }

  const planetPlatformMatch = pathname.match(/^\/api\/planets\/([A-Za-z0-9_-]+)\/platform$/);
  if (planetPlatformMatch && method === 'POST') {
    const planet = getPlanet(db, planetPlatformMatch[1]);
    if (planet.ownerId !== user.id) throw new HttpError(403, '只有创建者可以改这颗星球的平台');
    const body = await readJsonBody(req);
    planet.platform = normalizePlanetPlatform(body.platform);
    store.save();
    return sendJson(res, 200, { ok: true, planet: planetView(db, planet, user) });
  }

  const planetMatch = pathname.match(/^\/api\/planets\/([A-Za-z0-9_-]+)$/);
  if (planetMatch && method === 'GET') {
    const planet = getPlanet(db, planetMatch[1]);
    requireMember(db, planet.id, user.id);
    return sendJson(res, 200, { ok: true, planet: planetDetail(db, planet, user) });
  }

  const planetSub = pathname.match(/^\/api\/planets\/([A-Za-z0-9_-]+)\/(insights|reports|messages|observations)$/);
  if (planetSub) {
    const planet = getPlanet(db, planetSub[1]);
    requireMember(db, planet.id, user.id);

    if (planetSub[2] === 'insights' && method === 'GET') {
      // 星球共同洞察需要两位以上居民；还没凑齐时，先给本人「我的洞察」，免得页面空着
      const mine = db.shares
        .filter((s) => s.planetId === planet.id && s.userId === user.id)
        .map((s) => db.reports.find((r) => r.id === s.reportId))
        .filter(Boolean)
        .filter((r) => !planet.platform || planet.platform === 'other' || r.platform === planet.platform);

      const personal = [];
      for (const report of mine) {
        const fields = { ...report.fields };
        const share = db.shares.find((s) => s.reportId === report.id && s.planetId === planet.id);
        for (const key of (share && share.hiddenFields) || []) delete fields[key];
        personal.push(...schema.personalInsights({ ...report, fields }));
      }

      return sendJson(res, 200, {
        ok: true,
        insights: planetInsightList(db, planet),
        personal: personal.slice(0, 8),
      });
    }
    if (planetSub[2] === 'reports' && method === 'GET') {
      return sendJson(res, 200, { ok: true, reports: planetReportList(db, planet, user) });
    }
    if (planetSub[2] === 'messages' && method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const after = url.searchParams.get('after') || '';
      return sendJson(res, 200, { ok: true, messages: messageList(db, planet.id, after) });
    }
    if (planetSub[2] === 'messages' && method === 'POST') {
      return apiSendMessage(req, res, db, planet, user);
    }
    if (planetSub[2] === 'observations' && method === 'GET') {
      return sendJson(res, 200, { ok: true, observations: observationList(db, planet.id) });
    }
    if (planetSub[2] === 'observations' && method === 'POST') {
      const body = await readJsonBody(req);
      const text = String(body.text || '').trim().slice(0, 140);
      if (!text) throw new HttpError(400, '写一句观察再发吧');
      const observation = {
        id: auth.newId('o'),
        planetId: planet.id,
        userId: user.id,
        text,
        createdAt: new Date().toISOString(),
      };
      db.observations.push(observation);
      store.save();
      const created = observationList(db, planet.id).find((o) => o.id === observation.id);
      return sendJson(res, 201, { ok: true, observation: created });
    }
    throw new HttpError(405, '不支持的请求方法');
  }

  /* ---------------- 我的报告库 ---------------- */

  if (pathname === '/api/insights/personal' && method === 'GET') {
    const mine = db.reports.filter((r) => r.userId === user.id);
    const insights = [];
    for (const report of mine) insights.push(...schema.personalInsights(report));
    insights.push(...schema.crossReportInsights(user.id, mine));

    // 去重后按「信息量」排个序，前 4 条上气泡，其余折叠
    const seen = new Set();
    const unique = insights.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    return sendJson(res, 200, { ok: true, insights: unique.slice(0, 16) });
  }

  if (pathname === '/api/reports' && method === 'GET') {
    const list = db.reports
      .filter((r) => r.userId === user.id)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((report) => reportView(db, report, user));
    return sendJson(res, 200, { ok: true, reports: list });
  }

  if (pathname === '/api/reports' && method === 'POST') {
    const body = await readJsonBody(req);
    const input = normalizeReportInput(body);

    let imageId = null;
    if (body.imageId) {
      const upload = db.uploads.find((u) => u.id === String(body.imageId));
      if (!upload || upload.userId !== user.id) throw new HttpError(400, '图片不存在或不属于你');
      imageId = upload.id;
    }

    const report = {
      id: auth.newId('r'),
      userId: user.id,
      ...input,
      imageId,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
    db.reports.push(report);

    if (imageId) {
      const upload = db.uploads.find((u) => u.id === imageId);
      if (upload) upload.reportId = report.id;
    }

    store.save();
    return sendJson(res, 201, { ok: true, report: reportView(db, report, user) });
  }

  const reportMatch = pathname.match(/^\/api\/reports\/([A-Za-z0-9_-]+)$/);
  if (reportMatch) {
    const report = db.reports.find((r) => r.id === reportMatch[1]);
    if (!report) throw new HttpError(404, '报告不存在');
    if (report.userId !== user.id) throw new HttpError(403, '只能查看自己的报告');

    if (method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        report: reportView(db, report, user),
        insights: personalInsightList(db, report, user),
      });
    }
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const platform = schema.platformInfo(String(body.platform || report.platform)).key;
      const year = Number(body.year) || report.year;
      const allowed = new Set(schema.fieldsFor(platform).map((f) => f.key));
      const fields = {};
      for (const [key, value] of Object.entries(body.fields || {})) {
        if (!allowed.has(key)) continue;
        if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
        fields[key] = value;
      }
      report.platform = platform;
      report.year = year;
      report.fields = fields;
      report.updatedAt = new Date().toISOString();
      store.save();
      return sendJson(res, 200, { ok: true, report: reportView(db, report, user) });
    }

    if (method === 'DELETE') {
      db.reports = db.reports.filter((r) => r.id !== report.id);
      db.shares = db.shares.filter((s) => s.reportId !== report.id);
      if (report.imageId) {
        const upload = db.uploads.find((u) => u.id === report.imageId);
        if (upload) {
          db.uploads = db.uploads.filter((u) => u.id !== upload.id);
          fs.unlink(path.join(UPLOAD_DIR, `${upload.id}.${upload.ext}`), () => {});
        }
      }
      store.save();
      return sendJson(res, 200, { ok: true });
    }
    throw new HttpError(405, '不支持的请求方法');
  }

  const shareMatch = pathname.match(/^\/api\/reports\/([A-Za-z0-9_-]+)\/share(?:\/([A-Za-z0-9_-]+))?$/);
  if (shareMatch) {
    const report = db.reports.find((r) => r.id === shareMatch[1]);
    if (!report) throw new HttpError(404, '报告不存在');
    if (report.userId !== user.id) throw new HttpError(403, '只能分享自己的报告');

    if (method === 'DELETE' && shareMatch[2]) {
      db.shares = db.shares.filter((s) => !(s.reportId === report.id && s.planetId === shareMatch[2]));
      store.save();
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && !shareMatch[2]) {
      const body = await readJsonBody(req);
      const planetId = String(body.planetId || '');
      const planet = getPlanet(db, planetId);
      requireMember(db, planetId, user.id);

      const hiddenFields = Array.isArray(body.hiddenFields)
        ? [...new Set(body.hiddenFields.filter((key) => schema.FIELD_MAP.has(key)))]
        : [];

      let share = db.shares.find((s) => s.reportId === report.id && s.planetId === planetId);
      if (share) {
        share.hiddenFields = hiddenFields;
        share.updatedAt = new Date().toISOString();
      } else {
        share = {
          id: auth.newId('s'),
          reportId: report.id,
          planetId,
          userId: user.id,
          hiddenFields,
          createdAt: new Date().toISOString(),
        };
        db.shares.push(share);
      }
      store.save();
      return sendJson(res, 200, { ok: true, planetId, planetName: planet.name, hiddenFields });
    }

    throw new HttpError(405, '不支持的请求方法');
  }

  /* ---------------- 导入 ---------------- */

  if (pathname === '/api/meta' && method === 'GET') {
    return sendJson(res, 200, { ok: true, platforms: schema.PLATFORMS, fields: schema.FIELDS });
  }

  if (pathname === '/api/import/parse' && method === 'POST') {
    const body = await readJsonBody(req);
    const text = String(body.text || '').slice(0, 20000);
    if (!text.trim()) throw new HttpError(400, '请先把年报里的文字粘贴进来');
    const parsed = schema.parseReportText(text, body.platform || null, body.year || null);
    return sendJson(res, 200, {
      ok: true,
      result: { ...parsed, fieldsForPlatform: schema.fieldsFor(parsed.platform) },
    });
  }

  if (pathname === '/api/import/link' && method === 'POST') {
    const body = await readJsonBody(req);
    return apiImportLink(req, res, body.url);
  }

  /* ---------------- 图片导入 ---------------- */

  if (pathname === '/api/import/image' && method === 'POST') {
    const type = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp' };
    const ext = extMap[type];
    if (!ext) throw new HttpError(415, '只支持 PNG / JPG / WebP 图片（iPhone 的 HEIC 原图请先截图，或用相册的「兼容性最佳」格式）');

    const buffer = await readRawBody(req, MAX_IMAGE_BYTES);
    if (!buffer.length) throw new HttpError(400, '没有收到图片');

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const imageId = auth.newId('img');
    const file = path.join(UPLOAD_DIR, `${imageId}.${ext}`);
    fs.writeFileSync(file, buffer);

    const upload = {
      id: imageId,
      userId: user.id,
      ext,
      bytes: buffer.length,
      createdAt: new Date().toISOString(),
      reportId: null,
    };
    db.uploads.push(upload);
    store.save();

    let text = '';
    let ocrError = null;
    try {
      text = await ocr.ocrImage(file);
    } catch (err) {
      ocrError = err.message;
    }

    const parsed = text ? schema.parseReportText(text, null, null) : null;
    return sendJson(res, 201, {
      ok: true,
      imageId,
      imageUrl: `/api/uploads/${imageId}`,
      text,
      ocrError,
      parsed: parsed ? { ...parsed, fieldsForPlatform: schema.fieldsFor(parsed.platform) } : null,
    });
  }

  if (pathname === '/api/me/avatar' && method === 'POST') {
    const type = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp' };
    const ext = extMap[type];
    if (!ext) throw new HttpError(415, '只支持 PNG / JPG / WebP 图片');

    const buffer = await readRawBody(req, 5 * 1024 * 1024);
    if (!buffer.length) throw new HttpError(400, '没有收到图片');

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const avatarId = auth.newId('av');
    fs.writeFileSync(path.join(UPLOAD_DIR, `${avatarId}.${ext}`), buffer);

    // 换头像时删掉上一张，避免文件越攒越多
    if (user.avatar) {
      const oldId = String(user.avatar).split('/').pop();
      const old = db.uploads.find((u) => u.id === oldId);
      if (old) {
        try {
          fs.unlinkSync(path.join(UPLOAD_DIR, `${old.id}.${old.ext}`));
        } catch {
          /* 文件可能已经不在，忽略 */
        }
        db.uploads = db.uploads.filter((u) => u.id !== oldId);
      }
    }

    db.uploads.push({
      id: avatarId,
      userId: user.id,
      ext,
      bytes: buffer.length,
      kind: 'avatar',
      reportId: null,
      createdAt: new Date().toISOString(),
    });
    user.avatar = `/api/uploads/${avatarId}`;
    store.save();

    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }
  const uploadMatch = pathname.match(/^\/api\/uploads\/([A-Za-z0-9_-]+)$/);
  if (uploadMatch && (method === 'GET' || method === 'HEAD')) {
    const upload = db.uploads.find((u) => u.id === uploadMatch[1]);
    if (!upload) throw new HttpError(404, '图片不存在');
    if (upload.userId !== user.id && upload.kind !== 'avatar') {
      throw new HttpError(403, '不能查看别人报告的图片');
    }

    const file = path.join(UPLOAD_DIR, `${upload.id}.${upload.ext}`);
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      throw new HttpError(404, '图片文件已丢失');
    }
    const mime = upload.ext === 'png' ? 'image/png' : upload.ext === 'webp' ? 'image/webp' : 'image/jpeg';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Cache-Control': 'private, max-age=3600',
      ...baseHeaders(),
    });
    if (method === 'HEAD') return res.end();
    return fs.createReadStream(file).pipe(res);
  }

  throw new HttpError(404, '接口不存在');
}

async function apiRegister(req, res) {
  const body = await readJsonBody(req);
  const username = normalizeUsername(body.username);
  const nickname = normalizeNickname(body.nickname || body.username);
  const password = normalizePassword(body.password);

  const db = store.load();
  if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    throw new HttpError(409, '这个账号已经被注册了');
  }

  const isFirstUser = db.users.length === 0;
  const user = {
    id: auth.newId('u'),
    username,
    nickname,
    passwordHash: auth.hashPassword(password),
    role: isFirstUser ? 'admin' : 'user',
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
  db.users.push(user);
  store.save();

  const { token, ttl } = createSession(user.id, false);
  setSessionCookie(res, token, ttl);
  return sendJson(res, 201, { ok: true, user: publicUser(user), firstUser: isFirstUser });
}

async function apiLogin(req, res) {
  const body = await readJsonBody(req);
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const remember = Boolean(body.remember);
  if (!username || !password) throw new HttpError(400, '请输入账号和密码');

  const key = `${clientIp(req)}|${username.toLowerCase()}`;
  checkRateLimit(key);

  const db = store.load();
  const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  const matched = auth.verifyPassword(password, user ? user.passwordHash : auth.DUMMY_HASH);

  if (!user || !matched) {
    noteFailure(key);
    throw new HttpError(401, '账号或密码不正确');
  }

  clearFailures(key);
  user.lastLoginAt = new Date().toISOString();
  const { token, ttl } = createSession(user.id, remember);
  store.save();
  setSessionCookie(res, token, ttl);
  return sendJson(res, 200, { ok: true, user: publicUser(user) });
}

async function apiLogout(req, res) {
  const db = store.load();
  const token = cookieValue(req, COOKIE_NAME);
  if (token && db.sessions[token]) {
    delete db.sessions[token];
    store.save();
  }
  clearSessionCookie(res);
  return sendJson(res, 200, { ok: true });
}

/* ------------------------------------------------------------------ */
/* 服务器                                                              */
/* ------------------------------------------------------------------ */

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    const url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendJson(res, 400, { ok: false, error: '请求地址不合法' });
  }

  Promise.resolve()
    .then(() => (pathname.startsWith('/api/') ? handleApi(req, res, pathname) : handlePage(req, res, pathname)))
    .catch((err) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) console.error('[server]', err);
      if (res.headersSent) {
        res.end();
        return;
      }
      sendJson(res, status, { ok: false, error: status >= 500 ? '服务器内部错误' : err.message });
    });
});

// 定期清理过期会话，避免数据文件无限增长
const cleanupTimer = setInterval(() => {
  const db = store.load();
  const now = Date.now();
  let changed = false;
  for (const [token, session] of Object.entries(db.sessions)) {
    if (!session.expiresAt || session.expiresAt < now) {
      delete db.sessions[token];
      changed = true;
    }
  }
  if (changed) store.save();
}, 60 * 60 * 1000);
cleanupTimer.unref();

server.listen(PORT, HOST, () => {
  const db = store.load();
  console.log('');
  console.log('  轻应用 · 已启动');
  console.log(`  访问地址: http://${HOST}:${PORT}`);
  console.log(`  数据文件: ${store.DB_FILE}`);
  console.log(`  现有用户: ${db.users.length} 位${db.users.length === 0 ? '（第一个注册的账号会成为管理员）' : ''}`);
  console.log('');
});

process.on('SIGINT', () => {
  store.save();
  process.exit(0);
});
