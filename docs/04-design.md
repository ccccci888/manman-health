# 个人慢性病综合健康日志管理系统 — 系统设计

| 项目 | 内容 |
|---|---|
| 文档版本 | v1.2 |
| 文档阶段 | 系统设计（迭代 0 交付；v1.2 同步前端视觉层与主题键） |
| 上游文档 | `个人慢性病综合健康日志管理系统 — 需求分析 & 任务拆解.md`（v2.3.1）；`docs/03-analysis.md`（v0.9） |
| 设计范围 | 总体架构、功能模块、领域实体、实体关系、Hash 路由、localStorage 结构、UI 概要、统计与图表算法、表单校验、非功能设计 |
| 技术形态 | 纯前端单页应用；HTML5 + CSS3 + 原生 JavaScript（ES2020+）；Hash 路由；localStorage。视觉层不引入第三方 UI 库与构建链，令牌、组件、图表均本地实现（与 9.6 的偏差见 12.5） |
| 配套产出 | `docs/04-design.md`（本文）、`docs/design/`（图 2-1、2-2、2-3、5-1 的 `.svg` / `.png`、Mermaid 源码与排版脚本）、`docs/classdiagram/`（分析 5.2–5.7 的 1 张总览 + 10 张分域类图与生成脚本）、`css/`（设计令牌与页面样式）、`tools/`（每页独立预览）、`screenshots/`（六宽度 × 双主题验收截图） |
| 编号约定 | 沿用分析文档：M01–M16、B01–B12、C01–C14、E01–E11、V01–V06、U01–U06、R01–R66；分析基线不新增业务类，设计期增量 3 类另编为 C15 / V10 / D02（D‑38） |

> 说明：需求回答“做什么”，分析回答“由哪些对象协作”，本文回答“如何落地”。文中的字段、阈值、路由与存储键均可在上游文档中找到依据；仅常量、共享组件、错误类型、缓存策略等实现层设施为设计补充，并在文中明确标注。

---

## 1 设计概述

### 1.1 设计目标

1. **同构落地**：16 个模块、49 个分析类（另加 D‑38 增量 3 类，合计 52 类）、9 个路由、9 个存储键在设计中保持一一对应，编码阶段不另起命名。
2. **离线可用**：全部静态资源本地化，核心功能不发起网络请求，`file://` 直接打开与静态服务器预览均可运行。
3. **单页无刷新**：使用 Hash 路由切换九个视图，浏览器前进/后退可用，未知路由回落首页，不产生整页刷新。
4. **数据可靠**：localStorage 写入单入口、写入前快照、失败回滚；跨日结算幂等；归档代替删除，历史记录不丢失。
5. **记录高效**：核心记录路径不超过 3 步；表单带标签、示例、字数计数与字段级中文提示。
6. **温柔治愈统一**：晨雾绿 / 云朵蓝两套低饱和主题共用一套设计令牌与组件；材质分 G1 导航、G2 内容、G3 实心雾面三级，页面层级清晰、主操作首屏可见。
7. **可测试**：指数、周指标、图表序列、校验规则集中在纯函数或单一控制器中，便于按口径逐条验收。
8. **可扩展**：新增业务以“追加视图 + 控制器 + 实体”的方式扩展，不修改既有对象的职责边界；不新增第 10 个存储键。

### 1.2 设计约束与响应

| 约束 | 来源 | 设计响应 | 关联 |
|---|---|---|---|
| 无后端、单人使用、无登录 | 需求 2.2、2.4 | 全部数据存本地；不设用户表、权限与同步；九个路由对唯一用户全部开放 | NFR‑01、NFR‑10 |
| localStorage 容量约 5MB | 需求 2.4、NFR‑06 | 图片二进制压缩至 100KB 内；容量估算与 80% 预警；写入失败回滚 | 7.5、11.6 |
| 桌面端最小宽度 1366px | 需求 2.4 | 240px 固定侧栏 + 流式内容区；1280–1365px 侧栏收窄为图标 | 8.2、8.7 |
| 离线运行、依赖本地引入 | 需求 2.4、NFR‑07 | 零第三方运行时依赖：手写 CSS 令牌、内联 SVG 图表、系统字体 | 2.4 |
| 可直接打开静态文件 | 需求 2.4 | 采用经典脚本 + `window.CHealth` 命名空间，避免 `file://` 下 ES Module 的 CORS 限制 | ADR‑03 |
| 九个固定路由 | 需求 8.1 | 路由表常量固定；未知 hash 回落 `#/home`；弹窗与内嵌面板不占路由 | 2.5、6 |
| 九个固定存储键 | 需求 7.2 | 不新增第 10 个键；指数、周指标、图表、花园阶段等派生值只在内存中计算 | 7.1 |
| 日期以本地时区为准 | 需求 2.5 | 日期键与时间串一律使用本地时间，不带 `Z`，避免 UTC 偏移导致跨日错误 | 4.5 |
| 分析阶段 49 类、66 条关系 | 分析第 2–4 节 | 设计基线不新增业务类（D‑38 增量 3 类：C15 / V10 / D02 另计）；只增加常量、共享组件、错误类型、缓存策略，以及 1.4 第 4 条列出的方法级补充 | 1.4 |
| Chrome / Edge 100+ | 需求 2.4 | 使用标准 CSS 变量、SVG、Canvas、ES2020；不使用需要编译的语法或非标准 API | 11.7 |

### 1.3 设计原则

1. **单向依赖**：视图 → 控制类 → 实体/值对象/工具类；基础层只被依赖，不反向调用。
2. **单一写入入口**：只有 C02 `StorageController` 接触 `localStorage`；C13 涉及两个键时自行组织快照与回滚。
3. **派生不落库**：V01–V06、周指标、图表序列、植物阶段与状态视图全部在读取时计算。
4. **双重校验**：表单先经 U01 `Validator` 字段校验，再经实体 `validate()` 自检；控制类不重复书写规则。
5. **归档不删除**：E01、E05 以 `archived` 标记隐藏，历史日志与打卡通过 id 继续解析。
6. **失败可回滚**：写入前保存原始字符串，写入异常时恢复；多键操作按逆序回滚。
7. **配置集中**：主题、目标睡眠、植物品种归 E10/C14；评分阈值、花园阈值、路由与存储键归 `js/config/constants.js`。
8. **视图不越层**：视图不得直接读写 localStorage，不得调用其他模块的写方法，不得修改实体字段。
9. **可读优先**：页面信息按“今日 → 本周 → 历史”分层；图表保留真实断点，不用插值掩盖缺失。
10. **低刺激反馈**：医疗场景避免高饱和警示色与惩罚性文案；错误提示说明原因与下一步。

### 1.4 分析对象到设计落点

| 分析对象 | 设计落点 | 目录/文件 | 本文小节 |
|---|---|---|---|
| B01–B12、V10 | 视图与共享组件；V10 为不占路由的小医生浮层面板（D‑38） | `js/views/`、`js/views/components/` | 8.3、8.4 |
| C01 | Hash 路由控制器 | `js/router/router-controller.js` | 2.5、6 |
| C02 | 存储控制器 | `js/storage/storage-controller.js` | 2.6、7 |
| C03–C15 | 业务控制器；C15 为小医生事实汇总与双模问答（D‑38） | `js/controllers/` | 3、9 |
| E01–E11 | 领域实体 | `js/entities/` | 4 |
| V01–V06 | 值对象 | `js/valueObjects/` | 4.3 |
| U01–U06 | 工具类 | `js/utils/` | 2.7、9、10 |
| E11 药品库 | 只读静态数据 | `js/data/medicine-library.js` | 4.2.11 |
| D02 小医生问答 | 只读本地意图与话术数据（D‑38） | `js/data/assistant-knowledge.js` | D‑38 |
| 阈值/路由/键常量 | 实现层设施 | `js/config/constants.js` | 附录 A |

补充说明：

1. B08 `CheckinPanel` 不占路由，由 B02 与 B07 内嵌挂载；B12 `FormDialog` 为全局弹窗，不随路由销毁。
2. B11 `AboutView` 为纯静态视图，不与控制类建立关联，符合分析 4.2 的结论。
3. `constants.js`、`views/components/` 与错误类型不进入分析类图，属于实现层组织设施，不改变分析基线 49 类的计数；D‑38 增量的 C15 / V10 / D02 不在基线类图中，计入后共 52 类。
4. **方法级设计补充**（不新增类、不改变职责归属，仅补实现必需的方法或参数）：U02 补充 `addDays(dateKey, n)` 与 `weekday(dateKey)` 两个纯函数，供窗口推算与周起点计算；C11 `calcDaily(date)`、C12 `buildDataset(windowDays, today)`、C13 `settle(today)`、`water(today)`、`grantForIndex(result, today)` 接受显式日期参数（缺省取 `U02.todayKey()`），便于固定日期做单元测试；C12 的 `render(container, dataset)` 以绘图容器为参数、不持有图表对象；7/30 天切换只重算数据集并重绘，主题切换靠 CSS 变量即时生效。以上签名调整使 `settle` 由 `void` 改为返回更新后的 E08，其余方法的职责与副作用边界与分析 3.3 一致。

### 1.5 关键设计决策

| 编号 | 决策 | 选择 | 理由 | 代价 |
|---|---|---|---|---|
| ADR‑01 | 路由机制 | Hash 路由 `#/home` | `file://` 直接打开可用，无需服务器重写；实现简单 | URL 不够简洁；不支持路径型深链 |
| ADR‑02 | 持久化 | localStorage | 同步 API、容量满足单人文本与压缩图片；无需异步事务 | 5MB 上限；明文存储；无索引 |
| ADR‑03 | 模块加载 | 经典脚本 + `window.CHealth` | 规避 `file://` 下 ES Module 的 CORS 限制，双击即可运行 | 需按依赖顺序加载；无 tree-shaking |
| ADR‑04 | 前端框架 | 无框架，原生 DOM | 与课程技术约束一致；九个视图规模可控；无构建链 | 需自行封装组件与事件委托 |
| ADR‑05 | 样式方案 | 不引入 TailwindCSS，手写 CSS 令牌 + 组件层 | 零构建、可离线、样式可控可审 | 组件需自行抽象与维护 |
| ADR‑06 | 视图组织 | 九个静态 `<section>` + 动态内容 | 切换只做显隐，首屏稳定；无需模板引擎 | HTML 骨架略长 |
| ADR‑07 | 派生数据 | 读取时计算，不落库 | 避免指数与记录不同步；三处展示天然一致 | 每次渲染有计算成本 |
| ADR‑08 | 删除策略 | 归档 `archived=true` | 历史日志与打卡引用不断裂，满足 FR‑16 | 需要展示层过滤与「已归档」标识 |
| ADR‑09 | 图片压缩 | 最长边 720px、JPEG 0.82 起逐档降到 0.34、二进制 ≤100KB | 与需求 5.1.8 一致；720px 能保住药盒上的用法用量小字，320px 在手机上会糊成一团；base64 约 136KB，符合 7.5 容量估算 | 画质有损；高熵图片会降到较低质量档 |
| ADR‑10 | 图表绘制 | 内联 SVG，无图表实例 | 零依赖、离线可用、样式全走令牌；切换 7/30 天只重算数据集 | 刻度、平滑与命中区需自行实现 |
| ADR‑11 | 全空日指数 | 四维全无记录时总分 0，优先于“台账为空服药记 25” | 同时满足需求 5.3 第 3 条与第 5 条；避免空日得 25 分 | 需在 C11 中显式判定空日 |
| ADR‑12 | 脚本命名空间 | `CHealth.views`、`CHealth.controllers` 等 | 文件职责清晰，运行时按命名空间解析，降低加载顺序耦合 | 无静态类型检查；需约定命名 |

### 1.6 增量功能摘要（D‑38–D‑49）

分析基线对应的 49 个对象覆盖需求 v2.3.3 的 19 条 FR；此后由用户反馈带来的增量功能不改既有编号，统一登记在 12.5 的偏差表，并在实现中按同分层落位：

| 增量 | 落点 | 关键约束 |
|---|---|---|
| 卡皮小医生（D‑38） | C15 控制器、V10 浮层面板、D02 本地问答数据，样式 `css/assistant.css` | 默认本地回答今日记录与昨夜睡眠。填入 HTTPS 接口与密钥、确认发送范围后开启新的远程会话。配置归 `chealth.settings.assistant`，由当前浏览器保存并排除在备份外。 |
| 桌面宠物与 400px 小窗（D‑39–D‑46） | `pet/capybara_pet.pyw`、`tools/build-pet-assets.mjs`、`tools/make-shortcuts.ps1`；页面侧 `?panel=1` 与 `is-panel` | 站外 Python 程序（标准库 + ctypes 直调 Win32 分层窗口），不进入浏览器侧 50 个脚本；小窗裁掉标题栏、底边随气泡伸缩后仍钉住；`?panel=1` 在 head 内联脚本先加样式类与底色，标题由主脚本两帧后写入，桌宠见标记才显窗 |
| 布局与字号（D‑47、D‑48） | `css/home.css`、各页样式与 `about-view` 内联样式 | 首页两行 `align-items: stretch`，余量在卡内消化；字号按 10→12 … 22→24 统一上调一档，令牌 `--fs-body 17`，趋势图 SVG 文字 10→13 |
| 药品页空状态（D‑49） | `record-kit.js` 的 `emptyArtwork` 表 | `pill` 与 `plant` 同一套线条语言，缺省仍回植物 |

这些增量不改变本文 2–11 章的主体设计；正文中凡引用 49 类或 66 条关系之处，均指分析基线，增量 3 类另计。

---

## 2 系统总体架构设计

### 2.1 架构总览

系统采用“表现层—业务层—领域层—基础层”四层结构。视图只负责渲染与事件转发，控制类编排用例，实体与值对象承载数据与结果，基础层提供存储、校验、日期、聚合、图片、通知与标识能力。

![图 2-1 系统四层架构总览](design/fig-2-1-architecture.svg)

> 图 2-1 系统四层架构总览（1000 × 740 px；四条分层带 + 两条跨层走廊；排版源码 `design/build_design_svg.py`；Mermaid 源码 `design/fig-2-1-architecture.mmd`（内容等价、版式不同）；建议横排整页 24 cm，有效字号约 8.8 pt）

阅读要点：

1. 跨层箭头只允许自上而下：表现层只能调业务层，业务层只能调领域层与基础层，基础层不反向调用；C10–C12 为只读聚合控制器，图中不连 C02，符合分析 5.5 的“零写操作”结论。
2. C02 是唯一接触 `localStorage` 的对象；其余对象只传递实体、值对象或普通对象。
3. E11 由 C08 从 `js/data/medicine-library.js` 只读加载，写入本地存储的永远只是用户确认后的 E05 条目。
4. C13 同时读写 E08 与 E09，但两个实体之间没有直接引用，由 C13 在一次操作中协同并组织多键事务。
5. B11 关于页不依赖任何控制类；B08 与 B12 不占路由，分别由首页/药品页和业务视图按需挂载。

### 2.2 分层职责与依赖规则

| 层 | 对象 | 允许调用 | 禁止事项 | 主要输出 |
|---|---|---|---|---|
| 表现层 | B01–B12、C01 | 本视图对应的控制类、C01、C14（主题读取）、B12、U05 | 直接读写 localStorage、直接调用其他模块写方法、修改实体字段 | DOM 渲染、表单值、用户事件 |
| 业务层 | C03–C14 | C02、U01–U06、实体与值对象、其他控制类的只读查询 | 渲染 DOM、调用视图、直接访问 localStorage、跨模块写数据 | 实体、值对象、布尔结果、业务错误 |
| 领域层 | E01–E11、V01–V06 | 实体内部不变量、U01 的纯校验、其他实体的只读引用 | 访问存储、渲染界面、弹出提示、调用控制类 | 自身数据、序列化结果、只读快照 |
| 基础层 | C02、U01–U06 | C02 访问 localStorage；工具类只做纯计算 | 反向调用业务对象、持有业务身份、写业务数据 | 解析后的数据、校验错误、日期键、聚合值、图片 base64、Toast |

三条硬约束：

1. **写入唯一入口**：`C03–C07、C09、C13、C14` 的写入全部经 C02；`C08、C10、C11、C12` 不持有 C02 引用。
2. **列表只读**：查询方法返回新数组或值对象；视图不得直接修改存储中的集合或实体。
3. **无继承层次**：49 个类均为独立类，复用通过组合 B12 与 U01–U06 完成，与分析 4.1 第 5 条一致。

### 2.3 启动、首屏与跨日刷新流程

首屏顺序固定为：默认值 → 主题 → 路由 → 挂载视图骨架 → 花园结算 → 指数与水滴 → 填充首屏内容。

![图 2-2 启动、首屏与跨日刷新时序](design/fig-2-2-startup.svg)

> 图 2-2 启动、首屏与跨日刷新时序（884 × 610 px；8 条生命线、13 条消息；Mermaid 源码 `design/fig-2-2-startup.mmd`，排版源码 `design/build_design_svg.py`；建议横排整页 24 cm，有效字号约 10.0 pt）

启动步骤：

1. `DOMContentLoaded` 后，C02 `ensureDefaults()` 检查九个键，缺失则写入默认值；已有键只做结构校验与缺省补齐，不覆盖用户数据。
2. C14 读取 E10 并应用 `data-theme`；若读取失败，回退到 `green`（晨雾绿）。
3. C01 注册九个路由并解析初始 hash；空 hash 或未知 hash 回落首页。
4. B01 挂载目标视图，更新导航高亮、页面标题与顶部日期。
5. 首页调用 C13 `onHomeEnter()`，按 `lastSettleDate` 与今天的日期差惰性结算水分与状态；同日重复进入不重复扣减。
6. 首页调用 C11 `calcDaily(today)` 得到 V01 指数与 V02 四维分解；紧接着以该结果调用 C13 `grantForIndex(result, today)` 结算指数水滴（70–84 补 1 滴、≥85 补足 2 滴，见 9.7.1），再以 C13 返回的 V06 渲染花园。
7. `home` 来源的 1 滴水在步骤 5 的 `onHomeEnter()` 内发放，与指数水滴共用 E09 的每日上限与来源去重；两次发放都只改 `chealth.waterWallet`，且在同一事务内落库。
8. 首屏完成后启动跨日检测：每次路由挂载、`visibilitychange` 恢复可见、以及每 60 秒检查一次日期键；日期变化时执行 C13 结算、刷新当前视图并更新顶部日期。

跨日检测的三条约束：

1. 以 `U02.todayKey()` 为唯一日期源，不直接使用 `new Date().toISOString()`，避免 UTC 偏差。
2. 结算幂等：`diffDays(lastSettleDate, today) ≤ 0` 时直接返回；多日未打开时按日递推，不跨级跳变。
3. 跨日刷新只重算派生值，不重写原始日志；花园与水滴的写回仍经 C02。

### 2.4 工程目录与脚本加载方式

```text
/
├─ index.html                     # 应用外壳：导航、页头、九个 <section>、弹窗与 Toast 容器（已接入路由与存储）
├─ css/
│  ├─ tokens.css                  # 色彩、字体、间距、圆角、阴影、模糊与动效令牌
│  ├─ background.css              # 奶油底 + 三团柔光径向 + 轻颗粒
│  ├─ glass.css                   # G1 导航 / G2 内容 / G3 实心雾面三级材质
│  ├─ shell.css                   # 240px 侧栏 / 84px 图标栏 / ≤1023 页头 + 底部 Tab
│  ├─ components.css              # 按钮、表单、Chip、分段、列表、空状态、Toast、弹窗
│  ├─ home.css                    # 首页与花园
│  ├─ record-forms.css            # 症状 / 饮食 / 睡眠三类表单
│  ├─ history.css                 # 筛选、三线趋势、按日时间流
│  ├─ disease.css                 # 慢病卡片网格、标签编辑器、归档折叠
│  ├─ medicine.css                # 药品搜索、打卡面板、图片上传
│  ├─ settings.css                # 外观、目标、品种、数据与存储
│  ├─ about.css                   # 关于与免责声明
│  └─ app.css                     # 应用外壳组合：视图容器、页头、骨架卡片
├─ vendor/                        # 预留：本地依赖目录（当前零第三方运行时依赖，未使用）
├─ js/
│  ├─ config/constants.js         # 键、路由、枚举、阈值、文案
│  ├─ utils/                      # U01–U06
│  ├─ entities/                   # E01–E11
│  ├─ valueObjects/               # V01–V06
│  ├─ storage/storage-controller.js   # C02
│  ├─ controllers/                # C03–C14
│  ├─ views/                      # B01–B12 与 components/
│  ├─ router/router-controller.js # C01
│  ├─ data/medicine-library.js    # E11 只读演示库
│  └─ main.js                     # 启动编排（已实现：补默认值 → 应用主题 → 绑定外壳 → 启动路由）
├─ tools/                         # 视觉层独立预览：每页一份 HTML，含演示数据与交互脚本
├─ screenshots/                   # 360/390/768/1024/1100/1440/1920 双主题验收截图
└─ docs/                          # 需求、分析、设计、迭代记录与图示
```

目录说明：

1. `css/` 按「令牌 → 背景 → 材质 → 外壳 → 组件 → 页面」分层加载；页面样式只能引用令牌，不得硬编码色值（对应 12.4 第 6 条）。
2. `tools/*-preview.html` 是接线前锁定样式与交互的验收页；视图迁入 `js/views/` 后保留，作为视觉回归基准。
3. 交付不含构建步骤：无打包器、无 CSS 预处理器、无在线字体。

加载方式：

1. `index.html` 先加载 `vendor`（如有），再按“常量 → 工具 → 实体 → 值对象 → 存储 → 控制器 → 视图 → 路由 → 数据 → 启动”的顺序加载经典脚本。
2. 每个文件用 IIFE 包装，把导出挂到 `window.CHealth` 命名空间，例如 `CHealth.utils.DateUtils`、`CHealth.controllers.IndexController`。
3. 跨模块引用在运行时通过 `CHealth` 解析，避免文件加载顺序造成构造期循环依赖。
4. 不使用 `import/export`：Chrome 在 `file://` 下会因 `origin=null` 拦截模块请求；经典脚本可保证双击 `index.html` 直接运行。
5. 样式全部为手写 CSS，不引入 Tailwind 运行时；若后续引入构建期工具，产物必须本地化并纳入版本管理。
6. 所有字体使用系统字体栈，不引入外部字体文件；图标、植物、图表均为本地内联 SVG。

### 2.5 单页 Hash 路由架构

#### 2.5.1 路由模型

- 路由地址统一为 `#/<route>`，区分大小写前先统一转小写；不接受查询串、路径参数与多级路径。
- 九个路由固定为 `home、disease、symptom、diet、medicine、sleep、history、settings、about`，与分析 2.2 的九个视图、需求 8.1 的九个入口一一对应。
- B08 打卡面板与 B12 表单弹窗不占路由：打卡面板内嵌于首页与药品页，弹窗在当前视图上叠加，关闭后仍停留在原路由。
- 未知路由、空 hash、仅 `#` 均回落 `#/home`；回落只渲染首页，不产生整页刷新。

#### 2.5.2 解析与回落算法

```js
// C01 RouterController.resolve(hash) 的等价逻辑
function resolve(hash) {
  const raw = (hash || '').replace(/^#/, '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!raw) return 'home';
  return ROUTES.some(r => r.key === raw) ? raw : 'home';
}
```

回落策略：

1. 优先用 `history.replaceState(null, '', '#/home')` 规范化地址，避免新增历史记录；在 `file://` 或浏览器拒绝时退化为“直接挂载首页、保留原 hash”，不阻断使用。
2. 不在 `hashchange` 中再次改写 hash，避免递归触发。
3. 页面标题随路由更新为“页面名 · 健康日志”，便于多标签页识别。

#### 2.5.3 路由生命周期

| 阶段 | 动作 | 责任对象 | 说明 |
|---|---|---|---|
| 1 监听 | `hashchange` + 首屏解析 | C01 | 浏览器前进/后退同样触发 |
| 2 解析 | `resolve(hash)` | C01 | 空/未知回落 `home` |
| 3 离场 | 保存当前滚动位置 | B01 | `Map<route, scrollTop>`，仅保存内容区 |
| 4 清理 | 执行离场回调 | B01 | 图表销毁、搜索候选关闭、未提交打卡提示 |
| 5 切换 | 隐藏旧 `<section>`、显示新 `<section>` | B01 | 九个静态视图骨架，只做显隐 |
| 6 渲染 | 目标视图 `render()` | B02–B11 | 读取数据、组装 DOM、绑定事件 |
| 7 恢复 | 恢复滚动位置、更新导航与标题 | B01 | 新路由首次进入滚动到顶部 |
| 8 跨日 | 检查日期键并按需结算 | B01 → C13 | 每次挂载都检查，防止跨零点未刷新 |

生命周期约束：

1. 路由切换只替换内容区，不重建侧栏、不重新加载脚本、不刷新页面。
2. `#/history` 离场时必须由 B09 移除 `resize` 监听、清空防抖定时器并释放 SVG 节点引用；离场回调向 B01 注册，不新增分析类方法。
3. 弹窗打开期间切换路由，先关闭弹窗并丢弃未提交的表单值；已提交的写入不受影响。
4. 视图渲染异常由 B01 捕获，展示“页面加载异常，请返回首页”并提供返回入口，不让整个应用白屏。

#### 2.5.4 路由切换流程

![图 2-3 路由切换流程](design/fig-2-3-routing.svg)

> 图 2-3 路由切换流程（720 × 740 px；两个判定、六步生命周期；排版源码 `design/build_design_svg.py`；Mermaid 源码 `design/fig-2-3-routing.mmd`（内容等价）；建议单栏 16 cm，有效字号约 8.2 pt）

#### 2.5.5 与浏览器行为的关系

| 场景 | 行为 |
|---|---|
| 点击侧栏 | `location.hash = '#/route'`，触发 `hashchange`，新增一条历史记录 |
| 浏览器后退/前进 | `hashchange` 触发，按同一生命周期挂载目标视图 |
| 直接输入未知 hash | 渲染首页；地址尽量规范为 `#/home`，不新增历史 |
| 刷新页面 | 保留当前 hash；重新执行启动流程，数据从 localStorage 恢复 |
| 双击 `index.html` | Hash 与经典脚本可用，无需本地服务器 |
| 弹窗打开时按 Esc | 关闭弹窗，不改变 hash，不触发路由切换 |

### 2.6 前端 localStorage 持久化方案

#### 2.6.1 键空间

九个键全部以 `chealth.` 为前缀，结构与需求 7.2 完全一致；不新增第 10 个键。

| 键 | 实体 | 顶层类型 | 默认值 | 写入方 |
|---|---|---|---|---|
| `chealth.diseases` | E01 | 数组 | `[]` | C03 |
| `chealth.medicines` | E05 | 数组 | `[]` | C07 |
| `chealth.symptomLogs` | E02 | 数组 | `[]` | C04 |
| `chealth.dietLogs` | E03 | 数组 | `[]` | C05 |
| `chealth.sleepLogs` | E04 | 数组 | `[]` | C06 |
| `chealth.medicationCheckins` | E06 | 数组 | `[]` | C09 |
| `chealth.garden` | E08 | 对象 | 见 7.3 | C13 |
| `chealth.waterWallet` | E09 | 对象 | 见 7.3 | C13 |
| `chealth.settings` | E10 | 对象 | 见 7.3 | C14 |

#### 2.6.2 唯一入口与读取流程

只有 C02 允许调用 `localStorage.getItem/setItem/removeItem`。读取流程：

1. 取原始字符串；键不存在时返回调用方传入的 fallback，不自动写入。
2. `JSON.parse`；解析失败或顶层类型不符时返回 fallback，并抛出可识别的 `StorageError('STORAGE_CORRUPT')` 供上层提示。
3. 按实体结构校验：数组键必须是数组，单例键必须是对象；逐条调用实体 `fromJSON` 补齐缺省字段、丢弃明显非法记录。
4. 解析结果进入 C02 的只读缓存；`read` 返回数组的浅拷贝或对象的浅拷贝，调用方不得原地修改嵌套实体。
5. 读取失败不回写默认值，避免把可恢复的异常数据直接覆盖；用户下一次正常写入时以新值替换。

#### 2.6.3 写入、快照与回滚

```js
// C02 StorageController.write(key, value) 的等价逻辑
function write(key, value) {
  const before = localStorage.getItem(key);
  try {
    const raw = JSON.stringify(value);
    localStorage.setItem(key, raw);
    cache.set(key, value);
    return true;
  } catch (error) {
    if (before === null) localStorage.removeItem(key);
    else localStorage.setItem(key, before);
    cache.delete(key);
    throw new StorageError('STORAGE_QUOTA', '存储空间不足，本次操作已回滚');
  }
}
```

写入约束：

1. 先序列化再写入；序列化失败（循环引用、BigInt 等）按写入失败处理。
2. 写入前保存原始字符串；`QuotaExceededError` 或任意写入异常时恢复原值，并返回/抛出可提示的错误。
3. 成功后才更新缓存与界面；避免界面显示尚未落库的数据。
4. C13 同时更新 E08 与 E09 时，先分别 `snapshot` 两个键，再依次写入；第二个键失败时恢复第一个键，保证“扣了水滴没加水”的中间态不出现。
5. 业务操作中的多步内存修改（如先扣水滴、再加水分）必须在全部成功后一次性写盘；任何一步抛错都不写盘。
6. 序列化之后、`setItem` 之前再做一次**软上限校验**：把「本次写入后的九键总量」与 5MB 比较，超过即抛 `QUOTA`，不等浏览器配额报错。已超限的库只放行更小的值，保证清理路径可用（详见 7.4 第 6 条）。
7. 写入失败时通过 `onError(fn)` 通知订阅者，由 `main.js` 弹 danger Toast；数据层不引 UI 依赖。

#### 2.6.4 容量、缓存与跨标签页

1. **不做内存缓存**：每次 `read` 直接解析 JSON。实测 1000 条记录（143.3KB）解析与分组合计 34ms，落在历史页一次查询里；缓存带来的收益抵不上「缓存与落库不一致」的风险，也与 ADR‑07「派生数据读取时计算」的口径一致。
2. 容量估算走 `usage()`：遍历九个键的原始串，按 `TextEncoder` 计 UTF‑8 字节，与 7.5 的估算口径一致；设置页显示占用条与百分比。
3. 写入前按 5MB 软上限硬拦（7.4 第 6 条），超过即 `QUOTA` 并提示清理；4MB（约 80%）只用于设置页的预警色，不再作为写入前的软提醒。
4. **不监听 `window.storage`**：本项目按单人本地使用设计，多标签页并发编辑不在范围内。真要并发，以「后写覆盖」为准，用户刷新即可；不做跨标签页同步可以省掉一整类竞态。
5. 单张图片压缩后二进制不超过 100KB；base64 字符串约 136KB。

### 2.7 错误模型与反馈链路

| 错误码 | 触发场景 | 抛出/返回 | 处理方式 | 用户提示 |
|---|---|---|---|---|
| `VALIDATION_ERROR` | 字段为空、越界、超长、未来时间、日期区间倒置 | C03–C09 返回字段错误数组 | 视图转交 B12 在字段下方展示；聚焦第一个错误 | 5.7 对应文案 |
| `BUSINESS_RULE` | 名称重复、慢病已归档、浇水次数用完、水滴不足、日期不可补录 | 控制类抛出 | 视图捕获，U05 Toast 说明原因 | 具体业务文案 |
| `STORAGE_QUOTA` | localStorage 写入超限或写入异常 | C02 回滚后抛出 | 本次内存变更丢弃，界面重绘为落库状态 | 存储空间不足，本次操作已回滚 |
| `STORAGE_CORRUPT` | JSON 解析失败、顶层类型错误 | C02 返回 fallback 并抛出 | 使用默认值渲染；本次会话只提示一次；不覆盖原数据 | 本地数据异常，已使用默认值 |
| `UNKNOWN_ERROR` | 视图渲染异常、未捕获异常 | B01 捕获 | 记录控制台；保留导航可用 | 页面加载异常，请返回首页 |

反馈链路固定为：

```text
控制类抛出/返回错误 → 视图捕获 → U05 展示（Toast / 字段错误 / 确认框）
```

禁止使用 `alert()`；破坏性操作使用统一确认框；成功操作用 2–3 秒轻提示；字段错误不使用 Toast 代替。

---

## 3 功能模块拆分

### 3.1 模块总表

模块编号沿用分析文档 M01–M16，职责边界与需求 4.1 的功能结构对齐。每个模块只承担一组内聚能力，跨模块协作通过控制类公开方法完成。

