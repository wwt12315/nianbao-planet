'use strict';

/**
 * 年报星球 · 领域规则层
 *
 * 这里放三样东西，全部是纯函数，方便单独测试：
 *   1. 平台与字段定义（前端表单、后端校验共用）
 *   2. 文本解析（用户粘贴年报文案时，尽力提取结构化字段）
 *   3. 洞察生成（个人洞察 / 星球洞察，每条结论都带证据）
 */

/* ------------------------------------------------------------------ */
/* 平台与字段                                                          */
/* ------------------------------------------------------------------ */

const PLATFORMS = [
  { key: 'netease', label: '网易云音乐', short: '网易云' },
  { key: 'qqmusic', label: 'QQ音乐', short: 'QQ音乐' },
  { key: 'applemusic', label: 'Apple Music', short: 'Apple' },
  { key: 'spotify', label: 'Spotify', short: 'Spotify' },
  { key: 'kugou', label: '酷狗音乐', short: '酷狗' },
  { key: 'qishui', label: '汽水音乐', short: '汽水' },
  { key: 'douyin', label: '抖音', short: '抖音' },
  { key: 'bilibili', label: '哔哩哔哩', short: 'B 站' },
  { key: 'xiaohongshu', label: '小红书', short: '小红书' },
  { key: 'duolingo', label: '多邻国', short: '多邻国' },
  { key: 'weread', label: '微信读书', short: '微信读书' },
  { key: 'doubao', label: '豆包', short: '豆包' },
  { key: 'meituan', label: '美团', short: '美团' },
  { key: 'other', label: '其他平台', short: '其他' },
];

const MUSIC_PLATFORMS = ['netease', 'qqmusic', 'applemusic', 'spotify', 'kugou', 'qishui'];
const TAGGED_PLATFORMS = [
  'netease',
  'qqmusic',
  'applemusic',
  'spotify',
  'kugou',
  'qishui',
  'douyin',
  'bilibili',
  'xiaohongshu',
  'duolingo',
  'weread',
  'doubao',
  'meituan',
  'other',
];

const FIELDS = [
  { key: 'topArtist', label: '年度歌手', type: 'text', platforms: MUSIC_PLATFORMS, group: 'main' },
  { key: 'topSong', label: '年度歌曲', type: 'text', platforms: MUSIC_PLATFORMS, group: 'main' },
  { key: 'topGenre', label: '最常听曲风', type: 'text', platforms: MUSIC_PLATFORMS, group: 'extra' },
  { key: 'listenMinutes', label: '听歌时长（分钟）', type: 'number', platforms: MUSIC_PLATFORMS, group: 'extra' },
  { key: 'lateNightPercent', label: '深夜听歌占比（%）', type: 'number', platforms: MUSIC_PLATFORMS, group: 'extra' },
  { key: 'topTags', label: '年度关键词（用顿号或逗号分隔）', type: 'list', platforms: TAGGED_PLATFORMS, group: 'tag' },
  { key: 'orderCount', label: '外卖订单数', type: 'number', platforms: ['meituan'], group: 'extra' },
  { key: 'topFood', label: '年度最常点', type: 'text', platforms: ['meituan'], group: 'main' },
  { key: 'lateOrderPercent', label: '夜宵订单占比（%）', type: 'number', platforms: ['meituan'], group: 'extra' },
  { key: 'watchMinutes', label: '观看时长（分钟）', type: 'number', platforms: ['bilibili', 'douyin'], group: 'extra' },
  { key: 'topCategory', label: '最常看的分区', type: 'text', platforms: ['bilibili', 'douyin'], group: 'main' },
  { key: 'streakDays', label: '最长连续学习（天）', type: 'number', platforms: ['duolingo'], group: 'extra' },
  { key: 'topLanguage', label: '在学的语言', type: 'text', platforms: ['duolingo'], group: 'main' },
  { key: 'minutesLearned', label: '学习时长（分钟）', type: 'number', platforms: ['duolingo'], group: 'extra' },
  { key: 'readingMinutes', label: '阅读时长（分钟）', type: 'number', platforms: ['weread'], group: 'extra' },
  { key: 'booksCount', label: '读完几本书', type: 'number', platforms: ['weread'], group: 'extra' },
  { key: 'topBook', label: '最想推荐的一本', type: 'text', platforms: ['weread'], group: 'main' },
  { key: 'chatCount', label: '和豆包聊了多少次', type: 'number', platforms: ['doubao'], group: 'extra' },
  { key: 'topTopic', label: '最常聊的话题', type: 'text', platforms: ['doubao'], group: 'main' },
  { key: 'notesCount', label: '发了多少篇笔记', type: 'number', platforms: ['xiaohongshu'], group: 'extra' },
  { key: 'topNote', label: '最火的一篇', type: 'text', platforms: ['xiaohongshu'], group: 'main' },
];

