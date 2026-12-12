'use strict';

/**
 * 演示数据：两个账号、一个「四人间」星球、几份报告、共享、洞察和聊天。
 * 用法：node tools/seed-demo.js [baseUrl]
 * 幂等：重复运行不会重复建星球，也不会重复建报告。
 */

const BASE = process.argv[2] || 'http://127.0.0.1:3210';

class Client {
  constructor() {
    this.cookie = '';
  }

  async req(method, path, body) {
    const headers = {};
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const jar = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of jar) {
      const pair = raw.split(';')[0];
      const value = pair.slice(pair.indexOf('=') + 1);
      this.cookie = value ? pair : '';
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* 忽略 */
    }
    return { status: res.status, json };
  }

  get(p) {
    return this.req('GET', p);
  }

  post(p, b) {
    return this.req('POST', p, b === undefined ? {} : b);
  }
}

async function ensureUser(client, username, nickname, password) {
  let res = await client.post('/api/register', { username, nickname, password });
  if (res.status === 409) res = await client.post('/api/login', { username, password });
  if (!res.json || res.json.ok !== true) throw new Error(`账号 ${username} 准备失败：${res.status}`);
  return res.json.user;
}

async function main() {
  const lan = new Client();
  const sen = new Client();

  console.log('准备演示账号…');
  const userA = await ensureUser(lan, 'demo_lan', '阿岚', 'demo123456');
  const userB = await ensureUser(sen, 'demo_sen', '阿森', 'demo123456');

  // 星球
  let space = (await lan.get('/api/space')).json.space;
  let planet = space.planets.find((p) => p.name === '四人间');
  if (!planet) {
    planet = (await lan.post('/api/planets', { name: '四人间', description: '一起听歌、一起熬夜' })).json.planet;
    console.log('已创建星球：四人间');
  } else {
    console.log('星球已存在：四人间');
  }

  const joined = await sen.post('/api/planets/join', { code: planet.inviteCode });
  if (!joined.json || joined.json.ok !== true) throw new Error('阿森加入星球失败');

  // 报告
  async function ensureReport(client, payload) {
    const mine = (await client.get('/api/reports')).json.reports;
    const exists = mine.find((r) => r.platform === payload.platform && r.year === payload.year);
    if (exists) return exists;
    const res = await client.post('/api/reports', payload);
    if (!res.json || res.json.ok !== true) throw new Error(`报告创建失败：${JSON.stringify(res.json)}`);
    return res.json.report;
  }

  const reportA1 = await ensureReport(lan, {
    platform: 'netease',
    year: 2025,
    sourceType: 'text',
    rawText: '年度歌手：周杰伦 年度歌曲：《晴天》 年度关键词：深夜、粤语',
    fields: {
      topArtist: '周杰伦',
      topSong: '晴天',
      topGenre: '华语流行',
      topTags: ['深夜', '粤语', 'live'],
      lateNightPercent: 42,
      listenMinutes: 15840,
    },
  });

  const reportA2 = await ensureReport(lan, {
    platform: 'duolingo',
    year: 2025,
    sourceType: 'manual',
    fields: {
      streakDays: 87,
      topLanguage: '粤语',
      minutesLearned: 620,
      topTags: ['粤语', '坚持'],
    },
  });

  const reportB1 = await ensureReport(sen, {
    platform: 'netease',
    year: 2025,
    sourceType: 'manual',
    fields: {
      topArtist: '陈奕迅',
      topSong: '晴天',
      topTags: ['深夜', 'live'],
      lateNightPercent: 31,
      listenMinutes: 9600,
    },
  });

  const reportB2 = await ensureReport(sen, {
    platform: 'meituan',
    year: 2025,
    sourceType: 'manual',
    fields: {
      orderCount: 214,
      topFood: '麻辣烫',
      lateOrderPercent: 38,
      topTags: ['夜宵', '深夜'],
    },
  });

  for (const [client, report] of [
    [lan, reportA1],
    [lan, reportA2],
    [sen, reportB1],
    [sen, reportB2],
  ]) {
    await client.post(`/api/reports/${report.id}/share`, { planetId: planet.id });
  }

  // 聊天
  const messages = (await lan.get(`/api/planets/${planet.id}/messages`)).json.messages;
  if (!messages.length) {
    const insights = (await lan.get(`/api/planets/${planet.id}/insights`)).json.insights;
    const first = insights[0];
    if (first) {
      await lan.post(`/api/planets/${planet.id}/messages`, { text: '', insightId: first.id });
    }
    await sent(lan, planet.id, '我先说：这首歌我是在一个下雨的晚上单曲循环的。');
    await sent(sen, planet.id, '我是在通勤路上，后来整条地铁都在放。');
  }

  const finalInsights = (await lan.get(`/api/planets/${planet.id}/insights`)).json.insights;
  console.log(`\n完成：星球「${planet.name}」已有 ${finalInsights.length} 条洞察`);
  console.log(`邀请码：${planet.inviteCode}`);
  console.log(`\n演示账号：`);
  console.log(`  阿岚  demo_lan / demo123456`);
  console.log(`  阿森  demo_sen / demo123456`);
  console.log(`\n打开：${BASE}/planet?id=${planet.id}`);
  console.log(`阿岚的账号 ID：${userA.id}，阿森：${userB.id}`);
}

async function sent(client, planetId, text) {
  await client.post(`/api/planets/${planetId}/messages`, { text });
}

main().catch((err) => {
  console.error('生成演示数据失败：', err.message);
  process.exit(1);
});