| 编号 | 模块 | 核心职责 | 主要对象 | 输入 → 输出 | 依赖 | 需求 |
|---|---|---|---|---|---|---|
| M01 | 应用框架与路由 | 页面骨架、侧栏导航、九个入口、Hash 解析与视图挂载、滚动位置、跨日检测、未知路由与异常兜底 | B01、C01 | hash/点击/日期变化 → 当前视图、导航高亮、标题与日期 | M02、M03、M15 | FR‑01、NFR‑01、NFR‑09 |
| M02 | 本地存储服务 | 统一封装九个键的读写、首次默认值、结构校验、解析缓存、写入快照与回滚、容量估算 | C02 | 实体/键/值 → 解析数据、布尔结果、容量字节 | — | FR‑13、FR‑16、NFR‑06、NFR‑08 |
| M03 | 通用组件与校验工具 | 弹窗、表单控件、Toast、空状态；日期、聚合、排序、深拷贝；5.7 全部校验；图片压缩 | B12、U01–U06 | 字段配置、表单值、图片文件 → DOM、错误数组、base64 | — | NFR‑01、NFR‑03、NFR‑04、NFR‑09 |
| M04 | 慢性病档案 | 慢病新增、编辑、归档；忌口标签维护；名称唯一性；输出未归档清单与标签并集 | B03、C03、E01 | 名称、标签、指令 → 实体、未归档列表、标签并集 | M02、M03 | FR‑02、FR‑16 |
| M05 | 症状日志 | 症状新增、编辑、删除；关联未归档慢病；分数与描述校验；按日/区间查询；当日有无记录 | B04、C04、E02 | 慢病 id、分值、描述、时间 → 实体、列表、布尔值 | M02、M03、M04 | FR‑03、FR‑04 |
| M06 | 饮食记录 | 饮食新增、编辑、删除；餐次、内容、备注、忌口勾选；按日/区间查询；当日有无记录 | B05、C05、E03 | 餐次、内容、备注、时间、标签 → 实体、列表、布尔值 | M02、M03、M04 | FR‑05、FR‑06 |
| M07 | 睡眠记录 | 睡眠新增、编辑、删除；跨天判定；分钟时长；入睡日期归属；星级与备注 | B06、C06、E04 | 入睡/起床时间、星级、备注 → 实体、时长、归属日 | M02、M03 | FR‑09、FR‑10 |
| M08 | 药品台账 | 固定药品新增、编辑、归档；图片压缩、替换、移除；输出未归档清单 | B07、C07、E05 | 名称、用量、频率、图片 → 实体、列表、base64 | M02、M03 | FR‑07、FR‑16 |
| M09 | 药品检索 | 加载只读药品库；关键词归一化；名称/别名/拼音/首字母匹配；排序截断 8 条；填充草稿 | C08、E11 | 关键词 → 候选列表、填充草稿 | M03、M08 | FR‑19 |
| M10 | 服药打卡 | 按未归档药品生成当日清单；逐项勾选；同日覆盖；当日/昨日补录；摘要与依从判断 | B08、C09、E06、E07、V05 | 日期、药品 id、勾选结果 → 打卡记录、摘要、布尔值 | M02、M08 | FR‑08 |
| M11 | 历史查询 | 区间合法性校验；合并三类日志与打卡摘要；按日分组；归档名称解析；时间倒序；组头每日指数 | B09、C10、V04 | 开始/结束日期 → 分组列表、每日指数、打卡摘要 | M02、M03、M05–M07、M10、M12 | FR‑11、FR‑16 |
| M12 | 健康指数 | 四维独立计分、绝对口径合计、等级映射、连续达标、本周四项指标 | C11、V01、V02 | 日期、记录、目标睡眠 → 指数结果、周指标 | M03、M04、M05–M07、M08、M10、M15 | FR‑17 |
| M13 | 统计图表 | 构建 7/30 天窗口；按日聚合；空值断点；指数连续序列；内联 SVG 绘制与重绘时机 | C12、V03 | 窗口天数、查询结果 → 图表数据集、SVG 节点与提示 | M03、M05、M07、M12 | FR‑12 |
| M14 | 健康花园 | 水滴发放与上限、浇水、跨日衰减、状态判定与恢复、枯萎惩罚、品种形象 | C13、E08、E09、V06 | 记录/打卡/指数/浇水/日期 → 花园视图、水滴余额 | M02、M05–M07、M10、M12、M15 | FR‑18 |
| M15 | 设置与主题 | 主题切换与持久化、目标睡眠时长、植物品种、默认设置、启动应用主题 | B10、C14、E10 | 主题/时长/品种 → 配置实体、CSS 变量生效 | M02 | FR‑14 |
| M16 | 关于与免责 | 项目信息、版本、技术栈、课程信息、免责声明、本地存储说明 | B11 | 静态内容 → 页面 | M03（仅组件） | FR‑15 |

### 3.2 模块分层与协作

| 层 | 模块 | 职责特征 | 依赖方向 |
|---|---|---|---|
| 基础支撑层 | M01、M02、M03 | 提供路由、存储、组件与工具；不含业务规则 | 被所有业务模块依赖 |
| 业务数据层 | M04–M10 | 维护原始数据与写入规则；每个模块对应一个实体或一组紧密实体 | 向下依赖 M02/M03，M05/M06 依赖 M04，M09/M10 依赖 M08 |
| 回顾分析层 | M11–M14 | 只读聚合与派生计算；不直接写存储（C13 的花园与水滴除外） | 依赖 M04–M10、M12、M15 |
| 配置说明层 | M15、M16 | 全局配置与静态说明 | M15 依赖 M02；M16 仅用组件 |

三条典型协作链路：

1. **记录链路**：B04/B05/B06 → C04/C05/C06 → U01 → E0x → C02；写入成功后由 B01/B02 在返回首页时刷新 C11 指数与 C13 水滴。
2. **回顾链路**：B09 → C10 汇总三类日志与打卡 → 按日分组；B09 → C12 构建 7/30 天序列并绘制；C12 逐日调用 C11。
3. **打卡链路**：B02/B07 → B08 → C09 → C07 取未归档药品 → 创建/复用 E06 与 E07 → C02；摘要 V05 回传 B08，首页卡片同步刷新。

### 3.3 模块边界与禁止事项

| 模块 | 必须做 | 不得做 |
|---|---|---|
| M01 | 解析、挂载、导航、跨日检测、异常兜底 | 计算指数、读写业务实体、直接操作存储 |
| M02 | 九键读写、默认值、校验、回滚、容量估算 | 理解业务字段含义、调用控制器、渲染界面 |
| M03 | 组件渲染、字段校验、日期/聚合/图片/提示 | 承载业务规则、直接写存储 |
| M04–M08 | 维护各自实体与写入规则 | 读取其他模块的存储键、渲染其他页面 |
| M09 | 只读检索药品库 | 写入 E11、自动保存药品、绕过 C07 |
| M10 | 生成清单、保存打卡、摘要 | 修改药品台账、计算指数、发放水滴 |
| M11 | 只读汇总与分组 | 写日志、改归档状态、持有图表节点 |
| M12 | 只读计分与周指标 | 写存储、渲染 DOM、直接读 localStorage |
| M13 | 构建序列、给出绘制所需的坐标与断点 | 修改原始记录、缓存过期数据 |
| M14 | 花园与水滴写入、状态判定 | 修改日志、打卡、指数结果、设置 |
| M15 | 配置读写与主题应用 | 修改业务数据、接管页面布局 |
| M16 | 静态内容展示 | 依赖业务控制器、写存储 |

### 3.4 关键协作链路

| 链路 | 触发 | 主要步骤 | 写入点 | 派生值 |
|---|---|---|---|---|
| 新增饮食 | 用户提交表单 | B05 → B12 `readValues` → C05 `create` → U01 校验 → 创建 E03 → C02 读取集合 → 追加 → C02 写入 → B05 局部重绘 | `chealth.dietLogs` | 无（指数由首页重算） |
| 每日打卡 | 首页/药品页 | B08 → C09 `getOrInitToday` → C07 `listActive` → 创建/复用 E06 + E07 → 勾选 → `save` → C02 | `chealth.medicationCheckins` | V05 摘要 |
| 首页刷新 | 进入 `#/home` | B02 → C11 `calcDaily` 只读 C03–C09、C14 → C13 `grantForIndex` 结算指数水滴；B02 → C13 `settle` 结算花园 | 仅 C13 的 `chealth.garden` / `chealth.waterWallet` | V01、V02、V06 |
| 历史与趋势 | 进入 `#/history` | B09 → C10 查询区间 → 按日分组；B09 → C12 `buildDataset` 逐日调用 C11 → 内联 SVG 绘制 | 无 | V04、V03 |
| 花园结算 | 进入首页/跨日 | C13 `settle` → 逐日衰减 → C04–C06 `hasRecordOn`、C09 `hasTakenOn` → `evaluateStatus` → 恢复/惩罚 | `chealth.garden`、`chealth.waterWallet` | V06 |
| 设置变更 | 设置页 | B10 → C14 `setTheme`/`setSleepTarget`/`setPlantType` → E10 → C02 → B01 `applyTheme` | `chealth.settings` | 指数睡眠维度、花园品种即时变化 |

写入顺序统一为“先校验、再内存变更、最后一次性落库”；写入失败时丢弃内存变更并按落库状态重绘。

### 3.5 模块到文件映射

| 模块 | 文件 |
|---|---|
| M01 | `index.html`（外壳与导航）、`js/main.js`、`js/router/router-controller.js` |
| M02 | `js/storage/storage-controller.js` |
| M03 | `js/utils/dom-utils.js`、`js/utils/date-utils.js`、`js/utils/id-utils.js`、`js/entities/entity-kit.js`、`js/views/components/record-kit.js`、`js/views/feedback-view.js` |
| M04 | `js/views/disease-view.js`、`js/controllers/disease-controller.js`、`js/entities/disease.js` |
| M05 | `js/views/symptom-view.js`、`js/controllers/symptom-controller.js`、`js/entities/symptom-log.js` |
| M06 | `js/views/diet-view.js`、`js/controllers/diet-controller.js`、`js/entities/diet-log.js` |
| M07 | `js/views/sleep-view.js`、`js/controllers/sleep-controller.js`、`js/entities/sleep-log.js` |
| M08 | `js/views/medicine-view.js`、`js/controllers/medicine-controller.js`、`js/entities/medicine.js` |
| M09 | `js/controllers/medicine-search-controller.js`、`js/data/medicine-library.js` |
| M10 | `js/views/medicine-view.js`（内嵌打卡面板）、`js/controllers/checkin-controller.js`、`js/entities/checkin-record.js` |
| M11 | `js/views/history-view.js`、`js/controllers/history-controller.js` |
| M12 | `js/controllers/index-controller.js`（`calcDaily` / `calcWeekly` / `calcStreak`）、`js/valueObjects/health-index-result.js`、`js/valueObjects/weekly-metrics.js` |
| M13 | `js/controllers/history-controller.js`（`buildDataset`）、`js/views/history-view.js`（内联 SVG 绘制） |
| M14 | `js/controllers/garden-controller.js`、`js/entities/garden-state.js`、`js/entities/water-wallet.js`、`js/valueObjects/garden-view.js`、`js/views/components/plant-scene.js`（5 品种 × 4 阶段 × 4 状态内联 SVG） |
| M15 | `js/views/settings-view.js`、`js/controllers/settings-controller.js`（C14）、`js/main.js`（`applyTheme` / `toggleTheme` / 跨日检测）、`js/config/constants.js`（默认值） |
| M16 | `js/views/about-view.js` |

### 3.6 需求覆盖矩阵

| 需求 | 承载模块 | 主要路由 | 主要存储键 |
|---|---|---|---|
| FR‑01 首页仪表盘 | M01、M10、M12、M13、M14 | `#/home` | 读取全部九键（不写日志） |
| FR‑02 慢性病管理 | M04 | `#/disease` | `chealth.diseases` |
| FR‑03、FR‑04 症状新增与维护 | M05 | `#/symptom` | `chealth.symptomLogs` |
| FR‑05、FR‑06 饮食新增与维护 | M06 | `#/diet` | `chealth.dietLogs` |
| FR‑07 药品台账 | M08 | `#/medicine` | `chealth.medicines` |
| FR‑08 每日打卡 | M10 | `#/home`、`#/medicine`（内嵌） | `chealth.medicationCheckins` |
| FR‑09、FR‑10 睡眠新增与维护 | M07 | `#/sleep` | `chealth.sleepLogs` |
| FR‑11 历史查询 | M11 | `#/history` | 读取六类记录键 |
| FR‑12 趋势图表 | M13 | `#/history` | 读取日志与打卡键 |
| FR‑13 本地持久化 | M02 | 全局 | 九个键 |
| FR‑14 系统设置 | M15 | `#/settings` | `chealth.settings` |
| FR‑15 关于与免责 | M16 | `#/about` | 无 |
| FR‑16 归档保留 | M02、M04、M08、M11 | `#/disease`、`#/medicine`、`#/history` | `chealth.diseases`、`chealth.medicines` |
| FR‑17 健康指数 | M12 | `#/home`、`#/history` | 读取记录与设置 |
| FR‑18 健康花园 | M14 | `#/home` | `chealth.garden`、`chealth.waterWallet` |
| FR‑19 药品搜索 | M09 | `#/medicine` | 读取 `medicine-library.js`，写入仅经 M08 |

### 3.7 迭代交付映射

| 迭代 | 交付模块 | 可验收结果 |
|---|---|---|
| 1 | M01、M02、M03 骨架；九个视图占位；首页卡片框架 | 路由可切换、刷新保持、导航高亮、空状态可见 |
| 2 | M04、M05；M02 正式落地 | 慢病台账、症状新增/编辑/删除、历史保留 |
| 3 | M06、M08、M09、M10；M03 校验完整 | 饮食记录、药品图片、搜索添加、每日打卡 |
| 4 | M07、M11 | 睡眠跨天、历史区间与分组 |
| 5 | M12、M14、M01 首页聚合 | 四维指数、本周指标、花园与水滴 |
| 6 | M13、M15、M16；全量联调 | 7/30 天图表、主题与设置、关于页、全部 NFR |

---

## 4 领域实体设计

### 4.1 实体清单

| 编号 | 实体 | 存储键 | 顶层类型 | 基数 | 生命周期 | 归档/只读 |
|---|---|---|---|---|---|---|
| E01 | `Disease` 慢性病 | `chealth.diseases` | 数组 | 0..* | 新增、编辑、归档后长期保留 | 归档标记 |
| E02 | `SymptomLog` 症状日志 | `chealth.symptomLogs` | 数组 | 0..* | 按记录时间累积 | 随慢病归档保留 |
| E03 | `DietLog` 饮食日志 | `chealth.dietLogs` | 数组 | 0..* | 按记录时间累积 | 随慢病归档保留 |
| E04 | `SleepLog` 睡眠日志 | `chealth.sleepLogs` | 数组 | 0..* | 按入睡日期累积 | 独立 |
| E05 | `Medicine` 药品 | `chealth.medicines` | 数组 | 0..* | 新增、编辑、归档后长期保留 | 归档标记 |
| E06 | `CheckinRecord` 打卡记录 | `chealth.medicationCheckins` | 数组 | 0..* | 每个日期至多一条，同日覆盖 | 历史保留 |
| E07 | `CheckinItem` 打卡项 | 随 E06 存储 | 对象数组 | 1..* | 随 E06 创建与覆盖，不能独立存在 | 组合部分 |
| E08 | `GardenState` 花园状态 | `chealth.garden` | 对象 | 1 | 单用户单例，长期存在 | 单例 |
| E09 | `WaterWallet` 水滴账户 | `chealth.waterWallet` | 对象 | 1 | 单用户单例，按日重置当日计数 | 单例 |
| E10 | `Settings` 系统设置 | `chealth.settings` | 对象 | 1 | 单用户单例，长期存在 | 单例 |
| E11 | `MedicineLibraryItem` 药品库条目 | `js/data/medicine-library.js` | 只读数组 | 0..* | 随页面加载，不写入本地存储 | 只读 |

### 4.2 实体字段规范

类型采用 JavaScript 语义；`required` 表示业务必填，必填字段不得为 `null`、空串或缺失。日期时间统一为本地时间字符串，格式见 4.5。

#### 4.2.1 E01 `Disease` 慢性病

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `dis_` 前缀，全局唯一 | 由 U06 生成 | 历史日志通过该 id 反查名称 |
| `name` | string | 是 | 去首尾空格后 1–20 字；未归档条目内唯一 | 无 | 改名后历史同步展示新名称 |
| `tabooTags` | string[] | 是 | 0–10 个；每项 1–10 字；去重、去首尾空格 | `[]` | 该慢病的忌口标签集合 |
| `archived` | boolean | 是 | `true` 表示已归档 | `false` | 归档不删除条目，不改变 id |
| `createdAt` | string | 是 | `YYYY-MM-DDTHH:mm:ss`，不晚于当前 | 创建时刻 | 用于列表排序与展示 |

实体不变量：`name` 非空且不重复；`tabooTags` 无重复项；归档只改 `archived`，不改名称、标签与创建时间。

#### 4.2.2 E02 `SymptomLog` 症状日志

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `sym_` 前缀，全局唯一 | U06 生成 | — |
| `diseaseId` | string | 是 | 必须指向 E01；新增时该慢病未归档 | 无 | 编辑时不允许更换慢病 |
| `severity` | number | 是 | 整数 1–10 | 无 | 不适等级，数值越大越不适 |
| `description` | string | 是 | 去首尾空格后 1–50 字 | 无 | 症状描述 |
| `recordedAt` | string | 是 | `YYYY-MM-DDTHH:mm`，不晚于当前 | 当前时间 | 日期部分为归属日与图表分组依据 |

实体不变量：`diseaseId` 可解析（含已归档）；`severity` 为 1–10 的整数；`recordedAt` 不晚于当前；编辑只改分值、描述与时间，不改慢病引用。

#### 4.2.3 E03 `DietLog` 饮食日志

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `diet_` 前缀，全局唯一 | U06 生成 | — |
| `mealType` | string | 是 | `breakfast`、`lunch`、`dinner`、`snack` | 无 | 早/中/晚/加餐；加餐不参与规律判定 |
| `content` | string | 是 | 去首尾空格后 1–50 字 | 无 | 食物内容 |
| `note` | string | 否 | 0–100 字（设计补充，需求只要求可填写备注） | `""` | 备注 |
| `recordedAt` | string | 是 | `YYYY-MM-DDTHH:mm`，不晚于当前 | 当前时间 | 日期部分为归属日 |
| `tabooTags` | string[] | 是 | 去重；每项为当日可勾选的忌口标签；可为空 | `[]` | 保存时快照，不随慢病标签后续改动而变 |

实体不变量：同一餐次可有多条记录；`tabooTags` 保存的是记录时刻的快照；`hasTaboo()` 以数组非空为真。

#### 4.2.4 E04 `SleepLog` 睡眠日志

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `sleep_` 前缀，全局唯一 | U06 生成 | — |
| `bedTime` | string | 是 | `YYYY-MM-DDTHH:mm`，不晚于当前 | 无 | 入睡时间 |
| `wakeTime` | string | 是 | `YYYY-MM-DDTHH:mm`；早于或等于入睡时按次日处理；补偿后不晚于次日 23:59 | 无 | 起床时间 |
| `sleepDate` | string | 是 | `YYYY-MM-DD`，等于 `bedTime` 的日期部分 | 由 C06 计算 | 统计归属日 |
| `durationMinutes` | number | 是 | 整数 0–1439；由 C06 计算 | 由 C06 计算 | 起床减入睡，跨天补 24 小时；超过 1439 视为日期填错，拒绝保存（D‑30） |
| `rating` | number | 是 | 整数 1–5 | 无 | 睡眠星级 |
| `note` | string | 否 | 0–100 字（设计补充） | `""` | 备注 |

实体不变量：`durationMinutes` 不接受用户直接输入；编辑 `bedTime` 时重新计算 `sleepDate` 与时长；`wakeTime` 的跨天解释由 C06 统一处理。

#### 4.2.5 E05 `Medicine` 药品

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `med_` 前缀，全局唯一 | U06 生成 | 打卡项通过该 id 解析名称与图片 |
| `name` | string | 是 | 去首尾空格后 1–20 字；未归档条目内唯一 | 无 | 改名后历史打卡同步展示新名称 |
| `doseAmount` | string | 条件必填 | 十进制，0.25–1000，最多两位小数；走结构化路径时必填 | `''` | 单次用量的数量，如 `1`、`0.5`、`47.5` |
| `doseUnit` | string | 条件必填 | `DOSE_UNITS` 之一：粒 / 片 / 袋 / 包 / mL / mg / g / μg / 滴 / 喷 / 枚 / 支 / 勺 / 单位 | `''` | 用量单位；计量单位与量词单位在中英文之间留空格不同 |
| `timesPerDay` | string | 条件必填 | 整数 1–10 | `''` | 每天服用次数 |
| `timing` | string \| null | 否 | `before` / `with` / `after` / `null` | `null` | 饭前 / 随餐 / 饭后；可不选 |
| `dosage` | string | 是 | 由 `doseAmount` + `doseUnit` 派生，如「1 粒 / 次」「20mg / 次」；旧数据为自由文本 1–20 字 | 无 | 卡片与历史展示用；不单独编辑 |
| `frequency` | string | 是 | 由 `timesPerDay` + `timing` 派生，如「每日 3 次，饭后」；旧数据为自由文本 1–20 字 | 无 | 同上 |
| `imageData` | string \| null | 否 | `data:image/jpeg;base64,` 开头；压缩后二进制 ≤100KB | `null` | 可选药品图片；未上传为占位图标 |
| `archived` | boolean | 是 | `true` 表示已归档 | `false` | 归档后移出当日打卡清单，历史保留 |
| `createdAt` | string | 是 | `YYYY-MM-DDTHH:mm:ss` | 创建时刻 | 列表与打卡项排序依据 |

实体不变量：`name` 非空且未归档内唯一；图片只接受 JPEG/PNG/WEBP 输入，最终统一转 JPEG base64；归档不删除图片与历史打卡。

用量与频次有两条构造路径（D‑24）：传入 `doseUnit` 或 `timesPerDay` 即走结构化，由四个字段生成 `dosage` / `frequency` 并校验；两者都未传则走旧文本路径，保留 1–20 字自由文本。空结构化字段表示「这条是旧数据」，不触发迁移——用量是能影响安全的信息，不做猜测式转换。

#### 4.2.6 E06 `CheckinRecord` 打卡记录

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | string | 是 | `chk_` 前缀，全局唯一 | U06 生成 | — |
| `date` | string | 是 | `YYYY-MM-DD`；同一日期全库唯一 | 无 | 按日唯一，同日再次提交覆盖该记录 |
| `items` | `CheckinItem[]` | 是 | 1..*；`medicineId` 不重复；顺序与生成时的未归档药品清单一致 | 由 C09 生成 | 记录存在时至少一项 |

实体不变量：日期唯一；打卡项不能脱离记录存在；台账为空时不创建记录；历史记录是当日应服清单的快照，不随药品后续归档而重写。

#### 4.2.7 E07 `CheckinItem` 打卡项

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `medicineId` | string | 是 | 必须指向 E05 | 无 | 外键引用，不复制药品名称与图片 |
| `taken` | boolean | 是 | `true` 表示已服 | `false` | 逐项勾选结果 |

实体不变量：同一 E06 内 `medicineId` 不重复；E07 随 E06 整体创建与覆盖；药品归档后历史 E07 仍保留。

#### 4.2.8 E08 `GardenState` 花园状态

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `growthPoints` | number | 是 | 整数 ≥0 | `0` | 成长值；阶段由区间推导，不单独存储 |
| `water` | number | 是 | 整数 0–100 | `60` | 水分；浇水 +30，衰减 −20/−30 |
| `status` | string | 是 | `healthy`、`thirsty`、`sick`、`wilted` | `healthy` | 状态只经 `setStatus()` 写入 |
| `wiltCount` | number | 是 | 整数 ≥0 | `0` | 累计枯萎次数；每次进入枯萎 +1 |
| `lastSettleDate` | string | 是 | `YYYY-MM-DD`，不晚于今天 | 首次启动日 | 惰性结算游标 |
| `lastRecordDate` | string | 是 | `YYYY-MM-DD`，不晚于今天 | 首次启动日 | 最近一次“有记录”日期；首启视为满足 3 天内 |
| `lastWaterDate` | string \| null | 否 | `YYYY-MM-DD` 或 `null` | `null` | 最近浇水日期（设计补充，分析 3.4 已注明） |
| `waterCountToday` | number | 是 | 整数 0–3 | `0` | 当日浇水次数；跨日清零（设计补充，分析 3.4 已注明） |
| `waterStreak` | number | 是 | 整数 0–3 | `0` | 连续浇水天数，封顶 3；同日再浇不增加（设计补充，分析 3.4 已注明） |

派生字段：`stage` 由 `growthPoints` 推导（种子 0–79、幼苗 80–199、花苞 200–359、盛开 ≥360），不写入存储。

实体不变量：`water` 不越界；`status` 属于四值枚举；`waterCountToday`、`waterStreak` 不超过 3；`lastSettleDate`、`lastRecordDate` 不晚于今天；`lastWaterDate` 为 `null` 或不晚于今天。

#### 4.2.9 E09 `WaterWallet` 水滴账户

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `balance` | number | 是 | 整数 0–30 | `0` | 水滴余额；跨日重置不清零余额 |
| `date` | string | 是 | `YYYY-MM-DD` | 首次启动日 | 当前计数所属日期 |
| `earnedToday` | number | 是 | 整数 0–7 | `0` | 当日已获取数量；跨日清零 |
| `sources` | string[] | 是 | 去重；取值见 4.4 水滴来源 | `[]` | 当日已获取来源；跨日清空 |

实体不变量：`balance` 不超过 30；`earnedToday` 不超过 7；`date` 变化时 `earnedToday` 与 `sources` 重置，`balance` 保留；`sources` 不重复。

#### 4.2.10 E10 `Settings` 系统设置

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `theme` | string | 是 | `green`、`blue` | `green` | 晨雾绿 / 云朵蓝；`green` 为默认主题 |
| `sleepTargetHours` | number | 是 | 0.5–14，步长 0.5 | `7` | 每日目标睡眠时长，供指数睡眠维度使用 |
| `plantType` | string | 是 | `sunflower`、`pothos`、`succulent`、`mint`、`daisy` | `sunflower` | 植物品种；更换时成长值、水分、枯萎次数沿用 |

实体不变量：三个字段均为合法枚举或合法数值；任何设置变更立即持久化并由 B01 应用；设置是全局单例，不随路由变化。

#### 4.2.11 E11 `MedicineLibraryItem` 药品库条目

| 字段 | 类型 | 必填 | 取值与约束 | 默认 | 说明 |
|---|---|---|---|---|---|
| `name` | string | 是 | 1–20 字；库内唯一 | 无 | 药品通用名 |
| `aliases` | string[] | 是 | 0..*；别名、商品名 | `[]` | 支持别名匹配 |
| `pinyin` | string | 是 | 全拼小写，不含声调 | 无 | 如 `aomelazuo` |
| `initials` | string | 是 | 首字母小写 | 无 | 如 `amlz` |
| `defaultDosage` | string | 是 | 1–20 字 | 无 | 自动填充的单次用量 |
| `defaultFrequency` | string | 是 | 1–20 字 | 无 | 自动填充的服用频率 |
| `category` | string | 是 | 药品分类，如 `消化系统`、`心血管` | 无 | 候选项辅助说明 |
| （只读） | — | — | 约 40 条演示数据，不写入 localStorage | — | 标注「演示数据」，不构成用药建议 |

### 4.3 值对象字段规范

值对象不可变、只在内存中存在，不写入任何存储键。

| 编号 | 值对象 | 字段 | 类型 | 取值 | 说明 |
|---|---|---|---|---|---|
| V01 | `HealthIndexResult` | `total` | number | 0–100 整数 | 四维之和 |
| | | `dietScore` | number | 0/5/15/25 | 饮食规律 |
| | | `tabooScore` | number | 0/10/25 | 忌口遵守 |
| | | `sleepScore` | number | 0/5/15/25 | 睡眠充足 |
| | | `medicationScore` | number | 0/10/25 | 按时服药 |
| | | `level` | string | `excellent`、`good`、`fair`、`poor` | 等级 |
| | | `qualified` | boolean | `total ≥ 85` | 是否达标 |
| V02 | `WeeklyMetrics` | `activeDays` | number | 0–7 | 本周有效记录天数 |
| | | `avgSleepHours` | number \| null | ≥0，保留 1 位小数 | 无睡眠记录为 `null` |
| | | `avgSeverity` | number \| null | 1–10，保留 1 位小数 | 无症记录为 `null` |
| | | `medicationAdherenceDays` | number \| null | 0–7；台账为空为 `null` | 无服药任务显示文案 |
| V03 | `ChartDataset` | `labels` | string[] | 长度 7 或 30 | 完整日期键 |
| | | `sleepSeries` | (number \| null)[] | 小时，1 位小数 | 无记录为 `null`，折线断开 |
| | | `severitySeries` | (number \| null)[] | 1–10，1 位小数 | 无记录为 `null`，折线断开 |
| | | `indexSeries` | number[] | 0–100 整数 | 无记录日为 0，连续绘制 |
| | | `windowDays` | number | 7 或 30 | 窗口天数，等于 `labels.length` |
| V04 | `HistoryGroup` | `date` | string | `YYYY-MM-DD` | 分组日期 |
| | | `index` | V01 | 0–100 | 组头指数 |
| | | `checkinSummary` | V05 \| null | — | 当日无打卡为 `null` |
| | | `records` | (E02 \| E03 \| E04)[] | 0..* | 只读引用，按时间倒序 |
| V05 | `CheckinSummary` | `total` | number | ≥0 | 应服数 |
| | | `takenCount` | number | 0..total | 已服数 |
| | | `allTaken` | boolean | `takenCount = total` | 是否全部已服 |
| V06 | `GardenView` | `stage` | string | `seed`、`sprout`、`bud`、`bloom` | 阶段 |
| | | `condition` | string | `healthy`、`thirsty`、`sick`、`wilted` | 状态（对应 E08.status） |
| | | `water` | number | 0–100 | 水分 |
| | | `growthPercent` | number | 0–100 | 到盛开的进度百分比 |
| | | `canWater` | boolean | — | 水滴 >0 且当日 <3 次 |
| | | `remainingTimesToday` | number | 0–3 | 当日剩余浇水次数 |

### 4.4 枚举与字典

| 字典 | 取值 | 中文/含义 | 使用位置 |
|---|---|---|---|
| 餐次 `mealType` | `breakfast` | 早餐 | E03、饮食表单、规律判定 |
| | `lunch` | 午餐 | 同上 |
| | `dinner` | 晚餐 | 同上 |
| | `snack` | 加餐 | 记录展示，不计入三餐规律 |
| 花园状态 `status` | `healthy` | 健康 | E08、V06、状态机 |
| | `thirsty` | 口渴 | 同上 |
| | `sick` | 生病 | 同上 |
| | `wilted` | 枯萎 | 同上 |
| 成长阶段 `stage` | `seed` | 种子，0–79 | 由 `growthPoints` 推导 |
| | `sprout` | 幼苗，80–199 | 同上 |
| | `bud` | 花苞，200–359（观叶与多肉显示「长叶」） | 同上 |
| | `bloom` | 盛开，≥360（观叶与多肉显示「繁茂」） | 同上 |
| 主题 `theme` | `green` | 晨雾绿（默认） | E10、B10、B01 |
| | `blue` | 云朵蓝 | 同上 |
| 植物品种 `plantType` | `sunflower` | 向日葵 | E10、B10、C13 |
| | `pothos` | 绿萝 | 同上 |
| | `succulent` | 多肉 | 同上 |
| | `mint` | 薄荷 | 同上 |
| | `daisy` | 雏菊 | 同上 |
| 指数等级 `level` | `excellent` | 优，85–100，绿色 | V01、首页、历史组头 |
| | `good` | 良，70–84，蓝色 | 同上 |
| | `fair` | 一般，50–69，橙色 | 同上 |
| | `poor` | 需关注，0–49，红色 | 同上 |
| 水滴来源 | `home` | 每日首次进入首页 +1 | E09.sources |
| | `symptom` | 新增症状 +1，每日 1 次 | 同上 |
| | `diet` | 新增饮食 +1，每日 1 次 | 同上 |
| | `sleep` | 新增睡眠 +1，每日 1 次 | 同上 |
| | `checkin` | 保存打卡且 items 非空 +1，每日 1 次（口径 C‑09） | 同上 |
| | `index_low` | 指数 70–84，+1 | 同上 |
| | `index_high` | 指数 ≥85，+2；已领 low 时补差 +1 | 同上 |
| 记录类型 | `symptom`、`diet`、`sleep`、`checkin` | 历史分组与图表图例 | C10、B09 |

### 4.5 类型、格式与命名约定

| 项 | 约定 |
|---|---|
| 标识 | `dis_`、`sym_`、`diet_`、`sleep_`、`med_`、`chk_` 六种前缀；U06 以“前缀 + 时间戳 + 随机串”生成，保证唯一 |
| 日期键 | `YYYY-MM-DD`，如 `2026-10-29`；一律为本地自然日 |
| 时间串 | `YYYY-MM-DDTHH:mm`，如 `2026-10-29T08:40`；不带 `Z`、不带时区偏移 |
| 创建时间 | `YYYY-MM-DDTHH:mm:ss`，如 `2026-10-29T09:20:00` |
| 字符串 | 保存前 `trim()`；除 `note` 外不得为空串；`note` 允许 `""` |
| 可选值 | 图片、日期型可选字段用 `null`；`note` 用 `""`；不使用 `undefined` |
| 数值 | 分数、计数、分钟数为整数；目标睡眠允许 0.5 步长；均值展示保留 1 位小数，原始值不截断 |
| 数组 | 无特殊说明时保持追加顺序；展示前按时间倒序排序；标签数组去重 |
| 布尔 | 缺省一律 `false`，不使用 `0/1` |
| 命名 | 实体字段用小驼峰；枚举值用小写英文；存储键用 `chealth.` + 复数名词；路由用小写单词 |

### 4.6 实体不变量与生命周期规则

1. **重名范围**：E01、E05 的名称唯一性只校验未归档条目；归档名称可复用，历史记录通过 id 区分，不产生数据错乱。
2. **归档不级联**：归档 E01/E05 只改自身 `archived`，不删除 E02、E03、E06/E07；历史解析时按 id 取值并追加「已归档」标识。
3. **打卡快照**：E06 的 `items` 是生成当日清单时的快照；后续新增或归档药品不重写历史记录；当日再次提交覆盖同一 E06。
4. **症状引用**：E02 `diseaseId` 创建时必须指向未归档 E01；编辑不允许更换慢病，只改分值、描述与时间。
5. **饮食标签快照**：E03 `tabooTags` 保存记录时刻勾选结果；指数忌口维度按“当前未归档慢病标签并集”与记录标签的交集统计，已归档标签不参与判定（见 9.2）。
6. **睡眠派生**：E04 `sleepDate` 与 `durationMinutes` 由 C06 计算；编辑入睡时间后两者同步更新；跨天规则由 C06 唯一实现。
7. **单例实体**：E08、E09、E10 全局各一条；缺失时由 C02 `ensureDefaults` 补齐；任何字段变更立即持久化。
8. **只读实体**：E11 只从 `medicine-library.js` 加载，不进入 localStorage；用户确认后由 C07 创建新的 E05 条目。

---

## 5 实体关系说明

### 5.1 关系清单

