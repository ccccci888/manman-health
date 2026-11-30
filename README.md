# 慢慢健康 · 个人慢性病综合健康日志管理系统

给需要长期记录症状、饮食、睡眠与服药的人用的一款本地健康日志。四个维度各自记账，合成一个 0–100 的健康指数；再用一株植物把「有没有坚持」变成看得见的变化——每天记录与浇水会让它长叶、开花，连续断记会枯萎。

**纯前端、零构建、零依赖、零网络请求**。双击 `index.html` 就能用，数据只存在这台设备的浏览器里。

在线版：<https://manman-health.app.workbuddy.host/?sharecode=PV46IZOBJF>

> 请用上面这个**完整链接**打开。链接里的 `sharecode` 是访问凭证，直接把域名输进地址栏会因为缺少授权而加载不到样式与脚本（页面会给出提示）。线上是纯静态托管，与本地同一份文件；数据各存各的浏览器，互不影响。

---

## 1 直接运行

双击 `index.html`（Chrome / Edge 均可）。不需要 `npm install`，不需要起服务器，不会发出任何非本地请求。

移动端预览：浏览器开发者工具切到设备模拟（390 × 844），外壳会自动切成页头 + 底部 Tab。

---

## 2 验收怎么看

第一次打开是空库，九页都会显示空状态——那是真实首启的样子，但看不出「满的时候是什么样」。想直接看有数据的效果，两种入口任选：

**入口 A：一键生成演示数据（推荐）**

双击 `tools/demo-seed.html`，点「生成并打开首页」。它会按**今天**往前推 14 天写一份样例（3 份慢病、3 种药品、症状 / 三餐 / 睡眠 / 打卡、花园推进到当前阶段），然后自动跳转首页。因为基准是当天，隔几天再点也不会变成一堆过期记录。

**入口 B：导入备份**

打开 `index.html` → 设置 → 数据与存储 →「导入 JSON」，选 `tools/demo-data.json`。这是 `shot-report.mjs` 造完数后导出的同一批数据，和报告里的截图完全一致（但它以生成当天为基准，放久了会过期）。

> 两个入口都会覆盖现有本地数据。想保留就先去设置页导出 JSON。

接下来建议按这条路线走一遍：

| 顺序 | 页面 | 看什么 |
|---|---|---|
| 1 | 首页 | 指数环的四维拆解、今日概览、花园当前形态、打卡进度 |
| 2 | 症状 / 饮食 / 睡眠 | 新增一条，看校验文案、计数、跨天时长换算；再编辑、删除 |
| 3 | 慢性病 / 药品 | 慢病的忌口标签与归档；药品拍摄、检索候选、用法用量带出 |
| 4 | 历史与趋势 | 切 7 / 30 天看三线趋势，改类型筛选（筛选不该改变图表） |
| 5 | 设置 | 切 Cloud Blue 主题、调目标睡眠、换品种、看存储占用条 |
| 6 | 关于 | 免责声明、隐私、版本记录 |
| 7 | 缩到 390 宽 | 底部 Tab、快速记录面板、触控热区 |

如果只想核对断言而不是手动点，跑第 6 节的命令。

---

## 3 目录结构

