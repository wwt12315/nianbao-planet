# 年报星球

把散在不同 App 的年度报告放进「星球」，用可验证的规则找出朋友之间的共同点，再变成能聊下去的话题。

一个纯 Node.js 的 Web 应用：零第三方依赖、离线可跑、不调用任何外部 AI 服务。

![高保真全局](product/高保真/00-高保真全局.png)

## 仓库结构

```
.
├── README.md            # 本文件：项目说明与部署
├── src/                 # 全部代码
│   ├── README.md        # 实现说明（架构、数据模型、洞察规则）
│   ├── server.js        # HTTP 服务与全部 API
│   ├── lib/             # 存储、鉴权、解析、洞察、OCR、链接读取
│   ├── public/          # 前端页面、样式、脚本
│   ├── tools/           # 测试、静态检查、演示数据、守护脚本
│   ├── deploy/          # nginx / Caddy / systemd 配置
│   ├── Dockerfile
│   └── docker-compose.yml
└── product/             # 产品资料
    ├── README.md        # 产品文档索引
    ├── PRD.md           # 产品需求文档
    ├── 用户流程图.md
    ├── 原型图/           # 低保真原型
    ├── 演示脚本.md
    ├── 路演清单.md
    └── MVP与PRD对照.md
```

## 本地运行

需要 Node.js 18 以上，**不需要 `npm install`**。

```bash
cd src
node server.js
```

浏览器打开 <http://127.0.0.1:3210>。第一个注册的账号自动成为管理员。

Windows 也可以直接双击 `src/start.bat`；macOS / Linux 用 `src/start.sh`。

### 演示数据

```bash
cd src
node tools/seed-demo.js
```

会创建两个演示账号、一个「四人间」星球、四份报告、共享关系和一段聊天：

| 账号 | 密码 |
| --- | --- |
| `demo_lan` | `demo123456` |
| `demo_sen` | `demo123456` |

## 部署

三种方式，按需要选：

| 场景 | 方式 | 说明 |
| --- | --- | --- |
| 本机演示 / 路演 | `node server.js` | 最简单，评委在你电脑上看 |
| 局域网内多人访问 | `HOST=0.0.0.0 node server.js` | 同一网络的手机/电脑可用局域网地址访问 |
| 公网访问（线上提交） | Docker + 域名 + HTTPS | 见 [product/部署指南.md](product/部署指南.md) |

Docker 一行起：

```bash
cd src
docker compose up -d --build
```

镜像里自带 tesseract 中文 OCR，Linux 上图片识别同样可用。

## 文档

| 文档 | 内容 |
| --- | --- |
| [src/README.md](src/README.md) | 实现说明：架构、数据模型、权限、洞察规则 |
| [product/README.md](product/README.md) | 产品文档索引 |
| [product/PRD.md](product/PRD.md) | 产品需求文档 |
| [product/用户流程图.md](product/用户流程图.md) | 用户路径与状态流转 |
| [product/演示脚本.md](product/演示脚本.md) | 5 分钟演示怎么讲 |
| [product/部署指南.md](product/部署指南.md) | 云服务器部署完整步骤 |

## 技术栈

Node.js（内置模块）· 原生 HTML/CSS/JS · JSON 文件存储 · scrypt 密码哈希 · Windows 系统 OCR / tesseract

## License

[MIT](LICENSE)