分析文档 R01–R66 覆盖控制类、视图、工具与实体之间的全部协作；本节只展开**实体—实体**关系，以及影响实体解析的配置依赖。

| 编号 | 源 | 目标 | 类型 | 多重性 | 引用字段 | 生命周期 | 说明 |
|---|---|---|---|---|---|---|---|
| ER‑01 | E01 `Disease` | E02 `SymptomLog` | 关联 | 1 : 0..* | `SymptomLog.diseaseId` | 无级联；归档保留 | 一个慢病可有多条症状记录；记录创建时慢病须未归档 |
| ER‑02 | E01 `Disease` | E03 `DietLog` | 逻辑关联 | 1 : 0..* | 无外键，`DietLog.tabooTags` 字符串 | 无级联；标签为快照 | 忌口标签来自慢病标签并集，但不是数据库外键；归档标签不参与指数判定 |
| ER‑03 | E06 `CheckinRecord` | E07 `CheckinItem` | 组合 | 1 : 1..* | `CheckinRecord.items` 内嵌 | 随记录整体创建/覆盖 | 打卡项不能独立存在；记录删除或覆盖时整体处理 |
| ER‑04 | E05 `Medicine` | E07 `CheckinItem` | 关联 | 1 : 0..* | `CheckinItem.medicineId` | 无级联；归档保留 | 一个药品可出现在多条历史打卡中；当日清单只取未归档药品 |
| ER‑05 | E11 `MedicineLibraryItem` | E05 `Medicine` | 逻辑引用 | 0..* : 0..* | 无外键，按名称/别名匹配 | 仅内存，不持久化 | 搜索候选填充草稿；用户确认后才创建 E05，二者不建立持久外键 |
| ER‑06 | E08 `GardenState` | E09 `WaterWallet` | 无直接引用 | 1 : 1 | 由 C13 协同 | 单例 | 两个实体互不持有引用；浇水时由 C13 同时更新并组织多键事务 |
| ER‑07 | E10 `Settings` | E08 / V01 | 配置依赖 | 1 : 1..* | `sleepTargetHours`、`plantType` | 无级联 | 目标睡眠影响 C11 睡眠维度；植物品种影响 V06 形象，不写花园实体 |
| ER‑08 | E08 `GardenState` | E02/E03/E04/E06 | 只读依赖 | 1 : 0..* | 由 C13 查询 | 无级联 | 花园状态判定读取记录与打卡，但不反向修改它们 |

实体关系要点：

1. 系统只有三条**存储层外键/组合关系**：E02→E01、E07→E06、E07→E05；其余为逻辑关联或配置依赖。
2. 没有多对多中间表；E11 与 E05 的匹配在 M09 内存中完成，避免为药品库引入额外的持久化结构。
3. E08 与 E09 保持独立，符合分析文档“不存在花园与水滴之间的直接实体关联”的结论；跨实体一致性由 C13 保证。

### 5.2 基数与存储映射

| 存储键 | 顶层类型 | 基数 | 关系承载方式 |
|---|---|---|---|
| `chealth.diseases` | 数组 | 0..* | E01 主表 |
| `chealth.symptomLogs` | 数组 | 0..* | `diseaseId` 外键指向 E01 |
| `chealth.dietLogs` | 数组 | 0..* | 无外键；标签字符串快照 |
| `chealth.sleepLogs` | 数组 | 0..* | 独立 |
| `chealth.medicines` | 数组 | 0..* | E05 主表 |
| `chealth.medicationCheckins` | 数组 | 0..* | 每条 E06 内嵌 E07 数组；E07 以 `medicineId` 指向 E05 |
| `chealth.garden` | 对象 | 1 | 单例 |
| `chealth.waterWallet` | 对象 | 1 | 单例 |
| `chealth.settings` | 对象 | 1 | 单例 |

读取时的关系解析：

1. C10/C11 读取 E02 后，用 `diseaseId` 在 E01 集合中反查名称；不复制慢病名称到日志，改名自动同步。
2. C09/C10 读取 E06 后，用 `medicineId` 在 E05 集合中反查名称、用量、频率与图片；已归档药品仍可解析。
3. 解析失败时使用占位名称“未知慢病”/“未知药品”，保留记录本身，不因脏数据导致页面崩溃。
4. 所有关系解析在内存完成，不生成新的存储键或冗余字段。

### 5.3 引用完整性、归档与改名

| 场景 | 规则 | 展示 |
|---|---|---|
| 新增症状 | 慢病必须存在且 `archived=false`；否则业务错误 | 下拉只列未归档慢病 |
| 新增打卡 | 清单只含未归档药品；台账为空不创建记录 | 首页显示「无服药任务」 |
| 归档慢病 | 不删除 E01；不修改 E02/E03；历史仍可按 id 解析 | 历史记录旁标注「已归档」 |
| 归档药品 | 不删除 E05；不修改历史 E06/E07；从当日清单移除 | 历史打卡标注「已归档」，图片与用量保留 |
| 改名 | 只改 E01/E05 的名称；历史通过 id 解析，自动展示新名称 | 无需批量更新日志 |
| 引用缺失 | 显示“未知慢病/未知药品”，该记录仍参与展示与打卡摘要 | 不抛出页面级异常 |
| 归档名称复用 | 允许新建同名未归档条目，历史通过 id 区分 | 历史中可能出现同名条目，但 id 不同 |

### 5.4 实体关系图

图 5-1 按 4.2 的字段与 5.1 的关系绘制；卡片只保留主键、外键与关键约束，其余约束以 4.2 为准。

![图 5-1 实体关系图](design/fig-5-1-er.svg)

> 图 5-1 实体关系图（1080 × 760 px；11 个实体、3 条结构关系；排版源码 `design/build_design_svg.py`；全文注释版 Mermaid 源码 `design/fig-5-1-er.mmd`；建议横排整页 24 cm，有效字号约 8.2 pt）

图外说明：

1. `DIET_LOG.tabooTags` 与 `DISEASE.tabooTags` 是逻辑对应，不是外键；因此图上不画连线，避免误读为引用完整性约束。
2. `MEDICINE_LIBRARY_ITEM` 为只读演示数据，不写入 localStorage，也不与 E05 建立持久外键。
3. `GARDEN_STATE`、`WATER_WALLET`、`SETTINGS` 为单例实体，与其他实体无直接引用。

### 5.5 ER 图校验

| 校验项 | 结果 |
|---|---|
| 实体数量 | 11 个（E01–E11 全部出现） |
| 存储实体 | 10 个（E01–E10；E11 只读） |
| 组合关系 | 1 条（E06 → E07） |
| 外键关联 | 2 条（E02 → E01、E07 → E05） |
| 单例实体 | 3 个（E08、E09、E10） |
| 逻辑引用 | 2 条（E03 标签 ↔ E01、E11 ↔ E05） |
| 无直接关系的实体对 | E04、E08、E09、E10、E11 仅通过控制器协作 |

---

## 6 路由设计

### 6.1 路由总表

| 路由 | 页面 | 视图 | 主要控制类 | 页面功能简述 | 主要数据源 | 空状态 |
|---|---|---|---|---|---|---|
| `#/home` | 首页仪表盘 | B02 | C01、C09、C11、C13、C14 | 健康指数与花园合并卡、今日服药打卡、今日记录汇总、本周四项指标、九个快捷入口 | 全部九键（只读为主） | 首次引导：添加慢病 → 添加药品 → 记录第一条 |
| `#/disease` | 慢性病管理 | B03 | C03 | 未归档慢病卡片列表、新增/编辑/归档、忌口标签维护 | `chealth.diseases` | 「还没有慢病档案」+ 新增按钮 |
| `#/symptom` | 症状日志 | B04 | C03、C04 | 今日症状摘要、按日期分组的记录时间线、新增/编辑/删除 | `chealth.symptomLogs`、`chealth.diseases` | 无慢病时引导先去添加慢病 |
| `#/diet` | 饮食记录 | B05 | C03、C05 | 三餐/加餐概览、忌口标签勾选、按日期分组的饮食列表、新增/编辑/删除 | `chealth.dietLogs`、`chealth.diseases` | 今日尚未记录 + 记录早餐按钮 |
| `#/medicine` | 药品台账 | B07 | C07、C08、C09 | 药品搜索与手动新增、图片与用量维护、归档、内嵌今日/昨日打卡面板 | `chealth.medicines`、`chealth.medicationCheckins` | 搜索无结果时提示手动录入 |
| `#/sleep` | 睡眠记录 | B06 | C06 | 睡眠时长预览、跨天说明、按日期分组的睡眠卡片、新增/编辑/删除 | `chealth.sleepLogs` | 昨夜睡眠未记录 + 补录按钮 |
| `#/history` | 历史与趋势 | B09 | C10、C11、C12 | 区间筛选、7/30 天趋势图、按日分组的历史列表、每日指数与打卡摘要 | 六类记录键（只读） | 区间无记录 + 清除筛选 |
| `#/settings` | 系统设置 | B10 | C14 | 两套主题预览与切换、目标睡眠步进、植物品种、存储占用提示 | `chealth.settings` | 无（始终有默认配置） |
| `#/about` | 关于 | B11 | 无 | 项目信息、技术栈、课程信息、免责声明、本地存储说明 | 静态内容 | 无 |

### 6.2 路由命名与解析规则

| 规则 | 说明 |
|---|---|
| 形式 | 仅 `#/` + 单个小写单词；如 `#/home` |
| 大小写 | 解析时统一转小写；`#/Home` 等价 `#/home` |
| 斜杠 | 允许一个尾部 `/`，解析时去除；不生成带尾斜杠的链接 |
| 查询串 | 不支持 `#/history?start=...`；筛选状态保存在视图内存，不写入 URL |
| 多级路径 | 不支持 `#/medicine/detail`；详情用弹窗或页内面板 |
| 空 hash | 回落 `#/home` |
| 未知 hash | 回落 `#/home`，尽量用 `history.replaceState` 规范化 |
| 外部链接 | 统一使用 `href="#/xxx"`，由 `hashchange` 接管 |

路由常量建议：

```js
const ROUTES = [
  { key: 'home',     title: '首页',       view: 'home',     group: '总览' },
  { key: 'symptom',  title: '症状日志',   view: 'symptom',  group: '记录' },
  { key: 'diet',     title: '饮食记录',   view: 'diet',     group: '记录' },
  { key: 'sleep',    title: '睡眠记录',   view: 'sleep',    group: '记录' },
  { key: 'disease',  title: '慢性病管理', view: 'disease',  group: '台账' },
  { key: 'medicine', title: '药品台账',   view: 'medicine', group: '台账' },
  { key: 'history',  title: '历史与趋势', view: 'history',  group: '回顾' },
  { key: 'settings', title: '系统设置',   view: 'settings', group: '系统' },
  { key: 'about',    title: '关于',       view: 'about',    group: '系统' }
];
```

### 6.3 路由生命周期与按页加载

路由切换的通用生命周期见 2.5.3；各页进入时的数据动作如下：

| 路由 | 进入时动作 | 离场时动作 |
|---|---|---|
| `#/home` | C13 `settle` → C11 `calcDaily` → C11 `calcWeekly` → C09 `getOrInitToday`/摘要 → 渲染快捷入口 | 关闭打卡未保存提示；保存滚动位置 |
| `#/disease` | C03 `listActive()` → 渲染卡片 | 关闭编辑弹窗 |
| `#/symptom` | C03 `listActive()` → C04 `listAll()` 或区间查询 → 渲染 | 关闭弹窗 |
| `#/diet` | C03 `tabooUnion()` → C05 `listAll()` → 渲染 | 关闭弹窗 |
| `#/medicine` | C07 `listActive()` → C09 `getOrInitToday` → B08 挂载 | 关闭搜索候选、图片预览、打卡未保存提示 |
| `#/sleep` | C06 `listAll()` → 渲染 | 关闭弹窗 |
| `#/history` | C10 `query(start,end)` → C12 `buildDataset(7或30)` → 渲染列表与图表 | B09 离场时移除 `resize` 监听、清空定时器与 SVG 节点 |
| `#/settings` | C14 `get()` → C02 `estimateUsage()` → 渲染 | 保存进行中的数值变更 |
| `#/about` | 无数据加载 | 无 |

### 6.4 非路由界面

| 界面 | 挂载位置 | 是否占路由 | 关闭行为 |
|---|---|---|---|
| B08 `CheckinPanel` | 首页打卡卡、药品页打卡区 | 否 | 返回原页面，不改变 hash |
| B12 `FormDialog` | 全局弹窗容器 | 否 | Esc/遮罩/取消关闭；有改动时二次确认 |
| 搜索候选项 | 药品页搜索框下方 | 否 | 点击外部或 Esc 关闭 |
| 图片预览 | 药品页/表单内 | 否 | 点击遮罩关闭 |
| Toast | 页面右上角 | 否 | 2–3 秒自动消失，可手动关闭 |
| 确认框 | 全局弹窗容器 | 否 | 取消/确认后回到原页面 |

弹窗与面板的状态不写入 URL：浏览器后退不会关闭弹窗，而是回到上一个路由；这与“Hash 只承载页面级导航”的边界一致。

### 6.5 导航结构与快捷入口

侧栏按“总览 → 记录 → 台账 → 回顾 → 系统”分组，九个入口全部可见：

| 分组 | 入口 |
|---|---|
| 总览 | 首页 |
| 记录 | 症状日志、饮食记录、睡眠记录 |
| 台账 | 慢性病管理、药品台账 |
| 回顾 | 历史与趋势 |
| 系统 | 系统设置、关于 |

首页九个快捷入口：

| 序号 | 入口 | 去向 |
|---|---|---|
| 1 | 慢病管理 | `#/disease` |
| 2 | 症状日志 | `#/symptom` |
| 3 | 饮食记录 | `#/diet` |
| 4 | 药品台账 | `#/medicine` |
| 5 | 睡眠记录 | `#/sleep` |
| 6 | 服药打卡 | `#/medicine`，进入后聚焦打卡面板 |
| 7 | 历史与趋势 | `#/history` |
| 8 | 系统设置 | `#/settings` |
| 9 | 关于 | `#/about` |

### 6.6 路由与数据依赖

| 路由 | 读取键 | 写入键 | 说明 |
|---|---|---|---|
| `#/home` | 九个键 | `chealth.garden`、`chealth.waterWallet`、`chealth.medicationCheckins` | 花园结算、领水滴、打卡保存会产生写入 |
| `#/disease` | `chealth.diseases` | `chealth.diseases` | 新增/编辑/归档 |
| `#/symptom` | `chealth.symptomLogs`、`chealth.diseases` | `chealth.symptomLogs` | 只写日志，不改慢病 |
| `#/diet` | `chealth.dietLogs`、`chealth.diseases` | `chealth.dietLogs` | 标签快照写入日志 |
| `#/medicine` | `chealth.medicines`、`chealth.medicationCheckins`、`medicine-library.js` | `chealth.medicines`、`chealth.medicationCheckins` | 搜索库只读 |
| `#/sleep` | `chealth.sleepLogs` | `chealth.sleepLogs` | 跨天计算在 C06 |
| `#/history` | 六类记录键、`chealth.settings` | 无 | 只读；图表节点在内存 |
| `#/settings` | `chealth.settings`、全部键的容量估算 | `chealth.settings` | 主题、目标睡眠、品种 |
| `#/about` | 无 | 无 | 纯静态 |

---

## 7 本地存储数据结构设计

### 7.1 键空间总览

| 键 | 顶层结构 | 记录数 | 单条估算 | 写入方 | 默认 |
|---|---|---|---|---|---|
| `chealth.diseases` | `Disease[]` | 0..* | 约 0.2KB | C03 | `[]` |
| `chealth.medicines` | `Medicine[]` | 0..* | 约 0.3KB（不含图） | C07 | `[]` |
| `chealth.symptomLogs` | `SymptomLog[]` | 0..* | 约 0.25KB | C04 | `[]` |
| `chealth.dietLogs` | `DietLog[]` | 0..* | 约 0.3KB | C05 | `[]` |
| `chealth.sleepLogs` | `SleepLog[]` | 0..* | 约 0.3KB | C06 | `[]` |
| `chealth.medicationCheckins` | `CheckinRecord[]` | 0..* | 约 0.3KB + 每药 40B | C09 | `[]` |
| `chealth.garden` | `GardenState` | 1 | 约 0.3KB | C13 | 见 7.3 |
| `chealth.waterWallet` | `WaterWallet` | 1 | 约 0.2KB | C13 | 见 7.3 |
| `chealth.settings` | `Settings` | 1 | 约 0.1KB | C14 | 见 7.3 |

### 7.2 JSON 样例

以下样例以 2026‑10‑29 为“今天”，仅用于说明结构；`imageData` 用短串代替真实 base64。

#### 7.2.1 `chealth.diseases`

```json
[
  {
    "id": "dis_m3k2a1",
    "name": "慢性胃炎",
    "tabooTags": ["辛辣", "油腻", "生冷"],
    "archived": false,
    "createdAt": "2026-10-01T09:20:00"
  },
  {
    "id": "dis_m3k2a2",
    "name": "高血压",
    "tabooTags": ["高盐"],
    "archived": true,
    "createdAt": "2026-10-03T18:05:00"
  }
]
```

#### 7.2.2 `chealth.medicines`

```json
[
  {
    "id": "med_m3k3b1",
    "name": "奥美拉唑肠溶胶囊",
    "dosage": "20mg / 次",
    "frequency": "每日 1 次，早餐前",
    "imageData": "data:image/jpeg;base64,AAAA",
    "archived": false,
    "createdAt": "2026-10-01T09:30:00"
  },
  {
    "id": "med_m3k3b2",
    "name": "氨氯地平片",
    "dosage": "5mg / 次",
    "frequency": "每日 1 次，晨服",
    "imageData": null,
    "archived": true,
    "createdAt": "2026-10-03T18:10:00"
  }
]
```

#### 7.2.3 `chealth.symptomLogs`

```json
[
  {
    "id": "sym_m3k4c1",
    "diseaseId": "dis_m3k2a1",
    "severity": 4,
    "description": "早餐后上腹隐痛，持续约 20 分钟",
    "recordedAt": "2026-10-29T08:40"
  },
  {
    "id": "sym_m3k4c2",
    "diseaseId": "dis_m3k2a1",
    "severity": 2,
    "description": "午后轻微反酸",
    "recordedAt": "2026-10-29T14:10"
  }
]
```

#### 7.2.4 `chealth.dietLogs`

```json
[
  {
    "id": "diet_m3k5d1",
    "mealType": "breakfast",
    "content": "小米粥、水煮蛋、清炒时蔬",
    "note": "少量多餐",
    "recordedAt": "2026-10-29T07:35",
    "tabooTags": []
  },
  {
    "id": "diet_m3k5d2",
    "mealType": "lunch",
    "content": "清蒸鱼、米饭、冬瓜汤",
    "note": "",
    "recordedAt": "2026-10-29T12:20",
    "tabooTags": []
  },
  {
    "id": "diet_m3k5d3",
    "mealType": "dinner",
    "content": "麻辣香锅（少量）",
    "note": "聚餐，已尽量控制",
    "recordedAt": "2026-10-29T18:50",
    "tabooTags": ["辛辣", "油腻"]
  }
]
```

#### 7.2.5 `chealth.sleepLogs`

```json
[
  {
    "id": "sleep_m3k6e1",
    "bedTime": "2026-10-28T23:20",
    "wakeTime": "2026-10-29T06:40",
    "sleepDate": "2026-10-28",
    "durationMinutes": 440,
    "rating": 4,
    "note": "夜间醒了一次"
  },
  {
    "id": "sleep_m3k6e2",
    "bedTime": "2026-10-29T23:50",
    "wakeTime": "2026-10-30T07:10",
    "sleepDate": "2026-10-29",
    "durationMinutes": 440,
    "rating": 5,
    "note": ""
  }
]
```

#### 7.2.6 `chealth.medicationCheckins`

```json
[
  {
    "id": "chk_m3k7f1",
    "date": "2026-10-28",
    "items": [
      { "medicineId": "med_m3k3b1", "taken": true },
      { "medicineId": "med_m3k3b2", "taken": true }
    ]
  },
  {
    "id": "chk_m3k7f2",
    "date": "2026-10-29",
    "items": [
      { "medicineId": "med_m3k3b1", "taken": true },
      { "medicineId": "med_m3k3b2", "taken": false }
    ]
  }
]
```

说明：第二条记录中的 `med_m3k3b2` 已归档，但历史打卡保留该项；这正是“归档不删除、历史不改写”的落点。

#### 7.2.7 `chealth.garden`

```json
{
  "growthPoints": 168,
  "water": 52,
  "status": "thirsty",
  "wiltCount": 1,
  "lastSettleDate": "2026-10-29",
  "lastRecordDate": "2026-10-29",
  "lastWaterDate": "2026-10-29",
  "waterCountToday": 1,
  "waterStreak": 1
}
```

#### 7.2.8 `chealth.waterWallet`

```json
{
  "balance": 12,
  "date": "2026-10-29",
  "earnedToday": 5,
  "sources": ["home", "symptom", "diet", "sleep", "checkin"]
}
```

#### 7.2.9 `chealth.settings`

```json
{
  "theme": "green",
  "sleepTargetHours": 7,
  "plantType": "sunflower"
}
```

### 7.3 首次启动默认值

C02 `ensureDefaults()` 只补齐缺失键，不覆盖已有值；日期型默认值使用 `U02.todayKey()`。

| 键 | 默认值 |
|---|---|
| `chealth.diseases` | `[]` |
| `chealth.medicines` | `[]` |
| `chealth.symptomLogs` | `[]` |
| `chealth.dietLogs` | `[]` |
| `chealth.sleepLogs` | `[]` |
| `chealth.medicationCheckins` | `[]` |
| `chealth.garden` | `growthPoints=0`、`water=60`、`status="healthy"`、`wiltCount=0`、`lastSettleDate=今天`、`lastRecordDate=今天`、`lastWaterDate=null`、`waterCountToday=0`、`waterStreak=0` |
| `chealth.waterWallet` | `balance=0`、`date=今天`、`earnedToday=0`、`sources=[]` |
| `chealth.settings` | `theme="green"`、`sleepTargetHours=7`、`plantType="sunflower"` |

首启花园水分 60、`lastRecordDate=今天`，使新用户首屏为「健康」状态；这是需求 6.1 明确规定的初始条件。

### 7.4 读写事务与回滚

单键写入由 C02 自行快照/恢复；跨键写入由调用方组织。C13 的 `water` 与 `settle` 是两处典型跨键事务（花园 + 水滴）：

```js
const g0 = C02.snapshot('chealth.garden');
const w0 = C02.snapshot('chealth.waterWallet');
try {
  C02.write('chealth.garden', nextGarden);
  C02.write('chealth.waterWallet', nextWallet);
} catch (error) {
  C02.restore('chealth.garden', g0);
  C02.restore('chealth.waterWallet', w0);
  throw error;
}
```

事务规则：

1. 先完成全部内存计算与校验，再开始写盘；任何校验失败不得先写一半。
2. 写入顺序固定为“先主数据、后账户数据”或“先花园、后水滴”；失败时按逆序恢复。
3. 同一操作重复提交时，C13 以 `lastSettleDate`、`waterCountToday`、E09 `date` 做幂等判断，避免重复发放或重复扣减。
4. 保存打卡只写一个键；同日再次保存覆盖同一条 E06，不新增重复记录。
5. 跨日结算会同时重置水滴的当日计数（9.7.3 规则 7），因此 `settle` 不得只写 `chealth.garden`，必须与 `chealth.waterWallet` 一起提交。
6. **软上限前置校验**：`write()` 序列化后先算「写入后的九键总量」，超过 5MB 软上限就直接拒绝（错误码 `QUOTA`），不等到 `setItem` 抛错才回滚。理由是浏览器给 `file://` 的配额往往大于 5MB，只靠异常兜底会让用户一路写到 8–10MB 才失败。已超限的库仍允许写入更小的值，否则清理时反而写不进去；`restore` 走底层 `writeRaw`，不受这条限制，否则回滚本身会被拦下。

> 写入失败时 C02 通过 `onError(fn)` 通知订阅者（`main.js` 注册为一条 danger Toast），数据层不碰 DOM。之所以不用 `window.onerror`：`file://` 下 error 事件拿不到 `error` 对象，而且「预期内的写入失败」不该走未捕获异常这条路。

### 7.5 容量估算与图片配额

| 项目 | 估算 | 说明 |
|---|---|---|
| 3000 条日志/打卡记录 | 约 0.9MB | 按平均 0.3KB/条 |
| 20 张药品图片 | 约 2.7MB | 二进制 100KB × base64 膨胀约 1.33 |
| 慢病、药品、设置、花园、水滴 | 约 0.01MB | 单例与少量条目 |
| 合计 | 约 3.6MB | 约为 5MB 配额的 72% |
| 预警阈值 | 4MB（约 80%） | 设置页显示占用条；写入前提示 |

图片规则：

1. 输入接受 JPG、PNG、WEBP；不接受 SVG，避免脚本型图片。
2. Canvas 重绘为 JPEG，**最长边 720px**，质量从 0.82 起；输出统一 `data:image/jpeg;base64,`。
3. 以解码后二进制 ≤100KB 为硬上限；base64 字符串约 ≤136KB。
4. 超限时按 0.82 → 0.72 → 0.62 → 0.52 → 0.42 → 0.34 逐档降质，**不缩边长**——缩边会把药盒上的用法用量糊掉，降质只是变噪；六档仍超限则拒绝并提示换一张更小的图。
5. 替换图片时先压缩新图，成功后再覆盖旧值；移除图片写 `null`，不保留临时数据。
6. 实测（1440×900 视口）：1186KB 高熵 JPEG → 97KB / 31ms；2104KB 高熵 PNG → 69KB / 48ms；2400×1600 平滑 JPEG → 4KB / 23ms，均在一次交互内完成。

> 浏览器实际配额可能按 UTF‑16 计算，且不同版本存在差异；因此容量估算只作为预警，最终以 C02 写入异常回滚为兜底。

### 7.6 结构校验与异常恢复

| 异常 | 检测 | 处理 | 用户感知 |
|---|---|---|---|
| 键缺失 | `getItem === null` | 写入默认值 | 无（首次启动正常） |
| JSON 解析失败 | `JSON.parse` 抛错 | 返回 fallback；本次会话不覆盖；标记异常 | Toast「本地数据异常，已使用默认值」 |
| 顶层类型错误 | 数组键不是数组、单例键不是对象 | 同上 | 同上 |
| 单条记录缺必填字段 | 实体 `fromJSON` 校验 | 可补齐的补默认；缺 id/name 等不可修复项在本次会话隐藏，原数据保留 | 设置页/控制台提示异常条数 |
| 数值越界 | 实体 `validate` | 单例字段回退默认；数组条目隐藏 | 同上 |
| 写入超限 | `QuotaExceededError` | 恢复写入前字符串；丢弃本次内存变更 | Toast「存储空间不足，本次操作已回滚」 |
| 图片超限 | 压缩后仍 >100KB | 拒绝保存图片，表单保留其他字段 | 字段错误「图片压缩后仍超过 100KB」 |
| 跨日 | `todayKey` 变化 | E09 当日计数清零；E08 按日结算 | 首页日期与花园刷新 |
| 多标签页写入 | `storage` 事件 | 失效缓存；当前视图重绘 | Toast「数据已在其他标签页更新」 |

恢复原则：**优先保留原始数据，不自动覆盖**。解析异常时只影响本次渲染，用户下一次主动写入该键时才以新值替换；这样可避免一次解析失败导致全部历史被默认值覆盖。

### 7.7 持久化边界与隐私

| 内容 | 是否持久化 | 说明 |
|---|---|---|
| 九个 `chealth.*` 键 | 是 | 唯一持久化数据 |
| 健康指数、周指标、图表序列 | 否 | 每次读取时计算 |
| 花园阶段、状态视图 | 否 | 阶段由成长值推导；状态本体在 E08 |
| 历史分组、打卡摘要 | 否 | 由 C10 在内存组装 |
| 路由、滚动位置、弹窗状态 | 否 | 仅当前会话 |
| 搜索候选、图片预览 | 否 | 仅内存 |
| 主题、目标睡眠、植物品种 | 是 | 存于 `chealth.settings` |

隐私与边界：

1. 默认本地模式不发起非本地请求。远程问答经用户确认后，向指定 HTTPS 接口发送健康摘要和本次远程会话的近期消息，拒绝重定向。本地对话不进入远程会话。
2. localStorage 为同源明文存储；同一浏览器同一配置文件的用户可读取。系统不承诺加密，关于页明确提示“请勿在公共电脑记录敏感健康信息”。
3. 设置提供 JSON 备份、导入和清空。导入在覆盖前校验记录，确认后按键写入。接口配置排除在备份之外，导入保留本机配置。
4. 图片统一转 JPEG base64，不接受 SVG/HTML，降低 XSS 与脚本注入风险；所有用户文本以 `textContent` 写入 DOM，不拼接 `innerHTML`。

---

## 8 UI 页面设计概要

### 8.1 温柔治愈设计语言

关键词：**安静、温柔、生活化、可持续**。不走医院式的蓝白冷调，也不做健身 App 的高饱和激励；用奶油底、低饱和绿与雾蓝、柔和毛玻璃、弱阴影与大圆角，把“每天记一次”变成不费力的事。

四条取向：

1. **像家居而不是诊室**：底色偏暖，大面积不用纯白；卡片像纸片与磨砂玻璃，弹窗像一张浮起的纸。
2. **装饰低对比、内容高对比**：正文 9.2:1，次要文字 5.3:1，弱文字 4.7:1——三层都过 AA。弱文字用于计数、分组标题与占位符这类真信息，只是不用于正文与免责声明。
3. **植物是主角**：首页视觉焦点是植物而非分数环；分数用克制的字号与色彩，避免“打分焦虑”。
4. **动效只做呼吸**：140–360ms，只用于悬停、弹层、浇水与打卡反馈；尊重 `prefers-reduced-motion`。

#### 8.1.1 色彩

| 语义 | 晨雾绿 `green`（默认） | 云朵蓝 `blue` | 用途 |
|---|---|---|---|
| 页面底色 | `#FBF8F3` | `#F7F9FC` | 全局 canvas |
| 实心表面 | `#FFFEFB` | `#FDFEFF` | 弹窗、输入框、Toast |
| 雾面次级 | `#F4F2EB` | `#EEF2F6` | 分组底、空状态底 |
| 主色 | `#7E9B88` | `#829FB8` | 主按钮、选中态、指数环 |
| 主色深 | `#506B59` | `#4D687D` | 悬停、强调文字、可点文字（在 `--accent-soft` 上 4.9:1） |
| 主色浅 | `#E4ECE3` | `#E2EBF2` | 选中底、图标底、Chip |
| 正文 | `#3E4641` | `#3F4650` | 标题与正文，9.2:1 |
| 次要文字 | `#5A615C` | `#59616A` | 说明、时间、单位；最差背景 5.3:1 |
| 弱文字 | `#696E68` | `#666D74` | 计数、分组标题、占位符；最差背景 4.7:1 |
| 暖色 | `#B18B51` | `#A98657` | 提醒、预警、星级（图形与填充） |
| 暖色墨 | `#7F643A` | `#7F6441` | 暖色作小字文字时换此档（暖底上 4.8:1） |
| 信息色 | `#708DA2` | `#65879F` | 睡眠、饮水等中性状态（图形与填充） |
| 信息墨 | `#556B7B` | `#516C7F` | 信息色作小字文字时换此档（信息底上 4.8:1） |
| 玫红 | `#C58F86` | `#9B8FB7` | 症状语义的图标底与描边 |
| 玫红墨 | `#825E58` | `#6C6480` | 玫红作小字文字时换此档 |
| 危险 | `#905850`；深 `#7F4A41` | `#8A5C56`；深 `#7C4943` | 删除、错误提示；浅底小字取深色档 |
| 玻璃描边 | `rgba(255,255,255,.68)` | `rgba(255,255,255,.72)` | 玻璃卡片高光边 |

色彩约束：

1. 危险色只用于删除、错误与“需关注”；浅底上的文字取 `--danger`（4.8:1）或 `--danger-strong`（5.9:1），不拿原色直接压白底。
2. 指数等级用颜色、文字、分数三重表达；颜色取 9.4 的令牌值（鼠尾草绿 / 雾蓝 / 暖砂 / 陶土红），不用高饱和原色。
3. 三层文字都 ≥4.5:1，取值是按**最差背景**（雾面 `--surface-muted`、选中底 `--accent-soft`）反推的；改令牌必须重跑 `tools/tests/test-matrix.mjs` 的对比度抽样。
4. 品牌色的纯色版（`--warm` / `--info` / `--secondary`）只用于图形、描边、填充与大色块；一旦当文字用就换 `-ink` 档。这条区分让插画的柔和度与文字的可读性互不牵制。
5. 三线图表固定语义：睡眠雾蓝、不适暖砂、指数鼠尾草绿；颜色全部读 CSS 变量，切主题随令牌变化。
6. 不用纯黑 `#000` 作正文色，不用纯白 `#FFF` 铺满背景。

#### 8.1.2 字体与排版

| 层级 | 字号/行高 | 字重 | 用途 |
|---|---|---|---|
| 展示数字 | `clamp(40px, 4.2vw, 58px)` / 1.12 | 500–600 | 指数、睡眠时长 |
| 页面标题 | `clamp(26px, 2.2vw, 32px)` / 1.35 | 600 | 页头标题 |
| 区块标题 | 22px / 1.35 | 600 | 卡片组标题 |
| 卡片标题 | 17px / 1.4 | 600 | 卡片头部 |
| 正文 | 15px / 1.75 | 400 | 列表、说明、表单值 |
| 辅助 | 13px / 1.6 | 400 | 时间、单位、计数 |
| 说明 | 12px / 1.6，字距 .06em | 500 | 分组标签、角标 |

字体栈：`"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, -apple-system, sans-serif`；数字使用 `font-variant-numeric: tabular-nums`。不引用在线字体；正文最小 15px，说明文字最小 12px，不出现 10px 以下文字（交付图另按 8pt 下限约束）。

