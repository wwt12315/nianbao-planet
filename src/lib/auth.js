'use strict';

const crypto = require('crypto');

const KEY_LEN = 64;
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** 生成 "scrypt$盐$哈希"，不存明文密码 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, KEY_LEN, SCRYPT_OPTS).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

/** 恒定时间比较，防时序攻击 */
function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const expected = Buffer.from(parts[2], 'hex');
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(String(password), parts[1], expected.length, SCRYPT_OPTS);
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/** 用于「账号不存在」时也走一遍哈希，避免通过响应时间探测账号是否注册过 */
const DUMMY_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function newId(prefix = 'u') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

module.exports = { hashPassword, verifyPassword, newToken, newId, DUMMY_HASH };
