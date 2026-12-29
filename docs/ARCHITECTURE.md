# Rug Spa 3D — 架构与渲染管线文档

本文档记录 `public/games/rug-spa/` 的模块职责、WebGL 渲染层级、双页面架构与本地存储约定，方便后续叠加关卡系统、奖励循环与新地毯扩展。

---

## 1. 模块分层总览

```mermaid
flowchart TD
    HTML["index.html (HTML 骨架)"] --> CSS["styles/rug-spa.css"]
    HTML --> APP["rug-spa-app.js (主场景与交互协调器)"]

    APP --> CAT["rug-catalog.js (材质管线与地毯目录)"]
    APP --> PRESET["stage-presets.js (4 组光照 / 3 套地板 / 场景道具)"]
    APP --> STORE["stage-store.js (每毯配置持久化)"]
    APP --> SHADER["shaders/rug-shaders.js (地毯与锁边 GLSL)"]
    APP --> GEO["rug-geometry.js (接触阴影 / 3D 拷边 / 流苏)"]

    APP --> WASH["wash-sim-engine.js (分层脏污与干湿物理)"]
    APP --> NAP["nap-brush-engine.js (顺逆毛各向异性毛流)"]
    APP --> DEBRIS["debris-3d-engine.js (3D 固体杂物)"]
    APP --> FOAM["foam-3d-engine.js (3D 体积泡沫毯)"]
    APP --> WATER["water-3d-engine.js (3D 流动清水与折射)"]

    APP --> CAM["camera-input-controller.js (镜头 / 轨道 / 平移 / 指针笔触)"]
    APP --> STUDIO["studio-author-controller.js (设计后台调参 / 上架 / 导出)"]
    APP --> FORGECTRL["forge-controller.js (自定义地毯实时预览抽屉)"]
    FORGECTRL --> FORGE["custom-rug-forge.js + custom-rug-store.js"]
    APP --> WTOOLS["wash-tools-3d.js (6 件洗护工具按需 GLB 与粒子)"]
    APP --> GTOOLS["groom-tools-3d.js (3 件理绒 3D 工具)"]
    APP --> AUDIO["asmr-audio.js (Web Audio ASMR 合成)"]
    APP --> PROGRESS["player-progress-store.js (焕新进度 / 相册存储 / 纪念图合成)"]
    APP --> MILESTONE["milestone-ui.js (精装对比结算卡与纪念相册 UI)"]
```

---

## 2. 双页面模式（玩家端 vs 设计后台）

玩家端与设计后台共用同一套 3D 渲染内核（`index.html` + `rug-spa-app.js`），通过 URL 参数与 `<html data-app-mode>` 彻底隔离 UI 与交互：

| 维度 | 玩家端 (`index.html` / `data-app-mode="play"`) | 设计后台 (`studio.html` -> `?mode=studio` / `data-app-mode="studio"`) |
| :--- | :--- | :--- |
| **画布默认交互** | 清洗/理绒工具直接作用在毯面（`activeTool = 'vacuum'`） | 纯 3D 检视模式（`activeTool = 'view'`，左键旋转、滚轮缩放、右键平移） |
| **地毯初始状态** | 按每毯已保存的 `stage` 配方生成脏污与杂物 | 分离双标签：「🧶 质感设计」自动洁净原貌预览；「💩 脏污设计」实时预览分层脏污 |
| **可调参数** | 锁定每毯光照、地板、毛绒参数与脏污配方 | 可逐毯调节光线（晨光/晴日/柔光/暖夜）、地板、毛绒长度/粗细/光泽/浮雕厚度、5 层脏污与上架状态 |
| **结算与相册** | 100% 洁净烘干后触发 2.45s 焕新光波庆祝 → 展开精装亚麻 Before/After 对比卡与纪念相册 | 仅作为美术与脏污调参台，不触发玩家结算弹窗 |
| **自定义地毯** | 仅展示勾选「上架到玩家页」的地毯 | 开放「自定义地毯工坊」，传图实时 3D 预览并存入 IndexedDB |

---