```
├── index.html                    # 唯一入口，按分层顺序加载 47 个脚本
├── css/                          # 令牌 → 背景 → 玻璃 → 外壳 → 组件 → 逐页
│   ├── tokens.css                #   色彩/字体/间距/圆角/阴影/动效；green / blue 双主题
│   ├── background.css            #   奶油底、柔光径向、颗粒
│   ├── glass.css                 #   G1 导航 / G2 内容 / G3 实心雾面，含降级
│   ├── shell.css                 #   240px 侧栏 / 84px 图标栏 / 底部 Tab + 快速记录面板
│   ├── components.css            #   按钮、表单、Chip、分段、列表、空状态、Toast、弹窗
│   └── app.css + 六份逐页样式    #   九页布局
├── js/                           # 常量 → 工具 → 实体 → 值对象 → 存储 → 控制器 → 视图 → 路由
│   ├── config/  utils/           #   九键九路由、枚举阈值；日期、DOM、ID 工具
│   ├── entities/                 #   E01–E11 实体与校验
│   ├── valueObjects/             #   V01–V06 冻结值对象，方法挂原型
│   ├── storage/                  #   C02：唯一读写入口，回滚、自愈、容量软上限、onError
│   ├── controllers/              #   C03–C14：记录、药品检索、打卡、历史聚合、指数、花园、设置
│   ├── views/                    #   九个视图 + record-kit / plant-scene
│   ├── router/                   #   C01：解析、未知回落、离场、切换、滚动恢复
│   └── main.js                   #   启动、主题、跨日刷新、存储失败提示
├── assets/                       # 图片资源（由 tools/build-assets.mjs 生成，勿手改）
│   ├── mascot/                       #   首页 / 症状 / 饮食 / 睡眠四张卡皮巴拉
│   └── plants/                       #   向日葵 / 多肉各 6 形态 + 三品种图标，共 15 张
├── docs/                         # 全部文档与图，见第 3 节
├── screenshots/                  # 验收截图（含 matrix/ 36 张矩阵图、report/ 报告用图、online/ 线上核验）
└── tools/                        # 页面预览、演示数据生成器、素材处理、版本号戳印 + 16 个自动化验收脚本
```

---

## 4 文档导航

| 文件 | 内容 | 版本 |
|---|---|---|
| `个人慢性病综合健康日志管理系统 — 需求分析 & 任务拆解.md` | 19 条功能需求、10 条非功能需求、30 条验收标准、用例模型 | v2.3.2 |
| `docs/03-analysis.md` | 16 个模块、49 个对象、66 条关系、11 张类图、2 张顺序图、状态机 | v0.9 |
| `docs/04-design.md` | 十二章设计：架构、模块、实体、ER、路由、存储、界面、算法、校验、NFR、追溯 | v1.2 |
| `docs/05-iteration-log.md` | 16 轮迭代的提示词、产出、验收结论与关键取舍 | — |
| `docs/06-acceptance.md` | 终检记录：矩阵口径、对比度与触控清单、性能容量实测 | — |
| `docs/07-report.md` | **项目报告**：项目概况、AI 开发过程、人工测试过程 | — |

图按类别分目录，全部由脚本从数据生成，改数即重出图：

| 目录 | 图 |
|---|---|
| `docs/usecase/` | 图 10-1、10-2 用例图 |
| `docs/sequence/` | 图 6-1 饮食写入时序、图 6-2 花园状态迁移 |
| `docs/design/` | 图 2-1 架构总览、2-2 启动时序、2-3 路由流程、5-1 ER 图 |
| `docs/classdiagram/` | 图 5-1 簇总览 + 10 张分域类图 |
| `docs/report/` | 图 R-1 九页总览、R-2 移动端、R-3 开发过程、R-4 缺陷收敛 |

---

## 5 验收结论