const FIELD_MAP = new Map(FIELDS.map((f) => [f.key, f]));

function platformInfo(key) {
  return PLATFORMS.find((p) => p.key === key) || PLATFORMS[PLATFORMS.length - 1];
}

function fieldsFor(platform) {
  return FIELDS.filter((f) => f.platforms.includes(platform));
}

function fieldKeysFor(platform) {
  return new Set(fieldsFor(platform).map((f) => f.key));
}

/* ------------------------------------------------------------------ */
/* 文本解析                                                            */
/* ------------------------------------------------------------------ */

function detectPlatform(text) {
  if (/网易云|云音乐|听歌|年度歌手|年度歌曲|单曲循环/.test(text)) return 'netease';
  if (/美团|外卖|夜宵|订单|骑手/.test(text)) return 'meituan';
  if (/哔哩哔哩|B站|B 站|bilibili|观看|up主/i.test(text)) return 'bilibili';
  if (/多邻国|duolingo|连续学习|学习语言|打卡/i.test(text)) return 'duolingo';
  return null;
}

function toNumber(raw) {
  if (raw == null) return null;
  const cleaned = String(raw).replace(/[,，\s]/g, '');
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function splitTags(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[、,，;；\/|\s]+/)
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 12)
    .slice(0, 8);
}

function firstMatch(text, patterns, group = 1) {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m && m[group]) return m[group].trim();
  }
  return null;
}

/**
 * 从用户粘贴的年报文案里尽力提取字段。
 * 不保证全对——所以 UI 一定是「提取结果 + 你逐项确认」，而不是直接入库。
 */