#### 8.1.3 几何、材质与动效

| 令牌 | 值 | 用途 |
|---|---|---|
| 间距阶梯 | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 | 4px 基准 |
| 大卡圆角 | 22px | 首页合并卡、设置分组卡 |
| 卡片圆角 | 18px | 常规卡片、弹窗 |
| 控件圆角 | 14px | 输入框、按钮、Chip |
| 胶囊 | 999px | 状态标签、分段控件、Tab |
| 阴影 | `0 2px 12px rgba(67,60,48,.035)` 静置 / `0 10px 36px rgba(67,60,48,.055)` 卡片 / `0 18px 54px rgba(67,60,48,.09)` 浮层 | 弱阴影，不用阴影替代层级 |
| 聚焦外圈 | `0 0 0 4px rgba(126,155,136,.18)` | 键盘与输入聚焦 |
| 时长 | 140ms 悬停 / 220ms 弹层 / 360ms 浇水 | 统一节奏 |

材质分三级（`css/glass.css`）：

| 层级 | 用途 | 参数 |
|---|---|---|
| G1 导航 | 侧栏、页头、底部 Tab | `blur(20px)`、饱和度 125%、半透明白 46–50%、1px 高光边 |
| G2 内容 | 卡片、摘要卡、图表卡 | `blur(14px)`、白 62–65% |
| G3 实心雾面 | 弹窗、输入框、Toast、移动快速面板 | 无 `backdrop-filter`，白 96–97% + 轻阴影 |

降级顺序：

1. `prefers-reduced-transparency: reduce` → G1/G2 全部转 G3，文字对比度只升不降。
2. 不支持 `backdrop-filter`（特性检测）→ G1/G2 转高不透明实色，保留描边与阴影。
3. 宽度 ≤1023px → 模糊降到 10px，避免移动端滚动掉帧。
4. `prefers-reduced-motion: reduce` → 过渡压到 1ms，仅保留透明度变化，关闭植物摆动与环图填充。

### 8.2 全局布局

三档外壳（`css/shell.css`），组件语言两端一致，只换容器：

```text
≥1280px                          1024–1279px                  ≤1023px
┌──────────┬──────────────┐      ┌────┬──────────────┐        ┌──────────────────┐
│ 品牌      │ 页头：标题+日期│      │ 图 │ 页头          │        │ 吸顶页头 标题+主题 │
│ 总览      │              │      │ 标 │              │        ├──────────────────┤
│  首页     │  内容 1200px  │      │ 栏 │  内容单栏     │        │                  │
│ 记录      │  主卡 + 侧卡   │      │ 84 │  双列小卡     │        │  单栏卡片         │
│  症状     │              │      │    │              │        │                  │
│  饮食     │              │      │    │              │        │                  │
│  睡眠     │              │      │    │              │        ├──────────────────┤
│ 台账      │              │      │    │              │        │ 首页 历史 ＋ 记录 我的│
│ 回顾      │              │      │    │              │        └──────────────────┘
│ 系统      │              │      └────┴──────────────┘
└──────────┴──────────────┘
```

布局规格：

| 项 | 规格 |
|---|---|
| 侧栏（≥1280） | 240px，距视口 16px 悬浮，22px 圆角，G1 玻璃；品牌区高 72px，导航项高 44px |
| 图标栏（1024–1279） | 84px，仅图标 + 悬停 tooltip；当前项主色浅底 + 左侧 3px 竖条 |
| 移动外壳（≤1023） | 吸顶页头 56px（G1）+ 底部 Tab 64px（G1，含 `env(safe-area-inset-bottom)`） |
| 内容区 | 最大 1200px；桌面内边距 24px，移动 16px；移动端底部留出 Tab 高度 |
| 栅格 | 桌面 12 列、间距 20px；主卡 7–8 列、侧卡 4–5 列；平板与手机单栏 |
| 触控目标 | 可点区域 ≥44×44px；移动 Tab 与圆形按钮同样满足 |
| 滚动 | 桌面仅内容区滚动；移动整页滚动，Tab 固定 |
| 层级 | 背景 −2、颗粒 −1、内容 0、吸顶 20、导航 30、遮罩 50、Toast 70 |

导航分组（九个入口）：总览（首页）；记录（症状、饮食、睡眠）；台账（慢性病、药品）；回顾（历史与趋势）；系统（设置、关于）。

移动端底部 Tab 只放四个高频入口（首页、历史、记录、我的），中间「＋」打开快速记录面板；面板含症状 / 饮食 / 睡眠 / 打卡四个入口，G3 实心雾面底部抽屉，不新增路由，选择后进入对应表单弹窗，关闭回到原路由。

### 8.3 九个页面设计

#### 8.3.1 `#/home` 首页仪表盘

```text
┌ 首页仪表盘                              2026-10-29 周四   [78 良] ┐
│ ┌───────────────────────────────┬──────────────────────────────┐ │
│ │ 健康指数 + 健康花园（合并卡）   │ 今日服药打卡                  │ │
│ │  ◯ 78 良  连续达标 3 天        │ 今日 / 昨日         1/2      │ │
│ │  ▓▓▓▓▓ 饮食 25                │ ☑ 奥美拉唑 20mg              │ │
│ │  ▓▓▓░░ 忌口 10                │ ☐ 氨氯地平 5mg               │ │
│ │  ▓▓▓▓▓ 睡眠 25                │ [保存打卡]                   │ │
│ │  ▓▓░░░ 服药 10                │                              │ │
│ │  🌻 口渴 · 水分 52/100          │                              │ │
│ │  [浇水 +30]  水滴 12 · 今日 1/3 │                              │ │
│ └───────────────────────────────┴──────────────────────────────┘ │
│ ┌ 症状 2 条 ┐ ┌ 饮食 3/3 ┐ ┌ 睡眠 7h20m ┐ ┌ 打卡 1/2 ┐          │
│ └───────────┘ └──────────┘ └────────────┘ └─────────┘          │
│ ┌ 本周有效 5 天 ┐ ┌ 平均睡眠 7.1h ┐ ┌ 平均不适 3.2 ┐ ┌ 依从 4 天 ┐│
│ └───────────────┘ └───────────────┘ └─────────────┘ └───────────┘│
│ 快捷入口：慢病 · 症状 · 饮食 · 药品 · 睡眠 · 打卡 · 历史 · 设置 · 关于 │
└──────────────────────────────────────────────────────────────────┘
```

- **布局**：首屏 7:5 两栏，左栏为指数卡、右栏为花园卡（两张卡同处首屏，视觉上连成一整块）；第二行左为打卡卡、右为今日概览卡；第三行是横跨整行的本周四项指标；最下方是 3×3 快捷入口。首页的页头标题由问候语承担，`<h1>` 只保留给屏幕阅读器与路由聚焦。
- **核心组件**：`ScoreRing`、`DimensionBar`、`PlantScene`、`WaterBar`、`WaterButton`、`CheckinPanel`、`StatTile`、`WeeklyMetricCard`、`QuickEntryTile`。
- **数据**：C11 `calcDaily/calcWeekly/calcStreak`、C13 `onHomeEnter/grantForIndex` 返回的 V06、C09 `CheckinSummary`；只在进入首页时计算，切路由返回时重算。
- **口径说明**：睡眠记录的归属日等于入睡日（4.2.4），所以「昨夜睡眠」查昨天、今日指数的睡眠维度按今天入睡的记录算；指数卡底部有一句说明，避免用户以为漏算。
- **交互**：勾选打卡项后点“保存打卡”；浇水按钮在余额不足或次数用尽时禁用，并在按钮下方写明原因；快捷入口直接跳转。
- **空状态**：无任何记录且无在服药品时，指数卡底部显示“添加第一份慢病档案 / 先记一条症状”；无药品时打卡卡显示“还没有在服的药品”与去添加的按钮；新用户花园为种子阶段、水分 60、状态健康。
- **视觉**：左栏大卡为奶油底 + 极浅绿光晕（`--accent-faint` → `--surface-solid`），植物是视觉焦点；指数环随等级换色，四维条用 `--accent` 到 `--accent-soft` 渐变；打卡卡用 G2 玻璃，不抢主卡。

#### 8.3.2 `#/disease` 慢性病管理

```text
┌ 慢性病管理  3 项未归档                         [+ 新增慢病] ┐
│ 说明：仅显示未归档条目；归档后历史记录仍保留。              │
│ ┌──────────────────────────┐ ┌──────────────────────────┐ │
│ │ ▎慢性胃炎                 │ │ ▎高血脂                 │ │
│ │  [辛辣] [油腻] [生冷]     │ │  [高糖] [高脂]           │ │
│ │  创建于 2026-10-01        │ │  创建于 2026-10-12       │ │
│ │  [编辑]        [归档]     │ │  [编辑]        [归档]    │ │
│ └──────────────────────────┘ └──────────────────────────┘ │
└────────────────────────────────────────────────────────────┘
```

- **布局**：页头工具条 + 两列卡片网格；底部留白，不固定分页（条目少）。
- **核心组件**：`PageHeader`、`DiseaseCard`、`TagChip`、`FormDialog`、`TagEditor`、`ConfirmDialog`。
- **交互**：新增/编辑弹窗；标签输入回车添加、点击 × 删除，实时计数 0/10；归档二次确认，说明“历史记录保留”。
- **空状态**：居中插画 + “还没有慢病档案” + 新增按钮。
- **视觉**：卡片左侧 4px 主色浅条；标签用 `--accent-soft` 底 + `--accent-strong` 字；归档为幽灵危险按钮，仅文字与图标。

#### 8.3.3 `#/symptom` 症状日志

```text
┌ 症状日志  今日 2 条 · 平均 3.0 分              [+ 记录症状] ┐
│ 2026-10-29                                                 │
│ ● 08:40  慢性胃炎  [4/10]  早餐后上腹隐痛，持续约 20 分钟   │
│ │                          [编辑] [删除]                  │
│ ● 14:10  慢性胃炎  [2/10]  午后轻微反酸                    │
│ │                          [编辑] [删除]                  │
│ 2026-10-28                                                 │
│ ● 19:30  慢性胃炎  [5/10]  晚餐后胀痛                      │
└────────────────────────────────────────────────────────────┘
```

- **布局**：页头摘要 + 按日期分组的时间线；左侧竖线连接时间点，记录卡在右侧。
- **核心组件**：`PageHeader`、`TimelineGroup`、`SeverityBadge`、`RecordCard`、`FormDialog`。
- **交互**：新增/编辑弹窗包含慢病下拉（仅未归档）、1–10 滑块 + 数字输入、描述计数 0/50、日期时间；删除二次确认。
- **空状态**：无慢病时整页空状态“先添加慢病，才能记录症状”；有慢病无记录时显示“今天还没有不适记录”。
- **视觉**：分值徽章按 1–3 `--success-soft`、4–6 `--warm-soft`、7–10 `--danger-soft` 浅底深字，不做高饱和填充；时间线圆点为 8px 主色圆点。

#### 8.3.4 `#/diet` 饮食记录

```text
┌ 饮食记录  今日 3/3 餐                       [+ 记录饮食] ┐
│ 今日餐次： [✓ 早餐] [✓ 午餐] [✓ 晚餐] [○ 加餐]           │
│ 2026-10-29                                               │
│ ┌ 早餐 07:35 ─────────────────────────────────────────┐ │
│ │ 小米粥、水煮蛋、清炒时蔬          无忌口             │ │
│ │ 备注：少量多餐                     [编辑] [删除]     │ │
│ └─────────────────────────────────────────────────────┘ │
│ ┌ 晚餐 18:50 ─────────────────────────────────────────┐ │
│ │ 麻辣香锅（少量）        [辛辣] [油腻]                │ │
│ │ 备注：聚餐，已尽量控制             [编辑] [删除]     │ │
│ └─────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```

- **布局**：页头 + 今日餐次胶囊条 + 按日期分组的饮食卡列表。
- **核心组件**：`MealSummary`、`MealBadge`、`TagChip`、`RecordCard`、`FormDialog`、`SegmentedControl`。
- **交互**：餐次分段选择；内容 0/50、备注 0/100 计数；忌口标签多选（来源为未归档慢病标签并集，已归档标签不出现）；时间默认当前。
- **空状态**：今日无记录时显示“从早餐开始记录”+ 快捷按钮；无慢病时忌口区提示“添加慢病后可勾选忌口标签”。
- **视觉**：四餐次用低饱和的暖黄、暖杏、雾蓝、薄荷浅底（均由令牌派生）；忌口标签用 `--warm-soft` 暖砂浅底，不用红色。

#### 8.3.5 `#/medicine` 药品台账

```text
┌ 药品台账  2 种在服   [搜索药品名称/别名/拼音......] [+ 手动新增] ┐
│ ┌ 今日服药打卡  今日 | 昨日              1/2  [保存打卡] ┐ │
│ │ ☑ 奥美拉唑肠溶胶囊  20mg / 次  每日 1 次              │ │
│ │ ☐ 氨氯地平片        5mg / 次   每日 1 次              │ │
│ └────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────┐ ┌──────────────────────┐         │
│ │ [图] 奥美拉唑肠溶胶囊  │ │ [图] 氨氯地平片       │         │
│ │ 20mg / 次             │ │ 5mg / 次              │         │
│ │ 每日 1 次，早餐前      │ │ 每日 1 次，晨服        │         │
│ │ [编辑]      [归档]     │ │ [编辑]      [归档]     │         │
│ └──────────────────────┘ └──────────────────────┘         │
└──────────────────────────────────────────────────────────────┘
```

- **布局**：顶部搜索/新增工具条；其下内嵌 B08 打卡面板；再下为药品卡片两列网格。
- **核心组件**：`SearchBox`、`CandidateList`、`CheckinPanel`、`MedicineCard`、`ImageUploader`、`FormDialog`。
- **交互**：输入 1 字即检索，最多 8 条候选；↑↓ 选择、Enter 填充、Esc 关闭；候选填充名称/用量/频率，仍可编辑；图片上传支持点击/拖放，显示压缩后预览、替换与移除；归档二次确认。
- **空状态**：无药品时“搜索或手动添加第一种药品”；搜索无结果“未找到，可直接手动录入”；台账为空时打卡面板显示“无服药任务”。
- **视觉**：药品缩略图 64×64、10px 圆角；无图时用 `--accent-soft` 药盒图标；标题与用量分层，频率用次要文字；候选浮层 G3 实心雾面 + “演示数据”角标。

#### 8.3.6 `#/sleep` 睡眠记录

```text
┌ 睡眠记录  昨夜 7h20m ★★★★☆                    [+ 记录睡眠] ┐
│ ┌ 昨夜睡眠 ─────────────────────────────────────────────┐ │
│ │   7h 20m        23:20 → 06:40       ★★★★☆            │ │
│ │   入睡日 2026-10-28 · 夜间醒了一次                      │ │
│ └───────────────────────────────────────────────────────┘ │
│ 2026-10-28                                                │
│ ┌ 睡眠 23:20 → 06:40  7h20m  ★★★★☆  [编辑] [删除] ┐     │
│ └──────────────────────────────────────────────────┘     │
└───────────────────────────────────────────────────────────┘
```

- **布局**：页头 + 昨夜睡眠大卡 + 按入睡日期分组的睡眠列表。
- **核心组件**：`SleepSummary`、`DurationDisplay`、`StarRating`、`SleepCard`、`FormDialog`。
- **交互**：表单选择入睡/起床，实时显示时长；起床早于或等于入睡时显示“已按次日计算”的浅蓝提示条；星级 1–5 可键盘操作（按累计点亮，选 4 星即前四颗填色）；备注 0/100。
- **时长上限**：单次睡眠超过 23 小时 59 分时，表单在起床时间下方给红字提示并拒绝保存（错误挂在 `wakeTime` 上）；存量超限记录在「昨夜睡眠」大卡、列表标题与历史时间流里统一显示「**时长待核对**」，该行右侧摘要显示具体原因（“单次睡眠不能超过 24 小时，请检查起床日期”），记录本身不删除、可点开修改，但不计入指数睡眠维度与周均值（D‑30）。
- **默认值**：12:00 之后打开时默认「昨夜 23:30 → 今早 07:00」，12:00 之前以当前时刻为起床时间倒推 7.5 小时，避免白天补记出现「15:55 起床」这类时间（偏差 D‑08）。
- **空状态**：昨夜无记录时“昨夜睡眠还未记录”+ 补录按钮。
- **视觉**：睡眠页用 `--info-soft` 极浅雾蓝局部底，不改全局主题；时长用等宽数字；星级用 `--warm` 描边星，避免高饱和填充。

#### 8.3.7 `#/history` 历史与趋势

```text
┌ 历史与趋势                                                       ┐
│ [开始日期 2026-10-23] — [结束日期 2026-10-29]  [查询] [重置]       │
│ ┌ 趋势  [7 天 | 30 天]    ● 睡眠(h) ● 不适(分) ● 指数          ┐ │
│ │        ╭──╮       ╭──╮                                      │ │
│ │   ─────╯  ╰───────╯  ╰──────  睡眠                          │ │
│ │   ──╮    ╭──╮    ╭──         不适                          │ │
│ │     ╰────╯  ╰────╯           指数                          │ │
│ └──────────────────────────────────────────────────────────────┘ │
│ 2026-10-29    [78 良]   打卡 1/2                                 │
│  ● 08:40 症状 · 慢性胃炎 [4/10] ...                             │
│  ● 07:35 饮食 · 早餐 ...                                        │
│  ● 睡眠 7h20m ...                                               │
│ 2026-10-28    [82 良]   打卡 2/2                                 │
└──────────────────────────────────────────────────────────────────┘
```

- **布局**：筛选卡 + 图表卡 + 按日分组的手风琴列表；组头显示日期、指数胶囊、打卡摘要。
- **核心组件**：`DateRangeFilter`、`ChartCard`、`ChartLegend`、`HistoryGroup`、`IndexChip`、`CheckinSummary`、`RecordRow`。
- **交互**：开始/结束日期校验；查询/重置；7/30 天切换只重算数据并重绘；组头可折叠；点击记录不进入详情，直接展开编辑弹窗（按角色权限）。
- **空状态**：区间无记录时图表区显示“该区间没有可绘制的数据”，列表区显示“没有记录”+ 重置按钮；部分指标缺失时图表保留断点，不显示空状态。
- **视觉**：图表卡高 360px；图例在左上；网格线极浅；指数线略粗并带 8% 绿色面积；组头为浅灰底，指数胶囊按等级配色；记录行左侧用类型图标区分症状/饮食/睡眠/打卡。

#### 8.3.8 `#/settings` 系统设置

```text
┌ 设置                                        2026-11-01 周六    ┐
│ ┌ 外观 ───────────────────────┬ 当前配置 ─────────────────┐ │
│ │ [晨雾绿 ✓ 缩略图] [云朵蓝]    │ 主题     晨雾绿            │ │
│ │ 减弱动效  ○──●   毛玻璃 ●──○ │ 目标睡眠 7.0 小时          │ │
│ └─────────────────────────────┤ 品种     向日葵            │ │
│ ┌ 每日目标睡眠 ───────────────┤ 存储     5.2 KB / 5 MB     │ │
│ │ [−] 7.0 小时 [+]             │                           │ │
│ │ ────────●────────  0.5–14    │ [导出 JSON] [导入]         │ │
│ │ 与目标差 1 分钟内 25 分…      │                           │ │
│ └─────────────────────────────┴───────────────────────────┘ │
│ ┌ 花园品种  绿萝 薄荷 向日葵 生石花 雏菊 ──────────────────┐  │
│ │ 只换形象，成长值与水分沿用                                 │  │
│ └──────────────────────────────────────────────────────────┘  │
│ ┌ 数据与存储  九键占用 / 容量条 / 导出 / 导入 / 清空 ───────┐  │
│ └──────────────────────────────────────────────────────────┘  │
│ 关于本应用 →                                                  │
└──────────────────────────────────────────────────────────────┘
```

- **布局**：桌面双栏（左设置卡 + 右粘性摘要卡）；≤1023 摘要卡移到首屏之后、单栏堆叠。
- **核心组件**：`ThemePreview`、`Switch`、`Stepper`、`RangeSlider`、`PlantPicker`、`StorageMeter`、`ConfirmDialog`、`Toast`。
- **交互**：主题点击即应用并写 E10；“减弱动效”“毛玻璃效果”两个开关即时生效（后者把 G1/G2 转 G3，用于低性能设备）；目标睡眠 0.5–14、步长 0.5，滑杆、加减与常用值三入口同步，到边界按钮禁用；品种切换只换形象；导出下载 JSON，导入按键覆盖并二次确认；清空需输入“删除”。
- **空状态**：无；始终有默认配置。清空后九个键显示“已移除 · 0 B”，占用归零。
- **视觉**：主题卡用迷你页面缩略（侧栏 + 卡片 + 圆点），选中项主色描边 + 右上勾；品种卡 48px 内联 SVG；容量条 <60% 主色、60–80% 暖砂、>80% 危险色。

#### 8.3.9 `#/about` 关于

```text
┌ 关于                                                          ┐
│  [叶片标识]  个人慢性病综合健康日志管理系统   v1.0.0           │
│  纯前端 · 本地存储 · 离线可用                                  │
│  安静记录，长期陪伴 / 先看趋势，再谈改变 / 数据只属于你         │
│ ┌ 为什么做 ────────────────┐ ┌ 能做什么（8 项功能地图）────┐ │
│ └──────────────────────────┘ └─────────────────────────────┘ │
│ ┌ 医疗免责声明（暖杏浅底，视觉权重最高）───────────────────┐ │
│ │ 不提供诊断、用药建议或治疗方案；指数不具临床意义…         │ │
│ └───────────────────────────────────────────────────────────┘ │
│ 项目信息（版本 v1.0.0 / 运行方式 / 数据存储）                    │
└──────────────────────────────────────────────────────────────┘
```

- **布局**：Hero + 三条取向 + 为什么做 + 功能地图（4 列 × 2 行）+ 项目信息 + 五条免责声明（通栏）；不再设右侧粘性栏。
- **核心组件**：`BrandMark`、`Badge`、`InfoCard`、`DisclaimerCard`、`Timeline`。
- **交互**：只读；免责声明全文可见、不折叠；不提供清空数据入口（在设置页）。
- **视觉**：Hero 用晨雾绿/云朵蓝柔和渐变 + 玻璃底；免责声明用 `--warm-soft` 底 + `--apricot-300` 描边（蓝主题下不发紫）；正文限宽 760px。

#### 8.3.10 页面与视觉产物对照

| 路由 | 预览文件 | 状态 |
|---|---|---|
| `#/home` | `tools/home-preview.html` | 已实现 |
| `#/symptom`、`#/diet`、`#/sleep` | `tools/record-forms-preview.html` | 已实现（三类同页切换） |
| `#/history` | `tools/history-preview.html` | 已实现 |
| `#/settings` | `tools/settings-preview.html` | 已实现 |
| `#/about` | `tools/about-preview.html` | 已实现 |
| `#/disease`、`#/medicine` | — | 待补；复用 `components.css` 的卡片、Chip、弹窗，随视图迁移落地 |

预览页不写 localStorage，数据为内存演示；正式视图迁入 `js/views/` 后保留，作为视觉回归基准。`index.html` 已接入首页、设置、关于三个视图，其余六页为占位并明确写出「尚未接入」。

### 8.4 共享组件库

| 组件 | 使用页面 | 关键状态 | 说明 |
|---|---|---|---|
| `AppShell` | 全局 | 三档外壳 | 侧栏 / 图标栏 / 移动页头 + 底部 Tab；内容插槽与 Toast 容器 |
| `SidebarNav` | 全局 | 当前 / 悬停 / 收起 | 五个分组、九个入口、`aria-current` |
| `BottomTabBar` | ≤1023 | 当前 / 安全区 | 四入口 + 中间「＋」，高 64px |
| `QuickRecordSheet` | ≤1023 | 关闭 / 打开 | G3 底部抽屉，四个记录入口，不占路由 |
| `PageHeader` | 除首页外 | 默认 / 带操作 | 标题、说明、主操作 |
| `GlassPanel` | 全局 | G1 / G2 / G3 | 玻璃容器，统一描边、高光与降级 |
| `Card` | 全局 | 默认 / 悬停 / 选中 | 18px 圆角、1px 柔边、弱阴影 |
| `StatTile` | 首页 | 默认 / 空 | 标签、值、单位、辅助说明 |
| `ScoreRing` | 首页 | 四等级 | SVG 环、中心分数、等级胶囊 |
| `DimensionBar` | 首页 | 0–25 | 四维进度条，最大 25 |
| `PlantScene` | 首页、设置 | 5 品种 × 4 阶段 × 4 状态 | 内联 SVG，按品种/阶段/状态组合 |
| `WaterBar` | 首页 | 0–100 | 水分条 + 数值 + 状态色 |
| `CheckinPanel` | 首页、药品页 | 今日 / 昨日、未保存、无任务 | 清单、进度、保存按钮 |
| `TimelineGroup` | 症状 / 饮食 / 睡眠 / 历史 | 展开 / 折叠 | 日期分组、左侧时间线 |
| `TagChip` | 慢病 / 饮食 / 历史 | 默认 / 可删除 / 忌口 | 浅底胶囊，支持 × |
| `SegmentedControl` | 饮食 / 打卡 / 图表 | 选中 / 禁用 | 餐次、日期、7/30 天 |
| `FormField` | 全部表单 | 默认 / 聚焦 / 错误 / 禁用 | 标签、控件、字数、错误文案 |
| `FormDialog` | 慢病 / 症状 / 饮食 / 药品 / 睡眠 | 新建 / 编辑 / 提交中 / 错误 | 560px，G3 实心雾面，粘性底栏，Esc 关闭 |
| `SearchBox` | 药品 | 默认 / 聚焦 / 加载 / 无结果 | 1 字检索、↑↓、Enter、Esc |
| `ImageUploader` | 药品 | 空 / 预览 / 压缩中 / 超限 | 点击 / 拖放、预览、移除 |
| `StarRating` | 睡眠 | 1–5、只读 | 键盘可达，星形描边 |
| `Switch` | 设置 | 开 / 关 | 减弱动效、毛玻璃效果 |
| `ThemePreview` | 设置 | 选中 / 未选 | 迷你页面缩略 + 勾选角标 |
| `PlantPicker` | 设置 | 五选一 | 48px 内联 SVG，只换形象 |
| `StorageMeter` | 设置 | 正常 / 预警 / 超限 | 九键占用、容量条、导出导入清空 |
| `DisclaimerCard` | 关于 | 默认 | 暖杏浅底，五条全文不折叠 |
| `Toast` | 全局 | 成功 / 错误 / 信息 | 右上角（移动端顶部），2–3 秒，`aria-live` |
| `EmptyState` | 九个页面 | 插画 / 标题 / 说明 / 按钮 | 统一空状态模板 |
| `ConfirmDialog` | 删除 / 归档 / 清空 / 离开 | 默认 / 危险 | 说明后果，默认焦点在取消 |
| `ChartCard` | 历史 | 7/30、空数据 | 图表容器 + 图例 + 空状态遮罩 |
| `ChartTooltip` | 历史 | 悬停 / 聚焦 | 跟随数据点，支持键盘 `focusin` |

### 8.5 主题变量

令牌分两层：`css/tokens.css` 先定义与主题无关的几何、字体、模糊与动效，再在 `[data-theme]` 下定义色彩。主题键为 `green`（晨雾绿，默认）与 `blue`（云朵蓝），与 E10 的 `theme` 一致。

```css
/* 第一层：与主题无关 */
:root {
  --font-sans: "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif;
  --radius-control: 14px; --radius-card: 18px; --radius-card-lg: 22px;
  --shadow-rest: 0 2px 12px rgba(67, 60, 48, .035);
  --shadow-card: 0 10px 36px rgba(67, 60, 48, .055);
  --blur-nav: 20px; --blur-card: 14px; --blur-mobile: 10px;
  --duration-fast: 140ms; --duration-normal: 220ms; --duration-slow: 360ms;
  --content-max: 1200px; --sidebar-width: 240px;
  --sidebar-compact: 84px; --touch-target: 44px;
}

/* 第二层：晨雾绿（默认） */
:root,
[data-theme="green"] {
  --canvas: #FBF8F3;  --surface-solid: #FFFEFB;  --surface-muted: #F4F2EB;
  --text-primary: #3E4641;  --text-secondary: #5A615C;  --text-faint: #696E68;
  --accent: #7E9B88;  --accent-strong: #506B59;  --accent-soft: #E4ECE3;
  --warm: #B18B51;  --warm-ink: #7F643A;  --warm-soft: #F6EDDE;
  --info: #708DA2;  --info-ink: #556B7B;  --info-soft: #E9F0F4;
  --secondary: #C58F86;  --secondary-ink: #825E58;  --secondary-soft: #F5E8E4;
  --danger: #905850;  --danger-strong: #7F4A41;  --danger-soft: #F6E8E4;
  --glass-nav-bg: rgba(255, 254, 251, .46);
  --glass-card-bg: rgba(255, 254, 251, .62);
  --glass-solid-bg: rgba(255, 254, 251, .96);
}

/* 第二层：云朵蓝（文字与底色同步换温，不是简单换主色） */
[data-theme="blue"] {
  --canvas: #F7F9FC;  --surface-solid: #FDFEFF;  --surface-muted: #EEF2F6;
  --text-primary: #3F4650;  --text-secondary: #59616A;  --text-faint: #666D74;
  --accent: #829FB8;  --accent-strong: #4D687D;  --accent-soft: #E2EBF2;
  --warm: #A98657;  --warm-ink: #7F6441;  --warm-soft: #F6EEE3;
  --info: #65879F;  --info-ink: #516C7F;  --info-soft: #E7EFF5;
  --secondary: #9B8FB7;  --secondary-ink: #6C6480;  --secondary-soft: #EFEDF6;
  --danger: #8A5C56;  --danger-strong: #7C4943;  --danger-soft: #F5EAE8;
  --glass-nav-bg: rgba(253, 254, 255, .5);
  --glass-card-bg: rgba(253, 254, 255, .65);
  --glass-solid-bg: rgba(253, 254, 255, .97);
}
```

规则：

1. 主题切换只改 `document.documentElement.dataset.theme`，并写入 E10；不重建 DOM、不刷新页面。
2. 页面样式只能消费令牌，不出现硬编码色值；新增语义色先加到令牌层，再在页面引用。
3. 图表、植物、状态标签的颜色在渲染时从 CSS 变量读取；切换主题后如图表可见，调用 `updateTheme()` 重绘。
4. 图表配色全部走 CSS 变量（`.trend-chart__line--*`、`.trend-chart__grid`），切换主题时不重绘、不改数据集。
5. 两套主题的正文色、次要色分别校验：晨雾绿 9.2:1 / 4.6:1，云朵蓝 8.9:1 / 4.6:1。

### 8.6 交互反馈、空状态与无障碍

| 场景 | 反馈 |
|---|---|
| 表单提交成功 | 右上角成功 Toast；弹窗关闭；列表局部刷新，不整页重绘 |
| 字段错误 | 输入框下 12px 红色文案 + 红色边框；自动聚焦第一个错误 |
| 业务失败 | Toast 说明原因与下一步；不关闭弹窗，保留用户输入 |
| 删除/归档 | 确认框说明后果；默认焦点在“取消”；确认后 Toast |
| 未保存离开 | 表单有改动时关闭弹窗或切路由，弹出“放弃未保存内容？” |
| 打卡未保存 | 切路由或跨日刷新前提示；未保存项不落库 |
| 图片压缩中 | 上传区显示进度/骨架，禁用保存；失败保留原图并提示 |
| 空状态 | 统一插画 + 一句说明 + 一个主操作；不堆叠多个按钮 |
| 存储 >80% | 设置页琥珀条；写入前提示“存储空间接近上限” |
| 图表无数据 | 图表区空状态遮罩，不画全零折线 |

无障碍：

1. 所有输入都有 `<label for>`；弹窗 `role="dialog"`、`aria-modal="true"`，打开后焦点进入首个字段，关闭后回到触发按钮。
2. Toast 容器 `aria-live="polite"`；错误摘要 `aria-live="assertive"`。
3. 键盘可达：Tab 顺序与视觉一致；搜索框 ↑↓/Enter/Esc；弹窗 Esc 关闭；星评与分段控件可用方向键。
4. 不仅靠颜色表达状态：指数同时显示“优/良/一般/需关注”；水分条同时显示数值；图表图例带文字。
5. 尊重 `prefers-reduced-motion`：关闭植物摆动、环图填充与弹窗缩放，仅保留透明度变化。
6. 图表提供 `aria-label` 与文字摘要（如“近 7 天平均睡眠 7.1 小时，指数最低 62，最高 88”）。

### 8.7 响应式与页面验收

| 宽度 | 外壳 | 内容 |
|---|---|---|
| ≥1440px | 240px 悬浮侧栏 | 12 列，主卡 7–8 列 + 侧卡；内容最大 1200px |
| 1280–1439px | 240px 悬浮侧栏 | 同上，侧卡收窄 |
| 1024–1279px | 84px 图标栏 | 单栏；小卡两列；图表 300px |
| 768–1023px | 吸顶页头 + 底部 Tab | 单栏满宽；图表 260px；底部留 Tab 高度 |
| 375–767px | 吸顶页头 + 底部 Tab | 单列；字号不缩小，仅减少留白 |
| ≤374px | 同上 | 控件保持 44px，长文本换行不截断 |

页面验收要点：

1. 1440×900 首屏可见指数、花园、打卡与本周指标；完成打卡不需要滚动。
2. 390×844 下单手可触达底部 Tab 与「＋」，正文不被 Tab 遮挡。
3. 360 / 390 / 768 / 1100 / 1440 / 1920 六个宽度均无横向滚动条，长标题与键名不溢出。
4. 九个页面共用同一套卡片、按钮、标签与空状态，不出现页面间圆角/阴影/字号漂移。
5. 主操作在页头右侧或卡片底部固定位置；危险操作不与主操作相邻，且默认焦点在取消。
6. 两套主题切换后，文字、边框、图表、植物、状态标签同步变化，无硬编码颜色残留。
7. 100% / 125% / 150% 缩放下不出现横向滚动（1440 基准）。
8. `prefers-reduced-motion` 与 `prefers-reduced-transparency` 下分别验证一次：动效退化、玻璃转实色，信息不丢失。

