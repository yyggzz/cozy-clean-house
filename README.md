# 🫧 解压清洁屋 · Cozy Clean House

一个专注于**清洁与翻新解压体验**的网页小游戏合集站。零压力、丝滑操作手感、内置 Web Audio ASMR 音效，打开浏览器即可直接开洗。

## 🎮 游戏列表

| 序号 | 游戏名称 | 路径 | 状态 |
| :--- | :--- | :--- | :--- |
| #1 | **地毯深层洗护 (Rug Spa)** | `/games/rug-spa/` | ✅ 已上线 |
| #2 | **丝滑拖地工坊 (Mop & Shine)** | `/games/mop-shine/` | 🚧 规划中 |
| #3 | **一刮透亮擦玻璃 (Clear Glass)** | `/games/clear-glass/` | 🚧 规划中 |
| #4 | **高压泡沫洗车行 (Foam Wash)** | `/games/foam-wash/` | 🚧 规划中 |

## 📁 项目结构

```text
cozy-clean-house/
├── wrangler.jsonc           # Cloudflare Workers 静态资源部署配置
├── public/
│   ├── index.html           # 《解压清洁屋》游戏大厅首页
│   ├── assets/
│   │   └── theme.css        # 公共设计 Token 与明暗主题样式
│   └── games/
│       └── rug-spa/
│           └── index.html   # #1 地毯深层洗护（独立 Canvas + Web Audio ASMR）
└── README.md
```

## 💻 本地预览

无需任何构建步骤，直接启动静态服务器即可预览：

```bash
npx wrangler dev
# 或使用 Python：
python3 -m http.server 8787 --directory public
```

## 🚀 部署到 Cloudflare Workers

项目根目录已配置好 `wrangler.jsonc`（使用 Cloudflare Workers Static Assets 直接托管 `./public`）：

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com) → **Compute (Workers) → Workers & Pages**。
2. 点击 **Create** → 选择 **Import a repository**，关联 `cozy-clean-house` 仓库。
3. **Build command** 留空，**Deploy command** 保持默认 `npx wrangler deploy`。
4. 点击 **Create and deploy**，等待约 30 秒即可通过 `*.workers.dev` 访问！