function parseReportText(text, hintPlatform, hintYear) {
  const src = String(text || '');
  const platform = hintPlatform || detectPlatform(src) || 'other';

  const yearMatch = src.match(/(20\d{2})\s*年?/) || src.match(/\b(20\d{2})\b/);
  const year = Number(hintYear) || (yearMatch ? Number(yearMatch[1]) : null);

  const fields = {};
  const matched = [];

  const take = (key, value) => {
    if (value == null || value === '') return;
    if (Array.isArray(value) && value.length === 0) return;
    fields[key] = value;
    matched.push(key);
  };

  // OCR 会把冒号读成 · 或 •，分隔符要比人工输入宽容一些
  const SEP = '[：:·•・\\s]+';

  take('topTags', splitTags(firstMatch(src, [/(?:年度)?关键词[：:·•・]?\s*([^\n]{1,60})/, /标签[：:·•・]?\s*([^\n]{1,60})/])));

  if (platform === 'netease') {
    take('topArtist', firstMatch(src, [new RegExp(`年度歌手${SEP}([^\\n，,。（(]{1,24})`), /歌手[：:·•・]\s*([^\n，,。]{1,24})/]));
    const song = firstMatch(src, [
      new RegExp(`年度歌曲[：:·•・\\s]*《([^》]{1,40})》`),
      new RegExp(`年度歌曲${SEP}([^\\n，,。]{1,40})`),
      /单曲循环[：:·•・\s]*《([^》]{1,40})》/,
    ]);
    take('topSong', song);
    take('topGenre', firstMatch(src, [new RegExp(`曲风[：:·•・\\s]*([^\\n，,。]{1,16})`), /最常听[的]?([^\n，,。]{1,16})/]));

    const listen = src.match(/(?:听歌|听了|累计听)[^\d]{0,8}(\d[\d,]*)\s*(小时|分钟)/);
    if (listen) take('listenMinutes', toNumber(listen[1]) * (listen[2] === '小时' ? 60 : 1));

    const late = src.match(/(?:深夜|凌晨|0\s*点后|零点后)[^\d%]{0,12}(\d{1,3})\s*%/);
    if (late) take('lateNightPercent', toNumber(late[1]));
  }

  if (platform === 'meituan') {
    take('topFood', firstMatch(src, [/(?:最常点|最爱吃|年度菜品|年度最常点)[：:\s]+([^\n，,。]{1,20})/]));
    const orders = src.match(/(\d[\d,]*)\s*单/);
    if (orders) take('orderCount', toNumber(orders[1]));
    const night = src.match(/(?:夜宵|深夜)[^\d%]{0,12}(\d{1,3})\s*%/);
    if (night) take('lateOrderPercent', toNumber(night[1]));
  }

  if (platform === 'bilibili') {
    take('topCategory', firstMatch(src, [/(?:最常看|最喜欢看|偏爱)[：:\s]+([^\n，,。]{1,20})/]));
    const watch = src.match(/(?:观看|看了)[^\d]{0,8}(\d[\d,]*)\s*(小时|分钟)/);
    if (watch) take('watchMinutes', toNumber(watch[1]) * (watch[2] === '小时' ? 60 : 1));
  }

  if (platform === 'duolingo') {
    const streak = src.match(/(?:连续|坚持)[^\d]{0,6}(\d+)\s*天/);
    if (streak) take('streakDays', toNumber(streak[1]));
    take('topLanguage', firstMatch(src, [/(?:学习|在学|主攻)[：:\s]+([^\n，,。]{1,12})/]));
    const learned = src.match(/(?:学习|学了)[^\d]{0,8}(\d[\d,]*)\s*(分钟|小时)/);
    if (learned) take('minutesLearned', toNumber(learned[1]) * (learned[2] === '小时' ? 60 : 1));
  }

  const expected = fieldsFor(platform);
  const missing = expected.filter((f) => fields[f.key] == null).map((f) => f.key);

  return { platform, year, fields, matched, missing };
}

/* ------------------------------------------------------------------ */
/* 文案工具                                                            */
/* ------------------------------------------------------------------ */

function hashOf(input) {
  let h = 0;
  const s = String(input);
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

function pick(list, seed) {
  if (!list.length) return '';
  return list[hashOf(seed) % list.length];
}

function formatHours(minutes) {
  const hours = Math.round((Number(minutes) / 60) * 10) / 10;
  return hours >= 10 ? String(Math.round(hours)) : String(hours);
}

function formatNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return n.toLocaleString('zh-CN');
}

/* ------------------------------------------------------------------ */
/* 个人洞察                                                            */
/* ------------------------------------------------------------------ */

function evidenceOf(report, fieldKey) {
  const field = FIELD_MAP.get(fieldKey);
  const platform = platformInfo(report.platform);
  const value = report.fields[fieldKey];
  const shown = Array.isArray(value) ? value.join('、') : String(value);
  return {
    source: `${platform.short}${report.year ? ' · ' + report.year : ''}`,
    label: field ? field.label.replace(/（.*?）/, '') : fieldKey,
    value: shown,
  };
}