## 3. 3D 地毯材质管线与实时参数

地毯材质在 [rug-catalog.js](../public/games/rug-spa/rug-catalog.js) 中定义了 3 套零过拟合基础管线（`matType`）：
- **`0` (`tufted`)**：簇绒厚垫（3D 雕刻浮雕 + 粗羊毛拷边 + 高 POM 绒团）
- **`1` (`velvet`)**：真丝丝绒 + 金线金属反光遮罩 + 细滚边（强顺逆毛丝光对比）
- **`2` (`persian`)**：手工波斯经纬织毯 + 真 3D 垂落棉线流苏

在 [shaders/rug-shaders.js](../public/games/rug-spa/shaders/rug-shaders.js) 中支持 4 个实时共享 Uniform（在设计后台调节并持久化后自动同步到玩家端）：
- `uReliefMult`：立体浮雕与整体地毯厚度倍率（`0.30–1.80`）
- `uPileLength`：毛绒长度（`0.40–2.20`），联动控制顶点蓬松隆起、长绒轮廓波纹、Steep POM 深度、绒根阴影、侧光柔边与锁边高度
- `uPileGrain`：绒毛颗粒粗细（`0.60–1.60`），反向缩放细节贴图平铺频率
- `uSheenMult`：绒面光泽倍率（`0.30–1.80`）

---

## 4. 清洗仿真与渲染层级

清洗仿真由 [wash-sim-engine.js](../public/games/rug-spa/wash-sim-engine.js) 维护两张高精度 RGBA `DataTexture`：
- **`uDirtMap`**：`R = 干灰 (dust)`，`G = 咖啡/茶/红酒渍 (stain)`，`B = 深层油垢 (grime)`，`A = 污渍色相变化`
- **`uWashMap`**：`R = 泥巴厚壳 (mud)`，`G = 活跃泡沫 (foam)`，`B = 脏泡泥浆 (slurry)`，`A = 纤维含水量 (wet)`

画面按物理高度自底向上叠加：
1. 建筑地面（水磨石 / 原木 / 深岩）+ 庭院树影漂移 + 不锈钢地漏 + 脏水汇聚
2. 接触阴影 + 底层防滑帆布背衬 + 19 环 3D 立体拷边 + 雕刻顶面绒毛（含干/半干/湿三态光学与 UV 验污荧光）+ 波斯流苏
3. 3D 流动清水层（[water-3d-engine.js](../public/games/rug-spa/water-3d-engine.js)，带屏幕空间水下折射 pass）
4. 3D 连续体积泡沫毯（[foam-3d-engine.js](../public/games/rug-spa/foam-3d-engine.js)）
5. 3D 实体枯叶/泥块/毛絮（[debris-3d-engine.js](../public/games/rug-spa/debris-3d-engine.js)）
6. 3D 洗护/理绒工具模型与空气水滴/喷雾粒子

---

## 5. 本地存储键约定

| 存储介质 | Key | 用途 |
| :--- | :--- | :--- |
| `localStorage` | `cozy_clean_player_progress_v1` | 玩家每毯焕新徽章、累计清洗次数、最近清洗时间与清除杂物数（大厅首页同步读取） |
| `localStorage` | `cozy_clean_rug_stage_v1` | 设计后台保存的每毯光照、地板、毛绒参数、脏污配方与上架状态 |
| `localStorage` | `cozy_clean_floor` | 地板默认偏好 |
| `localStorage` | `cozy_clean_theme` | 明/暗 UI 主题 |
| `IndexedDB` | `CozyCleanRugAlbumDB` | 焕新纪念相册的 Before/After WebP 快照记录 |
| `IndexedDB` | `cozy_clean_house_rugs_v1` | 用户上传生成的自定义 3D 地毯图片与参数记录 |

---

## 6. 日常开发质检

每次修改代码、地毯目录或清洗物理参数后，运行：

```bash
node scripts/qa_check.mjs
```

脚本会在 1 秒内完成所有 `.js` 语法检查、相对路径资源防断链检查、地毯配置合法性检查以及完整清洗流程物理回归测试。
