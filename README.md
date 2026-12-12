# 年报星球

> 把散落在不同 App 的年度报告放进「星球」，用可回溯的规则找出你和朋友的共同点，再变成能聊下去的话题。

[![CI](https://github.com/wwt12315/nianbao-planet/actions/workflows/ci.yml/badge.svg)](https://github.com/wwt12315/nianbao-planet/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-d8f94f.svg)](LICENSE)

**在线体验**：<http://39.105.187.195:3210> · 演示账号 `demo_lan` / `demo123456`

![高保真全局](product/高保真/00-高保真全局.png)

## 这是什么

每年十二月，各大平台都会发一份年度报告。我们看完、截图、发群里，然后就忘了。

年报星球把这件事往前推了一步：

- **收进来**：把网易云、QQ音乐、B站等平台的年报汇总到「我的星球」
- **连起来**：在不同报告之间找共同点，比如「你俩的年度歌曲都是《晴天》」「连续三年都在深夜听歌」
- **聊起来**：把洞察带进朋友星球，变成话题，而不是一张看完就关的截图

两个核心设计：

1. **一颗星球 = 一个软件的空间**（网易云、QQ音乐、豆包…），由用户自己创建和命名
2. **每条洞察都有证据**：平台、年份、谁的、哪个字段、原值多少——都能点回原报告核对

## 界面

| 我的太空 | 我的星球 | 星球详情 |
| --- | --- | --- |
| ![我的太空](product/高保真/01-我的太空.png) | ![我的星球](product/高保真/02-我的星球-报告列表.png) | ![星球详情](product/高保真/03-星球详情.png) |

## 功能

- **我的太空**：一屏切换星球，创建 / 邀请码加入 / 扫码加入
- **我的星球**：大月球 + 最多 4 个洞察气泡（其余折叠成 +N），报告行按平台 logo 展示
- **导入报告**：粘贴链接 / 上传截图（本地 OCR）/ 扫码（拍照识别二维码）/ 手动填写，识别后逐项确认
- **星球详情**：星球档案（记录者 + 日期）、星球关键词、星球观察、聊天（可引用洞察卡）
- **分享与隐私**：默认不共享，勾选星球才共享，可逐字段隐藏；隐藏后对应洞察随之消失
- **账号**：昵称、密码、从相册上传自定义头像

## 快速开始

需要 **Node.js 18+**，**不需要 `npm install`**。

```bash
git clone https://github.com/wwt12315/nianbao-planet.git
cd nianbao-planet/src
node server.js
```

打开 <http://127.0.0.1:3210>，第一个注册的账号自动成为管理员。

想直接看效果，可以灌一份演示数据：

```bash
node tools/seed-demo.js
```

| 账号 | 密码 |
| --- | --- |
| `demo_lan` | `demo123456` |
| `demo_sen` | `demo123456` |

## 技术栈

| 项 | 选择 | 为什么 |
| --- | --- | --- |
| 运行时 | Node.js 内置模块 | 零第三方运行时依赖，拉下来就能跑 |
| 存储 | JSON 文件 + 原子写入 | 单机内测足够；换数据库只需改 `lib/store.js` |
| 前端 | 原生 HTML/CSS/JS | 无构建步骤 |
| 鉴权 | scrypt 加盐哈希 + HttpOnly Cookie | 不存明文，会话可撤销 |
| 图片识别 | Windows 系统 OCR / Linux tesseract | 离线、免费，不依赖外部 API |
| 二维码 | 本地 jsQR 解码 | 拍照识别，不上传图片 |
| 洞察 | 规则引擎 | 事实可回溯，不编造 |

## 目录结构

```
.
├── src/                 # 全部代码
│   ├── server.js        # HTTP 服务与 API
│   ├── lib/             # 存储、鉴权、解析、洞察、OCR、链接读取
│   ├── public/          # 页面、样式、脚本、平台 logo
│   ├── tools/           # 测试、静态检查、演示数据、守护脚本
│   ├── deploy/          # nginx / Caddy / systemd 配置
│   └── Dockerfile
└── product/             # 产品资料
    ├── PRD.md           # 产品需求文档
    ├── 用户流程图.md
    ├── 原型图/           # 低保真
    ├── 高保真/           # 高保真视觉稿
    ├── 演示脚本.md       # 5 分钟路演怎么讲
    └── 部署指南.md
```

## 测试

```bash
cd src
node tools/check.js                            # 前端静态检查
node tools/test-flow.js http://127.0.0.1:3299  # 端到端接口测试（43 项）
node tools/test-image.js http://127.0.0.1:3299 # 图片导入（16 项）
node tools/test-link.js                        # 链接解析（14 项）
```

GitHub Actions 在每次推送时自动跑静态检查、接口回归和链接解析。

## 部署

| 场景 | 方式 |
| --- | --- |
| 本机演示 / 路演 | `cd src && node server.js` |
| 局域网多人访问 | `HOST=0.0.0.0 node server.js` |
| 公网访问 | Docker + 域名 + HTTPS，见 [product/部署指南.md](product/部署指南.md) |

```bash
cd src
docker compose up -d --build
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [src/README.md](src/README.md) | 实现说明：架构、数据模型、权限、洞察规则、接口 |
| [product/PRD.md](product/PRD.md) | 产品需求文档 |
| [product/用户流程图.md](product/用户流程图.md) | 用户路径与状态流转 |
| [product/演示脚本.md](product/演示脚本.md) | 5 分钟演示脚本 |
| [product/部署指南.md](product/部署指南.md) | 云服务器部署 |

## 已知限制

- **登录态报告读不到**：网易云、QQ音乐等年报数据要用户登录才返回，服务端拿不到（实测接口返回「用户未登录」），所以走截图 OCR 或粘贴文案
- OCR 对花哨排版会漏字，流程始终是「机器认 + 人确认」
- JSON 存储不适合高并发写入，用户量上去要换 SQLite
- 未实现：演出信息核验、时间序列洞察、AI 文案润色

## License

[MIT](LICENSE)