function personalInsights(report) {
  const f = report.fields || {};
  const platform = platformInfo(report.platform);
  const out = [];
  const push = (id, title, body, question, keys) => {
    out.push({
      id: `personal:${report.id}:${id}`,
      kind: 'personal',
      title,
      body,
      question,
      evidence: keys.filter((k) => f[k] != null).map((k) => evidenceOf(report, k)),
    });
  };

  if (f.topSong) {
    push(
      'song',
      `年度歌曲：《${f.topSong}》`,
      `这一年，这首歌陪你的时间最长。`,
      pick(
        [
          `《${f.topSong}》你是先迷上旋律，还是先记住某句歌词的？`,
          `《${f.topSong}》现在再听，会想起哪个人或哪段路？`,
        ],
        report.id + 'song'
      ),
      ['topSong']
    );
  }

  if (f.topArtist) {
    push(
      'artist',
      `年度歌手：${f.topArtist}`,
      `${f.topArtist} 拿下了你这一年播放最多的一席。`,
      pick(
        [
          `${f.topArtist} 的哪首歌是你入坑的第一首？`,
          `${f.topArtist} 如果有现场，你会去吗？`,
        ],
        report.id + 'artist'
      ),
      ['topArtist']
    );
  }

  if (f.listenMinutes) {
    const days = Math.round(Number(f.listenMinutes) / 60 / 24);
    push(
      'time',
      `${platform.short}上听了 ${formatHours(f.listenMinutes)} 小时`,
      days >= 1 ? `差不多是 ${days} 天，一直挂在耳朵上。` : `平均下来，每一天都有音乐在场。`,
      `这一年里，你循环最久的是哪一段路？`,
      ['listenMinutes']
    );
  }

  if (f.lateNightPercent >= 30) {
    push(
      'night',
      `深夜听歌占 ${f.lateNightPercent}%`,
      `你有 ${f.lateNightPercent}% 的歌是在 0 点以后听的。`,
      pick(['最近一次为了什么熬夜？', '深夜那几首，通常是在什么样的晚上？'], report.id + 'night'),
      ['lateNightPercent']
    );
  }

  if (Array.isArray(f.topTags) && f.topTags.length) {
    push(
      'tags',
      `年度关键词：${f.topTags.join(' / ')}`,
      `这几个词凑在一起，就是你这一年的样子。`,
      `「${f.topTags[0]}」是怎么成为你这一年的关键词的？`,
      ['topTags']
    );
  }

  if (f.topGenre) {
    push(
      'genre',
      `常听曲风：${f.topGenre}`,
      `耳朵比脑子更早知道自己喜欢什么。`,
      `有没有一首歌，是你今年才突然听懂的？`,
      ['topGenre']
    );
  }

  if (f.orderCount) {
    push(
      'orders',
      `今年点了 ${formatNumber(f.orderCount)} 单外卖`,
      f.topFood ? `最常点的是 ${f.topFood}。` : `一日三餐里，有不少交给了骑手。`,
      `最常点的那家，现在还开着吗？`,
      ['orderCount', 'topFood'].filter((k) => f[k] != null)
    );
  }

  if (f.lateOrderPercent >= 20) {
    push(
      'latenight',
      `夜宵订单占 ${f.lateOrderPercent}%`,
      `夜里的胃，比白天诚实。`,
      `你的夜宵，通常发生在什么样的晚上？`,
      ['lateOrderPercent']
    );
  }

  if (f.watchMinutes) {
    push(
      'watch',
      `在 ${platform.short} 看了 ${formatHours(f.watchMinutes)} 小时`,
      f.topCategory ? `最常停在「${f.topCategory}」。` : `屏幕那头，总有一块属于你的角落。`,
      `今年最舍不得关掉的一个视频是什么？`,
      ['watchMinutes', 'topCategory'].filter((k) => f[k] != null)
    );
  }

  if (f.booksCount || f.readingMinutes || f.topBook) {
    push(
      'read',
      f.booksCount ? `读完了 ${formatNumber(f.booksCount)} 本书` : `阅读了 ${formatHours(f.readingMinutes)} 小时`,
      f.topBook ? `最想推荐的是《${f.topBook}》。` : `书页之间，也是一年。`,
      `哪本书，是你今年最想递给朋友的？`,
      ['booksCount', 'readingMinutes', 'topBook'].filter((k) => f[k] != null)
    );
  }

  if (f.streakDays) {
    push(
      'streak',
      `连续学习 ${f.streakDays} 天`,
      f.topLanguage ? `主攻 ${f.topLanguage}，一天没落。` : `一天没落。`,
      `那 ${f.streakDays} 天里，最难坚持的是哪一天？`,
      ['streakDays', 'topLanguage'].filter((k) => f[k] != null)
    );
  }

  if (f.chatCount || f.topTopic) {
    push(
      'doubao',
      f.chatCount ? `和豆包聊了 ${formatNumber(f.chatCount)} 次` : '和豆包聊了很多次',
      f.topTopic ? `最常聊的是「${f.topTopic}」。` : '大部分问题，都先问它。',
      `哪一次对话，让你觉得它真的听懂了？`,
      ['chatCount', 'topTopic'].filter((k) => f[k] != null)
    );
  }

  if (f.notesCount || f.topNote) {
    push(
      'notes',
      f.notesCount ? `发了 ${formatNumber(f.notesCount)} 篇笔记` : '发了一些笔记',
      f.topNote ? `最火的一篇是《${f.topNote}》。` : '记录本身，就是一年的切片。',
      `写那篇最火的笔记时，你在想什么？`,
      ['notesCount', 'topNote'].filter((k) => f[k] != null)
    );
  }

  return out.slice(0, 8);
}