## 9 数据统计与图表计算逻辑

> 本节严格按需求 5.4 的统计口径实现；需求未明确、但实现必须二选一的边界，集中在 9.2 列出口径澄清与优先级，保证首页、历史组头、图表、花园四处结果一致。

### 9.1 统计口径总表

| 指标 | 需求原文口径 | 实现取数 | 边界与展示 |
|---|---|---|---|
| 有效记录天数（本周） | “某自然日只要有症状、饮食、睡眠中任意一条记录，即计为有效记录日；仅打卡不算。” | 枚举本周一至周日；当日 `SymptomLog`、`DietLog`、`SleepLog` 任一非空即计 1 | 0–7 天；打卡记录不参与 |
| 平均睡眠时长（本周） | “本周内先按日求均值，再对有效日求平均。” | 仅取有睡眠记录的自然日；先求当日 `durationMinutes` 均值，再对这些日求均值，转小时保留 1 位小数 | 无睡眠记录为 `null`，显示“—”；不把缺失日当 0 |
| 平均身体不适分数（本周） | “本周内先按日求均值，再对有效日求平均。” | 仅取有症状记录的自然日；先求当日 `severity` 均值，再对这些日求均值，保留 1 位小数 | 无症状记录为 `null`，显示“—”；不把缺失日当 0 |
| 服药依从天数（本周） | “当日打卡记录中至少一项已服即计 1 天；台账为空显示无服药任务。” | 未归档药品为空 → `null`；否则统计本周打卡记录中 `taken=true` 至少一项的日数 | 0–7 天；台账为空显示“无服药任务” |
| 睡眠与症状折线 | “按日聚合，同日多条取均值；无记录日留空断点。” | 睡眠按 `sleepDate`，症状按 `recordedAt` 日期；同日多条取均值；无记录为 `null` | 折线 `spanGaps:false`，断点可见 |
| 健康指数折线 | “逐日计算；无记录日计 0 分并连续绘制。” | 对窗口内每一天调用 C11 `calcDaily`，无记录日总分 0 | 折线 `spanGaps:true`，连续到底 |
| 统计窗口 | “7 天或 30 天，含今日。” | `start = today - (N-1)`，`end = today`；按自然日升序 | 7/30 两档，默认 7 |
| 周口径 | “周一 00:00 至周日 23:59，含基准日所在周。” | 以 ISO 周一为一周起点，周日为终点 | 未来日无记录，不影响结果 |
| 睡眠归属日 | “以入睡日期归属。” | `sleepDate = bedTime` 的日期部分 | 跨天睡眠归入睡日 |
| 当日健康指数 | “四维独立计分后绝对加和，不乘权重。” | 饮食 25 + 忌口 25 + 睡眠 25 + 服药 25 | 0–100 整数 |
| 达标与连续达标 | “85 分及以上记为达标日，首页展示连续达标 N 天；任一日低于 85 即重新计数。” | `qualified = total >= 85`；从今日向前逐日累计，遇到 `<85` 或空日即停 | 今日不达标时连续天数为 0 |

### 9.2 口径澄清与优先级

以下 10 条是实现必须明确的边界；均不改变需求阈值，只规定“先判什么、后判什么”。

| 编号 | 场景 | 采用口径 | 理由 |
|---|---|---|---|
| C‑01 | “有效日”用于周均值 | 按**该指标自身有记录**的自然日计；睡眠均值只看有睡眠记录的日子，不适均值只看有症状记录的日子 | 避免把“没记录”当成 0，扭曲均值 |
| C‑02 | 忌口维度遇到无饮食记录 | 计 **0 分**，而不是“未勾选=25” | 需求 5.3 第 3 条“某维度当日无记录即计 0 分”优先 |
| C‑03 | 忌口扣分计“条数” | 以**饮食记录条数**计，不按标签个数计；一条记录勾选 3 个标签仍只算 1 条 | 需求 5.1.3 明确“按饮食记录条数扣分” |
| C‑04 | 已归档慢病标签 | 判定集合为**当前未归档慢病的标签并集**；饮食记录中已不在并集内的历史标签不计扣分 | 需求 5.3 第 2 条“已归档慢病标签不参与判定” |
| C‑05 | 四维全空与台账为空冲突 | **先判全空日**：无饮食、无睡眠、无打卡项、无未归档药品 → 总分 0；否则台账为空 → 服药 25 | 同时满足需求 5.3 第 3 条与第 5 条 |
| C‑06 | 同日多条睡眠 | 指数与图表均取**当日时长均值**，再与目标比较/绘图 | 与 5.4“同日多条取均值”一致 |
| C‑07 | 历史打卡与当前台账 | 有打卡记录时**以记录内的 items 为准**（快照）；无记录时才看当前未归档台账 | 归档不改写历史得分，满足 FR‑16 |
| C‑08 | 睡眠边界 | 与目标**完全相等** → 25；相差 1–59 分钟 → 15；相差 ≥60 分钟 → 5；无记录 → 0 | 需求“达到目标/不足 1 小时/1 小时及以上”的分钟级落地 |
| C‑09 | “完成服药打卡”发水滴 | 以**保存当日打卡记录且 items 非空**为准，不要求至少 1 项已服；打卡是否已服由指数服药维度衡量 | 需求 5.6 只写“完成服药打卡 +1”，指的是完成打卡动作，不与 AC‑25 的“已服”混同 |
| C‑10 | 花园“有记录” | 症状/饮食/睡眠任一有日志，或当日存在打卡记录；但“2 条记录”只数三类日志，打卡不计条数 | 沿用分析 7.8 的 R38 口径；与需求 5.4“有效记录天数”（排除仅打卡日）用途不同，不可混用 |

补充说明：

1. 忌口判定使用记录标签与当前标签并集的**交集**；“一条记录是否命中”只看是否存在交集，不要求标签完全相等。
2. 服药“部分已服”指 `0 < takenCount < total`；`takenCount=0` 为均未打卡；`takenCount=total` 为全部已服。
3. 打卡记录存在但 `items` 为空（异常数据）按“无打卡项”处理；不会出现 `0/0` 得 25 的情况。
4. 连续达标从今日向前，遇到第一个 `<85` 即停止；空日总分为 0，因此自然终止，不需要额外上限。
5. 所有均值只在展示时保留 1 位小数，内部计算保留原始精度；指数始终为整数。

### 9.3 健康指数算法

#### 9.3.1 输入

| 输入 | 来源 | 用途 |
|---|---|---|
| 当日饮食记录 | C05 `listByDate(date)` | 饮食规律、忌口 |
| 当日睡眠记录 | C06 `listByDate(date)` | 睡眠充足 |
| 当日打卡记录 | C09 `getByDate(date)` | 按时服药 |
| 未归档药品 | C07 `listActive()` | 台账是否为空的判断 |
| 未归档标签并集 | C03 `tabooUnion()` | 忌口判定 |
| 目标睡眠时长 | C14 `get().sleepTargetHours` | 睡眠比较基准 |

#### 9.3.2 四维计分

| 维度 | 满分 | 规则 | 得分 |
|---|---|---|---|
| 饮食规律 | 25 | 早、中、晚三餐均有记录 | 25 |
| | | 缺 1 餐 | 15 |
| | | 缺 2 餐 | 5 |
| | | 三餐均无记录 | 0 |
| 忌口遵守 | 25 | 有饮食记录，且全天没有命中忌口标签的记录 | 25 |
| | | 有饮食记录，恰有 1 条命中 | 10 |
| | | 有饮食记录，2 条及以上命中 | 0 |
| | | 无饮食记录 | 0（C‑02） |
| 睡眠充足 | 25 | 当日睡眠均值与目标完全相等 | 25 |
| | | 相差不足 1 小时（1–59 分钟） | 15 |
| | | 相差 1 小时及以上（≥60 分钟） | 5 |
| | | 无睡眠记录 | 0 |
| 按时服药 | 25 | 全部打卡项已服 | 25 |
| | | 部分已服 | 10 |
| | | 均未服（有记录但 0 项已服） | 0 |
| | | 无打卡记录但有未归档药品 | 0 |
| | | 无打卡项且无未归档药品，且非全空日 | 25 |
| | | 四维全空日 | 0（C‑05） |

补充：三餐只统计 `breakfast/lunch/dinner`；同一餐次多条记录只算“该餐已记录”一次；`snack` 不参与三餐规律，但可作为饮食记录展示与忌口命中记录。

#### 9.3.3 计算伪代码

```js
function calcDaily(date) {
  const dietLogs = C05.listByDate(date);
  const sleepLogs = C06.listByDate(date);
  const checkin = C09.getByDate(date);
  const activeMeds = C07.listActive();
  const targetMinutes = C14.get().sleepTargetHours * 60;

  // 1. 饮食规律
  const meals = new Set(
    dietLogs
      .filter(l => ['breakfast', 'lunch', 'dinner'].includes(l.mealType))
      .map(l => l.mealType)
  );
  const dietScore = meals.size === 3 ? 25 : meals.size === 2 ? 15 : meals.size === 1 ? 5 : 0;

  // 2. 忌口遵守
  let tabooScore = 0;
  if (dietLogs.length > 0) {
    const activeTags = new Set(C03.tabooUnion());
    const hitCount = dietLogs.filter(
      l => l.tabooTags.some(tag => activeTags.has(tag))
    ).length;
    tabooScore = hitCount === 0 ? 25 : hitCount === 1 ? 10 : 0;
  }

  // 3. 睡眠充足（同日多条取均值）
  let sleepScore = 0;
  if (sleepLogs.length > 0) {
    const avgMinutes =
      sleepLogs.reduce((sum, l) => sum + l.durationMinutes, 0) / sleepLogs.length;
    const diff = Math.abs(avgMinutes - targetMinutes);
    sleepScore = diff < 1e-6 ? 25 : diff < 60 ? 15 : 5;
  }

  // 4. 按时服药（历史快照优先）
  const items = checkin && Array.isArray(checkin.items) ? checkin.items : [];
  const hasItems = items.length > 0;
  const takenCount = items.filter(i => i.taken).length;
  const allDimsEmpty =
    dietLogs.length === 0 &&
    sleepLogs.length === 0 &&
    !hasItems &&
    activeMeds.length === 0;

  let medicationScore;
  if (allDimsEmpty) {
    medicationScore = 0;                       // C-05 全空日优先
  } else if (hasItems) {
    medicationScore =
      takenCount === items.length ? 25 : takenCount > 0 ? 10 : 0;  // C-07
  } else if (activeMeds.length === 0) {
    medicationScore = 25;                      // 无服药义务
  } else {
    medicationScore = 0;                       // 有义务但未打卡
  }

  const total = dietScore + tabooScore + sleepScore + medicationScore;
  const level =
    total >= 85 ? 'excellent' :
    total >= 70 ? 'good' :
    total >= 50 ? 'fair' : 'poor';

  return new HealthIndexResult({
    total,
    dietScore,
    tabooScore,
    sleepScore,
    medicationScore,
    level,
    qualified: total >= 85
  });
}
```

### 9.4 连续达标与本周指标

#### 9.4.1 等级与连续达标

| 总分 | 等级 | 文案 | 颜色 |
|---|---|---|---|
| 85–100 | `excellent` | 优 | 鼠尾草绿 `#64856D` |
| 70–84 | `good` | 良 | 雾蓝 `#708DA2` |
| 50–69 | `fair` | 一般 | 暖砂 `#B18B51` |
| 0–49 | `poor` | 需关注 | 陶土红 `#A9685E` |

连续达标算法：

```js
function calcStreak(today) {
  let days = 0;
  let cursor = today;
  while (true) {
    const result = calcDaily(cursor);
    if (!result.qualified) break;
    days += 1;
    cursor = U02.addDays(cursor, -1);
  }
  return days;
}
```

说明：今日不达标即为 0；空日总分为 0，循环会在第一条空日停止；不使用“30 天/365 天”截断，避免长连续记录被低估。

#### 9.4.2 本周范围与四项指标

```js
function weekRange(today) {
  const day = U02.weekday(today);          // 周一=1 ... 周日=7
  const monday = U02.addDays(today, 1 - day);
  const sunday = U02.addDays(monday, 6);
  return { start: monday, end: sunday };
}
```

| 指标 | 算法 | 无数据时 |
|---|---|---|
| `activeDays` | 遍历周一至周日；当日症状、饮食、睡眠任一非空则 +1 | 0 天 |
| `avgSleepHours` | 取有睡眠记录的日子；每日 `durationMinutes` 均值 ÷60；再对这些日求平均；保留 1 位小数 | `null` → “—” |
| `avgSeverity` | 取有症状记录的日子；每日 `severity` 均值；再对这些日求平均；保留 1 位小数 | `null` → “—” |
| `medicationAdherenceDays` | 未归档药品为空 → `null`；否则统计当日打卡至少 1 项 `taken=true` 的天数 | `null` → “无服药任务” |

展示格式：

- 有效记录天数：`5 天`
- 平均睡眠：`7.1 h`；无数据 `—`
- 平均不适：`3.2 分`；无数据 `—`
- 服药依从：`4 天`；台账为空 `无服药任务`

### 9.5 趋势图数据构建

#### 9.5.1 窗口与聚合

```js
// windowDays 为 7 或 30；today 为显式日期参数（1.4 第 4 条），缺省取 U02.todayKey()
function buildDataset(windowDays, today) {
  const end = today;
  const start = U02.addDays(today, -(windowDays - 1));
  const labels = U02.enumerateDays(start, end);        // 升序，长度 7 或 30

  const sleepByDay = U03.dailyAverage(
    C06.listByRange(start, end), 'sleepDate', 'durationMinutes'
  );
  // recordedAt 为 ISO 时间戳，先取前 10 位得到日期键，再交给 U03 分组
  const severityByDay = U03.dailyAverage(
    C04.listByRange(start, end).map(l => ({ ...l, recordedDate: l.recordedAt.slice(0, 10) })),
    'recordedDate', 'severity'
  );

  const sleepSeries = labels.map(d =>
    sleepByDay.has(d) ? round1(sleepByDay.get(d) / 60) : null
  );
  const severitySeries = labels.map(d =>
    severityByDay.has(d) ? round1(severityByDay.get(d)) : null
  );
  const indexSeries = labels.map(d => C11.calcDaily(d).total);

  return new ChartDataset({ labels, sleepSeries, severitySeries, indexSeries });
}
```

聚合规则：

1. **睡眠**：按 `sleepDate` 分组；同日多条先求 `durationMinutes` 均值，再 ÷60 转小时，保留 1 位小数；无记录为 `null`。
2. **不适**：按 `recordedAt` 的日期部分分组；同日多条先求 `severity` 均值，保留 1 位小数；无记录为 `null`。
3. **指数**：对每个自然日调用 `calcDaily`，无记录日为 0，始终为整数，永不 `null`。
4. 窗口为 7 或 30 个自然日，**含今日**；标签升序，最右为今日。
5. 图表 X 轴显示 `MM-DD`，Tooltip 显示完整 `YYYY-MM-DD`；数据内部始终保存完整日期键。
6. `C04/C06.listByRange(start, end)` 与分析 3.3 节的方法签名一致（区间闭区间）；按日求均值统一调用 U03 `dailyAverage(records, dateKey, valueKey)`，不另写聚合辅助方法；`recordedAt` 是 ISO 时间戳，先用 `slice(0, 10)` 取日期键再传入，避免把「同一天不同时刻」拆成多个组。

#### 9.5.2 空值与空状态

| 情况 | 处理 |
|---|---|
| 某日无睡眠记录 | `sleepSeries = null`，折线断开，不补 0 |
| 某日无症状记录 | `severitySeries = null`，折线断开，不补 0 |
| 某日无任何记录 | `indexSeries = 0`，指数线继续 |
| 窗口内无任何症状/饮食/睡眠/打卡 | 视为“无数据”，图表区显示空状态，不绘制全零图 |
| 仅饮食记录 | 有数据；指数线可显示，睡眠/不适线断开 |
| 仅打卡记录 | 有数据；指数线可显示，睡眠/不适线断开 |

数据集示例（7 天，含断点）：

```json
{
  "labels": ["2026-10-23", "2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29"],
  "sleepSeries": [7.2, null, 6.5, 7.0, null, 7.3, 7.5],
  "severitySeries": [null, 3.0, 4.0, null, 2.0, 3.0, 3.0],
  "indexSeries": [82, 0, 71, 76, 40, 85, 78]
}
```

### 9.6 趋势图渲染方案（内联 SVG）

决策：不引入图表库，三线图由 B09 用内联 SVG 直接绘制（偏差 D‑02）。理由：`file://` 离线可用、运行时体积为零、样式完全由令牌控制、天然可与键盘焦点和 `aria-label` 结合。

| 项 | 方案 | 说明 |
|---|---|---|
| 容器 | `<svg viewBox="0 0 1000 H">`，`width:100%` | 逻辑坐标固定 1000 宽，靠 `viewBox` 等比缩放；桌面 `H=300`，屏宽 <768 时 `H=620`，避免窄屏把图压成一条细带 |
| 绘图区 | 桌面 `left 44 / right 960 / top 22 / base 244`；手机 `left 44 / right 936 / top 24 / base 552` | 左右留出双轴刻度宽度；`base` 为 0 刻度基线；刻度文字在 `base+30` |
| X 轴 | 7 天逐日打点；30 天取 `0, 4, 9, 14, 19, 24, last` | 标签 `MM-DD`，两端不裁切、不重叠 |
| 左 Y 轴 | 0–12，4 段网格，轴标题「h / 分」 | 睡眠小时与 1–10 分共用；超过 12 h 的曲线在绘图区顶部钳制 |
| 右 Y 轴 | 0–100，4 段网格，轴标题「指数」 | 指数专用，避免把 1–10 压扁 |
| 睡眠线 | `--info`，宽 2.2，`null` 处断开 | 无记录的日期不连线，不补 0 |
| 不适线 | `--warm`，宽 2.2，`null` 处断开 | 单日孤立记录只画点、不画线 |
| 指数线 | `--accent-strong`，宽 2.8，`null` 记 0 连续；线下渐变 `--accent` 16% → 0 | 与首页指数、历史组头同源 |
| 数据点 | 半径 3.2，描边 `--surface-solid`；手机端 `r` 放大到 6、线宽翻倍 | 保证触屏可点中 |
| 平滑 | Catmull-Rom 转三次贝塞尔（`1/6` 系数），控制点 clamp 到绘图区 | 端点不越界、不出现折角 |
| 交互 | 每日一条透明 `<rect>` 命中区；`focusin` 事件委托到数据点 | 鼠标悬停与键盘 `Tab` 都能唤出提示 |
| Tooltip | 绝对定位 HTML 浮层，`pointer-events:none`；标题为完整日期，三行数值带单位 | 浮层不遮挡命中区；键盘与鼠标共用同一浮层 |
| 无障碍 | `svg` 的 `aria-label` 概述；每个数据点带 `aria-label`；图下方一段文字摘要 | 读屏用户不依赖视觉也能拿到趋势 |
| 动画 | 无入场动画；主题切换靠 CSS 变量即时生效 | 天然满足 `prefers-reduced-motion` |
| 重绘时机 | 首次挂载、窗口 `resize`（160ms 防抖）、7/30 天切换、数据变更 | 数据集每次由 `buildDataset` 重算，不做过期缓存 |

绘制顺序：网格与刻度 → 指数渐变区 → 三条折线（指数 → 睡眠 → 不适）→ 数据点 → 末端命中区。
生命周期：B09 在挂载时注册 `resize` 监听，离场回调中移除监听、清空定时器与节点引用；再次进入历史页即整体重建，不残留旧节点。
主题：三线颜色与网格色全部走 CSS 变量（`.trend-chart__line--*`、`.trend-chart__grid`），切换主题不需要重绘。

### 9.7 花园数值与状态计算

公共约定：花园与水滴始终成对读写，文中 `persistGardenAndWallet()` 指把 `chealth.garden` 与 `chealth.waterWallet` 合并为一次多键写入——先对两键原值取快照，任一写入抛错则按逆序回滚并抛 `StorageError`，由 B02 据此重绘为落库状态。只涉及单一键的场合（如字段迁移）仍直接调用 C02 `write`。

#### 9.7.1 水滴获取

| 来源 | 触发 | 数量 | 每日上限 |
|---|---|---|---|
| `home` | 当日首次进入首页 | +1 | 1 次 |
| `symptom` | 新增症状记录 | +1 | 1 次 |
| `diet` | 新增饮食记录 | +1 | 1 次 |
| `sleep` | 新增睡眠记录 | +1 | 1 次 |
| `checkin` | 保存当日打卡且 items 非空（口径 C‑09） | +1 | 1 次 |
| `index_low` | 首页 `calcDaily` 返回后由 `grantForIndex` 判定：当日指数 70–84 | +1 | 与 high 合计最多 2 |
| `index_high` | 同上：当日指数 ≥85 | +2；若已领 low 则补差 +1 | 与 low 合计最多 2 |

规则：

1. 每日总获取上限 7；余额上限 30；超出部分不发放。
2. 同一来源每日只发一次；`sources` 去重记录。
3. 指数奖励按“单一逻辑来源”处理：先 70–84 领 1，后升到 ≥85 只补 1，合计不超过 2；不会出现 3 滴。
4. 余额已满 30 时，本次奖励不发放、不标记来源；用户消费后可再次触发（仍受每日上限约束）。
5. 跨日重置只清 `earnedToday` 与 `sources`，不清 `balance`；以 E09 `date` 为准。
6. 打卡与指数奖励共用 `earn`，但指数档位由 `grantForIndex` 统一判定，避免“先领 low 再领 high”被当成两个独立来源而多发。

```js
// 发放上限、来源去重、余额写入与跨日重置都在 E09 内部；C13 只做档位判定
function grantForIndex(result, today) {
  wallet.resetForDate(today);                     // date 变化：earnedToday=0，sources=[]
  const hasLow = wallet.sources.includes('index_low');
  const hasHigh = wallet.sources.includes('index_high');

  if (result.total >= 85) {
    if (hasHigh) return 0;                                    // 已领满分奖励
    return wallet.earn(hasLow ? 1 : 2, 'index_high', today);  // 已领 1 滴则只补 1
  }
  if (result.total >= 70) {
    if (hasLow || hasHigh) return 0;                          // 已领 low 或已领 high 均不重复
    return wallet.earn(1, 'index_low', today);
  }
  return 0;                                                   // <70 不发
}
```

说明：`E09.earn(amount, source, date)` 与分析 3.4 的签名一致，余额上限、当日上限与 `sources` 去重都在实体内部完成，C13 不直接改写 `wallet.balance`。余额已满或当日已达 7 滴时 `earn` 返回 0 且不写 `sources`，因此“补差”被截断后用户消费水滴、指数再次变化时仍可补发；一旦写入 `sources`，当日不再重复发放。触发时机：首页 `calcDaily` 返回后立即调用一次（2.3 步骤 6）；其余五个来源在 `onHomeEnter`、`onLogCreated`、`onCheckinDone` 内各自调用 `earn(1, source, today)`。`grantForIndex` 对应分析 3.3 节 C13 的 `grantForIndex(result)`，只增加显式日期参数。

#### 9.7.2 事实采集、浇水与成长

```js
// 单日事实：记录条数只数三类日志，打卡不计条数（口径 C‑10）
function dayFact(day, watered) {
  const hasRecord =
    C04.hasRecordOn(day) || C05.hasRecordOn(day) || C06.hasRecordOn(day);
  const hasTaken = C09.hasTakenOn(day);
  return {
    day,
    recordCount:
      C04.listByDate(day).length +
      C05.listByDate(day).length +
      C06.listByDate(day).length,
    watered,
    hasRecord,
    hasTaken
  };
}

// 状态迁移的唯一编排点：处理枯萎计数与成长回退；写入仍走 E08.setStatus()
function applyStatus(garden, next) {
  const previous = garden.status;
  if (next === previous) return next;

  if (next === 'wilted') garden.wiltCount += 1;   // 每次进入枯萎计一次
  if (previous === 'wilted' && next === 'thirsty' && garden.wiltCount >= 2) {
    // 回退到上一阶段起点：算差值后交 E08.addGrowth，负值与下限 0 都在实体内处理（分析 7.6）
    garden.addGrowth(rollbackTarget(garden.growthPoints) - garden.growthPoints);
  }
  garden.setStatus(next);                          // 4.2.8：status 只经 setStatus() 写入
  return next;
}

function water(today) {
  garden.resetDailyWaterIfNeeded(today);      // waterCountToday 跨日清零；waterStreak 保留
  if (wallet.balance <= 0) throw new BusinessError('水滴不足');
  if (!garden.canWaterOn(today)) throw new BusinessError('今日浇水次数已用完');

  const previousWaterDate = garden.lastWaterDate;   // 先存旧值，供“前一日是否浇水”判定
  garden.addWater(30);                              // 水分封顶 100 在实体内完成
  garden.addGrowth(8);
  garden.recordWater(today);                        // 次数、连续天数、lastWaterDate 由实体维护
  if (!wallet.spend(1)) throw new BusinessError('水滴不足');   // 余额已校验，此处兜底

  // 浇水当次即判状态：可触发口渴→健康（T4）或枯萎→口渴（T8）
  const yesterday = U02.addDays(today, -1);
  const facts = [
    dayFact(yesterday, previousWaterDate === yesterday),
    dayFact(today, true)
  ];
  applyStatus(garden, evaluateStatus(garden, today, facts));

  persistGardenAndWallet();                  // 多键事务，失败时回滚
  return this.getView();
}
```

说明：

1. `waterStreak` 由 `E08.recordWater(date)` 用**改写前**的 `lastWaterDate` 计算，否则 `diffDays(today, today) = 0` 会让连续天数永远停在 1。
2. 同日多次浇水：`waterCountToday` 递增，`waterStreak` 不变（同一天只算 1 天），与分析 7.7 一致。
3. 浇水不更新 `lastRecordDate`；`lastRecordDate` 只由症状/饮食/睡眠/打卡更新。枯萎恢复要求“连续 3 天浇水”与“最后浇水日有记录”，两者独立。
4. 水分封顶、成长累加、次数与连续天数都只由 E08 的 `addWater` / `addGrowth` / `recordWater` 维护，C13 不重复书写封顶与自增逻辑；`applyStatus` 只编排枯萎计数与成长回退，`status` 最终由 `E08.setStatus()` 写入，与 4.2.8 的“status 只经 setStatus() 写入”一致。
5. `wiltCount` 自增是字段级赋值（分析 7.6 明确「由 C13 在 `setStatus` 之后执行一次」），成长回退由 `rollbackTarget()` 算出目标值后交 `E08.addGrowth(负值)` 落地，与 7.6「不新增 `setGrowth`、由 `addGrowth` 裁剪到 0 以上」一致。分析 3.3 的 `rollbackGrowth()` 即本函数，实现时并入 `applyStatus` 的分支，不另立方法，方法清单仍与 3.3 一致。
6. 浇水入口只在首页；进入首页时 C13 `onHomeEnter()` 已先执行 `settle(today)`（2.3），因此 `water()` 不再承担跨日结算，只做当日判定与发放。

#### 9.7.3 跨日衰减与惰性结算

```js
function settle(today) {
  const startDate = garden.lastSettleDate;      // 固定起点，避免循环中推进游标导致跳日
  const diff = U02.diffDays(startDate, today);
  if (diff <= 0) return garden;                 // 同日重复进入不扣减

  // 预置“首个待结算日的前一日”= 上次结算日，供生病恢复（T6）判断 prev
  const seedDay = startDate;
  const facts = [dayFact(seedDay, garden.lastWaterDate === seedDay)];

  for (let i = 1; i <= diff; i++) {
    const day = U02.addDays(startDate, i);
    garden.applyDailyDecay(1);                 // 按日初状态扣 20/30，封底 0 在实体内
    garden.resetDailyWaterIfNeeded(day);       // 当日浇水计数清零，waterStreak 保留

    const fact = dayFact(day, garden.lastWaterDate === day);
    if (fact.hasRecord || fact.hasTaken) garden.lastRecordDate = day;
    facts.push(fact);

    applyStatus(garden, evaluateStatus(garden, day, facts));
    garden.lastSettleDate = day;
  }

  wallet.resetForDate(today);                        // 跨日清 earnedToday 与 sources，保留 balance
  persistGardenAndWallet();                          // 两个键一次事务，任一失败按逆序回滚
  return garden;
}
```

规则：

1. 健康/口渴/枯萎按 −20/天，生病按 −30/天；扣减以**日初状态**为准（`E08.applyDailyDecay` 在扣减前读当前 `status`），因此进入生病的当天不立刻按 −30 扣减，次日起生效；水分与计数的写入都由 E08 方法完成，C13 不直接改字段。
2. 多日未打开时逐日递推，不一次性合并；`startDate` 固定后逐日 +1，保证不会因游标推进而跳过日期。
3. `lastSettleDate` 前进到今日；同日重复进入不扣减（`diff=0`）。
4. 浇水后立即判定，让“浇水救活”当次生效；跨日结算在扣减后判定。
5. 无记录天数按 `today − lastRecordDate` 计算；首启 `lastRecordDate=今天`，因此初始满足“3 天内有记录”。
6. 每日事实同时保存 `recordCount` 与 `watered`，前者供 T6“前一日 2 条记录”使用，后者供 T6“前一日浇水 1 次”使用；缺少任一项都会让恢复条件恒为假。
7. 结算同一次内重置水滴账户的当日计数：`wallet.resetForDate(today)` 清 `earnedToday` 与 `sources`、保留 `balance`，与花园写入并入同一次多键事务。否则跨日首次进入首页、尚未领水滴时，卡片会显示昨天的“今日已获取”与旧来源。

#### 9.7.4 状态判定顺序

```js
// 花园“有记录”口径 C‑10：三类日志任一，或当日有打卡
function hasActivityOn(day) {
  return C04.hasRecordOn(day) || C05.hasRecordOn(day) || C06.hasRecordOn(day)
    || C09.hasTakenOn(day);
}

function evaluateStatus(garden, today, facts) {
  const prev = facts && facts.length >= 2 ? facts[facts.length - 2] : null;
  const noRecordDays = U02.diffDays(garden.lastRecordDate, today);

  // 1. 锁存态先看恢复出口
  if (garden.status === 'sick') {
    // 前一自然日 2 条记录 + 浇水 1 次 → 本日解除为口渴（达成当日仍显示生病）
    if (prev && prev.recordCount >= 2 && prev.watered) return 'thirsty';
    if (garden.water < 10 || noRecordDays >= 7) return 'wilted';
    return 'sick';
  }
  if (garden.status === 'wilted') {
    // 连续 3 天各浇 1 次 + 最后浇水日有记录 + 水分 ≥30 → 口渴
    if (garden.waterStreak >= 3 && garden.water >= 30 &&
        hasActivityOn(garden.lastWaterDate)) return 'thirsty';
    return 'wilted';
  }

  // 2. 时间规则优先于水分区间
  if (noRecordDays >= 7) return 'wilted';
  if (noRecordDays >= 3) return 'sick';

  // 3. 水分区间 + 3 天内记录条件
  if (garden.water >= 60 && noRecordDays <= 2) return 'healthy';
  if (garden.water >= 30) return 'thirsty';
  if (garden.water >= 10) return 'sick';
  return 'wilted';
}
```

判定顺序与需求 6.4 一致：

1. 生病/枯萎为锁存态，先判恢复出口；恢复条件未达成前不因水分回升自动降级。
2. 非锁存态先判连续无记录：≥7 天枯萎，≥3 天生病。
3. 再看水分区间：≥60 且 3 天内有记录为健康；30–59 口渴；10–29 生病；<10 枯萎。
4. 健康 → 枯萎不直接迁移：连续 7 天无记录必先在第 3 天进入生病，符合状态机图的说明。
5. `evaluateStatus` 只**返回**目标状态，写回由 `applyStatus` 编排并经 `E08.setStatus()` 完成；若直接调用而不写回，内存状态会与界面、落库数据不一致。
6. 枯萎出口额外要求 `water ≥ 30`（分析 7.7 的 T8 守卫），避免“连续浇水 3 天但水分仍低”时被强制标成口渴、与水分区间矛盾。

#### 9.7.5 枯萎惩罚与阶段

| 规则 | 实现 |
|---|---|
| 进入枯萎 | `wiltCount += 1`，仅在状态由非枯萎变为枯萎时执行一次 |
| 首次枯萎恢复 | `wiltCount=1`，不回退成长值 |
| 第二次及以后枯萎恢复 | `wiltCount>=2`，成长值回退到**上一阶段起点** |
| 回退目标 | 种子 0、幼苗 0、花苞 80、盛开 200 |
| 阶段 | `0–79 seed`、`80–199 sprout`、`200–359 bud`、`≥360 bloom` |
| 进度 | `growthPercent = min(100, growthPoints / 360 * 100)`，展示取整 |
| 浇水 | +8 成长，+30 水分；每日最多 3 次 |
| 品种 | 5 种；切换只换形象，不改成长值、水分、枯萎次数 |

```js
// 回退到“当前阶段的前一阶段的起点”；种子阶段无前一阶段，保持 0
function rollbackTarget(growthPoints) {
  if (growthPoints >= 360) return 200;   // 盛开 → 花苞起点
  if (growthPoints >= 200) return 80;    // 花苞 → 幼苗起点
  if (growthPoints >= 80) return 0;      // 幼苗 → 种子起点
  return 0;                              // 种子保持 0
}
```

惩罚说明：`wiltCount` 为累计值，不因恢复清零；因此第二次枯萎的恢复必然触发回退。回退只影响 `growthPoints`，不改变水分与状态。

### 9.8 边界用例与期望值

#### 9.8.1 健康指数用例

