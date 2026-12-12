'use strict';

/**
 * 端到端接口测试：注册 → 建星球 → 邀请加入 → 导入报告 → 分享 → 星球洞察 → 聊天
 * 用法：node tools/test-flow.js [baseUrl]
 * 注意：会往目标服务写入测试数据，请对测试实例（临时数据目录）运行。
 */

const BASE = process.argv[2] || 'http://127.0.0.1:3299';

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

class Client {
  constructor(name) {
    this.name = name;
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
      const index = pair.indexOf('=');
      const value = pair.slice(index + 1);
      this.cookie = value ? pair : '';
    }

    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* html 或空响应 */
    }
    return { status: res.status, json, text, headers: res.headers };
  }

  get(path) {
    return this.req('GET', path);
  }

  post(path, body) {
    return this.req('POST', path, body === undefined ? {} : body);
  }

  del(path) {
    return this.req('DELETE', path);
  }
}

async function main() {
  const stamp = Date.now().toString(36);
  const a = new Client('A');
  const b = new Client('B');
  const guest = new Client('guest');

  console.log('\n[1] 注册与登录');
  let res = await a.post('/api/register', {
    username: `alan_${stamp}`,
    nickname: '阿岚',
    password: 'test123456',
  });
  // 空库时首个账号应为管理员；非空库时只校验注册成功、角色是普通用户
  const firstUser = res.json?.firstUser === true;
  check(
    firstUser ? 'A 注册成功，首个账号自动成为管理员' : 'A 注册成功（库非空，本轮不校验管理员）',
    res.status === 201 && (firstUser ? res.json?.user?.role === 'admin' : res.json?.user?.role === 'user'),
    JSON.stringify(res.json)
  );

  res = await b.post('/api/register', {
    username: `asen_${stamp}`,
    nickname: '阿森',
    password: 'test123456',
  });
  check('B 注册成功且是普通用户', res.status === 201 && res.json?.user?.role === 'user', JSON.stringify(res.json));

  res = await guest.get('/api/space');
  check('未登录访问太空返回 401', res.status === 401);

  console.log('\n[2] 创建星球与邀请码');
  res = await a.post('/api/planets', { name: '四人间', description: '一起听歌、一起熬夜' });
  const planet = res.json?.planet;
  check('A 创建星球成功', res.status === 201 && planet?.name === '四人间', JSON.stringify(res.json));
  check('创建者看得到邀请码', typeof planet?.inviteCode === 'string' && planet.inviteCode.length === 6);

  res = await b.get(`/api/planets/${planet.id}`);
  check('非居民访问星球详情被拒', res.status === 403, String(res.status));

  res = await b.post('/api/planets/join', { code: planet.inviteCode });
  check('B 用邀请码加入', res.status === 200 && res.json?.planet?.memberCount === 2, JSON.stringify(res.json));

  res = await b.post('/api/planets/join', { code: 'AAAAAA' });
  check('错误邀请码返回 404', res.status === 404);

  res = await a.get(`/api/planets/${planet.id}`);
  check('星球详情包含 2 位居民', res.json?.planet?.members?.length === 2, JSON.stringify(res.json?.planet?.members));

  console.log('\n[3] 导入报告');
  res = await a.post('/api/import/parse', {
    text: '网易云音乐 2025 年度听歌报告\n年度歌手：周杰伦\n年度歌曲：《晴天》\n年度关键词：深夜、粤语\n深夜听歌占比 42%',
    platform: 'netease',
    year: 2025,
  });
  const parsed = res.json?.result;
  check('文案识别出年度歌手', parsed?.fields?.topArtist === '周杰伦', JSON.stringify(parsed?.fields));
  check('文案识别出年度歌曲', parsed?.fields?.topSong === '晴天', JSON.stringify(parsed?.fields));
  check('文案识别出关键词数组', Array.isArray(parsed?.fields?.topTags) && parsed.fields.topTags.includes('粤语'), JSON.stringify(parsed?.fields?.topTags));

  res = await a.post('/api/reports', {
    platform: 'netease',
    year: 2025,
    sourceType: 'text',
    rawText: '测试原文',
    fields: {
      topArtist: '周杰伦',
      topSong: '晴天',
      topTags: ['深夜', '粤语'],
      lateNightPercent: 42,
      listenMinutes: 12000,
    },
  });
  const reportA = res.json?.report;
  check('A 的报告入库', res.status === 201 && reportA?.platform === 'netease', JSON.stringify(res.json));

  res = await a.get(`/api/reports/${reportA.id}`);
  const personal = res.json?.insights || [];
  check('个人洞察已生成', personal.length >= 3, `${personal.length} 条`);
  check(
    '洞察带证据',
    personal.every((i) => !i.evidence || i.evidence.length >= 0) && personal[0]?.evidence?.length > 0,
    JSON.stringify(personal[0])
  );

  res = await b.post('/api/reports', {
    platform: 'netease',
    year: 2025,
    sourceType: 'manual',
    fields: {
      topArtist: '陈奕迅',
      topSong: '晴天',
      topTags: ['深夜'],
      lateNightPercent: 31,
    },
  });
  const reportB = res.json?.report;
  check('B 的报告入库', res.status === 201);

  res = await a.post('/api/reports', { platform: 'netease', year: 2025, fields: {} });
  check('空报告被拒绝', res.status === 400, String(res.status));

  res = await a.post('/api/reports', { platform: 'netease', year: 1999, fields: { topSong: 'x' } });
  check('异常年份被拒绝', res.status === 400, String(res.status));

  console.log('\n[4] 分享与权限');
  res = await a.post(`/api/reports/${reportA.id}/share`, { planetId: planet.id });
  check('A 分享报告到星球', res.status === 200 && res.json?.ok === true);

  res = await b.post(`/api/reports/${reportA.id}/share`, { planetId: planet.id });
  check('B 不能分享 A 的报告', res.status === 403, String(res.status));

  res = await b.get(`/api/planets/${planet.id}/reports`);
  check('B 能看到 A 共享的报告', (res.json?.reports || []).length === 1, JSON.stringify(res.json?.reports));

  res = await b.get(`/api/planets/${planet.id}/insights`);
  check('只有一份共享报告时不产生共同洞察', (res.json?.insights || []).length === 0, JSON.stringify(res.json?.insights));

  await b.post(`/api/reports/${reportB.id}/share`, { planetId: planet.id });

  console.log('\n[5] 星球洞察');
  res = await a.get(`/api/planets/${planet.id}/insights`);
  const insights = res.json?.insights || [];
  const titles = insights.map((i) => i.title).join(' | ');
  check('生成共同歌曲洞察', insights.some((i) => i.id.includes('song')), titles);
  check('生成共同关键词洞察', insights.some((i) => i.id.includes('tag')), titles);
  check('生成深夜党洞察', insights.some((i) => i.kind === 'planet' && i.id === 'planet:night'), titles);
  check('洞察都带证据', insights.every((i) => (i.evidence || []).length >= 2), JSON.stringify(insights[0]));
  check('洞察标题包含双方昵称', /阿岚|阿森/.test(insights[0]?.title || ''), insights[0]?.title);

  console.log('\n[6] 字段隐藏后不可见');
  const songInsight = insights.find((i) => i.id.includes('song'));
  res = await a.post(`/api/reports/${reportA.id}/share`, { planetId: planet.id, hiddenFields: ['topSong'] });
  check('更新隐藏字段成功', res.status === 200, JSON.stringify(res.json));

  res = await b.get(`/api/planets/${planet.id}/reports`);
  const sharedA = (res.json?.reports || []).find((r) => r.reportId === reportA.id);
  check('隐藏的字段不出现在共享报告里', sharedA && sharedA.fields.topSong === undefined, JSON.stringify(sharedA?.fields));

  res = await a.get(`/api/planets/${planet.id}/insights`);
  check(
    '隐藏字段后共同歌曲洞察消失',
    !(res.json?.insights || []).some((i) => i.id.includes('song')),
    JSON.stringify((res.json?.insights || []).map((i) => i.id))
  );

  await a.post(`/api/reports/${reportA.id}/share`, { planetId: planet.id, hiddenFields: [] });
  res = await a.get(`/api/planets/${planet.id}/insights`);
  const restored = (res.json?.insights || []).find((i) => i.id.includes('song'));
  check('恢复字段后洞察回来', Boolean(restored));

  console.log('\n[7] 聊天');
  res = await a.post(`/api/planets/${planet.id}/messages`, { text: '这歌我也循环了好久' });
  check('A 发言成功', res.status === 201 && res.json?.message?.text === '这歌我也循环了好久');

  res = await a.post(`/api/planets/${planet.id}/messages`, {
    text: '',
    insightId: restored?.id,
  });
  check('带洞察卡发言成功', res.status === 201 && res.json?.message?.card?.title, JSON.stringify(res.json?.message));

  res = await a.post(`/api/planets/${planet.id}/messages`, { text: '' });
  check('空消息被拒绝', res.status === 400, String(res.status));

  res = await b.get(`/api/planets/${planet.id}/messages`);
  check('B 能看到星球消息', (res.json?.messages || []).length === 2, JSON.stringify(res.json?.messages?.length));

  res = await guest.get(`/api/planets/${planet.id}/messages`);
  check('非居民看不到消息', res.status === 401 || res.status === 403, String(res.status));

  console.log('\n[8] 页面可访问');
  for (const path of ['/space', '/reports', '/import', '/planet', '/account']) {
    res = await a.get(path);
    check(`页面 ${path} 正常返回`, res.status === 200, String(res.status));
  }

  console.log('\n[9] 太空汇总');
  res = await a.get('/api/space');
  const space = res.json?.space;
  check('太空显示 1 个星球', space?.planets?.length === 1, JSON.stringify(space?.planets));
  check('太空统计报告数量', space?.reports?.count === 1, JSON.stringify(space?.reports));

  console.log(`\n结果：${passed} 项通过，${failed} 项失败`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('\n测试脚本崩溃：', err);
  process.exit(1);
});