/** 跨报告洞察：同一用户的几份报告之间，找主题共现 */
function crossReportInsights(userId, reports) {
  if (reports.length < 2) return [];
  const tagUsers = new Map();
  for (const report of reports) {
    for (const tag of report.fields.topTags || []) {
      if (!tagUsers.has(tag)) tagUsers.set(tag, []);
      tagUsers.get(tag).push(report);
    }
  }

  const out = [];
  for (const [tag, list] of tagUsers) {
    if (list.length < 2) continue;
    const sources = list.map((r) => `${platformInfo(r.platform).short}${r.year ? ' ' + r.year : ''}`);
    out.push({
      id: `cross:${userId}:tag:${tag}`,
      kind: 'cross',
      title: `「${tag}」出现在你 ${list.length} 份报告里`,
      body: `${sources.join('、')} 都提到了这个词。平时大概很难发现。`,
      question: `${tag} 这件事，是从什么时候开始陪你一整年的？`,
      evidence: list.map((r) => evidenceOf(r, 'topTags')),
    });
  }
  return out.slice(0, 4);
}

/* ------------------------------------------------------------------ */
/* 星球洞察                                                            */
/* ------------------------------------------------------------------ */

function norm(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function namesOf(list) {
  const names = [...new Set(list.map((item) => item.user.nickname))];
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]}和${names[1]}`;
  return `${names.slice(0, 2).join('、')}等 ${names.length} 人`;
}

/**
 * @param {Array<{user: object, report: object}>} entries 本星球获准共享的报告
 */
function planetInsights(entries) {
  const usable = entries.filter((e) => e.report && e.report.fields);
  if (usable.length < 2) return [];

  const out = [];
  const seen = new Set();
  const add = (key, insight) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(insight);
  };

  const groupBy = (getter) => {
    const map = new Map();
    for (const entry of usable) {
      const value = getter(entry.report.fields);
      if (!value) continue;
      const k = norm(value);
      if (!k) continue;
      if (!map.has(k)) map.set(k, { value, entries: [], users: new Set() });
      const bucket = map.get(k);
      if (bucket.users.has(entry.user.id)) continue;
      bucket.users.add(entry.user.id);
      bucket.entries.push(entry);
    }
    return map;
  };

  // 1. 共同的年度歌曲
  for (const [, bucket] of groupBy((f) => f.topSong)) {
    if (bucket.entries.length < 2) continue;
    const names = namesOf(bucket.entries);
    add(`song:${norm(bucket.value)}`, {
      id: `planet:song:${norm(bucket.value)}`,
      kind: 'planet',
      title: `${names}的年度歌曲都是《${bucket.value}》`,
      body: `${bucket.entries.length} 份年度报告，写的是同一首歌。`,
      question: `你们是在什么场合第一次听到《${bucket.value}》的？`,
      evidence: bucket.entries.map((e) => ({
        ...evidenceOf(e.report, 'topSong'),
        source: `${evidenceOf(e.report, 'topSong').source} · ${e.user.nickname}`,
      })),
    });
  }

  // 2. 共同的年度歌手
  for (const [, bucket] of groupBy((f) => f.topArtist)) {
    if (bucket.entries.length < 2) continue;
    const names = namesOf(bucket.entries);
    add(`artist:${norm(bucket.value)}`, {
      id: `planet:artist:${norm(bucket.value)}`,
      kind: 'planet',
      title: `${names}的年度歌手都是 ${bucket.value}`,
      body: `同一年的时间，交给了同一个人。`,
      question: `${bucket.value} 如果开现场，你们会一起去吗？`,
      evidence: bucket.entries.map((e) => ({
        ...evidenceOf(e.report, 'topArtist'),
        source: `${evidenceOf(e.report, 'topArtist').source} · ${e.user.nickname}`,
      })),
    });
  }

  // 3. 共同关键词（最多两张，避免整页都是同一种卡）
  const tagMap = new Map();
  for (const entry of usable) {
    for (const tag of entry.report.fields.topTags || []) {
      const k = norm(tag);
      if (!k) continue;
      if (!tagMap.has(k)) tagMap.set(k, { tag, entries: [], users: new Set() });
      const bucket = tagMap.get(k);
      if (bucket.users.has(entry.user.id)) continue;
      bucket.users.add(entry.user.id);
      bucket.entries.push(entry);
    }
  }
  let tagCount = 0;
  for (const [, bucket] of tagMap) {
    if (bucket.entries.length < 2 || tagCount >= 2) continue;
    tagCount += 1;
    const names = namesOf(bucket.entries);
    add(`tag:${norm(bucket.tag)}`, {
      id: `planet:tag:${norm(bucket.tag)}`,
      kind: 'planet',
      title: `${names}的报告里，都有「${bucket.tag}」`,
      body: `这个词，在你们的年度总结里都出现了。`,
      question: `「${bucket.tag}」这件事，你们是一起开始的吗？`,
      evidence: bucket.entries.map((e) => ({
        ...evidenceOf(e.report, 'topTags'),
        source: `${evidenceOf(e.report, 'topTags').source} · ${e.user.nickname}`,
      })),
    });
  }

  // 4. 都是深夜党
  const night = usable.filter((e) => Number(e.report.fields.lateNightPercent) >= 30);
  const nightUsers = new Set(night.map((e) => e.user.id));
  if (nightUsers.size >= 2) {
    const names = namesOf(night);
    add('night', {
      id: 'planet:night',
      kind: 'planet',
      title: `${names}都是深夜党`,
      body: `深夜听歌占比都超过 30%。`,
      question: `你们最近一次熬夜，是在忙什么？`,
      evidence: night.map((e) => ({
        ...evidenceOf(e.report, 'lateNightPercent'),
        source: `${evidenceOf(e.report, 'lateNightPercent').source} · ${e.user.nickname}`,
      })),
    });
  }

  // 5. 同一个平台、同一年
  const byPlatformYear = new Map();
  for (const entry of usable) {
    const key = `${entry.report.platform}:${entry.report.year}`;
    if (!byPlatformYear.has(key)) byPlatformYear.set(key, []);
    const list = byPlatformYear.get(key);
    if (!list.some((e) => e.user.id === entry.user.id)) list.push(entry);
  }
  for (const [, list] of byPlatformYear) {
    if (list.length < 2) continue;
    const names = namesOf(list);
    const platform = platformInfo(list[0].report.platform);
    add(`same:${list[0].report.platform}:${list[0].report.year}`, {
      id: `planet:same:${list[0].report.platform}:${list[0].report.year}`,
      kind: 'planet',
      title: `${names}都在 ${platform.short}${list[0].report.year ? ' ' + list[0].report.year : ''} 报告里`,
      body: `同一份年度总结，刚好都有你们。`,
      question: `要不要互相看看对方的年度榜单？`,
      evidence: list.map((e) => ({
        source: `${platform.short}${e.report.year ? ' · ' + e.report.year : ''} · ${e.user.nickname}`,
        label: '报告',
        value: '已确认',
      })),
    });
  }

  return out.slice(0, 8);
}

module.exports = {
  PLATFORMS,
  FIELDS,
  FIELD_MAP,
  platformInfo,
  fieldsFor,
  fieldKeysFor,
  detectPlatform,
  parseReportText,
  personalInsights,
  crossReportInsights,
  planetInsights,
  splitTags,
};