| 用例 | 饮食 | 忌口 | 睡眠（目标 7h） | 服药 | 期望总分 | 说明 |
|---|---|---|---|---|---|---|
| A 满分 | 三餐齐全 | 无命中 | 7h00m | 全部已服 | 100 | 四维各 25 |
| B 缺一餐 | 两餐 | 无命中 | 7h00m | 全部已服 | 90 | 25→15 |
| C 忌口 1 条 | 三餐 | 1 条命中 | 7h00m | 全部已服 | 85 | 25→10，刚好达标 |
| D 睡眠差 30 分钟 | 三餐 | 无命中 | 6h30m | 全部已服 | 90 | 睡眠 15 |
| E 睡眠差 60 分钟 | 三餐 | 无命中 | 6h00m | 全部已服 | 80 | 睡眠 5（边界 ≥60） |
| F 部分服药 | 三餐 | 无命中 | 7h00m | 1/2 | 85 | 服药 10，刚好达标 |
| G 无服药任务 | 三餐 | 无命中 | 7h00m | 台账空、无打卡 | 100 | 服药 25 |
| H 四维全空 | 无 | 无 | 无 | 台账空、无打卡 | 0 | C‑05 全空优先 |
| I 仅睡眠 | 无 | 无 | 7h00m | 台账空 | 50 | 饮食 0 + 忌口 0 + 睡眠 25 + 服药 25 |
| J 仅症状 | 无 | 无 | 无 | 台账空 | 0 | 四维全空；症状不属于四维 |
| K 两餐 + 1 条忌口 + 6h + 部分服药 | 两餐 | 1 条 | 6h00m | 1/2 | 40 | 15+10+5+10 |

#### 9.8.2 周指标用例

| 场景 | `activeDays` | `avgSleepHours` | `avgSeverity` | `medicationAdherenceDays` |
|---|---|---|---|---|
| 本周 5 天有症状/饮食/睡眠 | 5 | 按 5 天中有睡眠的天数计算 | 按有症状的天数计算 | 按有已服项的天数计算 |
| 仅周一打卡，无日志 | 0 | `null` | `null` | 若台账非空 → 1 |
| 台账为空 | — | — | — | `null` → “无服药任务” |
| 有睡眠的 3 天分别为 7h、8h、6h | — | 7.0 | — | — |
| 有症状的 2 天分别为 3 分、4 分 | — | — | 3.5 | — |

#### 9.8.3 花园边界

| 场景 | 期望 |
|---|---|
| `water=59`、3 天内有记录 | 口渴 |
| `water=60`、3 天内有记录 | 健康 |
| `water=60`、连续 3 天无记录 | 生病（无记录优先于水分） |
| `water=9` | 枯萎 |
| 生病、前一自然日 2 条记录 + 浇水 1 次 | 次日口渴（达成当日仍显示生病） |
| 生病、前一自然日 3 条记录但未浇水 | 保持生病 |
| 枯萎、连续 3 天浇水 + 最后浇水日有记录 + `water ≥ 30` | 口渴 |
| 枯萎、连续 3 天浇水但 `water=29` | 保持枯萎（T8 守卫未满足） |
| 指数先 70–84 再升到 ≥85 | 当日水滴合计 +2（先 1 后补 1），不出现 +3 |
| 保存打卡但全部未服 | 仍发 `checkin` 1 滴（口径 C‑09），指数服药维度 0 分 |
| `growthPoints=79` | 种子 |
| `growthPoints=80` | 幼苗 |
| `growthPoints=199` | 幼苗 |
| `growthPoints=200` | 花苞 |
| `growthPoints=359` | 花苞 |
| `growthPoints=360` | 盛开，进度 100% |
| `balance=30`、再领水滴 | 不发；消费后可再领 |
| `earnedToday=7`、再领 | 不发 |
| 当日第 4 次浇水 | 拒绝，提示次数已用完 |
| 跨日后首次进入首页、尚未领水滴 | `settle` 已把 `earnedToday` 归零、`sources` 清空，卡片显示「今日已获取 0 滴」，`balance` 不变 |
| 单条睡眠 20 h（1200 分钟） | 趋势图左轴上限自动扩到 24，折线不被裁切（`suggestedMax` 而非固定 `max`） |

### 9.9 一致性与测试保证

1. **单一算分入口**：首页、历史组头、图表指数线、花园指数奖励全部调用 C11 `calcDaily`；任何地方不得另写一套评分。
2. **周指标单一入口**：首页四个 KPI 只调用 C11 `calcWeekly`；历史图表不重复计算周均值。
3. **图表只聚合**：C12 只做按日分组、均值、空值与序列组装；评分仍归 C11。
4. **花园只消费结果**：C13 调用 C11 获取指数，不自行计算四维。
5. **派生不落库**：V01–V06 与图表数据不写入 localStorage；记录变化后重新计算。
6. **日期单一来源**：所有“今天”“本周”“窗口”均由 U02 计算；禁止 `new Date().toISOString().slice(0,10)`。
7. **四舍五入口径**：日指数为整数；睡眠、不适均值展示 1 位小数；图表序列保留 1 位小数；内部比较用分钟。
8. **回归测试**：将 9.8 的用例固化为 C11/C13 的单元测试；每次修改评分或花园规则必须同步更新本表。
9. **口径同源**：C‑01–C‑10 是唯一口径来源；首页、历史、图表、花园若出现与口径表不一致的结果，以 9.2 为准并修正实现。

---

## 10 表单校验规则汇总

### 10.1 字段级规则总表

校验统一由 U01 `Validator` 执行，规则来自需求 5.7；标注“设计补充”的条目不改变需求规则，只补齐实现必需的边界。

| 表单 | 字段 | 类型与规则 | 错误文案 |
|---|---|---|---|
| 慢病 | 名称 | string；trim 后 1–20 字；未归档条目内唯一 | 请输入慢病名称；慢病名称需为 1 至 20 字；慢病名称已存在，请更换 |
| 慢病 | 忌口标签 | string[]；0–10 个；每项 trim 后 1–10 字；去重 | 单个忌口标签限 1 至 10 字；最多添加 10 个忌口标签 |
| 症状 | 慢病 | string；必选；创建时必须未归档 | 请选择慢病；该慢病已归档，请重新选择 |
| 症状 | 分值 | number；整数 1–10 | 请输入 1 至 10 的整数分值 |
| 症状 | 描述 | string；trim 后 1–50 字 | 症状描述需为 1 至 50 字 |
| 症状 | 记录时间 | string；`YYYY-MM-DDTHH:mm`；不晚于当前 | 请选择当前时间或更早时间 |
| 饮食 | 餐次 | string；`breakfast/lunch/dinner/snack` 四选一 | 请选择餐次 |
| 饮食 | 内容 | string；trim 后 1–50 字 | 饮食内容需为 1 至 50 字 |
| 饮食 | 备注 | string；0–100 字（设计补充） | 备注限 0 至 100 字 |
| 饮食 | 记录时间 | string；不晚于当前 | 请选择当前时间或更早时间 |
| 饮食 | 忌口标签 | string[]；可空；每项须来自当前未归档慢病标签并集；去重 | 忌口标签需来自当前未归档慢病；已归档标签不参与 |
| 药品 | 名称 | string；trim 后 1–20 字；未归档条目内唯一 | 请输入药品名称；药品名称需为 1 至 20 字；药品名称已存在，请更换 |
| 药品 | 单次用量 | string；trim 后 1–20 字 | 请输入单次用量 |
| 药品 | 服用频率 | string；trim 后 1–20 字 | 请输入服用频率 |
| 药品 | 图片 | File；JPG/PNG/WEBP；压缩后二进制 ≤100KB；最终 JPEG base64 | 图片格式需为 JPG、PNG 或 WEBP，且不超过 100KB；图片压缩后仍超过 100KB，请更换 |
| 睡眠 | 入睡时间 | string；不晚于当前 | 请选择当前时间或更早时间 |
| 睡眠 | 起床时间 | string；早于或等于入睡按次日；补偿后不晚于次日 23:59 | 已按次日计算；起床时间不能晚于次日 23:59 |
| 睡眠 | 星级 | number；整数 1–5 | 请选择 1 至 5 星 |
| 睡眠 | 备注 | string；0–100 字（设计补充） | 备注限 0 至 100 字 |
| 打卡 | 日期 | string；仅今天或昨天 | 仅支持当日与昨日补录 |
| 打卡 | 打卡项 | E07[]；记录存在时 ≥1 项；`medicineId` 唯一 | 台账为空时无需打卡；请至少保留一项 |
| 历史 | 开始日期 | string；`YYYY-MM-DD` | 请选择开始日期 |
| 历史 | 结束日期 | string；`YYYY-MM-DD`；不早于开始日期 | 开始日期需早于或等于结束日期 |
| 设置 | 目标睡眠 | number；0.5–14；步长 0.5 | 目标睡眠时长需在 0.5 至 14 小时之间 |
| 设置 | 主题 | string；`green/blue` | 主题无效，请重新选择 |
| 设置 | 植物品种 | string；5 种枚举之一 | 植物品种无效，请重新选择 |
| 药品搜索 | 关键词 | string；trim 后 1–30 字（设计补充） | 请输入药品名称、别名或拼音 |

关于起床时间的说明：

- 需求 5.5 规定“起床早于或等于入睡时按次日处理”，因此该情况**不是错误**，表单显示浅蓝提示“已按次日计算”。
- 需求 5.7 的示例文案“起床时间需晚于入睡时间”保留为帮助文案，用于解释同一天语义；实际拦截条件为“补偿后不晚于次日 23:59”。
- 该处理避免把合法的跨天睡眠（如 23:50 → 07:10）误判为错误，同时不放宽需求 5.5 的上限。

### 10.2 交叉字段与业务校验

| 场景 | 校验 | 处理 |
|---|---|---|
| 慢病重名 | 只与未归档 E01 比较，排除自身 id | 冲突时字段错误，不写盘 |
| 药品重名 | 只与未归档 E05 比较，排除自身 id | 冲突时字段错误，不写盘 |
| 症状慢病 | 创建时必须存在且未归档；编辑不允许更换慢病 | 归档慢病不出现在下拉 |
| 饮食标签 | 提交时再次过滤当前并集；记录保存快照 | 已归档标签不写入新记录 |
| 睡眠跨天 | 起床 ≤ 入睡则加 1 天；补偿后 ≤ 次日 23:59 | 超出则拦截；合法跨天显示提示 |
| 打卡日期 | 仅今天、昨天；更早日期不开放 | 日期切换控件禁用更早项 |
| 打卡覆盖 | 同一日期只保留一条 E06 | 再次保存覆盖原记录，不新增 |
| 打卡奖励 | 保存当日打卡且 `items` 非空即触发 `checkin` 水滴（口径 C‑09） | 全部未服仍发 1 滴；是否已服只影响指数服药维度 |
| 归档 | 二次确认；说明历史保留 | 确认后只改 `archived` |
| 删除日志 | 二次确认；删除后不可恢复 | 仅删除对应日志，不改其他实体 |
| 浇水 | 余额 >0 且当日 <3 次 | 不满足时按钮禁用并说明原因 |
| 存储写入 | C02 返回/抛出异常 | 回滚并提示，不保留半写状态 |
| 日期范围 | 开始 ≤ 结束 | 结束早于开始时字段错误 |
| 目标睡眠 | 0.5–14，0.5 步长 | 越界时恢复上一个合法值 |

### 10.3 校验执行顺序

```text
用户提交
  → 读取表单值并 trim
  → HTML 约束（required / min / max / maxlength / step）
  → U01.validate(formType, values) 字段级校验
  → 实体 validate() 自检（枚举、区间、引用）
  → 控制类交叉字段/业务校验（重名、归档、日期、上限）
  → C02 写入（快照 + 回滚）
  → 成功 Toast + 局部刷新
```

执行约束：

1. 字段级校验一次返回全部错误，按表单顺序展示；聚焦第一个错误字段。
2. 输入时只更新字数计数与清除该字段旧错误，不在每次按键时全表校验；失焦与提交时校验。
3. 业务校验失败保留用户输入，不关闭弹窗；存储失败同样保留输入，便于重试。
4. 提交期间禁用提交按钮并设置 `isSubmitting`，防止重复写入；图片压缩期间禁用保存。
5. 校验器只返回错误数组 `[{ field, message }]`，不操作 DOM；视图负责渲染。
6. 实体 `validate()` 与控制类业务校验不得重复实现同一规则；字段规则归 U01，跨字段规则归控制类。

### 10.4 图片校验与压缩流程

```js
async function processImage(file) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new ValidationError('图片格式需为 JPG、PNG 或 WEBP，且不超过 100KB');
  }

  const bitmap = await loadBitmap(file);          // createImageBitmap，失败回退 Image
  let maxEdge = 320;
  let quality = 0.7;

  for (let attempt = 0; attempt < 6; attempt++) {
    const { width, height } = fitWithin(bitmap, maxEdge);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bytes = estimateBase64Bytes(dataUrl);
    if (bytes <= 100 * 1024) return dataUrl;

    if (quality > 0.4) quality -= 0.1;
    else maxEdge = maxEdge === 320 ? 256 : 192;
  }
  throw new ValidationError('图片压缩后仍超过 100KB，请更换');
}

function estimateBase64Bytes(dataUrl) {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.floor(base64.length * 3 / 4);
}
```

流程约束：

1. 只接受 JPG/PNG/WEBP；不接受 SVG、GIF、HTML，统一重绘为 JPEG，去除潜在脚本与元数据。
2. 压缩在保存前完成；只有压缩成功才替换 `imageData`；取消/失败保留原图。
3. 预览使用压缩后的 data URL；不长期持有原始 File 或 Object URL。
4. 计时与内存：压缩完成后释放 Canvas（宽高置 0）与 bitmap（`close()` 若可用）。
5. 单张二进制硬上限 100KB；base64 字符串约 136KB，符合 7.5 容量估算。

### 10.5 错误文案与展示规范

| 类型 | 展示位置 | 样式 | 示例 |
|---|---|---|---|
| 字段错误 | 输入框下方 | 12px 红字 + 红色边框 + 聚焦 | 症状描述需为 1 至 50 字 |
| 表单级业务错误 | 弹窗顶部摘要或 Toast | 琥珀/红浅底，说明原因 | 该慢病已归档，请重新选择 |
| 存储错误 | Toast | 红色图标 + 回滚说明 | 存储空间不足，本次操作已回滚 |
| 数据异常 | Toast（每会话一次） | 琥珀图标 + 默认值说明 | 本地数据异常，已使用默认值 |
| 成功 | Toast | 绿色勾 + 简短结果 | 已保存 |
| 删除/归档 | 确认框 | 说明后果，默认焦点取消 | 归档后历史保留，确认归档？ |

文案原则：**发生了什么 + 为什么 + 下一步**。不使用“操作失败”这类无信息文案；不指责用户；不把医学建议写进错误提示。

### 10.6 与需求 5.7 的对照

| 5.7 规则 | 本文落点 | 状态 |
|---|---|---|
| 慢病名称唯一 | 10.1、10.2 | 覆盖 |
| 单个忌口标签 1–10 字 | 10.1 | 覆盖 |
| 症状分值 1–10 整数 | 10.1 | 覆盖 |
| 症状描述 1–50 字 | 10.1 | 覆盖 |
| 餐次必选 | 10.1 | 覆盖 |
| 饮食内容 1–50 字 | 10.1 | 覆盖 |
| 药品名称唯一 | 10.1、10.2 | 覆盖 |
| 单次用量必填 | 10.1 | 覆盖 |
| 服用频率必填 | 10.1 | 覆盖 |
| 图片格式与 100KB | 10.1、10.4 | 覆盖 |
| 睡眠星级 1–5 | 10.1 | 覆盖 |
| 起床时间语义 | 10.1 说明 | 按 5.5 解释，不拦截合法跨天 |
| 记录时间不晚于当前 | 10.1 | 覆盖 |
| 历史开始 ≤ 结束 | 10.1 | 覆盖 |
| 目标睡眠 0.5–14 | 10.1 | 覆盖 |

设计补充规则（不削弱需求，只补齐实现边界）：备注 0–100 字、搜索关键词 1–30 字、打卡仅今天/昨天、浇水余额与次数、归档确认、存储配额回滚、压缩后再次校验 100KB。

---

## 11 系统非功能设计

> 本节按需求第 6 节 NFR‑01–NFR‑10 的编号与顺序组织，每条给出“目标 → 设计措施 → 验证方式”，便于逐条验收。

### 11.1 架构与可维护性（NFR‑01）

目标：单页 + Hash 路由；视图层、业务规则层与数据层分离；新增模块以“追加视图 + 实体”的方式扩展，不改动既有职责边界。

| 措施 | 落地 |
|---|---|
| 四层分离与单向依赖 | 表现层 B01–B12、C01 → 业务层 C03–C14 → 领域层 E01–E11、V01–V06 → 基础层 U01–U06、C02；依赖只向下，禁止反向调用（2.1、2.2） |
| 单页 Hash 路由 | C01 唯一解析 hash、注册视图、触发挂载；未知路由回落首页；新增页面只追加一条 `ROUTES` 与一个视图（2.5、6） |
| 模块与文件同构 | 16 个模块 M01–M16 与 `js/` 目录一一映射；模块边界与禁止事项见 3.3、3.5 |
| 命名一致 | 类名 B/C/E/V/U 前缀与编号一致；文件用 kebab-case；存储键、路由、枚举集中在 `constants.js` |
| 无魔法数 | 25/15/5/10、85/70/50、360/200/80、20/30 等阈值全部进常量并附注释（附录 A） |
| 纯函数优先 | U02 日期、U03 聚合、C11 评分尽量无副作用，便于单元测试；DOM 与存储副作用集中在 C02 与视图 |
| 错误可追踪 | 统一错误码与文案表；控制台只输出键名、操作、错误类型，不输出健康内容 |
| 文档同源 | 需求、分析、设计、迭代记录中的编号与阈值保持一致；变更按 12.4 同步 |
| 可测试钩子 | C11/C13 接受显式日期参数（清单见 1.4 第 4 条）；测试用固定日期与内存数据，不依赖真实“今天” |
| 依赖可审计 | 零第三方运行时依赖（无 CSS 框架、无图表库）；新增依赖需同步 1.2 与 12.5 |

扩展成本：新增一个业务模块 = 1 张实体字段表 + 1 个控制类 + 1 个视图 + 1 条路由（存储键复用九键约定，不新增）；既有模块不改签名。验证：模块映射核对（3.5）、依赖方向静态检查、代码评审。

### 11.2 界面与视觉（NFR‑02）

| 设计措施 | 落地 |
|---|---|
| 统一设计令牌 | 颜色、间距、圆角、阴影、模糊、时长全部走 CSS 变量；页面内禁止硬编码色值（`css/tokens.css`） |
| 温柔治愈配色 | 奶油/冷雾底 + 鼠尾草绿/雾蓝主色；暖砂作提醒；危险色仅小面积，浅底取深色档 |
| 三级玻璃材质 | G1 导航 20px、G2 内容 14px、G3 实心雾面；移动降到 10px，支持 reduced-transparency 降级 |
| 信息层级 | 展示数字 clamp(40–58)、页面标题 clamp(26–32)、正文 15、辅助 13、说明 12；主操作固定在页头右侧或卡片底部 |
| 留白与密度 | 大卡内边距 24–28px；模块间距 20–24px；移动端内边距 16px |
| 植物插画 | 内联 SVG，5 品种 × 4 阶段 × 4 状态；低饱和、无夸张表情，首页视觉焦点 |
| 图表美学 | 三线固定语义色、细网格、指数线略粗并带浅面积；空值断点真实呈现 |
| 动效克制 | 140/220/360ms；只做悬停、弹层、浇水、打卡；`prefers-reduced-motion` 下压到 1ms |
| 一致性 | 九页同一套组件与令牌；主题切换后图表、植物、标签、边框同步 |

视觉验收：在 360 / 390 / 768 / 1100 / 1440 / 1920 六个宽度、两套主题下各截一次，检查无横向滚动、无文字截断、无卡片错位、无颜色漂移；另在 125% / 150% 缩放下复查 1440。

### 11.3 表单校验（NFR‑03）

目标：全部输入在提交前拦截，越界、空值、超长、未来时间均给出中文字段级提示，失败不产生任何写入。

| 校验层 | 责任 | 落点 |
|---|---|---|
| 字段级 | U01 `validate(formType, values)` 返回 `errors[]`：必填、长度、数值区间、枚举、日期不晚于当前 | 10.1 |
| 实体级 | 实体 `validate()` 复核不变量（分值 1–10 整数、`taken` 为布尔、`water` 0–100 等） | 4.6 |
| 交叉/业务级 | 慢病与药品重名、慢病是否未归档、打卡日期仅当日/昨日、浇水余额与次数 | 10.2 |
| 图片级 | 类型白名单 → 体积 → 压缩 → 重编码后再次校验 ≤100KB | 10.4 |

执行顺序：字段级 → 实体级 → 交叉/业务级 → 写入（10.3）。首个错误字段获得焦点，弹窗保持打开并保留用户输入；校验未通过时控制类不构造实体、不调用 C02。

覆盖：需求 5.7 的 15 条规则 100% 覆盖（10.6），并另补 6 条实现边界（备注 0–100 字、搜索 1–30 字、打卡仅今天/昨天、浇水余额与次数、归档二次确认、压缩后二次校验）。验证：10.6 逐条用例 + 空值/越界/超长/未来时间四类负例。

### 11.4 操作反馈（NFR‑04）

| 操作 | 反馈 | 说明 |
|---|---|---|
| 新增/编辑保存 | 右上角成功 Toast「已保存」+ 列表局部刷新并高亮新行 | 不整页重绘 |
| 删除 | 二次确认（默认焦点在取消）→ Toast「已删除」 | 说明不可恢复 |
| 归档 | 二次确认「归档后历史保留」→ Toast「已归档」 | 列表移除，历史条目标注「已归档」 |
| 打卡保存 | Toast「已保存」+ 卡片进度即时更新；发放水滴时追加「+1 滴」 | 同日覆盖不重复提示 |
| 浇水 | 水分条与植物动画 220ms + Toast「浇水成功，水分 +30」 | 禁用时按钮附原因 |
| 主题切换 | 即时预览 + Toast「已切换为云朵蓝」 | 无闪烁、无重载 |
| 失败 | 红色 Toast 或表单级摘要，说明原因与下一步 | 存储失败附「已回滚」 |
| 禁用 | `disabled` + 文案原因（水滴不足/次数用完/无药品） | 不只靠颜色区分 |

规则：成功提示 2.5s 自动消失、同屏最多 3 条；错误提示需手动关闭或 5s 后消失；Toast 容器 `aria-live="polite"`，表单级错误摘要 `aria-live="assertive"`；确认框是唯一阻塞式反馈。动画 160/220ms，尊重 `prefers-reduced-motion`。验证：上表 7 类操作逐条走查，每类失败分支各测一次。

### 11.5 性能（NFR‑05）

性能目标：

| 场景 | 目标 |
|---|---|
| 首屏渲染 | < 1s（1000 条记录、20 张图片） |
| 单次增删改 | < 100ms（不含图片压缩） |
| 历史 1000 条分组 | < 300ms |
| 7/30 天图表构建 | < 200ms |
| 搜索候选 | < 50ms（40 条库） |
| 图片压缩 | < 500ms（常规手机照片） |

实现策略：

1. **C02 解析缓存**：读一次解析一次；写入后更新缓存；`storage` 事件失效；避免每次查询重复 `JSON.parse`。
2. **按日期过滤**：C04–C06 提供 `listByDate/listByRange`，在缓存数组上过滤；3000 条规模下 30 天窗口约 9 万次比较，远低于预算。
3. **批量 DOM**：列表用 `DocumentFragment` 一次性插入；事件委托到容器，不为每行绑定监听。
4. **图表重绘**：7/30 天切换只重算数据集；`resize` 走 160ms 防抖；离页移除监听并释放节点，避免反复进出历史页累积节点。
5. **搜索防抖**：输入 120ms 防抖；最多 8 条候选；键盘选择不触发全量重绘。
6. **图片异步**：压缩前禁用保存；压缩完成再写入；不阻塞列表渲染。
7. **历史折叠**：按日分组默认只展开最近 7 天；更早组按需展开，减少一次性 DOM 数量。
8. **避免布局抖动**：先读后写；批量更新；固定卡片高度/最小高度；图表容器预设高度。
9. **减少重复计算**：首页一次渲染内缓存 `calcDaily(today)` 结果；历史组头复用同一日结果；花园指数奖励复用 C11 返回值。

### 11.6 容量（NFR‑06）

目标：全部数据控制在 localStorage 约 5MB 配额内；单张图片压缩后 ≤100KB；写入失败必须回滚并提示。

| 项 | 预算/措施 |
|---|---|
| 持久化范围 | 只有九个 `chealth.*` 键落库；指数、周指标、图表序列、花园阶段等派生值只在内存计算（7.7） |
| 日志预算 | 3000 条日志/打卡约 0.9MB（按 0.3KB/条） |
| 图片预算 | 单张二进制 ≤100KB，base64 后约 ≤136KB；20 张约 2.7MB |
| 单例预算 | 慢病、药品、设置、花园、水滴约 0.01MB |
| 典型合计 | 约 3.6MB，占 5MB 配额约 72% |
| 预警阈值 | `estimateUsage() > 4MB`（约 80%）→ 设置页琥珀条 + 写入前提示 |
| 超限兜底 | `QuotaExceededError` → C02 恢复写入前字符串并返回失败 → Toast「存储空间不足，本次操作已回滚」 |
| 图片超限 | 压缩后仍 >100KB 则拒绝保存图片，表单保留其他字段并给出字段级错误 |

> 浏览器实际配额按 UTF‑16 与版本存在差异，因此容量估算只作预警，最终以写入异常回滚为兜底。

验证：构造 20 张图片 + 3000 条记录检查占用与首屏；mock `setItem` 抛 `QuotaExceededError`，确认九键均回滚、无半写入状态。

### 11.7 兼容性（NFR‑07）

| 项 | 要求/措施 |
|---|---|
| 浏览器 | Chrome / Edge 100+；不承诺 Safari/Firefox 旧版 |
| 本地打开 | `file://` 双击可用；经典脚本 + Hash 路由 |
| 静态服务器 | 任意静态服务器可预览；无需 URL 重写 |
| 分辨率 | 1366×768 为基准；1280 收窄侧栏；<1024 提示 |
| CSS | CSS 变量、Grid/Flex、SVG；不依赖实验特性 |
| JS | ES2020 语法；不使用 ES Module 静态导入；不使用顶层 await |
| 图片 | Canvas 2D；`createImageBitmap` 不可用时回退 `Image` |
| 存储 | 检测 localStorage 可用性；禁用/隐私模式下提示并禁用写入 |
| 字体 | 系统字体栈；不加载外部字体 |

localStorage 不可用时的处理：启动检测 `setItem/removeItem` 试验键；失败则显示阻断式提示“当前浏览器无法使用本地存储，请开启后重试”，页面可浏览但不允许写入，避免用户误以为已保存。

### 11.8 可靠性（NFR‑08）

目标：刷新与重开浏览器后数据完整；跨日结算幂等；异常输入不破坏已有数据。

| 措施 | 说明 |
|---|---|
| 九键固定 | 不新增第 10 个键；派生值不落库，避免结构膨胀 |
| 首次默认值 | C02 `ensureDefaults()` 只补缺失键，不覆盖已有数据 |
| 读取校验 | 顶层类型 + 实体字段校验；可修复字段补默认，不可修复条目本次隐藏但不回写 |
| 写入回滚 | 快照原字符串；异常恢复；多键按逆序回滚 |
| 幂等结算 | `lastSettleDate`、`waterCountToday`、钱包 `date` 防重复扣减/发放 |
| 同日覆盖 | 打卡按日期唯一，重复保存覆盖，不产生重复记录 |
| 跨标签页 | `storage` 事件失效缓存并重绘，提示“数据已在其他标签页更新” |
| 日期一致 | 全部日期经 U02，本地时区；不用 UTC 截断 |
| 异常输入 | 校验失败在任何写入之前返回，内存与存储均不变 |
| 风险披露 | 关于页说明“清除浏览器数据会删除全部记录”；导出/导入为 P2 |

验证：刷新与重开检查九个键内容一致；手工写入损坏 JSON 检查回退与提示；构造多键写入失败检查逆序回滚；同日重复进入首页检查水分与水滴不重复变化。

### 11.9 易用性（NFR‑09）

| 任务 | 路径 | 步数 |
|---|---|---|
| 记录症状 | 侧栏“症状日志”→ 记录症状 → 填分值与描述 → 保存 | 3 |
| 记录饮食 | 侧栏“饮食记录”→ 记录饮食 → 选餐次/填内容 → 保存 | 3 |
| 记录睡眠 | 侧栏“睡眠记录”→ 记录睡眠 → 选时间/星级 → 保存 | 3 |
| 完成打卡 | 首页 → 勾选已服 → 保存打卡 | 2–3 |
| 给植物浇水 | 首页 → 浇水 | 1 |
| 查看指数 | 首页首屏 | 0 |
| 查看趋势 | 侧栏“历史与趋势”→ 选 7/30 天 | 1–2 |

易用性措施：

1. **首屏即任务**：首页首屏同时呈现指数、花园、打卡与本周指标，不需要滚动即可完成当日核心操作。
2. **首次引导**：无数据时首页显示“添加慢病 → 添加药品 → 记录第一条”三步卡片，按钮直达对应路由。
3. **表单友好**：所有字段有标签、占位示例、字数计数与单位；时间默认当前；编辑预填原值；错误就地提示。
4. **默认可撤销**：删除/归档二次确认；弹窗有改动时关闭需确认；打卡未保存切页提示。
5. **键盘可用**：搜索框 ↑↓/Enter/Esc；弹窗 Esc；星评与分段控件方向键；Tab 顺序与视觉一致。
6. **状态可理解**：禁用按钮带原因（水滴不足、次数用完、无药品）；空状态给出下一步；Toast 说明结果。
7. **一致性**：九个页面共用同一套按钮、卡片、标签、空状态与提示位置，降低学习成本。
8. **记忆保留**：切路由保存滚动位置；主题、目标睡眠、植物品种持久化；搜索候选关闭后不残留。

验证：按上表路径逐条走查并记录实际步数；检查每条路径无多余弹窗、无二次确认误触。

### 11.10 隐私与本地数据安全（NFR‑10）

日志持久化在本机浏览器。远程问答的发送范围与目的地址在首次启用或改配时单独确认。

| 威胁/风险 | 设计措施 |
|---|---|
| 数据外传 | 默认离线。远程问答仅请求确认的 HTTPS 接口，发送健康摘要和近期远程会话，拒绝重定向。 |
| DOM XSS | 所有用户文本用 `textContent`/`setAttribute` 写入；禁止把用户数据拼进 `innerHTML`；模板只含静态结构 |
| 图片型 XSS | 只接受 JPG/PNG/WEBP；Canvas 重绘为 JPEG；拒绝 SVG/HTML/GIF；`img-src 'self' data:` |
| 脚本注入 | 不使用 `eval`、`new Function`、动态 `<script>`；CSP `script-src 'self'` |
| 原型污染 | 读取 JSON 后按字段白名单构造实体；不使用 `Object.assign` 把用户对象合并到配置/原型 |
| 明文存储 | 明确告知 localStorage 为同源明文；不承诺加密；公共电脑风险在关于页提示 |
| 误删 | 删除与归档有确认，清空本地数据需要输入「删除」。 |
| 数据损坏 | 读取校验、缺省补齐、解析失败回退、写入回滚；不自动覆盖原始数据 |
| 隐私最小化 | 只收集健康日志所需字段；不收集姓名、身份证、联系方式等身份信息 |

以下 CSP 是仅本地部署的示例。若部署需启用远程问答，应将 `connect-src` 设置为实际允许的 HTTPS 接口来源，并适配页面中的内联脚本。

```html
<meta http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
```

说明：`style-src 'unsafe-inline'` 用于内联样式与 SVG 渐变。`frame-ancestors` 由静态服务器的响应头下发。关于页与模型设置说明应明确日志的本机存储位置和远程问答的发送范围。

验证时，默认本地模式检查非本地请求数，远程问答使用模拟接口检查请求去向与内容。启用 CSP 的部署应另外验证其生效情况。

### 11.11 NFR 落实矩阵

| NFR | 设计措施 | 验证方式 |
|---|---|---|
| NFR‑01 架构与可维护性 | 四层分离、Hash 路由、模块/文件同构、常量集中、文档追溯、可测试钩子（11.1） | 模块映射核对、依赖方向检查、代码评审 |
| NFR‑02 界面与视觉 | 两套主题、统一设计令牌、共享组件库、温柔治愈配色、1440 基准与六宽度验收（11.2） | 九页 × 六宽度 × 双主题截图；主题切换；125%/150% 缩放 |
| NFR‑03 表单校验 | U01 + 实体自检 + 交叉校验；5.7 的 15 条全覆盖；统一中文文案（11.3、10） | 10.6 逐条用例 + 四类负例 |
| NFR‑04 操作反馈 | 成功 Toast、失败原因、字段错误、二次确认、禁用原因（11.4、8.6） | 增删改/归档/打卡/浇水/主题切换逐条走查 |
| NFR‑05 性能 | 解析缓存、日期过滤、Fragment、图表重绘防抖、搜索防抖、历史折叠（11.5） | 1000 条记录首屏 <1s、操作 <100ms、历史 <300ms |
| NFR‑06 容量 | 图片 ≤100KB、容量估算、4MB 预警、写入回滚（11.6、7.5） | 20 图 + 3000 条模拟；配额异常 mock |
| NFR‑07 兼容性 | Chrome/Edge 100+、本地资源、`file://` 可运行、特性检测、经典脚本（11.7） | 双击 index.html；静态服务器；断网 |
| NFR‑08 可靠性 | 九键默认值、读取校验、事务回滚、结算幂等、同日覆盖、跨标签页（11.8） | 刷新恢复；损坏 JSON；多键失败回滚 |
| NFR‑09 易用性 | 3 步记录、首屏任务、首次引导、就地校验、键盘、空状态（11.9） | 按 11.9 表格逐条走查步数 |
| NFR‑10 隐私 | 无网络上传、无埋点、CSP、textContent、图片重编码、明文披露（11.10） | Network 面板为空；XSS 载荷；关于页声明 |

