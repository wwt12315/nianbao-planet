'use strict';

/**
 * 极简 JSON 文件存储。
 * 单进程、数据量小（几百到几万用户）的场景下足够用，且零依赖。
 * 以后 PRD 需要复杂查询时，可以整体换成 SQLite，接口保持不变即可。
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.NIANBAO_DATA_DIR
  ? path.resolve(process.env.NIANBAO_DATA_DIR)
  : path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let db = null;

function emptyDb() {
  return {
    meta: { version: 2, createdAt: new Date().toISOString() },
    users: [],
    sessions: {},
    planets: [],
    members: [],
    reports: [],
    shares: [],
    messages: [],
    uploads: [],
    observations: [],
  };
}

function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE); // 原子替换，避免写一半坏掉
}

function load() {
  if (db) return db;
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    db = JSON.parse(raw);
    if (!Array.isArray(db.users)) db.users = [];
    if (!db.sessions || typeof db.sessions !== 'object') db.sessions = {};
    if (!db.meta) db.meta = {};
    // 老数据文件没有下面这些集合，启动时补齐并写回，保证磁盘结构与代码一致
    let migrated = false;
    for (const key of ['planets', 'members', 'reports', 'shares', 'messages', 'uploads', 'observations']) {
      if (!Array.isArray(db[key])) {
        db[key] = [];
        migrated = true;
      }
    }
    if (migrated) persist();
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('[store] 读取数据文件失败，将重新初始化：', err.message);
      try {
        fs.copyFileSync(DB_FILE, `${DB_FILE}.broken-${Date.now()}`);
      } catch {
        /* 备份失败也不阻塞启动 */
      }
    }
    db = emptyDb();
    persist();
  }
  return db;
}

function save() {
  if (!db) return;
  persist();
}

module.exports = { load, save, DB_FILE, DATA_DIR };
