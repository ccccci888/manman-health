# 插画素材说明

本目录下的 WebP 图片**不随仓库的 MIT 许可授权**，仅随本项目演示使用。代码可以自由取用，图片不行——两者授权范围不同，这里写清楚。

## 来源与处理链

原始素材是 AI 生成图（豆包），2048 × 2048 PNG，白底，右下角带「豆包AI生成」水印，共 36 张、约 101 MB。原始文件不入库。

所有图片由 `tools/build-assets.mjs` 在浏览器 canvas 内处理，四步：

1. **裁掉水印**：水印固定落在 `y ∈ [0.946, 0.979]` 的右下角，输出包围盒的下沿被压在 `y = 0.94` 的裁切线上，因此水印从不进画布。不涂改任何原始像素。
2. **去白底**：从四条边出发做**连通域**洪水填充，只吃掉与背景色相近且与图边连通的像素。用连通域而不是全局白色键控，是为了保住花盆、花瓣里被深色描边包住的白色。
3. **裁包围盒**：按 alpha 取内容外框，留 3% 边距。
4. **缩放导出**：等比缩到目标边长，导出 WebP（质量 0.88，带 alpha）。

38 张产物从约 101 MB 压到约 1.7 MB，单张 9–73 KB。

## 文件清单

| 文件 | 用途 | 尺寸 |
|---|---|---|
| `mascot/capybara-doctor.webp` | 首页陪伴形象 | 660 × 760 |
| `mascot/capybara-symptom.webp` | 症状页侧栏插画 | 640 × 618 |
| `mascot/capybara-meal.webp` | 饮食页侧栏插画 | 640 × 565 |
| `mascot/capybara-sleep.webp` | 睡眠页侧栏插画 | 640 × 571 |
| `plants/sunflower-*.webp` | 向日葵：发芽 / 生长 / 花苞 / 开花 / 生病 / 枯萎 | 长边 560 |
| `plants/succulent-*.webp` | 多肉：同上六形态 | 长边 560 |
| `plants/pothos-*.webp` | 绿萝：同上六形态（成熟态与 `pothos-icon` 同源） | 长边 560 |
| `plants/mint-*.webp` | 薄荷：同上六形态（成熟态与 `mint-icon` 同源） | 长边 560 |
| `plants/daisy-*.webp` | 雏菊：同上六形态（「最终形态」为 `bloom`，与 `daisy-icon` 同源） | 长边 560 |
| `plants/{pothos,mint,daisy}-icon.webp` | 设置页品种选择器图标 | 长边 400 |
| `brand/brand-mark.webp` | 侧栏与关于页的品牌标记 | 256 × 256 |
| `brand/brand-mark.ico` | 桌面与项目内快捷方式的图标（`tools/build-icon.mjs` 生成） | 256 × 256 |
| `../pet/assets/capybara-*.png` | 桌宠用的四张形象，沿 alpha 包围盒裁紧、保留透明通道（`tools/build-pet-assets.mjs` 生成） | 宽 209–271 × 高 240 |

五个品种均已补齐六形态手绘图，花园里全部走 WebP；`plant-scene.js` 的内联 SVG 骨架只作素材缺失时的兜底。「口渴」没有独立素材，沿用当前阶段图并由 CSS 降饱和表示，见 `js/views/components/plant-scene.js`。绿萝、薄荷、雏菊的 `*-icon.webp` 与各自六形态里的 `bloom` 是同一张成熟态素材，分别输出 400px 与 560px 两档：前者供设置页选择器并保留兼容断言，后者供花园盛开态。

## 使用限制

- **可以**：fork 本项目后在本地运行、截图、在自己部署的同一项目里使用这些图片。
- **不可以**：把图片单独抽出用于其他产品、二次分发、商用，或声称是自己创作。
- 需要其他授权方式请开 issue 联系。

代码部分见根目录 `LICENSE`（MIT）。

## 重新生成

需要本机装有 Edge，且原始素材放在 `plantsfigures/` 下（该目录不入库）：

```bash
node tools/build-assets.mjs            # 处理全部
node tools/build-assets.mjs brand      # 只处理路径含该关键字的条目
node tools/build-pet-assets.mjs        # 桌宠用的 PNG（从上面的 mascot WebP 转）
node tools/build-icon.mjs              # 快捷方式图标
```

脚本会把每张图的源尺寸、输出尺寸、体积与背景色打印出来；若某张图的主体伸到裁切线以下，会额外提示像素数，需要人工复核构图。