### 11.12 风险与缓解

| 风险 | 触发 | 影响 | 缓解 | 残余风险 |
|---|---|---|---|---|
| 5MB 配额耗尽 | 大量图片/日志 | 写入失败 | 图片 100KB、4MB 预警、回滚、提示清理 | 用户不愿删图时无法继续保存 |
| 浏览器数据被清除 | 用户清理站点数据/换设备 | 全部记录丢失 | 关于页风险提示；导出/导入列为 P2 | 当前版本无备份能力 |
| 图片压缩失败 | 超大图/异常格式 | 无法保存图片 | 多轮降质/缩边；失败可只保存文字 | 极少数异常图片需用户更换 |
| 多标签页并发 | 同时开两个标签 | 后写覆盖先写/缓存过期 | storage 事件失效缓存并重绘；提示 | 极端同时提交仍可能后写覆盖 |
| 图表内存泄漏 | 反复进出历史页 | SVG 节点累积、卡顿 | B09 离场移除 `resize` 监听、清空定时器与节点引用 | 需在验收中反复切换验证 |
| 日期/时区错误 | 使用 UTC 截断 | 跨日归属错误 | 全部走 U02 本地日期；禁止 toISOString 截断 | 用户手动改系统时间会改变“今天” |
| XSS | 用户文本/图片 | 脚本执行、数据泄露 | textContent、CSP、图片重编码、拒绝 SVG | 旧浏览器 CSP 支持差异 |
| 样式漂移 | 页面各自硬编码 | 视觉不一致 | 令牌 + 组件库 + 截图验收 | 新页面需遵守组件库 |
| 误解指数为医学结论 | 首页分数 | 用户依赖分数判断病情 | 关于页免责声明；指数说明为自我管理参考 | 仍需用户阅读声明 |
| 性能退化 | 记录量增长/重复渲染 | 首屏变慢 | 缓存、过滤、Fragment、折叠、图表重绘防抖 | 超过 3000 条需进一步索引/归档 |

---

## 12 设计追溯与交付

### 12.1 设计交付清单

| 交付物 | 内容 | 状态 |
|---|---|---|
| `docs/04-design.md` | 本文：架构、模块、实体、ER、路由、存储、UI、统计、校验、NFR | 完成（v1.2） |
| `docs/design/` | 图 2-1、2-2、2-3、5-1 的 SVG / PNG 与生成脚本，类图与用例图分图 | 完成 |
| `docs/classdiagram/` | 图 5-1 与 5-2A–5-6B 共 11 张类图分域图的 SVG / PNG、`build_svg.py` / `shot_png.py` 与 README（拆图依据、字号自检、参数说明） | 完成 |
| `docs/05-iteration-log.md` | 需求到设计的逐轮提示词、生成结果与验收结论 | 完成 |
| `docs/06-acceptance.md` | 终检记录：全矩阵口径、对比度与触控清单、性能容量实测、复现命令 | 完成 |
| `docs/07-report.md` | 项目报告：项目概况、AI 开发过程、人工测试过程，附 4 张报告图与交付清单 | 完成 |
| `docs/report/` | 图 R-1 / R-2（九页与移动端截图拼图）、图 R-3（16 轮迭代与门禁）、图 R-4（缺陷收敛）的 PNG / SVG 与 `build_report_svg.py`、`README.md` | 完成 |
| `css/tokens.css` | 色彩、字体、间距、圆角、阴影、模糊、动效令牌；green / blue 双主题 | 完成 |
| `css/background.css` | 奶油底、柔光径向、颗粒；两套主题各一组 | 完成 |
| `css/glass.css` | G1 / G2 / G3 三级材质与降级 | 完成 |
| `css/shell.css` | 240px 侧栏、84px 图标栏、≤1023 页头 + 底部 Tab + 快速记录面板 | 完成 |
| `css/components.css` | 按钮、表单、Chip、分段、列表、空状态、Toast、弹窗 | 完成 |
| `css/home.css`、`record-forms.css`、`history.css`、`disease.css`、`medicine.css`、`settings.css`、`about.css` | 逐页局部样式（九页齐备） | 完成 |
| `css/assistant.css` | 小医生浮动按钮、对话面板、模型设置区（桌面与窄屏两档） | 完成 |
| `css/app.css` | 应用外壳组合层：视图容器、页头、骨架卡片、设置控件 | 完成 |
| `index.html` | 九个路由容器、三档外壳、快速记录面板、Toast 与 live 区；按分层顺序加载 50 个脚本 | 完成 |
| `js/config/constants.js` | 九键、九路由、枚举（含品种中文名）、阈值与首启默认值 | 完成 |
| `js/storage/storage-controller.js` | C02：读写单入口、补默认值、失败回滚、损坏自愈、容量估算、跨键事务用的 `snapshot` / `restore` | 完成 |
| `js/router/router-controller.js` | C01：解析、未知回落、离场、切换、渲染、滚动恢复、`refresh()` 原地重挂 | 完成 |
| `js/views/` | 九个真实视图 + `components/record-kit.js`、`components/plant-scene.js` + 常驻的 `assistant-panel.js` + Toast/确认框；含跨页编辑交接 | 完成 |
| `js/entities/` | E01–E10 实体（E07 打卡项内嵌于 E06）与 `entity-kit.js`（字段校验、时间戳、标签归一）；E08/E09 为可变状态对象，封装水分封顶、次数与余额上限 | 完成 |
| `js/controllers/` | C03–C15：记录、药品检索、打卡、历史聚合、每日/每周指数与连续达标、花园结算与浇水、设置、小医生（事实汇总 + 双模问答） | 完成 |
| `js/valueObjects/` | V01 指数结果、V02 本周指标、V03 图表数据集、V04 历史分组、V05 打卡摘要、V06 花园展示快照——六类全部为冻结实例，方法挂原型，`JSON.stringify` 不混入方法 | 完成 |
| `js/data/medicine-library.js` | E11 只读演示药品库（32 条，含别名与拼音） | 完成 |
| `js/data/assistant-knowledge.js` | D02 小医生本地问答：12 个意图 + 诊断边界拦截、关键词计分、按当日事实拼答 | 完成 |
| `pet/` | 桌宠 `capybara_pet.pyw`（ctypes 分层窗口，逐像素透明的贴图 + 气泡，单击打开日志，右键换形象）与 `assets/` 四张 PNG；`tools/build-pet-assets.mjs`、`tools/build-icon.mjs`、`tools/make-shortcuts.ps1` 为配套生成脚本 | 完成 |
| `tools/*-preview.html` | 五份页面预览覆盖七个页面（首页、三类记录、历史、设置、关于），另有令牌、玻璃、外壳、组件四份图层预览 | 完成 |
| `tools/tests/` | 二十个 CDP 脚本：九路由回归、花园 82 项、设置页、值对象、NFR 指标、图片与回滚、配额提示、形态图鉴、小医生、九页 × 六宽 × 双主题矩阵，以及造演示数据并出报告截图的三支出图脚本；附 README 说明口径 | 完成 |
| `screenshots/` | 360 / 390 / 768 / 1024 / 1100 / 1440 / 1920 与双主题验收截图；`screenshots/matrix/` 为 9 页 × 2 主题 × 2 档的矩阵截图；`screenshots/report/` 为带演示数据的报告用截图 | 完成 |
| 第 4 节字段表 | E01–E11 全字段、类型、约束、默认值 | 完成 |
| 第 7 节 JSON 样例 | 九个键的结构样例与默认值 | 完成 |
| 第 9 节算法 | 指数、周指标、图表、花园的计算规则与用例 | 完成 |
| 第 10 节校验 | 5.7 全量规则与交叉校验 | 完成 |
| 附录 A | 常量清单（键、路由、阈值、枚举） | 完成 |
| 附录 E | 31 条验收标准（AC‑01–AC‑31）与设计落点对照 | 完成 |

说明：`css/` 与 `tools/` 是 v1.2 新增的视觉层交付，九页样式与交互均已可独立验收；`js/` 下常量、工具、实体、值对象、存储、控制器、视图与路由已按 12.2 迭代 1–5 全部落地，十六个模块在代码与文档中一一对应，V01–V06 六个值对象均已抽出为独立文件。`docs/classdiagram/` 的 11 张类图分域图已重排到 8.0–9.8 pt，D‑06 闭环。全矩阵验收与 NFR 终检均已完成，报告图与打包见迭代 16；至此交付物无悬空项，偏差登记见 12.5。

### 12.2 迭代交付与门禁

| 阶段 | 交付 | 门禁 | 状态 |
|---|---|---|---|
| 迭代 1 | M01–M03、九视图占位、首页骨架 | 九路由可切换；刷新保持；空状态可见；两主题可切 | 完成（CDP 63 项） |
| 迭代 2 | M04、M05、完整 C02 | 慢病/症状 CRUD；归档保留；5.7 对应校验通过 | 完成（CDP 69 项） |
| 迭代 3 | M06、M08、M09、M10 | 饮食/药品/搜索/打卡；图片压缩；同日覆盖 | 完成（CDP 69 项） |
| 迭代 4 | M07、M11 | 睡眠跨天；历史区间/分组；1000 条 <300ms | 完成（CDP 69 项） |
| 迭代 5 | M12、M14、首页聚合 | 指数用例 A–K 通过；花园边界通过；水滴上限 | 完成（CDP 81 项） |
| 迭代 6 | M13、M15、M16、NFR | 7/30 图表断点；主题/设置/关于；离线与容量验收 | 完成（图表与两页已落地；NFR 实测 6 项全过，见 12.3 第 8 条） |

说明：迭代 1–5 的门禁均由 `test-views2.mjs` 与 `test-garden.mjs` 两套 CDP 断言实测，迭代 5 的 81 项中包含 9.8.3 的全部 12 条花园边界。迭代 6 的图表断点（D‑02）、设置与关于两页、离线与容量验收均已完成。迭代 7–16 不按模块划分，而是视觉层（令牌 → 玻璃 → 外壳 → 组件 → 九页 → 视图迁移）、交付终检（类图重排、值对象补全、NFR 指标、全矩阵验收）与报告打包三串，逐轮提示词与取舍见 `docs/05-iteration-log.md`。其中性能与容量数据：1000 条记录下首屏 158–183ms、历史 120 天（1019 条 / 120 组 / 10611 节点）点击到 DOM 完成 52.7ms、单次写入 1.5–1.8ms、存储 143.3KB、非本地请求 0 个。

### 12.3 设计完成定义（DoD）

1. 九个路由、九个存储键、16 个模块、49 个分析类（另加 D‑38 增量 3 类，合计 52 个对象）在代码与文档中一一对应。
2. E01–E11 字段、类型、枚举、默认值与第 4 节一致；JSON 样例可被解析。
3. 5.7 全部校验规则实现，错误文案一致；跨天睡眠、归档名称、打卡覆盖有明确行为。
4. 健康指数 A–K 用例与花园边界用例全部通过；首页、历史组头、图表、花园指数一致。
5. 7/30 天图表正确处理 `null` 断点与 0 分连续线；离页移除监听并释放节点。
6. 两套主题在九页一致生效；360–1920 六档宽度无横向滚动、无文字截断。实测：`test-matrix.mjs` 跑满 108 个组合，溢出 0、主题失效 0、截断 0；同轮抽样 36 个组合计算文字对比度，不达标色对 0 组；窄屏触控目标不足 44px 0 处。
7. 支持 `file://` 双击与静态服务器运行。默认模式无远程请求，授权远程问答后仅请求确认的 HTTPS 接口。
8. 1000 条记录首屏 <1s、历史 <300ms、单次操作 <100ms；20 张图片 + 3000 条记录容量在 5MB 估算内。实测：1000 条首屏 158–183ms，历史 120 天 1019 条从点击到 DOM 完成 52.7ms，单次写入 1.5–1.8ms，1000 条占 143.3KB（2.8%），单图 4–97KB。
9. 损坏 JSON、写入超限、多键失败均有回退与提示；不自动覆盖原始数据。实测：6 万条约 7.2MB 的写入被 `QUOTA` 拦下，旧数据原样保留，danger Toast 给出「存储空间不足，先清理一些记录再保存」。
10. 关于页说明日志的保存位置、可选问答的数据去向和记录用途，默认模式无非本地请求、埋点与第三方脚本。
11. 交付图可读：架构、启动、路由、ER 与 11 张类图分域图按 16–17 cm 单栏排版时，成员与标签字号均 ≥8 pt，图高不超过一页。

### 12.4 变更规则

1. **阈值变更**：先改需求，再改分析，再改本文第 9 节与测试用例；禁止只改代码。
2. **新增存储键**：视为需求变更；当前设计固定九个键，新增键需重新评估容量、默认值、回滚与迁移。
3. **新增路由**：同步更新 6.1 路由表、6.5 导航、8.3 页面设计、11.11 NFR 矩阵；保持九个入口的导航分组。
4. **实体字段变更**：同步更新 4.2 字段表、5.4 ER 图、7.2 JSON 样例、10.1 校验与 9.x 算法。
5. **算法变更**：必须更新 9.1 口径表、9.8 用例与首页/历史/图表/花园四处一致性说明。
6. **视觉变更**：只改令牌与组件，不在页面内硬编码；改后重跑六档宽度、双主题截图检查，并在 12.5 登记偏差。
7. **编号稳定**：B/C/E/V/U/M/FR/NFR 编号一旦分配不重复使用；废弃项标记而不是改号。

### 12.5 实现偏差与待办登记

规则：文档与实现不一致时，先在本表登记，再决定“改文档”还是“改代码”；不允许长期沉默偏差。

| 编号 | 文档原约定 | 当前实现 | 处理结论 |
|---|---|---|---|
| D‑01 | 技术形态含 TailwindCSS | 手写 CSS 令牌与组件，无构建链 | **改文档**：2.4、11.2 已同步为手写 CSS；理由为离线、`file://` 可运行、样式可控 |
| D‑02 | 9.6 图表用 Chart.js | 9.6 已重写为内联 SVG：`viewBox` 等比缩放、Catmull-Rom 平滑、`null` 断线、命中区 + `focusin` 提示、手机端 `viewBox` 加高 | **改文档（已闭环）**：零依赖、离线可用、样式全走令牌；C12 的 `render(container, dataset)` 容器由 `<canvas>` 改为 `<svg>`，类图分图仍写作 `render(canvas, dataset)`，以 9.6 为准 |
| D‑03 | 九个页面 | 九页均有真实视图与验收截图（`screenshots/view-*.png`），`#/disease`、`#/medicine` 已补 `disease.css`、`medicine.css` | **已闭环**：视觉规范复用 8.3 与 8.4 |
| D‑04 | 主题键 `white` / `blue` | 落地为 `green` / `blue` | **改文档**：4.2、4.4、7.2、7.3、10.1、附录 A 已全部改为 `green` |
| D‑05 | 九键持久化 | 预览页只读；应用内九个视图全部经 C02 真实读写；花园与水滴两键已由 C13 接入，首页进入即结算 | **已闭环**：预览页保持只读演示 |
| D‑06 | 交付图字号 ≥8pt | 领域分图原为 6 张、成员 4.8–5.3pt；已按子域成对拆为 11 张（1 张总览 + 10 张分域），并加入成员折行、列数收敛与长签名收缩 | **改代码（已闭环）**：`docs/classdiagram/build_svg.py` 增加 `use_wrap` 折行与 `pt_at` 打印字号自检，实测成员 8.7–9.8pt、标签 8.0–9.0pt，图高 625–842px；分析 5.2–5.7、5.9 与 README 同步为 11 张 |
| D‑07 | 9.6 图表容器高 320–360px | 桌面 300px、1024–1279 为 260px、手机按 `aspect-ratio` 自适应（约 190–210px） | **改文档**：与 8.7 响应式一致，图表卡随宽度收缩，不为凑高度留白 |
| D‑08 | 睡眠表单默认“当前时间倒推 7.5 小时” | 12:00 之后默认「昨夜 23:30 → 今早 07:00」，12:00 之前仍以当前时刻为起床时间 | **改文档**：并入 8.3.6 交互说明，避免白天补记出现“15:55 起床”这类怪时间 |
| D‑09 | V06 只有 6 个字段 | `GardenView` 在 6 个规范字段之外附带 `growthPoints`、`growthToNext`、`plantType`、`plantLabel`、`walletBalance`、`walletMax`、`waterCountToday`、`waterStreak`、`stageLabel`、`statusLabel`、`statusHint`、`blockReason` | **改文档**：这些是首页与设置页共用的只读展示字段，仍不写任何存储键；视图只认 V06，不越过 C13 读 E08/E09 |
| D‑10 | 颜色全部来自主题令牌 | 植物新增 `--plant-leaf` / `--plant-leaf-alt` / `--plant-leaf-pale` / `--plant-stem` 四个令牌，两套主题下都保持绿色 | **改文档**：花园是“活物”，若跟随强调色换温，云朵蓝主题下叶子会变成灰蓝，容易被误读为生病；盆、花、茎仍用 `--apricot` 与 `--warm` |
| D‑11 | 分析 3.3 的 C13 私有方法为 `applyDecay()`、`handleRecovery(date)`、`rollbackGrowth()`，公开方法不带日期参数 | 公开入口 `settle/onHomeEnter/water/grantForIndex` 均接受显式 `today`；私有方法拆为 `dayFact`、`hasActivityOn`、`evaluateStatus`（只求状态）、`applyStatus`（写回 + 枯萎计数 + 回退）、`rollbackTarget`（求回退目标值）；E08 的逐日衰减命名为 `applyDailyDecay(days)`，E09 补 `canEarn(source, key)` 只读判定 | **改文档（已闭环）**：分析 3.3 与 7.1.1 已按实现同步，7.1.1 给出概念名对照；显式日期参数的理由是让结算可由固定日期驱动、便于单测（分析 3.3 说明第 5 条） |
| D‑12 | 分析 3.5 列出 V03 `ChartDataset`（`isEmpty` / `pointCount`）与 V05 `CheckinSummary`（`ratio` / `isComplete`） | v1.1 之前二者是裸对象：`history-controller.buildDataset` 返回字面量，`checkin-record.summary` 返回 `{total, takenCount, allTaken}`，方法无处安放 | **改代码（已闭环）**：新增 `js/valueObjects/chart-dataset.js`（另带 `windowDays` 字段）与 `js/valueObjects/checkin-summary.js`（`ratio` 保留两位、`takenCount` 做 clamp、附 `label()`）；两处创建点改为返回值对象实例，下游读取的字段名不变，视图零改动 |
| D‑13 | 分析 3.5 的 V04 `HistoryGroup` 有 `recordCount()` / `hasCheckin()`，4.3 字段名为 `checkinSummary` | v1.1 之前 C10 直接返回对象字面量，字段名写作 `checkin`，两个方法缺失 | **改代码（已闭环）**：新增 `js/valueObjects/history-group.js`，`records` 取副本并冻结，字段改名 `checkinSummary` 与 4.3 对齐；`history-view` 改用 `group.hasCheckin()` 与 `group.checkinSummary`。至此 V01–V06 全部为独立文件 |
| D‑14 | NFR‑06「整体占用控制在 5MB 内；写入失败时回滚并提示」 | `LIMITS.STORAGE_SOFT_LIMIT` 此前只用于 `usage()` 的比例计算，写入路径不校验；Edge 的 `file://` 配额本身接近 5MB 但版本间可放宽，实测 6 万条约 7.2MB 的记录能被写入，用户要到浏览器真正拒绝时才看到失败。失败也只有回滚、没有提示 | **改代码（已闭环）**：`write()` 序列化后先算九键总量，超 5MB 抛 `QUOTA`；已超限时放行更小的值以便清理；`restore` 走 `writeRaw` 不受限。新增 `C02.onError(fn)` 通知口，`main.js` 注册为 danger Toast |
| D‑15 | 需求 5.1.8 / 5.6 与 ADR‑09：最长边 320px、JPEG 0.7 | 实现为最长边 720px、质量 0.82 → 0.34 逐档降质、不缩边长 | **改文档**：320px 在手机上会把药盒的用法用量糊掉；720px 保住小字，靠降质而非缩边压到 100KB。实测 1186KB 高熵 JPEG → 97KB / 31ms、2104KB PNG → 69KB / 48ms。需求升到 v2.3.2 并同步 5.1.8、5.6 |
| D‑16 | 2.6.4 设想「键 → 值内存缓存」与 `window.storage` 跨标签页同步 | 实现为无缓存直读，也不监听 `storage` 事件 | **改文档**：1000 条记录解析与分组合计 34ms，缓存收益抵不上一致性风险；单人本地应用不做多标签并发同步，省掉一整类竞态。2.6.4 已按实现重写 |
| D‑17 | 需求 7.2 与 8.1 约定「正文与次要文字 ≥4.5:1」 | 令牌只按 canvas 验算：`--text-faint` 在最亮的实心底上仅 3.3:1，`--text-secondary` 压在 `--surface-muted` 上 4.3:1，选中项（`--accent-strong` 打 `--accent-soft`）4.1:1；`--success` / `--danger` 也都在 3.9–4.3:1 | **改代码（已闭环）**：三层文字按**最差背景**反推——正文 9.2、次要 5.3、弱 4.7；主色深压到 `#506B59` / `#4D687D`（选中底 4.9:1）；品牌色拆出 `-ink` 档专供小字，纯色版继续用于图形与填充，插画柔和度不受影响 |
| D‑18 | 8.2 布局规格与 8.1 无障碍约定「可点区域 ≥44×44px」 | 窄屏上小按钮 40、分段控件 40（打卡日期段甚至 32）、筛选输入框 42、主题按钮 38、滑杆 24、Toast 关闭 32 | **改代码（已闭环）**：可点元素统一读 `--touch-target`；图标按钮保持 32px 视觉、用 `::after` 把热区补到 44；存储键名不再用省略号截断，改为 `overflow-wrap: anywhere` 折行 |
| D‑19 | 8.x 设置页「导出 / 导入 / 清空」，8.6 约定「导入按键覆盖并二次确认」；06 与 07 的验收表也列为已覆盖 | 设置页只有导出与清空，导入从未实现；`test-settings.mjs` 测的是静态预览页 `tools/settings-preview.html`，根本没有导入可测，所以三项文档里的「全绿」是空头承诺 | **改代码（已闭环）**：`settings-view` 补 `导入 JSON` 按钮与隐藏 `input[type=file]`；三条防线——`JSON.parse` 失败、`app !== 'CHealth'`、单键形态与 `KEY_META.kind` 不符即拒；跳过形态不符的键并在确认框里点名；写入走 `C02.write`（5 MB 软上限照旧生效），中途失败按逆序 `restore` 回滚。新增 `tools/tests/probe-import.mjs` 25 项覆盖四条路径，06 的套件表把 `test-settings` 的覆盖说明改为「测预览页」，导入另立一行 |
| D‑20 | 报告截图与演示数据固定写在脚本里，只有在跑 `shot-report.mjs` 的那个临时 profile 里才存在 | 验收时双击 `index.html` 看到的是空库，九页全是空状态，演示效果与报告截图对不上；跨天后即便导出过备份，记录日期也已过期 | **补工具**：新增 `tools/demo-seed.html`，按**当天**往前推 14 天造数后跳转首页（数据永远不过期）；`shot-report.mjs` 顺带把同一批数据导出成 `tools/demo-data.json`，供设置页「导入 JSON」载入。新增 `tools/tests/probe-seed.mjs` 14 项验证 |
| D‑21 | 8.x 的玻璃材质规格：G1 导航 / G2 内容 / G3 实心雾面，令牌给出模糊半径与透明度 | 首页三张主卡用的是 `glass--solid`（近乎不透明、无模糊），背景光斑只落在画布四角，`--glass-card-bg` 透明度 0.62、模糊仅 14px——玻璃结构写了却几乎没被用上，整体观感偏「白色实卡」 | **改代码（已闭环）**：首页全部卡片改 G2；`--blur-card` 14→22px、`--blur-nav` 20→26px、`--glass-saturation` 125%→165%；卡片底色透明度 0.62→0.50；新增斜向高光 `--glass-sheen` 与四周内高光；背景光斑 alpha 提升并补两处中部落点，让卡片背后真有内容可糊。`prefers-reduced-transparency` 与 `@supports` 降级路径不变，矩阵复跑对比度仍为 0 组不达标 |
| D‑22 | 植物形象由 `components/plant-scene.js` 的内联 SVG 绘制（5 品种 × 4 阶段 × 4 状态） | 用户新增手绘素材：卡皮巴拉医生形象一张，向日葵与多肉各 6 形态（发芽 / 生长 / 第三形态 / 开花 / 生病 / 枯萎）；原图 2048px、白底、右下带「豆包AI生成」水印，合计 35MB | **改代码（已闭环）**：新增 `tools/build-assets.mjs`，在浏览器 canvas 内完成「按裁切线把水印排除在画布外 → 自四边洪水填充去白底 → 按 alpha 裁包围盒 → 等比缩放 → 导出 WebP」，35MB 压到 526KB（13 张，27–62KB/张）。去背用**连通域**而非全局白色键控，避免误删花盆与花瓣里的白。向日葵与多肉改用插画（`plant-scene__img`），口渴态沿用阶段图并由 CSS 降饱和表示；绿萝、薄荷、雏菊仍走内联 SVG。卡皮巴拉进首页 hero 作为陪伴形象 |
| D‑23 | 交付形态为本地 `file://` 双击运行 | 验收需要一个可分享的在线网址 | **补部署**：`tools/build-dist.py` 裁出发布目录（74 文件 / 989KB，只含 `index.html`、`css/`、`js/`、`assets/`），经站点发布后得到 `https://manman-health.app.workbuddy.host/`。线上与本地同为纯静态、无后端、无非本地请求；`tools/tests/shot-online.mjs` 可对线上地址截图与核验。线上网关要求带 `sharecode` 参数访问（首次访问会种会话 cookie，之后同源资源放行），因此 `index.html` 末尾加了一段内联兜底：样式没生效时提示用户改用分享链接，而不是给一个白屏 |
| D‑24 | 4.2.5 Medicine 只有 `dosage` / `frequency` 两个 1–20 字自由文本 | 每加一种药都要手打「20mg / 次」「每日 3 次，餐后」，慢、易错、格式不统一 | **改代码**：新增 `doseAmount`（0.25–1000 的十进制）、`doseUnit`（14 个常用单位枚举）、`timesPerDay`（1–10 整数）、`timing`（饭前 / 随餐 / 饭后）。`dosage` 与 `frequency` 降级为**派生展示文本**，由四个字段生成，卡片、历史、检索、打卡、导出都不用改。旧数据不动：结构化字段为空即走原文本路径；用户在表单里改一次才转成结构化，表单用 `parseLegacyDosage` / `parseLegacyFrequency` 预填，抠不出来就留空让用户重选，不猜用量。`tools/tests/probe-fixes.mjs` 覆盖新表单、校验与旧数据兼容 |
| D‑25 | 8.4 记录页右侧「今日餐次」应随保存更新 | 保存后右侧摘要回到「吃了什么：还没写」，看起来像刚存的记录丢了；餐次胶囊只有高亮，看不出记了几条 | **改代码**：摘要分两种模式——有草稿时跟表单走，空表单时回落成「今天最近一餐」并显示记录时间；餐次胶囊加条数徽标与 `aria-label`（「午餐，今天已记 2 条」）。同时给 `diet` / `sleep` / `symptom` 三处 `desc()` 补 id 兜底排序：同一分钟记两条时，原先顺序取决于引擎稳定性，「最近一条」会随机指向，保存完看不到刚存的那条 |
| D‑26 | 7.x 品种只有向日葵与多肉的插画 | 绿萝、薄荷、雏菊在设置页仍是内联 SVG，与另外两个品种画风不一致 | **补素材**：`tools/build-assets.mjs` 增加三张单图，输出 `pothos-icon` / `mint-icon` / `daisy-icon`；`plant-scene.js` 新增 `plantIcon()`，设置页选择器优先用插画。这三个品种**只在设置页用插画**——花园里它们要经历四个生长阶段，一张「已开花」的图放到发芽期会跳戏，所以花园继续走 SVG |
| D‑27 | 首页只有卡皮巴拉医生一个形象 | 饮食与睡眠页缺陪伴形象；关于页仍写着「课程作品」「19 条功能需求」「文档基线」等交付口径 | **改代码**：饮食页侧栏换成「卡皮巴拉吃饭」、睡眠页换成「卡皮巴拉睡觉」（`record-aside__art--art`，172px 画框）；关于页去掉全部课程与作业表述，改写成运行方式、数据存储、版本记录三段面向使用者的说明 |
| D‑28 | 8.4 记录页右侧摘要「这一刻的记录」应反映当前这一条 | 症状页保存后右侧仍是「记录内容：还没写」——D‑25 只修了饮食页，症状页的 `refreshSummary()` 仍只读表单；保存成功后表单被清空，摘要就跟着变空，看起来像记录没存上。另外症状页侧栏还是内联 SVG 小植物，与饮食、睡眠两页的插画不一致 | **改代码**：症状页摘要套用同一套双模式（有草稿 / 编辑中跟表单，空表单回落「今天最近一次」并显示时间、慢病名、分值与描述），新增 `[data-summary-mode]` 提示行；侧栏换成「卡皮巴拉记录症状」（`record-aside__art--symptom`, `--rose-100` 底）。`tools/tests/probe-symptom.mjs` 31 项覆盖插画、双模式、编辑态、刷新回落、移动端与删空回落 |
| D‑29 | 12.x 交付说明只写「部署后访问分享链接」 | 改完部署，用户刷新页面看到的还是旧代码：侧栏仍是旧插画、摘要仍是「还没写」。线上文件本身已是新的（`curl` 取回的 `symptom-view.js` 里已经有 `capybara-symptom.webp`），问题在浏览器——网关对 css / js 只回 `Last-Modified`、没有 `Cache-Control`，浏览器按启发式规则缓存，同一标签页里跑的更是内存里那份旧脚本。这类「部署成功但看不见」比 404 难判断得多 | **改代码**：新增 `tools/bump-version.py`，把 `index.html` 里 60 处 css / js 引用统一改成 `?v=YYYYMMDDHHmm`，文件一变 URL 就变，浏览器必须重新取；同一版本号写进 `<html data-build>`，关于页「版本记录」显示「当前构建：2026-11-02 · 01:33」，让人一眼看出自己打开的是哪一版。`shot-online.mjs` 增加构建号打印，取值不符即说明拿到的是旧 HTML |
| D‑30 | 4.2.4 的 `durationMinutes` 为 0–2879，5.5 只约束「起床不晚于次日 23:59」 | 用户截图里首页「昨夜睡眠」写着 **31 小时 34 分**。跨天补 24 小时的规则本身没错，但补完之后没有上限：入睡填成前天 22:00、起床填成今天 05:34，差值补一天就得到 31:34，而且一路进了指数、周均值与历史标题，看起来像系统算错了。上限 47:59 等于允许「一次睡两整天」，这个区间没有任何现实含义 | **改代码（已闭环）**：`LIMITS.SLEEP_MAX_MINUTES` 由 2879 收到 **1439**（23 小时 59 分）。三道闸门写进 E04 `resolve()`：两端同一时刻直接拒；起床日期早于入睡日期直接拒；补完 24 小时后仍超过 1439 即判「日期填错」，返回 `{ok:false, message}`，由 C06 挂到 `wakeTime` 字段上。存量脏数据不删不改：C06 新增 `isOutOfRange` / `listUsable`，首页、睡眠页最近记录、历史标题统一走 `durationText()` 显示「时长待核对」，指数与周均值用 `listUsable` 过滤掉。`tools/tests/probe-sleep-limit.mjs` 35 项覆盖上限、跨天、脏数据保留、三项展示与移动端 |
| D‑31 | 8.1 品牌标识为「圆形色块 + 首字」的占位写法 | 侧栏顶部的圆形标记一直是纯色块，与卡皮巴拉插画的温柔风格脱节 | **补素材**：以 `plantsfigures/慢慢健康logo.jpg` 为源，`tools/build-assets.mjs` 增加 `crop` 参数（给定比例框时跳过自动 alpha 留边），按 `[0.21, 0.11, 0.79, 0.69]` 裁出「橘子 + 脸」，输出 `assets/brand/brand-mark.webp`（256px / 9.5KB，去白底保留透明度），共 19 张插画 772KB。`css/shell.css` 的 `.shell__brand-mark` 由 32px 提到 36px（移动端 29px），`border-radius:50%` + `background-size:92%`，底色用 `--accent-soft`，加一道内高光与极浅投影；品牌文字不变 |
| D‑32 | 7.x 绿萝、薄荷、雏菊在花园里只有内联 SVG，没有对应插画 | D‑22 / D‑26 时这三个品种只有一张成熟态图，只能做设置页选择器图标；花园里走内联 SVG，与已有六形态插画的向日葵、多肉画风不一致 | **补素材 + 改代码**：用户补齐绿萝、薄荷、雏菊各六形态手绘图，`tools/build-assets.mjs` 的 JOBS 增 18 项，输出 `pothos-* / mint-* / daisy-*` 六档 WebP（560px），成熟态与既有 `*-icon`（400px）同源；`plant-scene.js` 的 `ART_PLANTS` 纳入三个品种，五个品种的花园场景全部走插画，内联 SVG 降为素材缺失时的兜底。雏菊「最终形态」（三朵盛开）映射 `bloom`、「开花」（单朵初开）映射 `bud`，口渴态沿用阶段图由 CSS 降饱和。三张 `*-icon.webp` 保留，`probe-fixes` 的品种图标断言不变；`test-garden` 的插画解码断言由 2 品种扩到 5 品种（30 张） |
| D‑33 | 8.5 设置页的品种选择器只有五个静态缩略图，看不到各阶段形态 | 用户希望「鼠标移到植物上出现按钮，点进去能看到生长过程」。素材虽已备齐六形态（D‑32），但界面上没有呈现入口，用户无从知道每个品种会长成什么样、生病枯萎是什么样 | **改代码**：`settings-view.js` 的 `plantCard` 给每个品种包一层 `plant-picker__cell`，右上角加详情按钮（`button` 不能嵌套，故与选择按钮做成兄弟节点）；悬停 / 键盘聚焦浮出，窄屏（≤767px）与触屏能力常显。点击打开 `kit.modal`，复用 `plantSprite` 渲染 seed→sprout→bud→bloom→sick→wilted 六形态网格（3×2），与花园同一套素材与画法。详情按钮 `stopPropagation` 不触发品种切换；Esc / 知道了 / 遮罩均可关闭，离开设置页由 `onLeave` 清掉残留弹窗。`probe-plant-gallery.mjs` 24 项覆盖结构、浮出、弹窗、解码、不误触、关闭、窄屏、清理 |
| D‑34 | 8.5 设置页四张卡片各带一行解释副标题，卡片底部另有实现说明 | 用户反馈这些文字属于内部系统设计（主题令牌、对比度 4.5:1、玻璃降级、`chealth.settings` 键名、「九个键」计数），对使用者是冗余，且部分表述带 AI 腔 | **改文案**：`settings-view.js` 去掉全部 `app-card__sub` 副标题，删除对比度 / 玻璃降级说明与 `chealth.settings` 存储说明；品种卡片只保留「换品种不会重置成长进度」与图鉴入口提示，得分规则改为一句口语化陈述；导入、清空的确认框与提示把「键」改为「项数据」「记录」。页面副标题改为「调成自己习惯的样子」，`view__desc` 改为「换个主题、换株植物，定一个合适的睡眠目标」。图鉴弹窗删去「口渴不单独出图」一句。同步 08 报告 7.10 与 `tools/ch7-preview.html` 中引用旧文案的段落 |
| D‑35 | 8.5 图鉴与首页把四个阶段固定叫「种子 / 幼苗 / 花苞 / 盛开」，而绿萝、薄荷、多肉并不开花 | `garden-state.js` 的 `STAGE_LABEL` 是全局一份，`garden-view.stageLabel`、首页成长值说明与图鉴弹窗都直接取它；用户指出绿萝不会开花，「花苞、盛开」与素材表现（抽新叶、整株长满）对不上 | **改代码**：`garden-state.js` 增 `FOLIAGE_STAGE_LABEL`（bud=长叶、bloom=繁茂）、`stageLabelFor(plantType, stage)` 与 `doneLabelFor(plantType)`（开花品种「已盛开」，观叶与多肉「已长成」）；`garden-view` 的 `stageLabel` 改走前者，并新增展示字段 `doneLabel`；首页副标题与成长值说明、`plant-scene.describe()` 的 aria 文本、图鉴六格标签全部改用该函数，图鉴说明句由四个阶段名 join 生成，不再硬编码。阶段键与区间不变。`probe-plant-gallery` 增两条断言（绿萝为长叶 / 繁茂、雏菊仍为花苞 / 盛开） |
| D‑36 | 8.3.9 关于页有无障碍与版本记录两块；首页与记录页的空状态带「会出现在这里」一类说明 | 这些文字讲的是实现细节（键盘焦点循环、aria-live、构建号）或替用户预判「以后会有内容」，与使用者当下要做的事无关；用户要求删掉，关于页只保留一个版本号 | **改文案**：`about-view.js` 删掉无障碍卡、版本记录卡与 `buildLabel()`，项目信息里只留「版本 v1.0.0 / 运行方式 / 数据存储」，免责声明改通栏；`home-view.js` 删掉「今天达标后，连续天数会重新开始」（无连续达标时不显示该行）、打卡卡空状态只留「还没有添加药品。」、快捷入口副标题清空；`medicine-view.js` 空状态去掉「台账为空时，打卡面板不会生成记录」；饮食 / 睡眠 / 症状三页「最近记录」空状态去掉「第一条记录会出现在这里」；饮食忌口提示改为「可在慢病档案里添加」 |
| D‑37 | 8.2 触控目标 ≥44×44 | 图鉴详情按钮视觉 26px、用 `::after` 向外撑 9px 当热区；实测窄屏下只有左上两边能命中，右下被卡片自身截走，`test-matrix` 按元素矩形量也只有 26×26 | **改代码**：按钮本体做成 44×44 热区，26px 小圆点改由 `::before` 画在正中（焦点环同样画在圆点上），`top/right: -3px` 保持视觉位置不变。`test-matrix` 的触控检查补上「伪元素热区」分支：读 `::after` 的边距撑开矩形，再用 `elementFromPoint` 在四边中点验证确实命中该元素，命中不了就退回原矩形。`probe-plant-gallery` 改断「按钮 44×44」与「四边都能点到」两项 |
| D‑38 | 需求与设计都没有 AI 助手；用户提出「接一个 API 的小助手」 | 项目原本是纯静态、零网络，前端直接调模型会把密钥摊在页面里，也会让「非本地请求 0」的 NFR 失去意义 | **新增 C15 + V10 + D02**：小医生以浮动按钮 + 对话面板常驻，不新增路由，页面数仍为九个。问答双模——`chealth.settings.assistant` 里填了接口地址与密钥就走 OpenAI 兼容的 `/chat/completions`，没填则走 D02 本地引擎（12 个意图，按当日指数、三餐、睡眠、打卡、花园拼答）。事实只从既有控制器读取，不写入任何健康键；`exportAll` 剔除 `assistant` 字段，密钥不进备份；系统提示词限定只用给定数据、不做诊断、症状加重时建议就医。未配置接口时页面仍为零网络请求。`probe-assistant` 25 项 |
| D‑39 | 用户要一个「卡皮小医生」桌面宠物 | 浏览器小窗关掉页面就没了，也不能置顶；项目又要求零依赖 | **新增 `pet/capybara_pet.pyw`**：tkinter 无边框圆角卡片，`-topmost` 置顶、`-transparentcolor` 抠圆角、按住可拖，位置写 `%APPDATA%/manman-health/pet.json`；按时段提醒（07:30 早饭、09:00 吃药、12:30 午饭、15:00 起身、19:00 晚饭、22:30 与 23:30 催睡），右键菜单可打开日志、换形象、开关置顶、退出。四张素材由 `tools/build-pet-assets.mjs` 从 mascot WebP 转成 PNG，并预先合成到卡片底色，避免半透明边缘抠图后出现镂空描边。刻意不声明高 DPI：Tk 不能等比缩放位图，声明后 232px 卡片在高分屏会变小，改为交给系统整窗缩放。初版为 Tk 实现，用户随后提出去掉卡片外框、点击直达页面，见 D‑41 |
| D‑40 | 用户要「启动页的快捷方式」 | 双击 index.html 要先找到项目文件夹；桌宠也要手动定位 pythonw | **补生成脚本**：`tools/build-icon.mjs` 从品牌标记导出 256px `brand-mark.ico`（ICO 内嵌 PNG，省掉 BMP 调色板）；`tools/make-shortcuts.ps1` 在桌面与项目根各建两个 .lnk——「慢慢健康」指向 `index.html`（默认浏览器打开），「卡皮小医生」指向探测到的 pythonw 与桌宠脚本。桌面端只探测 `pythonw.exe` 是否存在，不再要求该解释器带 tkinter（桌宠已改为只用 ctypes 标准库，见 D‑41）。两个坑记在这里：`.ps1` 必须带 UTF-8 BOM，否则 5.1 版按 ANSI 解码中文会破坏引号配对；桌面路径要用系统的 Desktop 已知文件夹，不能拼 `%USERPROFILE%\Desktop` |
| D‑41 | 用户要求桌宠「不要外面这个框框，只要小医生和气泡对话框」，并且「点一下小医生就打开和网页一样的页面」，不要浏览器那一套 | Tk 的 `-transparentcolor` 只能整块抠一个颜色：边缘抗锯齿像素要么留一圈描边、要么被啃掉，做不出贴图效果；`os.startfile` 打开的是带地址栏与标签页的浏览器窗口，看着仍然是「在逛网页」 | **重写桌宠**：去掉 tkinter，改 ctypes 直调 Win32——窗口用 `WS_EX_LAYERED` 承载 `UpdateLayeredWindow`（`AC_SRC_ALPHA`），画面由 GDI+ 合成到 32 位 ARGB 位图，人物与气泡的边缘是真正的逐像素透明；`WM_NCHITTEST` 在 alpha 不高于 30 处返回 `HTTRANSPARENT`，透明区域不挡鼠标。窗口高度按气泡文字量伸缩、底边钉住，气泡尾巴始终搭在头顶；左键按住可拖（位移超过 5px 才算拖），单击打开日志；右键菜单换形象、总在最前、退出，位置与置顶状态仍写在 `%APPDATA%/manman-health/pet.json`。打开方式改 `msedge --app=<file URI>`：没有地址栏与标签页，任务栏是独立图标。踩到的坑记在这里——`--window-position` 会让 Edge 把新窗口丢成最小化，位置改为窗口出现后自己 `SetWindowPos`；Edge 会记住上次的最小化状态，摆位前先 `SW_RESTORE`；单靠 `SetForegroundWindow` 常被系统拦下，先临时置顶一次再取消。另外两处是在真机上点出来的——`ShowWindowAsync` 只是把恢复请求投进对方的消息队列，紧接着 `SetWindowPos` 仍作用在最小化状态上（坐标被忽略、窗口继续缩在任务栏），所以恢复要轮询 `IsIconic` 等它真的回来再摆位；Win32 常量漏定义（如 `SWP_NOMOVE`）会让整条点击路径抛 `NameError`，而 ctypes 回调里的异常只打一行「Exception ignored」就吞掉，表现为「点了没反应」，因此点击入口统一包一层失败兜底并在 `%APPDATA%/manman-health/pet-error.log` 留痕。素材由 `build-pet-assets.mjs` 沿 alpha 包围盒裁紧、保留透明通道输出（统一高 190）。配套 `tools/tests/_shot.py` 抓屏核对成品，走 GDI `BitBlt` 加手写 BMP 头，不依赖 PIL |
| D‑42 | 用户要求「桌宠有点太大了，小一点」「气泡的文字有点模糊」，并且「点桌宠的时候可以在桌宠所在的位置弹出我们应用的小页面……现在点开的这个页面还是像网页，标头有问题」 | 不声明 DPI 感知时，窗口位图被系统按 150% 整体放大再上屏，气泡文字先按小字号排版又被插值拉大，必然发虚；Chromium 应用窗口的标题栏是它自己在客户区里画的（不是 `WS_CAPTION`），改窗口样式去不掉，`theme-color` 也不影响它的颜色 | **按物理像素作图，再把标题栏裁掉**：启动即 `SetProcessDpiAwareness(2)`，外观尺寸统一写成 96 DPI 下的 CSS 值，由 `apply_scale()` 乘实际缩放比（本机 144 DPI，即 1.5），字体同步放大到 18.75px，位图 1:1 上屏；人物由 190 缩到 132 CSS px、窗口宽 240→170、字号 13.5→12.5。小窗改为点一下弹出：`msedge --app=<file URI>?panel=1`，随后量 `Chrome_RenderWidgetHostHWND` 子窗口相对窗口的矩形得到标题栏与边框厚度，再用 `SetWindowRgn` 把窗口裁成只剩网页内容——裁掉的部分是窗口上的洞，鼠标直接穿到下面的窗口或桌面，不会变成看不见的死区；窗口位置按内容区左上角对齐，贴在桌宠左边（右边、上方依次兜底），并跟随桌宠的置顶状态。页面侧 `?panel=1` 给根元素加 `is-panel`：隐藏侧栏与两层页头、顶一条 38px 细栏（名字 + ✕，`window.close()` 对应用窗口有效）、滚动条收细、标题写成「慢慢健康 · 小窗」（桌宠靠这个词认窗口）。素材高度改 240，132 CSS px 在 100% 与 150% 下都是缩小取样，不会放大糊边。新踩的坑：`-webkit-app-region: drag` 在应用窗口里不生效，拖动交回桌宠——拖桌宠时小窗跟着走；`SetForegroundWindow` 被前台锁拒绝时靠置顶解决 |
| D‑43 | 用户要求「点一下桌宠弹出界面，再次点桌宠就关闭界面」 | 原先点一下只负责「打开」：小窗已经开着时再点，走的是「找到窗口 → 摆回原位」那条分支，画面没有任何变化，关闭入口只留在右键菜单里；而 `WM_CLOSE` 发出后窗口的可见性和标题还会存在几百毫秒，紧接着的一下会被当成「已经开着」又摆回去，看起来就是点了没反应 | **点一下改成开关**：`toggle_panel()` 先找窗口，存在且没最小化就 `close_panel()`，否则 `open_panel()`；`close_panel()` 发完 `WM_CLOSE` 后轮询最多 1.5 秒等窗口真的消失才返回，避免关到一半又被自己摆回去；最小化的小窗视为「没开」，先 `restore_window()` 再摆位（最小化状态下 `SetWindowPos` 会被忽略，摆位等于没做）。右键菜单合并成一项「打开桌面小窗 / 收起桌面小窗」，按当前状态换字；开场气泡改成「点我就打开，再点一下收起」 |
| D‑44 | 用户反馈「我每次点这个桌宠的时候它都会加载一下大页面然后才变小，会有一个闪的效果」 | Edge 在已有浏览器进程里新开应用窗口时不理会 `--window-size` / `--window-position`，窗口总是按上次的尺寸（本机 1575×1499）先在左上角整块亮出来，网页也按那个宽度排一遍版，之后才轮到我们量尺寸、裁掉标题栏、挪到桌宠旁边——「大页面忽然缩成小窗」就是这一段；`STARTUPINFO` 的 `SW_HIDE` 也拦不住，Chromium 会自己 ShowWindow | **先藏后摆**：新窗口一露面（20ms 轮询）立刻用 `SetWindowRgn` 裁成 1×1，肉眼看不见，而窗口仍在屏幕上、照常排版——挪到屏幕外或 `SW_HIDE` 会让 Chromium 判定被遮挡、停止排版，内容区量出来是空的，裁形和摆位都会失败；然后改到目标尺寸、挪到桌宠旁边，位置落定后才把真正的区域（挖掉标题栏那条）露出来。摆位比对的是窗口**现在**的矩形而不是缓存，因为 Edge 会在加载完成后把它记住的位置写回来，另用一个 120ms 的定时器盯 1.5 秒纠偏。收起改成 `SW_HIDE` 而不是关窗，再点复用同一个窗口，实测 0.05–0.07 秒露出、没有任何加载过程；收起超过 30 秒才真关重开，重开走同一条「先藏后摆」的路，全程只剩约一帧的可见时间 |
| D‑45 | 用户反馈「首次点开快捷方式还是会有这个闪一下的问题」，以及「小界面的外框可不可以优化一下，页面元素和外框之间的空隙太小」 | 第一次打开时按标题（`慢慢健康 · 小窗`）认窗口，可这个标题要等页面 JS 跑完才设；而 Chromium 在页面画出来之前就把窗口显示了——实测点击后 190ms 窗口建好（藏着），260ms 被显示成 1575×1499 铺在左上角、标题还是 URL 编码的文件路径，600ms 才变成能认的标题，这几百毫秒就是「闪一下」。另外 Chromium 启动时会用自己的圆角区域覆盖窗口区域，我们在它显示前设的 1×1 会被清掉，把补区域压到 1ms 一次也按不住（实测仍漏 8～46ms） | ① 认窗口不再看标题：取打开前所有 `Chrome_WidgetWin_1`（无属主）句柄做集合，与打开后的集合求差，新冒出来的那个就是小窗，哪怕它还藏着；② 一见着就先 `SetWindowPos` 缩到 120px 见方再谈别的——区域被覆盖时最多露出一个小方块而不是一整页；③ 每 1ms 补一次 1×1 区域，量内容区每 10 轮才做一次（枚举子窗口很贵，混进每轮会把补区域拖到十几毫秒）；④ 内容区能量出来之后按「窗口 − 内容区」算边框厚度，一次调成目标尺寸，再裁形、摆位。实测首次打开的大面积裸露从 285ms 降到 8ms 以内（不到一帧）。外观：窗口区域改用圆角（14px），与站内卡片同一语气；小窗内边距左右 12→16、上 40→52、下 86→98，悬浮导航条左右与卡片对齐到 16 |