| 项 | 结果 |
|---|---|
| 全矩阵（九页 × 六宽 × 双主题） | 108 组合：溢出 0、截断 0、主题失效 0、触控不足 0、对比度不达标 0 |
| 功能回归 | `test-views2` 36 项 FAIL 0；`test-garden` 82 / 82；`test-settings` 全绿 |
| 备份导入 | `probe-import` 26 / 26：错应用被拒、取消不写入、确认后覆盖九键、形态不符的键跳过 |
| 演示数据 | `probe-seed` 14 / 14：按当天造数后指数与花园状态正确 |
| 值对象 | V01–V06 全部为冻结实例，26 项断言通过 |
| 性能 | 首屏空库 245 ms / 1000 条记录 158–183 ms；历史 120 天点击到 DOM 52.7 ms |
| 容量 | 900 条记录 + 120 天打卡占 143.3 KB / 5 MB = 2.8%；超限写入被 `QUOTA` 拦下并回滚 |
| 离线 | 重载 62 个请求全部 `file://`，非本地 0 个 |
| 缺陷收敛 | 四轮人工测试累计 95 处，全部当轮清零 |
| 毛玻璃 | 首页主卡全部为 G2 内容玻璃；模糊 22px、饱和度 165%、斜向高光；`prefers-reduced-transparency` 与浏览器不支持时自动降级为实心雾面 |
| 插画 | 向日葵 / 多肉各 6 形态共 12 张 WebP（27–62KB/张）全部解码成功；口渴态沿用阶段图并降饱和；绿萝 / 薄荷 / 雏菊各 1 张用于设置页品种选择器 |
| 陪伴形象 | 首页卡皮巴拉医生、症状页记录症状、饮食页吃饭、睡眠页睡觉，四张 WebP 均解码成功（19 张素材合计 772 KB） |
| 用药录入 | 用量改成「数量 + 单位下拉」，频次改成步进器，时机用饭前 / 随餐 / 饭后标签；旧自由文本数据不改动、仍可读 |
| 记录页右侧 | 症状与饮食两页的摘要都是双模式：有草稿跟表单，空表单回落「今天最近一次」；保存后右侧立刻显示刚存的那条 |
| 本轮改动 | `probe-fixes` 61 / 61（药品控件、三品种图标、关于页去课程化、饮食侧栏同步）；`probe-symptom` 31 / 31（症状侧栏插画、双模式摘要、编辑态、刷新回落） |
| 线上发布 | `https://manman-health.app.workbuddy.host/`：80 文件 / 1261KB 纯静态，图片与路由实测无异常、无非本地请求 |
| 缓存与版本 | 60 处 css / js 引用带 `?v=` 版本号，`<html data-build>` 与关于页「当前构建」同源；部署后刷新即换新，不会被旧缓存挡住 |

---

## 6 复现命令

```bash
# 改完 css / js 之后：同步 index.html 里的资源版本号与构建标记
python tools/bump-version.py              # 版本号取当前分钟；也可 --stamp 指定
python tools/build-dist.py                # 裁出发布目录 dist/

# 出图（需本机装有 Edge，脚本自行拉起无头模式光栅化）
python docs/classdiagram/build_svg.py      # 11 张类图
python docs/design/build_design_svg.py     # 4 张设计图
python docs/report/build_report_svg.py     # 图 R-3、R-4
node   tools/tests/shot-report.mjs         # 演示数据 + 报告截图 + 图 R-1、R-2

# 断言
node tools/tests/test-views2.mjs
node tools/tests/test-garden.mjs
node tools/tests/test-settings.mjs
node tools/tests/probe-fixes.mjs
node tools/tests/probe-symptom.mjs
node tools/tests/probe-import.mjs
node tools/tests/probe-seed.mjs
node tools/tests/probe-value-objects.mjs
node tools/tests/probe-nfr.mjs
node tools/tests/probe-media.mjs
node tools/tests/probe-quota-ui.mjs
node tools/tests/test-matrix.mjs --shots   # 108 组合，顺带导出 36 张截图

# 素材与发布
node   tools/build-assets.mjs              # plantsfigures/ 原图 → assets/ 下的 WebP
python tools/build-dist.py                 # 裁出发布目录 dist/（74 文件）
node   tools/tests/shot-online.mjs         # 对线上地址截图核验，需带 TARGET_URL 环境变量
```

每个脚本的 `ROOT` 由自身路径推导，不写死盘符；端口各占一个，互不干扰。

---

## 7 明确的边界

1. **不做诊断**。指数只是「今天四件事做得怎么样」的量化，不构成医学建议；关于页有完整免责声明。
2. **不做多端同步**。单用户、单设备、无后端，「跨设备同步」与「权限体系」整类需求被主动排除。
3. **不做云备份**。数据导出为 JSON 文件，由用户自己保管。
4. **容量上限 5 MB**。超出时写入被拦下并提示清理，不会静默丢弃旧数据。
