# 🫧 解压清洁屋 · Cozy Clean House

一个专注于**高质感 3D 清洁与翻新解压体验**的零构建网页小游戏站。原生 ES Modules + Three.js + 自研多通道 WebGL Shader + Web Audio ASMR，直接部署在 Cloudflare Workers Static Assets 上，打开浏览器即可沉浸开洗。

---

## 🎮 游戏与工作台入口

| 页面 | 路径 | 说明 |
| :--- | :--- | :--- |
| **游戏大厅首页** | `/` | 《解压清洁屋》合集入口 |
| **地毯深层洗护（玩家版）** | `/games/rug-spa/` | 公开玩家体验：全屏沉浸式 3D 地毯洗护（吸尘 / 泡沫 / 圆刷 / 冲水 / 刮水 / 烘干 / 理绒自由组合）、3D 工具架、UV 验污灯、ASMR 音效、精装亚麻 Before/After 对比结算卡与焕新纪念相册 |
| **地毯设计后台（开发版）** | `/games/rug-spa/studio.html` | 开发者专用工坊：分离式「🧶 质感设计（洁净预览：毛绒长度/颗粒/光泽/浮雕/4 组光照/3 套地板）」与「💩 脏污设计（实时脏污配方/上架/导出 JSON）」，以及传图实时定制 3D 地毯工坊 |

---

## 📁 项目结构

```text
cozy-clean-house/
├── LICENSE                             # MIT 开源许可
├── wrangler.jsonc                      # Cloudflare Workers Static Assets 部署配置
├── README.md                           # 项目总览与快速开始
├── .github/workflows/qa.yml            # GitHub Actions 自动化质检工作流
├── docs/
│   ├── ARCHITECTURE.md                 # 3D 引擎模块拆分、渲染管线与双页架构说明
│   └── ASSET_PIPELINE.md               # 地毯 PBR 处理、Blender 工具建模与图标渲染指南
├── scripts/
│   ├── qa_check.mjs                    # 一键自动化质检（语法 / 断链 / 目录校验 / 清洗物理回归）
│   ├── process_rug.py                  # 地毯平面图 -> PBR 贴图 + 异形 3D 轮廓提取流水线
│   ├── build_*_glb.py                  # 6 件旗舰 3D 洗护工具 Blender 建模脚本
│   ├── generate_3d_tool.py             # 可选 fal.ai Image-to-3D 道具生成脚本（备用）
│   ├── render_tool_icons.py            # 从 Blender 自动渲染 9 件洗护/理绒工具透明底图标
│   └── process_debris_assets.py        # 3D 固体杂物（枯叶/泥块/毛絮）纹理处理脚本
└── public/
    ├── _headers                        # Cloudflare 静态缓存策略与安全响应头
    ├── index.html                      # 合集大厅首页
    ├── vendor/                         # Three.js、GLTFLoader 等本地零外链依赖
    ├── assets/                         # 地毯 PBR 贴图、地板贴图、杂物贴图、工具 UI 图标、精装亚麻 UI 贴图
    └── games/rug-spa/
        ├── index.html                  # 主页面 HTML 骨架（玩家版与设计后台共用，由 URL 模式切换）
        ├── studio.html                 # 开发者后台跳转入口（-> index.html?mode=studio）
        ├── styles/rug-spa.css          # 玩家端与设计后台完整样式表
        ├── shaders/rug-shaders.js      # 3D 地毯与立体锁边 GLSL Shader（POM / 毛绒长度 / 湿干三态 / UV 验污）
        ├── rug-spa-app.js              # 主应用协调器（场景、灯光、地毯构建与动画循环）
        ├── camera-input-controller.js  # 自适应镜头、旋转/平移/捏合缩放与指针工具笔触控制器
        ├── forge-controller.js         # 实时 3D 预览自定义地毯抽屉控制器（创建/编辑/删除/恢复）
        ├── studio-author-controller.js # 开发者设计后台（质感/光照/地板/5 层脏污调参、上架与导出）
        ├── rug-catalog.js              # 零过拟合地毯材质管线预设与关卡配置表
        ├── stage-presets.js            # 4 组工坊光照（晨光/晴日/柔光/暖夜）与 3 套地板预设
        ├── stage-store.js              # 每毯场景与脏污配置本地持久化存储
        ├── player-progress-store.js    # 玩家焕新进度、纪念相册持久化（IndexedDB）与高清纪念图导出
        ├── milestone-ui.js             # 精装亚麻 Before/After 对比结算卡与焕新纪念相册交互控制器
        ├── rug-geometry.js             # 接触阴影、有机 3D 轮廓、立体拷边、底衬与波斯流苏几何构建器
        ├── wash-sim-engine.js          # 256×256 多通道脏污/泡沫/水流/干湿 + 128×128 浅水波高物理仿真引擎
        ├── foam-3d-engine.js           # 3D 连续体积泡沫毯渲染引擎
        ├── water-3d-engine.js          # 3D 流动清水层、波纹折射与地面溢水渲染引擎
        ├── debris-3d-engine.js         # 3D 固体杂物（枯叶/泥块/毛絮）吸附物理引擎
        ├── nap-brush-engine.js         # 顺毛/逆毛各向异性毛流仿真引擎
        ├── wash-tools-3d.js            # 6 件 3D 洗护工具按需加载动画、水滴与喷雾粒子系统
        ├── groom-tools-3d.js           # 3D 理绒工具（羊羔绒手套/猪鬃软刷/桧木宽齿梳）
        ├── custom-rug-forge.js         # 浏览器端实时传图 -> 3D 织物化地毯生成器
        ├── custom-rug-store.js         # 自定义地毯 IndexedDB 本地持久化
        ├── asmr-audio.js               # Web Audio 实时合成 ASMR 洗护与理绒音效
        └── models/                     # 6 件洗护工具 GLB 模型（vacuum_body / foam_cannon / rotary_scrubber / pressure_gun / squeegee / air_dryer）
```

---

## 💻 本地开发与一键质检

本项目采用**纯原生 ES Modules + 静态资源**，无需 Webpack/Vite 构建步骤：

```bash
# 1. 运行一键自动化质检（语法检查 + 断链检查 + 地毯配置校验 + 清洗物理回归）
node scripts/qa_check.mjs

# 2. 启动本地预览服务器
python3 -m http.server 8787 --directory public
# 或使用 Wrangler：
npx wrangler dev
```

打开浏览器访问：
- 玩家清洗游戏页：`http://127.0.0.1:8787/games/rug-spa/`
- 开发者设计后台：`http://127.0.0.1:8787/games/rug-spa/studio.html`

---

## 🚀 部署到 Cloudflare Workers

仓库根目录已配置 [wrangler.jsonc](wrangler.jsonc)（Cloudflare Workers Static Assets 直接托管 `./public`）。推送到 `main` 分支后约 40 秒自动完成构建与发布。