| D‑46 | 用户反馈「还是会闪一下」 | 顺着 D‑45 的「先藏后摆」再量一遍时间轴（`MMH_TRACE=1` 写 `%APPDATA%/manman-health/pet-trace.log`），真相是三段叠在一起：① 窗口 8ms 建好、80ms 内容区就能量，可网页 700ms 左右才排出第一帧，而 D‑45 在「量到内容区」时就摆位露窗，露出来的是那块还没画过的空白面板；② 露窗时 `_place_panel(force=True)` 会再 `shape_panel` 改一次尺寸，一次改尺寸＝一次重排重绘，空白又多一截；③ 页面侧 `is-panel` 是在 `main.js` 启动末尾才加的，第一帧先按整页排一遍再跳成小窗。另外「藏」也有个坑：窗口裁成 1×1 后 Chromium 会把剩下那点面积算作被遮挡，渲染进程降频，露出来照样空白 | ① **页面先认小窗**：`index.html` 的 `<head>` 里、样式表之前跑一小段内联脚本，`?panel=1` 时立刻给根元素加 `is-panel` 并写一条 `html{background:#FBF8F3}`——第一帧就按小窗排、底色就是画布色，不会先整页再跳、也不会先闪一块白；② **标题当「画完了」的信号**：这段脚本先把标题写成「慢慢健康」（不带小窗标记），`main.js` 在启动末尾用两帧 `rAF`（外加 160ms 兜底定时器，窗口没露出来时浏览器可能不给 rAF）之后才把标题换成「慢慢健康 · 小窗」，`router-controller` 也改成 `panelMode && panelReady` 才写短标题；③ **桌宠等这个标记再露窗**：窗口摆到最终位置和尺寸，全程用 1×1 区域裁着（每 10ms 补一次，Chromium 显示/改尺寸时会把自己的圆角区域盖回来），标题带标记后再等一帧才换真区域，露出来的第一帧就是内容；④ 差 1～2px 不再改尺寸（多改一次就多一次空白），露窗不再走 `force=True`，摆位沿用已量好的边框厚度；⑤ 给浏览器补 `--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding`——浏览器进程是这次新起的时生效，露窗零空白；已有 Edge 进程在跑时这几个开关会被单例吃掉，那条路仍会有一瞬空白，所以 ⑥ 页面侧给 `.is-panel .shell` 加 220ms 淡入（`prefers-reduced-motion` 下关掉），空白那一帧读起来就是「小窗在打开」而不是闪。兜底：标题 1.6 秒还不带标记（页面出错或浏览器把请求交给了别的实例）就按现状露出来，不把用户晾在点击无反应上。实测：新起浏览器进程时露窗即有内容；已有进程时空白从约 550ms 白板降到约 150～270ms 淡入。`node tools/tests/run-all.mjs` 17/17 通过 |

| D‑47 | 用户反馈首页「卡片布局不太好，画面不饱满，有大留白大空隙」 | 量下来两行都是「高卡定行高、矮卡按内容收高」：1440 下指数 354 / 花园 543（差 189），打卡空态 182 / 概览 352（差 170），矮卡下面就是一块页面底色；900 宽更明显，中间像断了一截 | ① 两行都改 `align-items: stretch`，同一行两张卡等高，行间不再有洞；② `.home__card` 改成纵向 flex，让多出来的高度在卡内消化：指数卡 `justify-content: space-between`（标题 / 环 / 说明 / 按钮平分），概览 `today-list` 吃满剩余并 `align-content: space-between`（行距摊开而不是把按钮顶到底），打卡 `check-list` 吃满、页脚贴底；③ 指数环改成 `clamp(154px, 13.5vw, 200px)` + `aspect-ratio: 1`，评分数字 `clamp(42px, 3.4vw, 52px)`，卡片被拉高时环有足够体量、不至于浮在一大片空里；④ 打卡空状态补一个 52px 圆角图标底并居中，从「两行小字」变成一张待办提示卡。实测 1440：两行底边齐平（543 / 543、391 / 391），1280 为 559 / 559；`node tools/tests/run-all.mjs` 17/17 通过 |

| D‑48 | 用户反馈「很多字体太小了，页面很大、组件很大、字体很小，就显得页面很空」 | 字号基本是样式表里的硬编码 px（279 处，其中 10～13px 占 180 处），`--fs-*` 令牌只在 4 处用到；1440 下正文 14～15、说明 11～12、图例 10，而卡片按 24px 间距铺开，比例就失衡了 | ① 统一上调一档：10→12、11→13、12→14、13→15、14→16、15→17、17→19、20→22、22→24，`css/*.css` 与 `about-view` 的内联样式同步替换（共 11 个样式文件）；② 令牌重定：`--fs-body 17`、`--fs-small 15`、`--fs-caption 14`、`--fs-h2 24`、`--fs-h3 19`、`--fs-h1 clamp(30px, 2.4vw, 36px)`、`--fs-display clamp(44px, 4.4vw, 62px)`；③ 趋势图按 1000 单位视口缩放，轴文字 10→13（手机 26→28），否则放大后仍只有 10 个物理像素；④ 小窗宽 400，首页问候语会折成「……慢慢 / 来。」，给 `.home__hero h1` 加 `text-wrap: balance` 并把窄屏 29→27，折在逗号处；⑤ 手机 `--fs-h1` 收到 26，页头标题在 390 不至于两行。验证：`run-all` 17/17（矩阵 108 组合，横向溢出 0、文字截断 0）；实看 1920 / 1440 / 1280 / 1024 / 768 / 400 / 390 七档，空态、有数据、弹窗三态都核对 |
| D‑49 | 8.4 药品台账「还没有在服药品」的空状态沿用 `kit.emptyCard` 唯一那张植物插画 | 空状态插画只有 `emptyArt()` 一张（茎 + 两片叶 + 花盆），慢病、药品、历史三处共用；药品页写「搜索药品库，或手动录入第一种」，配图却是盆栽，图文各说各的 | **改代码**：`record-kit.js` 把单张插画拆成 `emptyArtwork` 表（`plant` / `pill`），`emptyArt(kind)` 取值、缺省仍回植物，`emptyCard({ art })` 透传；`medicine-view` 传 `art: 'pill'`。`pill` 与植物同一套线条语言（`currentColor` 2px 描边 + 淡色块面）：斜放大胶囊（左半 `--accent-soft`、右半 `--surface-solid`、中间分界线）、右下小胶囊、左下圆药片（`--apricot-100`），120 单位画布、112px 显示；两套主题各截 3 倍图核对，白色半边没有突兀边界。`run-all` 17/17（矩阵 108 组合无溢出、无截断） |

---

## 附录

### 附录 A 常量清单

```js
// js/config/constants.js（建议结构）
const STORAGE_KEYS = {
  DISEASES: 'chealth.diseases',
  MEDICINES: 'chealth.medicines',
  SYMPTOM_LOGS: 'chealth.symptomLogs',
  DIET_LOGS: 'chealth.dietLogs',
  SLEEP_LOGS: 'chealth.sleepLogs',
  CHECKINS: 'chealth.medicationCheckins',
  GARDEN: 'chealth.garden',
  WALLET: 'chealth.waterWallet',
  SETTINGS: 'chealth.settings'
};

const ROUTE_KEYS = [
  'home', 'symptom', 'diet', 'sleep',
  'disease', 'medicine', 'history', 'settings', 'about'
];

const INDEX_RULES = {
  DIET_FULL: 25, DIET_MISS_ONE: 15, DIET_MISS_TWO: 5,
  TABOO_NONE: 25, TABOO_ONE: 10, TABOO_MANY: 0,
  SLEEP_EXACT: 25, SLEEP_NEAR: 15, SLEEP_FAR: 5,
  MED_ALL: 25, MED_PARTIAL: 10, MED_NONE: 0,
  LEVEL_EXCELLENT: 85, LEVEL_GOOD: 70, LEVEL_FAIR: 50,
  QUALIFIED: 85
};

const GARDEN_RULES = {
  INIT_WATER: 60,
  WATER_PER_ACTION: 30,
  GROWTH_PER_ACTION: 8,
  DECAY_NORMAL: 20,
  DECAY_SICK: 30,
  MAX_WATER: 100,
  MAX_WATER_TIMES: 3,
  MAX_WALLET: 30,
  MAX_EARN_DAILY: 7,
  STAGE_SPROUT: 80,
  STAGE_BUD: 200,
  STAGE_BLOOM: 360,
  NO_RECORD_SICK: 3,
  NO_RECORD_WILT: 7,
  STREAK_MAX: 3
};

const ENUMS = {
  MEAL: ['breakfast', 'lunch', 'dinner', 'snack'],
  GARDEN_STATUS: ['healthy', 'thirsty', 'sick', 'wilted'],
  STAGE: ['seed', 'sprout', 'bud', 'bloom'],
  THEME: ['green', 'blue'],      // green = 晨雾绿（默认），blue = 云朵蓝
  PLANT: ['sunflower', 'pothos', 'succulent', 'mint', 'daisy'],
  LEVEL: ['excellent', 'good', 'fair', 'poor']
};
```

### 附录 B 统计口径速查

| 项 | 速查 |
|---|---|
| 饮食 | 3 餐 25 / 2 餐 15 / 1 餐 5 / 0 餐 0；加餐不计 |
| 忌口 | 无饮食 0；有饮食且 0 条命中 25；1 条 10；≥2 条 0；按记录条数，不按标签数 |
| 睡眠 | 与目标差 0 分钟 25；1–59 分钟 15；≥60 分钟 5；无记录 0；多条取日均 |
| 服药 | 全服 25；部分 10；全未服 0；有药无打卡 0；无药且非全空 25；全空 0 |
| 总分 | 四维绝对加和，0–100，不乘权重 |
| 等级 | ≥85 优；70–84 良；50–69 一般；0–49 需关注 |
| 连续达标 | 从今日向前累加，遇 <85 停止；今日不达标为 0 |
| 本周有效日 | 症状/饮食/睡眠任一有记录；打卡不算 |
| 周均值 | 先按日均值，再对有该指标的日求平均；无数据 `null` |
| 图表 | 睡眠/不适无记录 `null` 断点；指数无记录 0 连续；窗口含今日 |
| 花园 | 浇水 +30 水/+8 成长，日限 3；衰减 −20，生病 −30；每日水滴上限 7，余额上限 30 |
| 花园有记录 | 症状/饮食/睡眠任一或当日打卡；但“2 条记录”只数日志（C‑10） |
| 打卡水滴 | 保存打卡且 items 非空 +1，与是否已服无关（C‑09） |
| 阶段 | 0–79 种子；80–199 幼苗；200–359 花苞；≥360 盛开 |

### 附录 C 手工验收路径

1. 双击 `index.html`，确认首页、九个侧栏入口、两套主题可切换；地址栏为 `#/home`。
2. 新增“慢性胃炎”，标签“辛辣/油腻”，尝试重名，确认提示；归档后列表消失，历史仍可解析。
3. 新增症状 4 分，新增三餐，晚餐勾选“辛辣”，新增睡眠 7 小时（目标 7），确认首页指数为 85（25+10+25+25）。
4. 新增两种药品，上传一张图片，确认压缩后 ≤100KB；归档一种，确认当日打卡清单只剩一种。
5. 首页勾选已服并保存，切换“昨日”补录，确认同日覆盖与“1/2”摘要。
6. 首页浇水，确认水滴 −1、水分 +30、成长 +8、当日次数 1/3；用完 3 次后按钮禁用。
7. 进入历史，切换 7/30 天，确认睡眠/不适断点与指数连续线；切走再回来，确认无图表残留/卡顿。
8. 设置改为云朵蓝主题、目标 7.5 小时、绿萝，刷新后保持；确认指数睡眠维度按 7.5 重算。
9. 在 DevTools 把 `chealth.dietLogs` 改为非法 JSON，刷新，确认提示“本地数据异常”且页面可用；恢复数据后正常。
10. 断网，确认无远程请求；用 1000 条模拟记录检查首屏与历史性能；确认关于页免责声明与隐私说明可见。

### 附录 D 文档与后续

| 文件 | 用途 |
|---|---|
| `docs/04-design.md` | 本设计文档，迭代 0 交付（v1.2） |
| `docs/design/fig-5-1-er.mmd` | 实体关系图源码，与 5.4 一致 |
| `docs/design/` | 设计阶段四张图的 SVG / PNG 与生成脚本 |
| `docs/07-report.md` | 项目报告：项目概况、AI 开发过程、人工测试过程 |
| `docs/03-analysis.md` | 上游系统分析，类/关系/时序/状态机 |
| `个人慢性病综合健康日志管理系统 — 需求分析 & 任务拆解.md` | 上游需求规格 |
| `docs/classdiagram/` | 类图与说明 |
| `docs/report/` | 报告图 R-1 ~ R-4 与生成脚本 |
| `docs/sequence/` | 顺序图与状态机 |
| `docs/usecase/` | 用例图（图 10-1、10-2） |
| `css/` | 设计令牌、材质、外壳、组件与逐页样式 |
| `tools/` | 八份页面预览，作为视觉回归基准 |
| `screenshots/` | 六宽度 × 双主题验收截图 |

### 附录 E 验收标准与设计落点对照

需求第 9 节的 31 条验收标准逐条对应到本文的实现位置，用于自测与评阅时逐项核对。列「9.8」指该条在 9.8 的边界用例中已给出期望值。

| 编号 | 检验项目 | 设计落点 |
|---|---|---|
| AC‑01 | 首页仪表盘 | 6.1 路由 `#/home`；8.3 首页版式；9.3 指数；9.4.2 本周四项（9.8.2） |
| AC‑02 | 慢病新增 | 4.1 E01 字段；C03 `create`；10.1 名称与标签规则 |
| AC‑03 | 慢病编辑与归档 | C03 `update` / `archive`；5.1 R06；归档过滤见 C03 `listActive` |
| AC‑04 | 症状新增 | C04 `create`；10.2 交叉校验（diseaseId 必须未归档）；U01 |
| AC‑05 | 症状维护 | C04 `update` / `remove`；8.6 删除二次确认 |
| AC‑06 | 饮食新增 | C05 `create`；10.1 内容 1–50 字与忌口多选 |
| AC‑07 | 饮食维护 | C05 `update` / `remove` |
| AC‑08 | 药品新增 | C07 `create`；10.4 图片校验与压缩；8.4 缩略图组件 |
| AC‑09 | 药品编辑与归档 | C07 `update` / `archive` / `replaceImage` |
| AC‑10 | 每日打卡 | C09 `getOrInitToday` / `save`；5.1 R40 组合；8.3 打卡卡 |
| AC‑11 | 睡眠新增 | C06 `create`；U02 `isCrossDay` / `minutesBetween`；10.2 未来时间拦截 |
| AC‑12 | 睡眠维护 | C06 `update` / `remove` |
| AC‑13 | 历史筛选 | C10 `listByRange` / `groupByDate`；6.1 `#/history`；V04 分组结构 |
| AC‑14 | 趋势图表 | 9.5 数据构建（同日取均值、无记录断点）；9.6 内联 SVG 渲染方案 |
| AC‑15 | 本地持久化 | 7.1 九个存储键；C02 `read` / `write` / `ensureDefaults` |
| AC‑16 | 主题切换 | 8.5 主题变量；C14 `setTheme`；B01 `applyTheme`；10.4 写入失败提示 |
| AC‑17 | 关于页 | 8.3 关于页文案；B11 纯静态视图 |
| AC‑18 | 归档保留 | E01 / E05 的 `archived` 字段；C03 / C07 只过滤列表、不改历史 |
| AC‑19 | 表单校验 | 10.1 字段级规则；10.2 交叉校验；10.3 执行顺序（9.8.1 用例 A–K） |
| AC‑20 | 空状态引导 | 8.6 三类空状态；B04 无慢病时跳转 `#/disease` |
| AC‑21 | 指数计算 | 9.3.2 四维计分与权重；缺失维度计 0、台账为空服药记 25（9.8.1） |
| AC‑22 | 忌口维护与勾选 | C03 `tabooUnion`；9.3.2 饮食维度按条数扣分；10.2 标签合法性 |
| AC‑23 | 指数展示 | 9.3 计算一次、三处复用；V01 / V02 / V04 三个值对象各自承载，避免口径分叉 |
| AC‑24 | 交互与容错 | 8.6 弹窗/确认/Toast；7.4 多键事务回滚；6.1 未知路由回落首页 |
| AC‑25 | 水滴获取 | 9.7.1 `earn` 与 `grantForIndex`（上限 7、余额 30、来源去重） |
| AC‑26 | 浇水成长 | 9.7.2 `water`（扣 1、水分 +30、成长 +8、每日 3 次）；E08 `addWater` / `addGrowth` / `recordWater` |
| AC‑27 | 植物状态 | 9.7.3 逐日衰减与惰性结算；9.7.4 判定顺序（4 状态、8 条转移） |
| AC‑28 | 枯萎惩罚 | 9.7.5 `rollbackTarget` 与阶段区间；`wiltCount` 累计不归零（9.8.3） |
| AC‑29 | 品种与形象 | E10 `plantType`；8.3 花园卡；8.4 形象组件按「品种 × 阶段 × 状态」渲染 |
| AC‑30 | 药品搜索添加 | C08 `loadLibrary` / `search` / `toDraft`；10.2 重名拦截；9.5 检索排序 |
| AC‑31 | 睡眠时长上限 | E04 `resolve()` 三道闸门 + `LIMITS.SLEEP_MAX_MINUTES`=1439；C06 `isOutOfRange` / `listUsable` / `durationText`；8.3.6 与 4.2.4 的「时长待核对」展示 |

覆盖情况：30 条全部有明确落点，无「仅靠人工把控」的条目；其中 17 条在 9.8 的边界用例中给出了可直接比对的期望值（AC‑04、10、11、14、19、21、22、23、24、25、26、27、28 等）。第 9 节未覆盖的交互细节（如 8.6 的 Toast 时长）在 8.6 自行约束，不回写需求。

后续实现阶段建议：先按第 3.7 节迭代 1 搭骨架与 C02，再按第 4 节实体、第 6 节路由、第 9 节算法、第 8 节 UI 的顺序落地；每次迭代结束用 12.3 DoD 与附录 C 路径验收，并把偏差回写到本文与需求/分析文档，保持三份文档同源。
