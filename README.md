# 慢慢健康 · 个人慢性病综合健康日志

需要长期记录症状、饮食、睡眠与服药的人，通常会在三四个 App 之间来回切换，或者过一阵就不记了。这个项目把这些内容收进一个页面：四个维度各自记账，合成一个 0–100 的健康指数；再用一株植物把「有没有坚持」变成看得见的变化——每天记录与浇水会让它长叶、开花，连续断记会枯萎。

[![Tests](https://github.com/ccccci888/manman-health/actions/workflows/test.yml/badge.svg)](https://github.com/ccccci888/manman-health/actions/workflows/test.yml)

<img src="screenshots/route-home.png" width="860" alt="首页：健康指数、今日概览与健康花园">

**纯前端、零构建、零依赖、零网络请求。** 双击 `index.html` 就能用，数据只存在这台设备的浏览器里。

在线试用：<https://ccccci888.github.io/manman-health/>
（GitHub Pages 托管的静态站，打开即用，不需要任何凭证；数据同样只存在你自己的浏览器里。）

## 30 秒上手

1. 下载仓库或 `git clone`
2. 双击 `index.html`（Chrome / Edge）
3. 先在首页建一条慢病档案，之后症状、饮食、睡眠与服药打卡都挂在它下面

不需要 `npm install`，不需要起服务器。移动端预览：开发者工具切到 390 × 844，外壳会自动切成页头 + 底部 Tab。

首启是空库，九页都显示空状态。想直接看「满的时候是什么样」，双击 `tools/demo-seed.html`，点「生成并打开首页」——它按当天往前推 14 天写一份样例（3 份慢病、3 种药品、症状 / 三餐 / 睡眠 / 打卡，花园推进到当前阶段），再自动跳转首页。注意这会覆盖现有本地数据。

## 功能

| 页面 | 做什么 |
|---|---|
| 首页 | 今日指数环（四维拆解）、花园当前形态、服药打卡进度、本周指标 |
| 症状 | 严重度 1–10、部位、诱因、关联用药；右侧摘要跟随表单，保存后立即显示刚存的那条 |
| 饮食 | 三餐与加餐、忌口标签、菜品图片（压缩后存本地） |
| 睡眠 | 跨天时长换算、入睡与起床时间、质量评分；时长上限 1439 分钟，超出提示核对 |
| 慢病 / 药品 | 档案归档、忌口多选、药品拍图、用法用量结构化（数量 + 单位 + 每日次数 + 时机）、内置药品库检索 |
| 历史与趋势 | 7 / 30 天三线 SVG 趋势（缺失值断点）、按日折叠时间流；切换筛选不改变图表 |
| 设置 | 主题（晨雾绿 / 云朵蓝）、目标睡眠、植物品种、数据导出 / 导入 / 清空 |
| 关于 | 免责声明、隐私说明、版本与构建号 |

健康指数按四维绝对计分，缺一项计 0 分，不做加权安慰。花园有五个品种、四个阶段；日浇水上限三次，`sick` / `wilted` 是锁存态，先判恢复出口再判衰减。

## 数据在你手里

- 九个 localStorage 键，单一读写入口 `js/storage/storage-controller.js`：写入失败逆序回滚、损坏自愈、5 MB 软上限前置拦截
- 无账号、无后端、无埋点；重载页面发出的请求全部指向本地文件
- 设置页可导出 JSON 备份、导入还原、一键清空
- 关于页写明：指数只描述「今天四件事做得怎么样」，不构成医学建议

## 为什么不做框架

没有打包器、没有运行时依赖，47 个脚本靠 `<script>` 顺序加载，全挂在 `CHealth` 一个命名空间下。代价是新增文件必须手工登记进 `index.html`；换来的是不依赖任何在线服务，几年后打开仍然是双击即用，不需要恢复 `node_modules`。

## 目录结构

```
index.html                唯一入口，按分层顺序加载 47 个脚本
css/                      令牌 → 背景 → 玻璃 → 外壳 → 组件 → 逐页（13 份）
js/
  config/  utils/         九键九路由、枚举阈值；日期、DOM、ID 工具
  entities/               E01–E11 实体与校验
  valueObjects/           V01–V06 冻结值对象，方法挂原型
  storage/                C02：唯一读写入口
  controllers/            C03–C14：记录、检索、打卡、历史、指数、花园、设置
  views/                  九个视图 + record-kit / plant-scene
  router/                 C01：解析、未知回落、离场、切换、滚动恢复
assets/                   处理后的 WebP（见 assets/README.md，不随 MIT 授权）
docs/                     需求、分析、设计、迭代日志、终检记录、报告与插图
tools/                    出图脚本、版本戳印、演示数据、自动化验收脚本
```

## 文档

| 文件 | 内容 |
|---|---|
| [需求规格说明书](<个人慢性病综合健康日志管理系统 — 需求分析 & 任务拆解.md>) | v2.3.3：19 条功能需求、10 条非功能需求、31 条验收标准、用例模型 |
| [docs/03-analysis.md](docs/03-analysis.md) | v0.9：16 个模块、49 个对象、66 条关系、11 张类图、状态机 |
| [docs/04-design.md](docs/04-design.md) | v1.2：架构、模块、实体、ER、路由、存储、界面、算法、校验、NFR、追溯 |
| [docs/05-iteration-log.md](docs/05-iteration-log.md) | 逐轮提示词、产出、验收结论与关键取舍 |
| [docs/06-acceptance.md](docs/06-acceptance.md) | 终检记录：矩阵口径、对比度与触控清单、性能容量实测 |
| [docs/07-report.md](docs/07-report.md) | 项目报告：概况、开发过程、人工测试过程 |

文档里的图不是手画的，全部由 `docs/*/build_svg.py` 从数据生成，改数即重出图。

## 验收

九页 × 六档宽度（360 / 390 / 768 / 1024 / 1440 / 1920）× 双主题，共 108 个组合，逐个检查横向溢出、文字截断、主题生效、触控目标与对比度；另有三套功能回归与 11 个探针脚本（含 `index.html` 登记与分层检查），覆盖导入导出、容量拦截、值对象、插画解码与性能。

```bash
node tools/tests/run-all.mjs          # 一条命令跑完全部断言脚本，出总账与退出码
node tools/tests/run-all.mjs --all    # 连出图脚本一起跑（shot-online 需 TARGET_URL）
node tools/tests/probe-wiring.mjs     # 只查登记与分层，不需要浏览器
node tools/tests/test-garden.mjs      # 单个脚本照旧可以直接跑
```

`main` 每次推送都会在 GitHub Actions 上跑一遍：ubuntu 做语法与登记检查，`windows-latest` 上跑全部断言脚本（runner 自带 Edge），结果写在 Actions 页与该次运行的 Summary 里。

脚本通过 CDP 拉起本机的 Chromium 内核浏览器，按「Edge → Chrome → Chromium」的顺序自动探测安装位置与 PATH，不需要改动代码；装在非默认位置时用环境变量 `EDGE_BIN` 指定（Windows、macOS、Linux 通用）。完整清单与实测数据见 [docs/06-acceptance.md](docs/06-acceptance.md)。

## 边界

1. **不做诊断**。指数只是「今天四件事做得怎么样」的量化，不构成医学建议。
2. **不做多端同步**。单用户、单设备、无后端，「跨设备同步」与「权限体系」整类需求被主动排除。
3. **不做云备份**。数据导出为 JSON 文件，由你自己保管。
4. **容量上限 5 MB**。超出时写入被拦下并提示清理，不会静默丢弃旧数据。

## 许可

代码以 [MIT](LICENSE) 发布。`assets/` 下的插画是 AI 生成并经二次处理的素材，**不随 MIT 授权**，使用范围见 [assets/README.md](assets/README.md)。
