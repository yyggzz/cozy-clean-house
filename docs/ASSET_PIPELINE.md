# Rug Spa 3D — 资产制作与自动化流水线指南

本文档汇总仓库 `scripts/` 中的所有美术资产处理脚本，便于持续扩充新地毯、微调 3D 工具模型与重新渲染 UI 图标。

---

## 1. 新增一张 3D 写实地毯（`scripts/process_rug.py`）

将顶视平面地毯原图自动处理为 3D 引擎所需的 PBR 贴图包（`albedo` / `normal` / `height` / 可选 `alpha` + 异形 `contour.json` / 可选丝绒 `gold_mask`）：

```bash
# 圆角矩形簇绒毯（生成 albedo + normal + height）
python3 scripts/process_rug.py \
  path/to/raw_rug.jpg \
  --id my_new_rug \
  --preset tufted \
  --shape rect

# 智能异形抠图地毯（自动生成 alpha 遮罩与 3D 锁边轮廓 contour.json）
python3 scripts/process_rug.py \
  path/to/raw_shaped_rug.jpg \
  --id my_shaped_rug \
  --preset tufted \
  --shape diecut

# 真丝丝绒 + 金线反光遮罩
python3 scripts/process_rug.py \
  path/to/raw_velvet_rug.jpg \
  --id my_velvet_rug \
  --preset velvet \
  --shape rect \
  --gold-mask
```

处理完成后，仅需在 [public/games/rug-spa/rug-catalog.js](../public/games/rug-spa/rug-catalog.js) 的 `RUG_ENTRIES` 中新增一条声明，即可在设计后台 `studio.html` 中调节光照、地板、毛绒长度与脏污配方。

---

## 2. 6 件 3D 洗护工具 Blender 建模脚本（`scripts/build_*_glb.py`）

全部 6 件旗舰工具均通过纯 Python Blender 4.0 脚本程序化生成高精度硬表面几何、UV 与 PBR 材质，导出至 `public/games/rug-spa/models/*.glb`：

| 工具 | 脚本 | 输出 GLB |
| :--- | :--- | :--- |
| LED 吸尘器（含可旋转滚刷） | `scripts/build_vacuum_glb.py` | `models/vacuum_body.glb` |
| 泡沫喷壶（含透明刻度瓶与按压扳机） | `scripts/build_foam_cannon_glb.py` | `models/foam_cannon.glb` |
| 电动圆刷（含独立旋转刷盘） | `scripts/build_rotary_scrubber_glb.py` | `models/rotary_scrubber.glb` |
| 高压扇形水枪（含独立扳机） | `scripts/build_pressure_gun_glb.py` | `models/pressure_gun.glb` |
| 重型铝制橡木刮水器 | `scripts/build_squeegee_glb.py` | `models/squeegee.glb` |
| 精品暖风烘干机 | `scripts/build_air_dryer_glb.py` | `models/air_dryer.glb` |

重建任意一件模型示例：

```bash
blender --background --python scripts/build_vacuum_glb.py
```

> 另保留可选的 `scripts/generate_3d_tool.py`（基于 `fal-ai/trellis-2` 的 Image-to-3D GLB 生成脚本），便于后续快速探索新 3D 道具原型。

---

## 3. 从 3D 模型渲染透明底 UI 工具图标（`scripts/render_tool_icons.py`）

玩家端右侧工具架使用的 9 张 256×256 棚拍透明底 WebP 图标（6 件洗护工具 + 羊羔绒抚摸手套 + 软刷 + 宽齿梳）均直接从上述 3D 模型离线 Cycles 渲染，保证洗护与理绒双标签图标风格 100% 统一：

```bash
blender --background --python scripts/render_tool_icons.py
# 仅重渲单个工具图标示例：
blender --background --python scripts/render_tool_icons.py -- --only palm
```

输出位置：`public/assets/ui/tools/{vacuum,foam,scrub,rinse,squeegee,dryer,palm,brush,comb}.webp`。

---

## 4. 3D 固体杂物贴图处理（`scripts/process_debris_assets.py`）

用于从图集切分并生成枯叶、树枝、毛絮与花园泥块 PBR 贴图至 `public/assets/textures/debris/`。

---

## 5. 精装亚麻布面 UI 母版与 9-Slice 贴图（`public/assets/ui/`）

单张焕新对比结算卡与「焕新纪念相册」共享同一套实拍级精装亚麻布面（Concept B）素材，确保两处界面在织纹密度、3D 凹陷车线与 45° 斜切内凹裱窗上 1:1 一致：
- `bookcloth_master_plate[_dark].webp`：单张结算卡实拍母版（800×1010）
- `bookcloth_shell_9slice[_dark].webp`：纪念相册 9-slice 精装外框与 3D 压线包边
- `bookcloth_garment_label[_dark].webp`：棉布缝制织标抬头贴图
- `bookcloth_window_9slice[_dark].webp`：45° 斜切 2mm 内凹照片裱窗 9-slice 贴图
- `linen_fabric_tile.webp` / `linen_fabric_dark.webp` / `linen_bookcloth_teal.webp`：1:1 原生织纹缝线按钮与高清纪念图导出底纹

---

## 6. 资产变更后必跑校验

每次增删贴图、模型或修改 `rug-catalog.js` 后，务必执行：

```bash
node scripts/qa_check.mjs
```

确保无断链、无缺失贴图、所有目录字段合法。
