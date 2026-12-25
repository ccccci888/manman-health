# 个人慢性病综合健康日志管理系统 — 系统分析

| 项目 | 内容 |
|---|---|
| 文档版本 | v0.9 |
| 阶段 | 系统分析（已完成） |
| 撰写范围 | 任务 1–7：系统总体模块划分、候选对象识别与分类、对象职责与方法清单、对象关系与多重性、类图、关键用例时序图与状态机图、植物状态机的转移动作与实现映射 |
| 上游文档 | `个人慢性病综合健康日志管理系统 — 需求分析 & 任务拆解.md`（v2.3.1；视觉修订不改业务编号） |
| 配套产出 | `docs/classdiagram/`（正文六张分图的 `.svg` / `.png` 与生成脚本）、`docs/03-classdiagram.puml` 与 `.svg`（附录 A 完整单图）、`docs/sequence/`（一张时序图与一张状态机图的 `.puml` 与 `.svg`） |

> 说明：本文档按任务分节撰写，本版包含第 1–7 节。后续章节在对应任务确认后追加，编号连续。
>
> 增量说明：本文的 49 个对象、66 条关系与 11 张类图构成分析基线，对应需求 v2.3.3 的 19 条功能需求。基线冻结后新增的小医生功能（C15 控制类、V10 边界类、D02 问答数据）作为设计期增量登记在 `04-design.md` 修订表 D‑38，未并入本文的类图与关系表；计入增量为 52 个对象。本文凡称“49 个对象 / 49 个类”，均指该分析基线。

---

## 1 系统总体模块划分

### 1.1 划分原则

1. 按业务能力划分：每个模块对应一组内聚的业务能力，模块边界与需求文档第 4.1 节功能结构保持一致。
2. 按层次分离：展示与交互、业务规则、数据存取分属不同层，上层调用下层，依赖方向单一。
3. 单一数据入口：全部持久化操作经由本地存储模块，业务模块围绕数据实体组织。
4. 与视图边界对齐：九个视图各自归属一个业务模块，视图只负责渲染与事件转发。
5. 可独立验收：每个模块的职责可映射到验收标准，便于迭代交付与回归测试。

### 1.2 模块清单与职责

| 编号 | 模块名称 | 核心职责 | 对应需求 | 主要依赖 |
|---|---|---|---|---|
| M01 | 应用框架与路由 | 提供页面骨架、顶部导航与九个模块入口；解析 Hash 路由并挂载对应视图；在视图切换时保存滚动位置；检测自然日变更并触发首页与花园的跨日刷新；统一处理未匹配路由与运行期异常提示 | FR‑01、NFR‑01、NFR‑09 | M02、M03、M15 |
| M02 | 本地存储服务 | 统一封装 9 个存储键的读写；首次启动写入默认值；读取时做结构校验与缺省字段补齐；写入失败时回滚本次变更并抛出可提示的错误；提供容量占用估算 | FR‑13、FR‑16、NFR‑06、NFR‑08 | — |
| M03 | 通用组件与校验工具 | 提供弹窗、表单控件、Toast、空状态等通用组件；提供日期计算、按日聚合、排序、深拷贝等工具函数；实现 5.7 全部校验规则与图片压缩流程 | NFR‑01、NFR‑03、NFR‑04、NFR‑09 | — |
| M04 | 慢性病档案 | 维护慢病条目的新增、编辑、归档；维护每条慢病的忌口标签集合；校验名称唯一性与非空；向其他模块输出未归档慢病清单 | FR‑02、FR‑16 | M02、M03 |
| M05 | 症状日志 | 新增、编辑、删除症状记录；关联未归档慢病；校验不适分数 1‑10；提供按日期与按时间段的记录查询 | FR‑03、FR‑04 | M02、M03、M04 |
| M06 | 饮食记录 | 新增、编辑、删除饮食记录；维护餐次、食物内容与备注；记录本次勾选的忌口标签；提供按日查询与忌口统计 | FR‑05、FR‑06 | M02、M03、M04 |
| M07 | 睡眠记录 | 新增、编辑、删除睡眠记录；判定跨天并计算睡眠时长；保存星级与备注；输出以入睡日期归属的睡眠数据 | FR‑09、FR‑10 | M02、M03 |
| M08 | 药品台账 | 维护固定药品的名称、单次用量、服用频率；处理图片上传、压缩、替换与移除；执行归档并保留历史数据；输出未归档药品清单供打卡与检索使用 | FR‑07、FR‑16 | M02、M03 |
| M09 | 药品检索 | 加载内置模拟药品库；按名称、别名、拼音全拼与首字母匹配并排序；输出候选列表；为台账表单提供自动填充数据 | FR‑19 | M03、M08 |
| M10 | 服药打卡 | 依据未归档药品生成当日打卡清单；逐项保存服药状态；按日期唯一存储并覆盖同日结果；支持当日与昨日补录；输出当日打卡摘要与依从结果 | FR‑08 | M02、M08 |
| M11 | 历史查询 | 接收开始与结束日期，汇总症状、饮食、睡眠三类记录与当日打卡摘要；按日期分组并按时间倒序排列；解析归档条目名称并附加「已归档」标识；输出区间统计 | FR‑11、FR‑16 | M02、M03、M05、M06、M07、M10 |
| M12 | 健康指数 | 计算饮食规律、忌口、睡眠、服药四个维度的当日得分；按绝对口径合计为百分制总分；映射四级等级；统计连续达标天数；提供各维度的得分明细用于解释 | FR‑17 | M05、M06、M07、M10、M15 |
| M13 | 统计图表 | 构建 7 天与 30 天窗口；对同日多条症状与睡眠记录求日均值；无记录日期输出空值断点；提供三条序列的数据结构；输出可直接绘制的序列供视图用内联 SVG 渲染 | FR‑12 | M05、M07、M12、M03 |
| M14 | 健康花园 | 维护水滴余额与获取上限；执行浇水并更新水分与成长值；结算跨日水分衰减；判定健康、口渴、生病、枯萎四种状态；处理生病恢复与枯萎回退；按品种渲染植物形象 | FR‑18 | M02、M05、M06、M07、M10、M12、M15 |
| M15 | 设置与主题 | 维护主题选择并持久化；保存每日目标睡眠时长、植物品种与打卡补录开关；在应用启动时应用主题变量；向指数与花园模块提供配置读取接口 | FR‑14 | M02 |
| M16 | 关于与免责 | 展示项目名称、版本、技术栈、课程信息、免责声明与本地存储说明；提供静态内容渲染 | FR‑15 | M03 |

### 1.3 模块分层与协作

模块按职责归入四层：基础支撑层（M01‑M03）、业务数据层（M04‑M10）、回顾分析层（M11‑M14）、配置说明层（M15‑M16）。层间依赖单向向下，同层模块通过接口协作。

```plantuml
@startuml 模块协作图

skinparam componentStyle rectangle
skinparam packageStyle rectangle

package "基础支撑层" {
  [M01 应用框架与路由] as M01
  [M02 本地存储服务] as M02
  [M03 通用组件与校验工具] as M03
}

package "业务数据层" {
  [M04 慢性病档案] as M04
  [M05 症状日志] as M05
  [M06 饮食记录] as M06
  [M07 睡眠记录] as M07
  [M08 药品台账] as M08
  [M09 药品检索] as M09
  [M10 服药打卡] as M10
}

package "回顾分析层" {
  [M11 历史查询] as M11
  [M12 健康指数] as M12
  [M13 统计图表] as M13
  [M14 健康花园] as M14
}

package "配置说明层" {
  [M15 设置与主题] as M15
  [M16 关于与免责] as M16
}

M01 --> M02
M01 --> M03
M01 --> M15

M04 --> M02
M05 --> M02
M06 --> M02
M07 --> M02
M08 --> M02
M10 --> M02

M05 --> M04
M06 --> M04
M09 --> M08
M10 --> M08

M11 --> M05
M11 --> M06
M11 --> M07
M11 --> M10

M12 --> M05
M12 --> M06
M12 --> M07
M12 --> M10
M12 --> M15

M13 --> M05
M13 --> M07
M13 --> M12

M14 --> M05
M14 --> M06
M14 --> M07
M14 --> M10
M14 --> M12
M14 --> M15

M15 --> M02
M16 --> M03

@enduml
```

三条典型协作链路：

1. 记录链路：M01 挂载记录视图，视图收集输入后交由 M05（或 M06、M07）校验并写入 M02；写入成功后由 M12 重新计算当日指数，M14 结算当日水滴。
2. 回顾链路：M11 读取三类日志与打卡数据，按日期分组渲染；M13 以 7 天或 30 天窗口调用 M05、M07、M12 获取序列数据并绘制。
3. 打卡链路：M10 从 M08 获取未归档药品清单生成当日任务，保存打卡结果；M12 读取打卡依从结果计算服药维度得分，首页卡片同步刷新。

### 1.4 需求覆盖对照

| 需求 | 承载模块 | 说明 |
|---|---|---|
| FR‑01 | M01、M10、M12、M13、M14 | 首页骨架由 M01 提供，汇总数据由打卡、指数、花园与图表模块供给 |
| FR‑02 | M04 | 慢病条目与忌口标签维护 |
| FR‑03、FR‑04 | M05 | 症状记录的新增与维护 |
| FR‑05、FR‑06 | M06 | 饮食记录的新增与维护 |
| FR‑07 | M08 | 药品台账与图片 |
| FR‑08 | M10 | 每日服药打卡 |
| FR‑09、FR‑10 | M07 | 睡眠记录与跨天计算 |
| FR‑11 | M11 | 区间筛选与分组展示 |
| FR‑12 | M13 | 7 天与 30 天趋势图 |
| FR‑13 | M02 | 本地持久化 |
| FR‑14 | M15 | 主题与目标睡眠时长 |
| FR‑15 | M16 | 关于与免责 |
| FR‑16 | M02、M04、M08、M11 | 归档标记与历史保留 |
| FR‑17 | M12 | 健康指数计算与展示 |
| FR‑18 | M14 | 水滴、浇水与植物状态 |
| FR‑19 | M09 | 药品库检索与自动填充 |

| 非功能需求 | 承载模块 | 落实方式 |
|---|---|---|
| NFR‑01 | M01、M02、M03 及全部业务模块 | 分层与模块化目录，接口化调用 |
| NFR‑02 | M03、M15 | 统一组件与两套主题变量 |
| NFR‑03 | M03 | 校验规则集中实现，表单统一调用 |
| NFR‑04 | M03 | Toast 组件统一反馈 |
| NFR‑05 | M02、M11、M13 | 批量读写、分组渲染、图表实例复用 |
| NFR‑06 | M02、M08 | 容量估算与图片压缩、写入回滚 |
| NFR‑07 | 全局 | 纯静态资源与浏览器本地能力 |
| NFR‑08 | M02、M14 | 结构校验、跨日结算幂等 |
| NFR‑09 | M01、M03 | 快捷入口与空状态引导 |
| NFR‑10 | M02、M16 | 本地存储限定与说明文案 |

### 1.5 模块边界约定

1. 视图层职责：渲染视图、收集表单输入、转发用户事件；数据读取与写入统一调用对应业务模块的接口。
2. 业务层职责：执行业务规则、校验数据、组装视图所需结构；持久化统一经由 M02。
3. 派生数据：健康指数、周指标、植物状态在读取时计算，存储中仅保留原始记录与配置。
4. 归档解析：M04 与 M08 负责维护归档标记；M05、M06、M07、M10、M11 在读取时按标识解析名称并附加「已归档」标签。
5. 跨模块配置：目标睡眠时长、主题与植物品种由 M15 统一维护，M12、M14、M01 只读取配置。
6. 依赖方向：基础支撑层向业务层提供能力，业务层之间按 1.3 的链路单向调用，回顾分析层只消费业务层输出。

---

## 2 候选对象识别与分类

### 2.1 识别方法

1. 用例驱动：从需求文档第 10 章的 19 个用例提取主语、宾语与业务动词，得到候选对象与候选职责。
2. 界面映射：按 8.1 的九个视图与全局布局，识别边界类。
3. 动词归类：将“新增、编辑、归档、打卡、结算、聚合”等业务动作归入控制类。
4. 存储映射：按 7.2 的九个存储键识别实体类及其属性。
5. 派生提取：将读取时计算的结果（指数、周指标、图表序列）归为值对象，避免与持久化实体混淆。
6. 静态数据：将内置药品库识别为只读实体集合。

### 2.2 边界类候选

| 编号 | 边界类 | 视图/位置 | Hash 路由 | 核心交互 | 所属模块 |
|---|---|---|---|---|---|
| B01 | 应用外壳 `AppShell` | 全局布局 | — | 渲染左侧导航与内容区；应用主题类名；挂载当前视图；检测自然日变更 | M01 |
| B02 | 首页视图 `HomeView` | 首页仪表盘 | `#/home` | 展示今日汇总、指数与花园卡片、打卡卡片、本周指标、九个快捷入口 | M01 |
| B03 | 慢病视图 `DiseaseView` | 慢病管理 | `#/disease` | 慢病列表、新增与编辑入口、忌口标签编辑、归档确认 | M04 |
| B04 | 症状视图 `SymptomView` | 症状日志 | `#/symptom` | 新增与编辑表单、记录列表、删除确认 | M05 |
| B05 | 饮食视图 `DietView` | 饮食记录 | `#/diet` | 餐次选择、内容与备注录入、忌口标签勾选、记录列表 | M06 |
| B06 | 睡眠视图 `SleepView` | 睡眠记录 | `#/sleep` | 入睡与起床时间录入、时长即时预览、星级与备注、记录列表 | M07 |
| B07 | 药品视图 `MedicineView` | 药品台账 | `#/medicine` | 搜索候选、药品卡片与缩略图、图片上传与预览、打卡面板容器 | M08、M09、M10 |
| B08 | 打卡面板 `CheckinPanel` | 首页与药品页内嵌 | — | 渲染当日打卡清单、逐项勾选、提交结果、展示已服数量 | M10 |
| B09 | 历史视图 `HistoryView` | 历史查询 | `#/history` | 起止日期选择、按日分组列表、组头指数与打卡摘要、空状态 | M11 |
| B10 | 设置视图 `SettingsView` | 系统设置 | `#/settings` | 主题预览卡切换、目标睡眠时长、植物品种选择 | M15 |
| B11 | 关于视图 `AboutView` | 关于 | `#/about` | 渲染项目信息、技术栈、课程信息与免责声明 | M16 |
| B12 | 表单弹窗 `FormDialog` | 全局组件 | — | 承载新增与编辑表单、字段级校验提示、确认与取消 | M03 |

### 2.3 控制类候选

| 编号 | 控制类 | 核心职责 | 所属模块 |
|---|---|---|---|
| C01 | 路由控制器 `RouterController` | 解析 hash、注册与切换视图、维护当前路由、未知路由回首页 | M01 |
| C02 | 存储控制器 `StorageController` | 按存储键读写、首次默认值初始化、结构校验、写入失败回滚、容量估算 | M02 |
| C03 | 慢病控制器 `DiseaseController` | 慢病新增、编辑、归档、名称唯一性校验、忌口标签维护、未归档清单输出 | M04 |
| C04 | 症状控制器 `SymptomController` | 症状记录新增、编辑、删除、慢病有效性校验、分数校验、按日与区间查询 | M05 |
| C05 | 饮食控制器 `DietController` | 饮食记录新增、编辑、删除、餐次与内容校验、忌口标签保存、按日查询 | M06 |
| C06 | 睡眠控制器 `SleepController` | 睡眠记录新增、编辑、删除、跨天判定、时长计算、按入睡日期归属 | M07 |
| C07 | 药品控制器 `MedicineController` | 药品新增、编辑、归档、图片压缩与替换、未归档清单输出 | M08 |
| C08 | 药品检索控制器 `MedicineSearchController` | 加载药品库、关键词归一化、名称/别名/拼音/首字母匹配、排序与截断、填充数据输出 | M09 |
| C09 | 打卡控制器 `CheckinController` | 生成当日清单、逐项保存、同日覆盖、当日与昨日补录、摘要与依从结果输出 | M10 |
| C10 | 历史控制器 `HistoryController` | 区间合法性校验、三类记录与打卡摘要合并、按日分组、归档名称解析 | M11 |
| C11 | 指数控制器 `IndexController` | 四维子分计算、绝对口径合计、等级映射、连续达标统计、得分明细输出 | M12 |
| C12 | 图表控制器 `ChartController` | 构建 7/30 天窗口、按日聚合、空值断点、序列数据组装、图表实例创建与销毁 | M13 |
| C13 | 花园控制器 `GardenController` | 水滴发放与上限控制、浇水执行、跨日水分结算、状态判定与转移、品种形象映射 | M14 |
| C14 | 设置控制器 `SettingsController` | 主题切换与持久化、目标睡眠时长读写、植物品种读写、默认设置初始化 | M15 |

### 2.4 实体类候选

| 编号 | 实体类 | 对应存储键 | 关键属性 | 说明 |
|---|---|---|---|---|
| E01 | 慢性病 `Disease` | `chealth.diseases` | `id`、`name`、`tabooTags[]`、`archived`、`createdAt` | 归档条目保留在主集合中 |
| E02 | 症状日志 `SymptomLog` | `chealth.symptomLogs` | `id`、`diseaseId`、`severity`、`description`、`recordedAt` | `severity` 取 1‑10 |
| E03 | 饮食日志 `DietLog` | `chealth.dietLogs` | `id`、`mealType`、`content`、`note`、`recordedAt`、`tabooTags[]` | `content` 限 1‑50 字 |
| E04 | 睡眠日志 `SleepLog` | `chealth.sleepLogs` | `id`、`bedTime`、`wakeTime`、`sleepDate`、`durationMinutes`、`rating`、`note` | `sleepDate` 取入睡日期 |
| E05 | 药品 `Medicine` | `chealth.medicines` | `id`、`name`、`dosage`、`frequency`、`imageData`、`archived`、`createdAt` | `imageData` 为压缩后的 base64 |
| E06 | 打卡记录 `CheckinRecord` | `chealth.medicationCheckins` | `id`、`date`、`items[]` | 每个日期至多一条 |
| E07 | 打卡项 `CheckinItem` | 随 E06 存储 | `medicineId`、`taken` | 属于某条打卡记录 |
| E08 | 花园状态 `GardenState` | `chealth.garden` | `growthPoints`、`water`、`status`、`wiltCount`、`lastSettleDate`、`lastRecordDate` | 阶段由成长值推导 |
| E09 | 水滴账户 `WaterWallet` | `chealth.waterWallet` | `balance`、`date`、`earnedToday`、`sources[]` | 记录当日水滴来源 |
| E10 | 系统设置 `Settings` | `chealth.settings` | `theme`、`sleepTargetHours`、`plantType` | 全局单例配置 |
| E11 | 药品库条目 `MedicineLibraryItem` | `data/medicine-library.js` | `name`、`aliases[]`、`pinyin`、`initials`、`defaultDosage`、`defaultFrequency`、`category` | 只读演示数据，不写入本地存储 |

补充说明：E08 为支撑 5.6 的“每日浇水 3 次”判定，在分析阶段补充 `lastWaterDate` 与 `waterCountToday` 两个实现属性，语义与需求规则一致；任务 7 为判定枯萎恢复的“连续 3 天各浇水 1 次”再补 `waterStreak`（连续浇水天数，封顶 3，见 7.7）。

### 2.5 值对象与工具类候选

| 编号 | 值对象 | 组成 | 产生者 |
|---|---|---|---|
| V01 | 健康指数结果 `HealthIndexResult` | `total`、`dietScore`、`tabooScore`、`sleepScore`、`medicationScore`、`level`、`qualified` | C11 |
| V02 | 本周指标 `WeeklyMetrics` | `activeDays`、`avgSleepHours`、`avgSeverity`、`medicationAdherenceDays` | C11 |
| V03 | 图表数据集 `ChartDataset` | `labels[]`、`sleepSeries[]`、`severitySeries[]`、`indexSeries[]` | C12 |
| V04 | 历史分组 `HistoryGroup` | `date`、`index`、`checkinSummary`、`records[]` | C10 |
| V05 | 打卡摘要 `CheckinSummary` | `total`、`takenCount`、`allTaken` | E06（C09 调用） |
| V06 | 花园视图模型 `GardenView` | `stage`、`condition`、`water`、`growthPercent`、`canWater`、`remainingTimesToday` | C13 |

| 编号 | 工具类 | 职责 |
|---|---|---|
| U01 | 校验器 `Validator` | 实现 5.7 全部字段规则，返回字段级错误信息 |
| U02 | 日期工具 `DateUtils` | 自然日划分、跨天判定、区间枚举、日期键格式化 |
| U03 | 聚合工具 `Aggregator` | 按日求均值、计数、排序、分组 |
| U04 | 图片处理器 `ImageProcessor` | 格式校验、缩放至最长边 320 像素、JPEG 压缩、base64 输出与体积检测 |
| U05 | 通知器 `Notifier` | Toast 轻提示、确认弹窗调用、错误原因展示 |
| U06 | 标识生成器 `IdGenerator` | 生成记录唯一标识 |

### 2.6 候选对象归并处理

| 候选名词 | 处理方式 | 说明 |
|---|---|---|
| 用户 | 参与者 | 位于系统边界之外，在用例图中出现 |
| 主题 | 属性 | 作为 `Settings.theme` 的枚举取值 |
| 忌口标签 | 属性 | 作为 `Disease.tabooTags[]` 与 `DietLog.tabooTags[]` 的字符串集合 |
| 健康指数 | 值对象 V01 | 读取时计算，结果随请求产生 |
| 本周指标 | 值对象 V02 | 由日志与打卡汇总得到 |
| 植物阶段 | 派生属性 | 由 `growthPoints` 区间推导，归入 V06 |
| 图表对象 | 控制类内部状态 | 图表数据集由 C12 计算，绘制节点由 B09 持有与释放 |
| 存储键 | 控制类内部常量 | 由 C02 统一封装，业务类按实体类型调用 |
| 药品库 | 只读实体集合 | 由 E11 组成，随页面加载 |

### 2.7 分类汇总与模块覆盖

| 类别 | 数量 | 编号范围 |
|---|---|---|
| 边界类 | 12 | B01‑B12 |
| 控制类 | 14 | C01‑C14 |
| 实体类 | 11 | E01‑E11 |
| 值对象 | 6 | V01‑V06 |
| 工具类 | 6 | U01‑U06 |

| 模块 | 候选对象 |
|---|---|
| M01 应用框架与路由 | B01、B02、C01 |
| M02 本地存储服务 | C02 |
| M03 通用组件与校验工具 | B12、U01、U02、U03、U04、U05、U06 |
| M04 慢性病档案 | B03、C03、E01 |
| M05 症状日志 | B04、C04、E02 |
| M06 饮食记录 | B05、C05、E03 |
| M07 睡眠记录 | B06、C06、E04 |
| M08 药品台账 | B07、C07、E05 |
| M09 药品检索 | C08、E11 |
| M10 服药打卡 | B08、C09、E06、E07、V05 |
| M11 历史查询 | B09、C10、V04 |
| M12 健康指数 | C11、V01、V02 |
| M13 统计图表 | C12、V03 |
| M14 健康花园 | C13、E08、E09、V06 |
| M15 设置与主题 | B10、C14、E10 |
| M16 关于与免责 | B11 |

结论：16 个模块均有候选对象承载，11 个实体与 7.2 的九个存储键及一处静态资源一一对应，后续职责分配与关系分析以此 49 个候选对象为基础。

---

## 3 对象职责与方法清单

本章为第 2 节识别出的 49 个候选对象逐一确定单一职责，并给出主要方法签名，作为后续类图与时序图的统一契约。方法仅描述职责边界与协作接口，不代表实现代码。

签名记法：

1. `+` 表示对外可见方法，`-` 表示对象内部方法，不供其他对象调用。
2. 类型采用 JavaScript 语义：`string`、`number`、`boolean`、`Date`、`object`、`any`，以及第 2 节定义的实体 `E`、值对象 `V`；异步方法写作 `Promise(结果类型)`，集合写作 `Map(键类型, 值类型)`。
3. 日期与日期键统一为 `YYYY-MM-DD` 字符串，时间统一为 `YYYY-MM-DDTHH:mm` 字符串。
4. `object` 仅用于方法级临时结构（如表单配置、填充草稿），不承担业务身份，不持久化。

### 3.1 职责分配原则

1. 单一职责：边界类只管渲染与事件转发；控制类只编排用例；实体类只维护自身数据与不变量；值对象只承载结果；工具类只提供无状态算法。
2. 信息专家：把计算放在拥有所需数据的对象上。今日指数由 C11 计算，因其掌握四类记录的查询入口；睡眠时长由 C06 依据两个时间点计算，E04 只保存结果。
3. 控制器模式：每个用例由唯一控制类承接，视图不直接访问 localStorage，实体不感知存储键。
4. 创建者：日志实体由对应控制类创建并写入；`CheckinItem` 由 C09 依据未归档药品清单批量创建；值对象由产生它的控制类或实体构造。
5. 低耦合：视图只依赖控制类的公开方法；控制类只通过 C02 读写存储；跨模块只传递实体、值对象或只读查询结果。
6. 纯虚构：C02 与 U01‑U06 是为隔离存储、校验、日期、图片、提示等易变实现而设的抽象，不对应现实业务名词。
7. 受保护变化：主题取值集中于 E10 与 C14，药品库集中于 E11 与 C08，图片压缩参数集中于 U04，主题样式集中于 B01，变化时不影响其他对象。
8. 避免膨胀：首页汇总、表单字段配置、图表对象等只在方法内短暂存在，不单独建模为类。

### 3.2 边界类职责与方法

边界类不实现业务规则，只负责三件事：渲染当前数据、采集用户输入、把事件转发给控制类。所有持久化与计算均不得出现在边界类中。

| 编号 | 对象 | 职责 | 主要方法 |
|---|---|---|---|
| B01 | `AppShell` | 维护页面外壳、导航高亮、主题类名与视图挂载；监听路由与自然日变更 | `+init(): void`；`+mount(route: string): void`；`+renderNav(activeRoute: string): void`；`+applyTheme(theme: string): void`；`+onDayRollover(): void`；`-bindGlobalEvents(): void` |
| B02 | `HomeView` | 汇总渲染今日三类记录数量、指数卡片、花园、打卡卡片、本周指标与快捷入口 | `+render(): void`；`+refresh(): void`；`+onQuickEntry(route: string): void`；`-renderTodaySummary(): void`；`-renderIndexCard(result: HealthIndexResult): void`；`-renderWeekly(metrics: WeeklyMetrics): void`；`-renderCheckin(summary: CheckinSummary): void` |
| B03 | `DiseaseView` | 渲染未归档慢病列表与忌口标签；发起新增、编辑、归档操作 | `+render(): void`；`+openCreate(): void`；`+openEdit(id: string): void`；`+archive(id: string): void`；`-renderList(items: Disease[]): void`；`-renderTags(tags: string[]): void` |
| B04 | `SymptomView` | 渲染症状记录列表；打开新增/编辑表单；发起删除 | `+render(): void`；`+openForm(logId?: string): void`；`+remove(id: string): void`；`-renderList(logs: SymptomLog[]): void`；`-renderDiseaseOptions(): void` |
| B05 | `DietView` | 渲染饮食记录与忌口勾选项；打开表单；发起删除 | `+render(): void`；`+openForm(logId?: string): void`；`+remove(id: string): void`；`-renderTabooOptions(): void`；`-renderList(logs: DietLog[]): void` |
| B06 | `SleepView` | 渲染睡眠记录；录入两个时间点并即时预览时长；发起删除 | `+render(): void`；`+openForm(logId?: string): void`；`+remove(id: string): void`；`+previewDuration(bedTime: string, wakeTime: string): string`；`-renderList(logs: SleepLog[]): void` |
| B07 | `MedicineView` | 渲染药品卡片、缩略图与搜索候选；处理图片选择、候选选中与归档 | `+render(): void`；`+openForm(medicineId?: string): void`；`+onSearchInput(keyword: string): void`；`+onCandidateSelected(item: MedicineLibraryItem): void`；`+onImageSelected(file: File): void`；`+archive(id: string): void`；`-renderCandidates(items: MedicineLibraryItem[]): void`；`-renderList(items: Medicine[]): void` |
| B08 | `CheckinPanel` | 渲染当日打卡项与已服数量；逐项切换；提交打卡结果 | `+render(date: string): void`；`+toggle(medicineId: string): void`；`+submit(): void`；`+showSummary(summary: CheckinSummary): void`；`-renderItems(items: CheckinItem[], medicines: Medicine[]): void` |
| B09 | `HistoryView` | 渲染起止日期控件、按日分组列表、组头指数与打卡摘要；承载趋势图容器 | `+render(): void`；`+applyRange(startDate: string, endDate: string): void`；`+showGroups(groups: HistoryGroup[]): void`；`+showEmpty(): void`；`-renderGroupHeader(group: HistoryGroup): void` |
| B10 | `SettingsView` | 渲染主题预览卡、目标睡眠时长与植物品种选择 | `+render(settings: Settings): void`；`+onThemeChange(theme: string): void`；`+onSleepTargetChange(hours: number): void`；`+onPlantChange(type: string): void` |
| B11 | `AboutView` | 渲染项目信息、技术栈、课程信息与医疗免责声明 | `+render(): void` |
| B12 | `FormDialog` | 通用表单容器：按字段配置渲染控件、展示字段级错误、回读输入值 | `+open(title: string, fields: object[]): void`；`+close(): void`；`+showError(field: string, message: string): void`；`+clearErrors(): void`；`+readValues(): object`；`+bindSubmit(handler: (values: object) => void): void` |

说明：B02 的 `renderCheckin` 只负责展示摘要，打卡状态由 B08 提交；图表数据集由 C12 计算，B09 用内联 SVG 绘制并持有节点，C12 不持有图表对象。

### 3.3 控制类职责与方法

控制类按用例组织，承担“接收视图请求 → 调用 U01 校验 → 读写实体 → 经 C02 持久化 → 返回值对象”的编排职责。控制类之间只允许只读协作，写操作必须回到实体所属控制类。

| 编号 | 对象 | 职责 | 主要方法 |
|---|---|---|---|
| C01 | `RouterController` | 解析 hash、校验路由合法性、注册视图、触发挂载、未知路由回落首页 | `+init(): void`；`+register(route: string, viewId: string): void`；`+navigate(route: string): void`；`+resolve(hash: string): string`；`+current(): string`；`-onHashChange(): void` |
| C02 | `StorageController` | 唯一存储入口：按存储键读写、首次写入默认值、结构校验、失败回滚、容量估算 | `+read(key: string, fallback: any): any`；`+write(key: string, value: any): boolean`；`+ensureDefaults(): void`；`+estimateUsage(): number`；`+snapshot(key: string): string`；`+restore(key: string, snapshot: string): void`；`-validate(key: string, data: unknown): boolean` |
| C03 | `DiseaseController` | 慢病新增、编辑、归档；名称唯一性校验；忌口标签维护；输出未归档清单与标签并集 | `+listActive(): Disease[]`；`+listAll(): Disease[]`；`+create(name: string, tabooTags: string[]): Disease`；`+update(id: string, name: string, tabooTags: string[]): Disease`；`+archive(id: string): boolean`；`+findById(id: string): Disease`（未找到返回 `null`）；`+tabooUnion(): string[]`；`+existsName(name: string, excludeId?: string): boolean` |
| C04 | `SymptomController` | 症状新增、编辑、删除；慢病有效性校验；按日与区间查询；判断当日是否有记录 | `+listByDate(date: string): SymptomLog[]`；`+listByRange(startDate: string, endDate: string): SymptomLog[]`；`+create(diseaseId: string, severity: number, description: string, recordedAt: string): SymptomLog`；`+update(id: string, severity: number, description: string, recordedAt: string): SymptomLog`；`+remove(id: string): boolean`；`+hasRecordOn(date: string): boolean`；`-isDiseaseAvailable(id: string): boolean` |
| C05 | `DietController` | 饮食新增、编辑、删除；餐次与内容校验；忌口标签保存；按日与区间查询 | `+listByDate(date: string): DietLog[]`；`+listByRange(startDate: string, endDate: string): DietLog[]`；`+create(mealType: string, content: string, note: string, recordedAt: string, tabooTags: string[]): DietLog`；`+update(id: string, mealType: string, content: string, note: string, recordedAt: string, tabooTags: string[]): DietLog`；`+remove(id: string): boolean`；`+hasRecordOn(date: string): boolean` |
| C06 | `SleepController` | 睡眠新增、编辑、删除；跨天判定；时长计算；归属日取入睡日期；按日与区间查询 | `+listByDate(date: string): SleepLog[]`；`+listByRange(startDate: string, endDate: string): SleepLog[]`；`+create(bedTime: string, wakeTime: string, rating: number, note: string): SleepLog`；`+update(id: string, bedTime: string, wakeTime: string, rating: number, note: string): SleepLog`；`+remove(id: string): boolean`；`+calcDuration(bedTime: string, wakeTime: string): number`；`+resolveSleepDate(bedTime: string): string`；`+hasRecordOn(date: string): boolean`；`-isCrossDay(bedTime: string, wakeTime: string): boolean` |
| C07 | `MedicineController` | 药品新增、编辑、归档；名称唯一性；图片压缩、替换与移除；输出未归档清单 | `+listActive(): Medicine[]`；`+listAll(): Medicine[]`；`+create(name: string, dosage: string, frequency: string, imageData?: string): Medicine`；`+update(id: string, name: string, dosage: string, frequency: string): Medicine`；`+setImage(id: string, file: File): Promise(Medicine)`；`+removeImage(id: string): Medicine`；`+archive(id: string): boolean`；`+findById(id: string): Medicine`（未找到返回 `null`）；`+existsName(name: string, excludeId?: string): boolean`；`-prepareImage(file: File): Promise(string)` |
| C08 | `MedicineSearchController` | 加载只读药品库；关键词归一化；名称、别名、拼音、首字母匹配；按匹配度排序并截断 8 条；输出填充草稿 | `+loadLibrary(items: MedicineLibraryItem[]): void`；`+search(keyword: string): MedicineLibraryItem[]`；`+toDraft(item: MedicineLibraryItem): object`；`-normalize(keyword: string): string`；`-matchScore(item: MedicineLibraryItem, keyword: string): number`；`-sortAndLimit(items: MedicineLibraryItem[], limit: number): MedicineLibraryItem[]` |
| C09 | `CheckinController` | 按未归档药品生成当日打卡项；逐项保存；同日覆盖；仅允许当日与昨日；输出摘要与依从判断 | `+getByDate(date: string): CheckinRecord`（无记录返回 `null`）；`+getOrInitToday(): CheckinRecord`；`+generateItems(): CheckinItem[]`；`+toggle(medicineId: string, taken: boolean): CheckinRecord`；`+save(record: CheckinRecord): boolean`；`+summarize(date: string): CheckinSummary`；`+hasTakenOn(date: string): boolean`；`+isDateEditable(date: string): boolean`；`-isAllowedDate(date: string): boolean` |
| C10 | `HistoryController` | 区间合法性校验；合并三类日志与打卡摘要；按日分组；归档条目名称标注；按时间倒序 | `+query(startDate: string, endDate: string): HistoryGroup[]`；`+validateRange(startDate: string, endDate: string): boolean`；`-collectByDate(date: string): object[]`；`-buildGroup(date: string): HistoryGroup`；`-resolveDiseaseLabel(id: string): string` |
| C11 | `IndexController` | 四维独立计分、绝对口径合计、等级映射、连续达标统计、周四项指标计算 | `+calcDaily(date: string): HealthIndexResult`；`+calcWeekly(date: string): WeeklyMetrics`；`+calcStreak(date: string): number`；`+levelOf(total: number): string`；`-calcDietScore(date: string): number`；`-calcTabooScore(date: string): number`；`-calcSleepScore(date: string): number`；`-calcMedicationScore(date: string): number` |
| C12 | `ChartController` | 构建 7/30 天窗口；按日聚合；无记录断点；指数连续序列；图表对象的创建、切换与释放 | `+buildDataset(windowDays: number): ChartDataset`；`+render(container: SVGSVGElement, dataset: ChartDataset): void`；`+switchWindow(windowDays: number): void`；`+destroy(): void`；`-collectSleep(startDate: string, endDate: string): object[]`；`-collectSeverity(startDate: string, endDate: string): object[]`；`-collectIndex(startDate: string, endDate: string): object[]` |
| C13 | `GardenController` | 水滴发放与上限控制；浇水执行；跨日惰性结算；状态判定与转移；枯萎恢复惩罚；品种形象映射 | `+getView(today: string): GardenView`；`+settle(today: string): GardenState`；`+onHomeEnter(today: string): GardenView`；`+onLogCreated(type: string, today: string): number`；`+onCheckinDone(today: string): number`；`+grantForIndex(result: HealthIndexResult, today: string): number`；`+water(today: string): GardenView`；`-dayFact(day: string, watered: boolean): object`；`-hasActivityOn(day: string): boolean`；`-evaluateStatus(garden: GardenState, today: string, facts: object[]): string`；`-applyStatus(garden: GardenState, next: string): string`；`-rollbackTarget(growthPoints: number): number` |
| C14 | `SettingsController` | 主题、目标睡眠时长、植物品种读写与默认值初始化；变更后即时应用并持久化 | `+get(): Settings`；`+save(patch: object): Settings`；`+setTheme(theme: string): Settings`；`+setSleepTarget(hours: number): Settings`；`+setPlantType(type: string): Settings`；`+plantLabel(key: string): string`；`-normalize(raw: object): Settings` |

说明：

1. C03 的 `tabooUnion` 只汇总未归档慢病标签，供 C11 的忌口维度与 B05 的勾选项使用。
2. C04、C05、C06 的 `hasRecordOn` 供 C13 发放水滴与判定“当日有记录”使用，仅返回布尔值，不泄露实体集合。
3. C11 不自行读取存储，只调用 C04‑C09 的查询方法；C09 的 `hasTakenOn` 用于区分“仅打卡”与“有效记录日”。
4. C12 的 `collectIndex` 调用 C11 的 `calcDaily`，窗口内逐日取值，无记录日保留 0 分。
5. C13 的四个公开入口 `settle`、`onHomeEnter`、`water`、`grantForIndex` 均接受显式日期参数（缺省取 `U02.todayKey()`），目的是让结算可以被固定日期驱动、便于单测；原 3.3 的私有无参版本 `applyDecay()`、`rollbackGrowth()` 在实现中拆成了 `dayFact`（当日事实）、`evaluateStatus`（只求状态）、`applyStatus`（写回并处理枯萎计数与成长回退）与 `rollbackTarget`（求回退目标值），判定与写回分离后，`status` 仍只经 `E08.setStatus()` 落库。C14 的 `ensureDefaults()` 由 `get()` 内部完成默认补齐，不再单列。

### 3.4 实体类职责与方法

实体类保存字段并提供不变量校验与序列化；不访问存储、不渲染界面、不弹出提示。归档通过状态字段实现，不删除主集合中的条目。

| 编号 | 对象 | 职责 | 主要方法 |
|---|---|---|---|
| E01 | `Disease` | 维护慢病名称、忌口标签与归档状态；提供唯一性与标签判定 | `+isArchived(): boolean`；`+hasTaboo(tag: string): boolean`；`+rename(name: string): void`；`+replaceTags(tags: string[]): void`；`+archive(): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): Disease`（静态工厂） |
| E02 | `SymptomLog` | 维护慢病引用、不适等级、描述与记录时间；判定归属日 | `+belongsTo(date: string): boolean`；`+update(severity: number, description: string, recordedAt: string): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): SymptomLog`（静态工厂） |
| E03 | `DietLog` | 维护餐次、内容、备注、记录时间与忌口标签；提供忌口判定 | `+hasTaboo(): boolean`；`+belongsTo(date: string): boolean`；`+update(mealType: string, content: string, note: string, recordedAt: string, tabooTags: string[]): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): DietLog`（静态工厂） |
| E04 | `SleepLog` | 保存入睡、起床、归属日、时长分钟数、星级与备注；提供小时换算 | `+setDuration(minutes: number): void`；`+durationHours(): number`；`+belongsTo(date: string): boolean`；`+update(bedTime: string, wakeTime: string, rating: number, note: string): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): SleepLog`（静态工厂） |
| E05 | `Medicine` | 维护药品名称、用量、频率、图片与归档状态；提供图片有无判定 | `+isArchived(): boolean`；`+hasImage(): boolean`；`+update(name: string, dosage: string, frequency: string): void`；`+setImage(imageData: string): void`；`+clearImage(): void`；`+archive(): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): Medicine`（静态工厂） |
| E06 | `CheckinRecord` | 维护日期与打卡项集合；逐项查找与切换；输出摘要 | `+isTaken(medicineId: string): boolean`；`+setTaken(medicineId: string, taken: boolean): void`；`+takenCount(): number`；`+allTaken(): boolean`；`+toSummary(): CheckinSummary`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): CheckinRecord`（静态工厂） |
| E07 | `CheckinItem` | 维护单个药品的打卡状态 | `+toggle(): void`；`+toJSON(): object`；`+fromJSON(raw: object): CheckinItem`（静态工厂） |
| E08 | `GardenState` | 维护成长值、水分、状态、枯萎次数、结算日期与当日浇水计数；提供阶段推导与浇水判定 | `+stage(): string`；`+applyDailyDecay(days: number): void`；`+addWater(amount: number): void`；`+addGrowth(points: number): void`；`+setStatus(status: string): void`；`+canWaterOn(date: string): boolean`；`+recordWater(date: string): void`；`+resetDailyWaterIfNeeded(date: string): void`；`+toJSON(): object`；`+fromJSON(raw: object): GardenState`（静态工厂） |
| E09 | `WaterWallet` | 维护水滴余额、当日已获数量与来源；执行发放上限与消费判定 | `+resetForDate(date: string): void`；`+canEarn(source: string, date: string): boolean`；`+earn(amount: number, source: string, date: string): number`；`+spend(amount: number): boolean`；`+toJSON(): object`；`+fromJSON(raw: object): WaterWallet`（静态工厂） |
| E10 | `Settings` | 维护主题、目标睡眠时长与植物品种；提供字段级校验与默认值 | `+switchTheme(theme: string): void`；`+setSleepTarget(hours: number): void`；`+selectPlant(type: string): void`；`+validate(): string[]`；`+toJSON(): object`；`+fromJSON(raw: object): Settings`（静态工厂）；`+defaults(): Settings`（静态工厂） |
| E11 | `MedicineLibraryItem` | 只读药品库条目；提供名称、别名、拼音、首字母匹配与填充草稿 | `+matches(keyword: string): boolean`；`+matchScore(keyword: string): number`；`+toDraft(): object` |

说明：

1. `E06.allTaken()` 在打卡项为空时返回 `true`，但台账为空的情况由 C11 直接按“无服药义务”记 25 分，不依赖该方法。
2. `E08` 的状态字段与阶段分离：`status` 表示健康、口渴、生病、枯萎，阶段由 `growthPoints` 推导，避免两个字段互相矛盾。
3. 实体方法只接受已通过 U01 校验的值；`validate()` 用于加载旧数据时的结构自检与缺省补齐。
4. `E08` 的 `waterStreak` 由 `recordWater(date)` 在内部维护，仅供枯萎恢复的“连续 3 天各浇水 1 次”判定使用，方法签名不变，见 7.7。

### 3.5 值对象职责与方法

值对象不可变，构造后只读，方法仅做查询、格式化或判定，不修改内部状态，也不写入存储。

| 编号 | 对象 | 职责 | 主要方法 |
|---|---|---|---|
| V01 | `HealthIndexResult` | 承载四维得分、总分、等级与达标判定 | `+isQualified(): boolean`；`+levelLabel(): string`；`+dimensionScores(): number[]` |
| V02 | `WeeklyMetrics` | 承载本周有效记录天数、平均睡眠、平均不适、依从天数 | `+hasData(): boolean`；`+formatSleepHours(): string`；`+formatSeverity(): string` |
| V03 | `ChartDataset` | 承载图表标签与三条序列，标记空值断点 | `+isEmpty(): boolean`；`+pointCount(): number` |
| V04 | `HistoryGroup` | 承载单个日期的记录集合、指数与打卡摘要 | `+recordCount(): number`；`+hasCheckin(): boolean` |
| V05 | `CheckinSummary` | 承载应服数、已服数与是否全部完成 | `+ratio(): number`；`+isComplete(): boolean` |
| V06 | `GardenView` | 承载植物阶段、状态、水分、成长百分比、可浇状态与剩余次数 | `+statusText(): string`；`+stageLabel(): string`；`+isWilted(): boolean` |

### 3.6 工具类职责与方法

工具类无状态、无业务身份，全部方法可独立测试；不允许反向调用控制类或实体类。

| 编号 | 对象 | 职责 | 主要方法 |
|---|---|---|---|
| U01 | `Validator` | 落实 5.7 全部字段规则，返回字段级中文错误 | `+required(value: string): boolean`；`+lengthBetween(value: string, min: number, max: number): boolean`；`+isIntegerInRange(value: number, min: number, max: number): boolean`；`+notFuture(dateTime: string): boolean`；`+isValidRange(startDate: string, endDate: string): boolean`；`+isImageTypeAllowed(mime: string): boolean`；`+isSizeAllowed(bytes: number, limit: number): boolean`；`+validate(formType: string, values: object): string[]` |
| U02 | `DateUtils` | 自然日与自然周划分、日期键格式化、区间枚举、跨天判定、分钟差计算 | `+todayKey(): string`；`+toDateKey(date: Date): string`；`+weekRange(date: Date): object`；`+enumerateDays(startDate: string, endDate: string): string[]`；`+diffDays(startDate: string, endDate: string): number`；`+isCrossDay(bedTime: string, wakeTime: string): boolean`；`+combine(dateKey: string, time: string): Date`；`+minutesBetween(bed: Date, wake: Date): number` |
| U03 | `Aggregator` | 按日分组、按日求均值、计数、均值计算与时间倒序排序 | `+groupByDate(records: object[], dateKey: string): Map(string, object[])`；`+dailyAverage(records: object[], dateKey: string, valueKey: string): Map(string, number)`；`+countByDate(records: object[], dateKey: string): Map(string, number)`；`+average(values: number[]): number`；`+sortByTimeDesc(records: object[], timeKey: string): object[]` |
| U04 | `ImageProcessor` | 图片格式与体积校验、最长边缩放、JPEG 压缩、base64 输出与体积估算 | `+validate(file: File): boolean`；`+compress(file: File, maxEdge: number, quality: number): Promise(string)`；`+estimateBytes(base64: string): number`；`-resize(source: ImageBitmap, scale: number): HTMLCanvasElement`；`-toJpeg(canvas: HTMLCanvasElement, quality: number): string` |
| U05 | `Notifier` | 轻提示、确认弹窗与错误原因展示；不承载业务判断 | `+toast(message: string, type: string): void`；`+confirm(message: string): Promise(boolean)`；`+error(message: string): void` |
| U06 | `IdGenerator` | 生成带前缀的记录唯一标识 | `+next(prefix: string): string` |

### 3.7 协作约束与调用规则

1. 调用方向：边界类 → 控制类 → 实体类/值对象/工具类；控制类 → C02；任何对象不得反向调用边界类。
2. 存储唯一入口：只有 C02 接触存储键与 `localStorage`，其他对象只传递实体或普通对象。
3. 只读协作：C11 可调用 C03‑C09 的查询方法，C10、C12、C13 可调用 C03‑C09 与 C11 的查询方法；新增、修改、归档、打卡写入仍由数据所属控制类完成，避免职责漂移。
4. 校验前置：所有表单提交先经 U01 与实体 `validate()` 双重校验，控制类不重复书写字段规则。
5. 反馈分离：控制类只返回结果或抛出可识别错误，由调用它的边界类经 U05 展示提示。
6. 参数约束：单个方法参数不超过 6 个；超出时以方法级 `object` 传入，并在调用处即时构造，不持久化。
7. 返回值约束：查询方法返回新数组或值对象，避免视图直接修改存储中的集合。
8. 命名约束：任务 5 类图与任务 6 时序图沿用本章方法名，不另起别名。

### 3.8 职责覆盖校验

功能需求与第一责任对象对应如下，协作对象在括号中标注：

| 功能需求 | 第一责任对象 | 关键方法 |
|---|---|---|
| FR‑01 首页仪表盘 | B02 | `render`、`refresh`，数据来自 C03‑C14 的查询方法 |
| FR‑02 慢病管理 | C03 | `create`、`update`、`archive`、`tabooUnion` |
| FR‑03 症状新增 | C04 | `create`、`hasRecordOn` |
| FR‑04 症状维护 | C04 | `update`、`remove`（E02） |
| FR‑05 饮食新增 | C05 | `create`、`hasRecordOn` |
| FR‑06 饮食维护 | C05 | `update`、`remove`（E03） |
| FR‑07 药品台账 | C07 | `create`、`update`、`setImage`、`removeImage`、`archive`（U04） |
| FR‑08 每日打卡 | C09 | `getOrInitToday`、`toggle`、`save`、`summarize`（E06、E07） |
| FR‑09 睡眠新增 | C06 | `create`、`calcDuration`、`resolveSleepDate`（U02、E04） |
| FR‑10 睡眠维护 | C06 | `update`、`remove`（E04） |
| FR‑11 历史查询 | C10 | `query`、`validateRange`（V04、C03、C07、C09） |
| FR‑12 趋势图表 | C12 | `buildDataset`、`render`、`switchWindow`（V03、C11、U03） |
| FR‑13 本地持久化 | C02 | `read`、`write`、`ensureDefaults`、`estimateUsage` |
| FR‑14 系统设置 | C14 | `setTheme`、`setSleepTarget`、`setPlantType`（E10） |
| FR‑15 关于与免责 | B11 | `render` |
| FR‑16 归档保留 | C03、C07、C10 | `archive`、`listActive`、`resolveDiseaseLabel`（E01、E05） |
| FR‑17 健康指数 | C11 | `calcDaily`、`calcWeekly`、`calcStreak`（V01、V02） |
| FR‑18 健康花园 | C13 | `onHomeEnter`、`onLogCreated`、`onCheckinDone`、`water`、`settle`（E08、E09、V06） |
| FR‑19 药品搜索 | C08 | `loadLibrary`、`search`、`toDraft`（E11、B07） |

业务规则落点：

| 业务规则 | 主要承载对象 |
|---|---|
| 5.1 药品清单与打卡 | C07、C09、C08、E05、E06、E07、E11 |
| 5.2 归档与历史保留 | E01、E05、C03、C07、C10 |
| 5.3 健康指数 | C11、V01、C09、C03、C05、C06 |
| 5.4 统计与图表口径 | C11、V02、C12、V03、U02、U03 |
| 5.5 睡眠跨天 | C06、E04、U02 |
| 5.6 健康花园 | C13、E08、E09、V06 |
| 5.7 表单校验 | U01，各控制类的表单入口与实体 `validate` |

校验结论：

1. 49 个对象均已给出至少一项职责与一个方法，无“只有属性没有行为”的贫血对象；`AboutView` 仅渲染静态内容，属于合理的最小边界类。D‑38 增量的 C15 / V10 / D02 另见设计文档，不计入本基线。
2. 19 条功能需求均有明确的第一责任对象；FR‑16 的归档写入分属 C03 与 C07，读取与展示由 C10 承担，未出现同一写入职责由两个控制类共同负责的情况。
3. 同一规则只有一处实现：指数计分仅在 C11，睡眠时长仅在 C06 计算后交由 E04 保存，图片压缩仅在 U04，水滴发放上限仅在 E09 与 C13 协作完成。
4. 本章方法名、参数与返回值作为任务 4 关系分析、任务 5 类图、任务 6 时序图的共同依据，后续如需调整须同步回改本节。

---

### 3.9 用例覆盖校验

第 2 节的分类与 3.8 的覆盖校验都以功能需求（FR）为单位；本节把需求 10.2 的 19 个用例逐条落到「模块 → 边界类 → 控制类」上，确认每个用例都有明确的发起者与执行者，没有悬空用例。

| 用例 | 名称 | 模块 | 边界类 | 控制类 | 主要实体/值对象 | 图号 |
|---|---|---|---|---|---|---|
| UC01 | 进入首页仪表盘 | M01、M12、M14 | B02 | C11、C13 | V01、V02、V06 | 5-5、5-6 |
| UC02 | 管理自定义慢性病 | M04 | B03 | C03 | E01 | 5-3 |
| UC03 | 新增症状日志 | M05 | B04 | C04 | E02 | 5-3 |
| UC04 | 编辑删除症状日志 | M05 | B04 | C04 | E02 | 5-3 |
| UC05 | 新增饮食记录 | M06 | B05 | C05 | E03 | 5-3 |
| UC06 | 编辑删除饮食记录 | M06 | B05 | C05 | E03 | 5-3 |
| UC07 | 维护药品台账 | M08 | B07 | C07 | E05、E11 | 5-4 |
| UC08 | 每日服药打卡 | M10 | B08 | C09 | E06、E07、V05 | 5-4 |
| UC09 | 新增睡眠记录 | M07 | B06 | C06 | E04 | 5-3 |
| UC10 | 编辑删除睡眠记录 | M07 | B06 | C06 | E04 | 5-3 |
| UC11 | 按日期区间查询 | M11 | B09 | C10 | V04 | 5-5 |
| UC12 | 查看趋势图表 | M13 | B09 | C12 | V03 | 5-5 |
| UC13 | 查看今日健康指数 | M12 | B02、B09 | C11 | V01、V02 | 5-5 |
| UC14 | 修改主题与目标睡眠 | M15 | B10 | C14 | E10 | 5-6 |
| UC15 | 查看关于与免责 | M16 | B11 | —（纯静态） | — | 5-6 |
| UC16 | 归档慢病条目 | M04 | B03 | C03 | E01 | 5-3 |
| UC17 | 归档药品条目 | M08 | B07 | C07 | E05 | 5-4 |
| UC18 | 浇灌养成植物 | M14 | B02 | C13 | E08、E09、V06 | 5-6 |
| UC19 | 搜索药品库添加药品 | M09 | B07 | C08 | E11 | 5-4 |

校验结论：

1. **无悬空用例**：18 个用例各自对应 1 个主控制类，UC15 为纯静态页面，B11 不连控制类——这一点与 5.7 节图 5-6 的「B11 是全图唯一无控制器协作的边界类」一致，属设计意图而非遗漏。
2. **无越权控制类**：UC01 的首页聚合读（C11）与花园结算（C13）分属两个控制器，故一行内并列；UC07、UC19 共用 B07 但控制类分别为 C07、C08，体现「台账维护」与「库检索」职责分离。
3. **与 FR 覆盖互补**：3.8 保证 19 条 FR 各有主责控制类，本节保证 19 个用例各有发起与执行路径；两表合起来，需求、用例、类三层的编号可以互查。
4. **图号可回溯**：表中「图号」列直接指向第 5 章的分图，评阅时可从用例跳到类图，不需要再翻第 2 节的清单。

## 4 对象关系与多重性

本章在第 3 节职责与方法的基础上，确定对象之间的静态结构关系，给出关系类型、多重性与导航方向，作为任务 5 类图的直接依据。

### 4.1 关系判定原则与记法

1. 只记录类图中需要长期表达的结构关系；方法内的临时对象、图表对象、DOM 节点不建模。
2. 关系类型限定为四种：关联表示长期知晓或持有引用；聚合表示整体与可独立存在的部分；组合表示整体与同生命周期、不可独立存在的部分；依赖表示仅在方法调用期使用。
3. 多重性记法为 `源端 : 目标端`，取值 `1`、`0..1`、`1..*`、`0..*`；依赖关系不表达数量，表中记 `—`。
4. 导航方向：视图到控制类、控制类到实体、实体到被引用实体可导航；反向数据通过控制类查询获得，实体不保存反向集合，避免双向维护不一致。
5. 泛化：本系统不建立继承层次。12 个视图的渲染内容差异大，11 个实体字段差异大，抽象基类收益低于复杂度；复用通过组合 B12 与工具类完成。
6. 聚合与组合的取舍：B01 聚合视图，视图可重新创建；E06 组合 E07，打卡项随当日记录整体覆盖，不能脱离记录存在；其余整体-部分关系均用普通关联。

### 4.2 边界类与控制类的关系

| 编号 | 源对象 | 目标对象 | 关系类型 | 多重性 | 说明与依据 |
|---|---|---|---|---|---|
| R01 | B01 `AppShell` | C01 `RouterController` | 双向关联 | 1 : 1 | 导航栏发起 `navigate`；C01 在路由变化后通知 B01 `mount`。实现时由 B01 注册回调，避免构造循环 |
| R02 | B01 `AppShell` | C14 `SettingsController` | 依赖 | — | 启动与切换主题时读取 `Settings.theme` 并调用 `applyTheme` |
| R03 | B01 `AppShell` | B02–B07、B09–B11 | 聚合 | 1 : 1..* | 外壳持有九个路由视图，内容区可替换；B08 为内嵌面板，不单独占路由 |
| R04 | B01 `AppShell` | B12 `FormDialog` | 聚合 | 1 : 0..1 | 全局表单弹窗按需创建，不随路由销毁 |
| R05 | B02 `HomeView` | C04、C05、C06、C09、C11、C13 | 依赖 | — | 首页读取三类记录数量、打卡摘要、指数、本周指标与花园视图 |
| R06 | B03 `DiseaseView` | C03 `DiseaseController` | 关联 | 1 : 1 | 每个业务视图对应一个专用控制器 |
| R07 | B04 `SymptomView` | C04 `SymptomController` | 关联 | 1 : 1 | 新增、编辑、删除均经该控制器 |
| R08 | B05 `DietView` | C05 `DietController` | 关联 | 1 : 1 | 含忌口标签勾选 |
| R09 | B06 `SleepView` | C06 `SleepController` | 关联 | 1 : 1 | 含时长即时预览 |
| R10 | B07 `MedicineView` | C07 `MedicineController` | 关联 | 1 : 1 | 药品台账主控制器 |
| R11 | B07 `MedicineView` | C08 `MedicineSearchController` | 关联 | 1 : 1 | 搜索候选与自动填充 |
| R12 | B07 `MedicineView` | C09 `CheckinController` | 关联 | 1 : 1 | 药品页内嵌完整打卡面板 |
| R13 | B08 `CheckinPanel` | C09 `CheckinController` | 关联 | 1 : 1 | 打卡面板只与打卡控制器交互，不感知药品台账写入 |
| R14 | B09 `HistoryView` | C10 `HistoryController` | 关联 | 1 : 1 | 区间查询与按日分组 |
| R15 | B09 `HistoryView` | C12 `ChartController` | 关联 | 1 : 0..1 | 有数据时创建图表控制器；无数据只渲染空状态 |
| R16 | B10 `SettingsView` | C14 `SettingsController` | 关联 | 1 : 1 | 主题、目标睡眠与品种设置 |
| R17 | B10 `SettingsView` | B01 `AppShell` | 依赖 | — | 主题保存成功后调用 `applyTheme`，使 CSS 变量即时生效 |
| R18 | B02 `HomeView` | B08 `CheckinPanel` | 聚合 | 1 : 0..1 | 首页以紧凑模式嵌入打卡面板，展示今日已服数量 |
| R19 | B07 `MedicineView` | B08 `CheckinPanel` | 聚合 | 1 : 0..1 | 药品页嵌入完整打卡面板 |
| R20 | B03–B07 | B12 `FormDialog` | 依赖 | — | 五个业务视图复用弹窗的表单渲染、错误提示与取值接口 |
| R21 | C01 `RouterController` | B02–B07、B09–B11 | 依赖 | — | 路由注册后调用对应视图的 `render` 与挂载方法；B08 由 B02 或 B07 直接挂载，不参与路由 |

说明：

1. B11 `AboutView` 为纯静态视图，不依赖任何控制类，是唯一没有控制器协作的边界类。
2. B02 与 B07 都聚合 B08，但用途不同：首页只展示打卡摘要并允许快捷勾选，药品页展示完整清单与提交入口。
3. R01 是系统中唯一的双向关联，原因是导航与路由通知天然成对；其余关系均保持单向，减少循环依赖。

### 4.3 控制类与实体类的关系

| 编号 | 源对象 | 目标对象 | 关系类型 | 多重性 | 说明与依据 |
|---|---|---|---|---|---|
| R22 | C03 `DiseaseController` | E01 `Disease` | 关联 | 1 : 0..* | 管理全部慢病条目，归档条目仍保留在集合中 |
| R23 | C04 `SymptomController` | E02 `SymptomLog` | 关联 | 1 : 0..* | 症状日志按时间累积 |
| R24 | C05 `DietController` | E03 `DietLog` | 关联 | 1 : 0..* | 饮食日志按时间累积，同一餐次可多条 |
| R25 | C06 `SleepController` | E04 `SleepLog` | 关联 | 1 : 0..* | 睡眠日志按入睡日期归属 |
| R26 | C07 `MedicineController` | E05 `Medicine` | 关联 | 1 : 0..* | 固定药品清单，归档后保留 |
| R27 | C09 `CheckinController` | E06 `CheckinRecord` | 关联 | 1 : 0..* | 每个日期至多一条，跨日期形成多条 |
| R28 | C13 `GardenController` | E08 `GardenState` | 关联 | 1 : 1 | 单用户单花园，全局唯一状态 |
| R29 | C13 `GardenController` | E09 `WaterWallet` | 关联 | 1 : 1 | 单用户单水滴账户，按日重置当日计数 |
| R30 | C14 `SettingsController` | E10 `Settings` | 关联 | 1 : 1 | 全局配置单例 |
| R31 | C08 `MedicineSearchController` | E11 `MedicineLibraryItem` | 关联 | 1 : 0..* | 只读加载约 40 条演示数据，不写入本地存储 |
| R32 | C03–C07、C09、C13、C14 | C02 `StorageController` | 依赖 | — | 八个拥有写职责的控制器经 C02 读写与回滚；C08、C10、C11、C12 只做查询或只读静态数据，不直接访问存储 |
| R33 | C04 `SymptomController` | C03 `DiseaseController` | 依赖 | — | 新增症状前校验慢病存在且未归档 |
| R34 | C09 `CheckinController` | C07 `MedicineController` | 依赖 | — | 生成当日打卡项时读取未归档药品清单 |
| R35 | C10 `HistoryController` | C03、C04、C05、C06、C07、C09、C11 | 依赖 | — | 组装三类日志、打卡摘要与每日指数 |
| R36 | C11 `IndexController` | C03、C04、C05、C06、C07、C09、C14 | 依赖 | — | 四维计分需读取忌口标签、三类记录、打卡结果与目标睡眠时长 |
| R37 | C12 `ChartController` | C04、C06、C11 | 依赖 | — | 读取症状、睡眠序列，并逐日调用指数计算 |
| R38 | C13 `GardenController` | C04、C05、C06、C09、C11、C14 | 依赖 | — | 判定当日是否有记录、是否有打卡、指数奖励与植物品种 |

说明：

1. 实体存储键与多重性对应：数组型键对应 `1 : 0..*`；单对象键 `chealth.garden`、`chealth.waterWallet`、`chealth.settings` 对应 `1 : 1`。
2. C02 不持有任何实体引用，只按存储键收发普通对象，因此 C02 与 E01–E10 之间不建立关联，避免存储层依赖业务类型。
3. C10、C11、C12 为只读聚合控制类，不直接写存储；其数据来源全部是 C03–C09 的查询方法，保证写入职责单一。

### 4.4 实体类之间的关系

| 编号 | 源对象 | 目标对象 | 关系类型 | 多重性 | 说明与依据 |
|---|---|---|---|---|---|
| R39 | E01 `Disease` | E02 `SymptomLog` | 关联 | 1 : 0..* | E02 以 `diseaseId` 导航到 E01；E01 不保存日志集合。慢病归档或改名后历史日志仍可解析 |
| R40 | E06 `CheckinRecord` | E07 `CheckinItem` | 组合 | 1 : 1..* | 打卡项随当日记录创建与覆盖，不能独立存在；台账为空时不创建记录，故记录存在时至少一项 |
| R41 | E07 `CheckinItem` | E05 `Medicine` | 关联 | 0..* : 1 | 同一药品会出现在多天的打卡项中；以 `medicineId` 解析名称、图片与归档标识 |

说明：

1. E06 与 E05 之间不存在直接关联，二者经 E07 形成间接的多对多引用；打卡记录只保存 `medicineId` 与 `taken`，不复制药品名称与图片。
2. E08 与 E09 均为单例状态，但二者无直接引用，由 C13 在一次结算流程中协同读写，避免实体之间相互依赖。
3. E03、E04、E10、E11 不与其他实体建立关联；忌口标签为字符串集合，主题、阶段、状态为枚举属性，均不单独建模。
4. 归档不改变关系结构：E01 与 E02、E05 与 E07 的引用在归档后继续有效，仅展示层追加「已归档」标识。

### 4.5 控制类、实体类与值对象的关系

| 编号 | 源对象 | 目标对象 | 关系类型 | 多重性 | 说明与依据 |
|---|---|---|---|---|---|
| R42 | C11 `IndexController` | V01 `HealthIndexResult` | 依赖 «创建» | — | 每次 `calcDaily` 产生一个新的只读结果 |
| R43 | C11 `IndexController` | V02 `WeeklyMetrics` | 依赖 «创建» | — | 每次 `calcWeekly` 产生本周四项指标 |
| R44 | C12 `ChartController` | V03 `ChartDataset` | 依赖 «创建» | — | 每次 `buildDataset` 按窗口组装序列 |
| R45 | C10 `HistoryController` | V04 `HistoryGroup` | 依赖 «创建» | — | 区间内每个有记录的日期生成一个分组 |
| R46 | C09 `CheckinController` | V05 `CheckinSummary` | 依赖 «使用» | — | 调用 E06 的 `toSummary` 取得应服与已服数量，再交给 B08 渲染 |
| R47 | C13 `GardenController` | V06 `GardenView` | 依赖 «创建» | — | 每次 `getView` 生成植物展示快照 |
| R48 | E06 `CheckinRecord` | V05 `CheckinSummary` | 依赖 «创建» | — | 汇总自身打卡项，供 C09 与 B08 使用 |
| R49 | V04 `HistoryGroup` | V01 `HealthIndexResult` | 关联 | 1 : 1 | 组头展示当日指数；第 2 节中 V04 的 `index` 在此具体化为 V01 引用 |
| R50 | V04 `HistoryGroup` | V05 `CheckinSummary` | 关联 | 1 : 0..1 | 当日无打卡记录时摘要为空 |
| R51 | V04 `HistoryGroup` | E02、E03、E04 | 关联 | 1 : 0..* | 仅持有只读引用，组内按时间倒序；不复制记录字段 |

说明：

1. 值对象均由控制类在查询过程中创建，不写入存储，因此与创建者之间使用依赖而非关联。
2. V04 是一个只读快照，持有当日指数、打卡摘要与三类记录引用；三类记录本身仍归各自控制类管理，V04 不承担修改职责。
3. V01、V02、V03、V06 不与其他值对象组合，保持扁平结构，便于直接传给视图渲染。

### 4.6 边界类读取与工具类依赖

| 编号 | 源对象 | 目标对象 | 关系类型 | 多重性 | 说明与依据 |
|---|---|---|---|---|---|
| R52 | B03 `DiseaseView` | E01 `Disease` | 依赖 | — | 渲染慢病名称、忌口标签与归档标识 |
| R53 | B04 `SymptomView` | E02 `SymptomLog` | 依赖 | — | 渲染症状列表与编辑回填 |
| R54 | B05 `DietView` | E03 `DietLog` | 依赖 | — | 渲染饮食列表与忌口标记 |
| R55 | B06 `SleepView` | E04 `SleepLog` | 依赖 | — | 渲染睡眠时长、星级与备注 |
| R56 | B07 `MedicineView` | E05 `Medicine`、E11 `MedicineLibraryItem` | 依赖 | — | 渲染药品卡片与搜索候选 |
| R57 | B08 `CheckinPanel` | E06、E07、V05 | 依赖 | — | 渲染打卡项、勾选状态与摘要 |
| R58 | B09 `HistoryView` | V04 `HistoryGroup` | 依赖 | — | 按日分组渲染组头与记录 |
| R59 | B10 `SettingsView` | E10 `Settings` | 依赖 | — | 渲染主题、目标睡眠与品种 |
| R60 | B02 `HomeView` | V01、V02、V05、V06 | 依赖 | — | 渲染指数卡片、本周指标、打卡摘要与花园 |
| R61 | C03、C04、C05、C06、C07、C09、C10、C14 | U01 `Validator` | 依赖 | — | 字段级校验、日期区间校验与图片规格校验 |
| R62 | C06、C09、C10、C11、C12、C13 | U02 `DateUtils` | 依赖 | — | 日期键、自然周、区间枚举、跨天与分钟差 |
| R63 | C10、C11、C12 | U03 `Aggregator` | 依赖 | — | 按日分组、均值、计数与倒序排序 |
| R64 | C07 `MedicineController` | U04 `ImageProcessor` | 依赖 | — | 图片格式校验、缩放压缩与体积检测 |
| R65 | B01–B10 | U05 `Notifier` | 依赖 | — | 轻提示、确认弹窗与错误展示；B11 静态页不使用 |
| R66 | C03、C04、C05、C06、C07、C09 | U06 `IdGenerator` | 依赖 | — | 为新增日志、药品与打卡记录生成标识 |

说明：

1. 工具类只被依赖，不反向依赖任何业务对象；U01–U06 之间也不相互依赖。
2. B12 不直接使用 U05，字段错误由控制类返回、视图转交弹窗展示；B12 只负责显示与取值。
3. C02 不依赖任何工具类，存储序列化使用浏览器原生 `JSON` 与 `localStorage`。

### 4.7 关系汇总与多重性校验

| 关系类型 | 条数 | 主要分布 |
|---|---|---|
| 关联 | 27 | 视图与专用控制器、控制器与实体、实体引用、值对象快照 |
| 聚合 | 4 | B01 对视图与弹窗、B02/B07 对 B08 |
| 组合 | 1 | E06 对 E07 |
| 依赖 | 34 | 控制器间只读协作、存储、校验、日期、聚合、图片、提示、标识与视图读取 |
| 合计 | 66 | 覆盖全部 49 个对象 |

校验结论：

1. 多重性一致：三个单例存储键对应 `1 : 1`，六个数组键对应 `1 : 0..*`，打卡记录按日期唯一，打卡项随记录组合。
2. 引用完整：E02 以 `diseaseId` 引用 E01，E07 以 `medicineId` 引用 E05；归档只改状态，不破坏引用，满足 FR‑16。
3. 生命周期清晰：唯一组合关系为 E06–E07，符合“同日覆盖、整条替换”的打卡规则；其余部分均可独立存在，使用聚合或关联。
4. 无控制类循环：C10、C11、C12、C13 的依赖均指向 C03–C09、C11 与 C14，方向由聚合层指向数据与配置层，不存在回边；唯一双向关系 B01–C01 通过回调注册实现，不形成构造循环。
5. 无继承层次：全部 49 个对象均为独立类，关系以关联、聚合、组合与依赖表达，类图可读性优先。
6. 未建模项：用户为参与者；忌口标签、主题、植物阶段与状态为属性或枚举；图表对象为 C12 内部状态；首页汇总与表单配置为方法级结构。

---

## 5 类图

本章把第 2 节的 49 个候选对象、第 3 节的职责与方法、第 4 节的 66 条关系整理为可执行的静态结构，作为系统设计与编码阶段划分文件、定义接口的直接依据。

49 个类、66 条关系画在同一张图上时，图幅达 3703 × 2253 像素，缩放到 A4 版心后图内文字不足 2 pt，实际上无法阅读。因此本章按**业务域竖切**为「1 张总览 + 5 张分域图」，完整单图移入附录 A 作电子版备查。

### 5.1 拆分原则与阅读约定

为什么按业务域竖切，而不是按层或按模块拆：

1. **按层拆**（边界／控制／实体／值对象／工具 5 张）：每张只有 6–14 个类，但层内几乎没有关系，27 条关联与 4 条聚合会全部变成跨图连线，图退化为「类清单」。
2. **按模块拆**（M01–M16 共 16 张）：每张平均 2–3 个类、不到 4 条关系，信息量不足以支撑一页图。
3. **按业务域竖切**（本章做法）：5 个业务域各切成 A/B 两张，每张 5–7 个类框，**32 条结构关系全部落在图内**，每张图都能完整讲一条「视图 → 控制器 → 实体」链路；跨图的只剩依赖，可用接口名或注记表达。

为什么每个业务域还要再切成 A/B：v0.9 的六张图是单行成员、4–7 列排布，图幅 1290–1702 px，按当时标注的排版宽度换算只有 3.8–5.3 pt。字号与图幅宽度的比值只取决于「一行放多少字」，放大字号并不改变这个比值，所以唯一的办法是**减少每张图的列数与类框宽度**。拆分按子域成对进行（慢病+症状、饮食+睡眠、药品+打卡、首页+历史、设置+花园），每条结构关系仍与它的两端同图，跨图只剩依赖。

五条阅读约定：

1. **折叠桩类**：跨图被引用的类在本图中画为浅底空框，标题标注「（折叠）」并注明所属图号，不重复定义成员。图 5-2A 用 `B02–B11`（九个路由视图）、5-2B 用 `C03–C14`（十二个业务控制器）、5-4A 用 `B08`、5-5A 用 `B08` 与 `V05`、5-5B 用 `C11` 与 `E02–E04`、5-6A 用 `B01`、5-6B 用 `C04–C06 / C09 / C11`。
2. **编号唯一**：R 编号只在关系所属的**主图**标注一次；跨图连到桩类的边改标接口名（如 `C02.read/write`），避免一条关系被两张图重复计数。逐条归属见 5.9。
3. **三处折叠**：R03（B01 对 9 个视图的聚合折为 1 条，多重性 `1 : 1..*`）、R04（单连 B12）、R32（8 个控制器指向 C02 折为 1 条）。其余结构关系逐条绘制，不合并。
4. **图幅与字号**：正文十一张图全部控制在 700 × 900 像素以内，**单栏排得下**——图 5-1 用 16 cm，其余用 17 cm（A4 左右各留 2 cm）。按此宽度换算，正文成员 8.7–9.8 pt、关系标签 8.0–9.0 pt，全部达到 8 pt 的可读下限（自检由 `build_svg.py` 的 `pt_at()` 打印，低于 8 pt 会直接暴露）。
5. **成员折行**：成员按宽度折行，续行缩进 12 px 并保持与首行同色同号，读作同一条成员；多参方法若折行后断点落在逗号上，收敛为 `(...)`，完整签名见第 3 节。

### 5.2 图 5-1 类簇总览

![图 5-1 类簇总览](classdiagram/fig-5-1-clusters.svg)

> 图 5-1 类簇总览（5 簇；617 × 842；单栏 16 cm；成员 8.8 pt / 标签 8.1 pt；源码 `classdiagram/fig-5-1-clusters.svg`，生成脚本 `classdiagram/build_svg.py`）

① **作用**：不是类图，是分图索引——说明 49 个类被切成哪五块、块与块之间靠哪四条主接口相连。
② **结构看点**：记录簇→回顾簇、打卡簇→回顾簇、花园簇→回顾簇、全部业务簇→基础支撑，四条主接口恰好对应 4.6 节的 `R35`（按日查询）、`R38`（判定与奖励）与 `R32/R61–R66`（写入口与工具类）。
③ **读法**：每簇副标题标注图号与类数（如「图 5-3A / 5-3B · 12 类」），可据此直接跳到 5.3–5.7。

### 5.3 图 5-2 基础支撑类图（10 类，A/B 两页）

#### 5.3.1 图 5-2A 外壳与路由（4 类 + 1 折叠）

![图 5-2A 外壳与路由](classdiagram/fig-5-2a-shell.svg)

> 图 5-2A 外壳与路由（4 类：B01、C01、B12、U05，另折叠 B02–B07、B09–B11；666 × 683；单栏 17 cm；成员 8.7 pt / 标签 8.0 pt；覆盖 R01、R03、R04、R21、R65，R02、R20 为注记）

① **职责**：应用外壳、路由控制器、通用表单弹窗与通知器，是「一个页面怎么被挂上去」的最小闭环。
② **结构看点**：R01 是系统唯一的双向关联，靠 B01 注册回调规避构造循环；R03 把 9 个路由视图折成一条聚合（`1 : 1..*`），是 5-1 中「全部业务簇」那一块的具体形态；R04 只连 B12，说明同一时刻最多一个表单弹窗在场；U05 只被视图依赖，自己不依赖任何类。
③ **对外接口**：`C01.navigate(route)` 负责跳转，`C01.resolve(hash)` 负责解析；主题经 `B01.applyTheme(theme)` 下发（R17，主题值来自 C14，见 5-6A）；表单统一由 B12 渲染（R20），被 B03–B07 复用。

#### 5.3.2 图 5-2B 存储与工具（6 类 + 1 折叠）

![图 5-2B 存储与工具](classdiagram/fig-5-2b-services.svg)

> 图 5-2B 存储与工具（6 类：C02、U01–U06，另折叠 C03–C14；657 × 625；单栏 17 cm；成员 8.8 pt / 标签 8.1 pt；覆盖 R32、R61–R64、R66）

① **职责**：唯一的存储入口与六个纯函数工具类，构成全部业务域共用的第二层设施。
② **结构看点**：整张图是「依赖汇点」——六个工具类只有入边、彼此不依赖；C02 是**唯一**与 `localStorage` 打交道的类，R32 把 8 个写入方折成一条线，直观体现「存储单入口」。为避免连线横穿类框，折叠类 `SC` 放在枢纽位置，工具类环绕四周：R61/R62/R63 向上、R64 向左、R66 向右、R32 向下。
③ **对外接口**：读 `C02.read(key, fallback)`、写 `C02.write(key, value)`、首次补齐 `C02.ensureDefaults()`、跨键事务用 `snapshot(key)` / `restore(key, data)`；工具类中只有 U02 涉及时间，`todayKey()` 是全系统唯一的日期源。

### 5.4 图 5-3 健康记录类图（12 类，A/B 两页）

#### 5.4.1 图 5-3A 慢病与症状（6 类）

![图 5-3A 慢病与症状](classdiagram/fig-5-3a-disease.svg)

> 图 5-3A 慢病与症状（6 类：B03、B04、C03、C04、E01、E02；618 × 752；单栏 17 cm；成员 9.4 pt / 标签 8.6 pt；覆盖 R06、R07、R22、R23、R33、R39）

① **职责**：慢病台账与症状日志的维护，对应 FR‑02、FR‑03、FR‑09（部分）。
② **结构看点**：全组唯一出现「实体之间父子引用」的地方——R39 表示症状以 `diseaseId` 指向慢病，R33 表示新增症状前先校验慢病有效性，两条合起来说明「慢病是症状的父实体」；这也是 R33 用虚线（依赖）而非实线（关联）的原因：C04 只在写入前问一次，不持有 C03 引用。
③ **对外接口**：写操作经 C02 持久化（R32，见 5-2B）；表单由 B12 渲染（R20，见 5-2A）；`C03.tabooUnion()` 汇总未归档慢病的忌口标签，供指数忌口维度与饮食表单共用。

#### 5.4.2 图 5-3B 饮食与睡眠（6 类）

![图 5-3B 饮食与睡眠](classdiagram/fig-5-3b-diet-sleep.svg)

> 图 5-3B 饮食与睡眠（6 类：B05、B06、C05、C06、E03、E04；604 × 714；单栏 17 cm；成员 9.6 pt / 标签 8.8 pt；覆盖 R08、R09、R24、R25）

① **职责**：饮食与睡眠两类日志的维护，对应 FR‑04、FR‑05、FR‑10。
② **结构看点**：两条完全对称的纵列，说明两个模块在结构上同构、只在字段上不同；差异集中在睡眠侧——`C06.resolveSleepDate(bed)` 把跨天记录归到入睡日，`C06.calcDuration(bed, wake)` 在跨天时补 24 小时，所以 `E04` 多了 `sleepDate` 与 `durationMinutes` 两个派生字段；R25 的语义因此在 4.6 节写作「含跨天判定」。
③ **对外接口**：`C05.hasRecordOn(date)`、`C06.hasRecordOn(date)` 供 C13 判定花园的「当日有记录」（R38，见 5-6B）；`C05.listByRange` / `C06.listByDate` 供 C10/C11 只读聚合（R52–R55，见 5-5B）。

### 5.5 图 5-4 药品与打卡类图（10 类，A/B 两页）

#### 5.5.1 图 5-4A 药品台账（5 类 + 1 折叠）

![图 5-4A 药品台账](classdiagram/fig-5-4a-medicine.svg)

> 图 5-4A 药品台账（5 类：B07、C07、C08、E05、E11，另折叠 B08；591 × 771；单栏 17 cm；成员 9.8 pt / 标签 9.0 pt；覆盖 R10、R11、R19、R26、R31）

① **职责**：药品台账维护与内置药品库检索，对应 FR‑07、FR‑19。
② **结构看点**：`E11` 是只读演示数据（来自 `js/data/medicine-library.js`），不写入本地存储，所以它只有 `C08` 一条入边（R31 只读加载），与 `E05` 的「C07 管理写入」（R26）形成对照；`B07` 对 `B08` 是聚合（R19，`1 : 0..1`），因为打卡面板是内嵌的、不占路由。
③ **对外接口**：`C08.search(keyword)` 只读检索、`C08.toDraft(item)` 把候选转成表单初值，写入仍由 C07 完成——检索与写入分属两个控制类，避免「搜索也顺手改数据」。

#### 5.5.2 图 5-4B 每日打卡（5 类）

![图 5-4B 每日打卡](classdiagram/fig-5-4b-checkin.svg)

> 图 5-4B 每日打卡（5 类：B08、C09、E06、E07、V05；631 × 693；单栏 17 cm；成员 9.2 pt / 标签 8.4 pt；覆盖 R13、R27、R40、R46、R48，R12、R34、R41 为注记）

① **职责**：按未归档药品生成当日清单、逐项勾选、同日覆盖保存，对应 FR‑08。
② **结构看点**：R40 是**全场唯一的组合关系**（E06 组合 E07，`1 : 1..*`），对应「同日覆盖、整条替换」的打卡规则——打卡项离开打卡记录就没有意义，故用实心菱形；E06 不直接持有药品，打卡项经 `medicineId` 指向 E05，形成间接多对多（跨图，故记作注记而非画线）。V05 是唯一同时被「创建」（R48，`E06.toSummary()`）与「使用」（R46，`C09`）的值对象。
③ **对外接口**：`C09.getOrInitToday()` 读或初始化当日记录、`C09.toggle(id, taken)` 只改内存、`C09.save(record)` 才落库；`C09.hasTakenOn(date)` 供 C13 区分「仅打卡」与「有效记录日」。

### 5.6 图 5-5 首页聚合与回顾分析类图（9 类，A/B 两页）

#### 5.6.1 图 5-5A 首页与指数（4 类 + 2 折叠）

![图 5-5A 首页与指数](classdiagram/fig-5-5a-home.svg)

> 图 5-5A 首页与指数（4 类：B02、C11、V01、V02，另折叠 B08、V05；631 × 721；单栏 17 cm；成员 9.2 pt / 标签 8.4 pt；覆盖 R18、R42、R43，R05、R35、R36、R60 为注记）

① **职责**：首页页头与健康指数卡，对应 FR‑01、FR‑16、FR‑17（首页部分）。
② **结构看点**：`R18` 说明同一打卡面板在首页是紧凑摘要（折叠为桩类，实际由 B02 挂载 B08）；`R42`/`R43` 表明 V01/V02 由 C11 创建，首页只读它们——指数计算的全部规则集中在 C11，视图不重算。
③ **对外接口**：`C11.calcDaily(date)` 返回 V01、`C11.calcWeekly(date)` 返回 V02、`C11.calcStreak(date)` 给连续记录天数；B02 对 C04–C06、C09、C13 的只读依赖（R05）在 4.6 节说明，不在图内画线。

#### 5.6.2 图 5-5B 历史与图表（5 类 + 2 折叠）

![图 5-5B 历史与图表](classdiagram/fig-5-5b-history-chart.svg)

> 图 5-5B 历史与图表（5 类：B09、C10、C12、V03、V04，另折叠 C11、E02–E04；655 × 696；单栏 17 cm；成员 8.8 pt / 标签 8.1 pt；覆盖 R14、R15、R37、R44、R45、R49–R51，R58 为注记）

① **职责**：历史按日分组与 7/30 天趋势图，对应 FR‑11、FR‑12。
② **结构看点**：两张图合起来构成「回顾与分析」簇，且**整簇零写操作**——C10、C12 没有任何一条线连向 C02，这是 6.5 节「无越层写操作」结论的静态证据。V04 是唯一持有其他值对象与实体引用的值对象（R49 指数、R50 打卡摘要、R51 三类日志），作为历史页的只读快照；V03 承载四条数组，`null` 表示当天没有该数据，视图据此断线。
③ **对外接口**：`C12.buildDataset(days)` 组装 V03、`C12.render(container, dataset)` 只负责画；`C10.validateRange(start, end)` 在查询前拦住非法区间，避免空图冒充「没有记录」。

### 5.7 图 5-6 花园养成与配置说明类图（8 类，A/B 两页）

#### 5.7.1 图 5-6A 设置与配置（4 类 + 1 折叠）

![图 5-6A 设置与配置](classdiagram/fig-5-6a-settings.svg)

> 图 5-6A 设置与配置（4 类：B10、B11、C14、E10，另折叠 B01；631 × 648；单栏 17 cm；成员 9.2 pt / 标签 8.4 pt；覆盖 R16、R17、R30、R59）

① **职责**：主题、目标睡眠时长、植物品种三项配置的读写，以及关于页，对应 FR‑14、FR‑15。
② **结构看点**：`B11` 是唯一无控制器协作的纯静态视图（只有 `render()`），说明「关于」页不参与任何状态；`R17` 表示主题经 `B01.applyTheme()` 生效——配置存在 E10，效果落在应用外壳，中间隔着 C14 与 B10 两个类；`R59` 是 B10 直接读 E10 渲染当前值，与 `R16`（B10 委托 C14 改值）一读一写，刻意分开。
③ **对外接口**：`C14.get()`、`C14.save(patch)`、`C14.setTheme/setSleepTarget/setPlantType`；`plantLabel(key)` 把品种键翻译成中文名，供首页副标题复用。

#### 5.7.2 图 5-6B 花园养成（5 类）

![图 5-6B 花园养成](classdiagram/fig-5-6b-garden.svg)

> 图 5-6B 花园养成（5 类：C13、E08、E09、V06，另折叠 C04–C06 / C09 / C11；631 × 826；单栏 17 cm；成员 9.2 pt / 标签 8.4 pt；覆盖 R28、R29、R38、R47）

① **职责**：跨日结算、浇水、水滴账户与状态判定，对应 FR‑18。
② **结构看点**：`E08` 与 `E09` **互不引用**（R28、R29 各自独立），由 C13 在一次结算中协同写入，保证跨键事务可控——这是 7.4 节「双键快照与逆序回滚」的结构前提；`R38` 是 C13 唯一的跨域读取（判定「当日是否有记录 / 是否有打卡」），折叠成一条边，具体查哪些控制器见 4.6 节。
③ **对外接口**：`C13.settle(today)` 返回 E08、`C13.water(today)` 返回 V06、`C13.getView(today)` 只读；状态集合、判定顺序与 8 条转移见 6.4，转移动作见第 7 章，本图只保留 `status` 属性。

### 5.8 类的分组与数量

| 类别 | 底色 | 数量 | 编号 | 组成要点 |
|---|---|---|---|---|
| 边界类 | 浅蓝 | 12 | B01–B12 | 1 个应用外壳、9 个路由视图、1 个内嵌打卡面板、1 个全局表单弹窗 |
| 控制类 | 浅绿 | 14 | C01–C14 | 1 个路由控制器、1 个存储控制器、11 个业务控制器、1 个设置控制器 |
| 实体类 | 浅黄 | 11 | E01–E11 | 10 个持久化实体与 1 个只读药品库条目 |
| 值对象 | 浅紫 | 6 | V01–V06 | 指数结果、本周指标、图表数据集、历史分组、打卡摘要、花园视图 |
| 工具类 | 浅灰 | 6 | U01–U06 | 校验、日期、聚合、图片、通知、标识生成 |
| 合计 | — | 49 | B01–U06 | 与第 2.7 节分类汇总一致 |

边界类中，B08 `CheckinPanel` 不是路由视图，由 B02 或 B07 挂载；B11 `AboutView` 为纯静态视图，不与控制类建立关联。实体类中，E11 `MedicineLibraryItem` 来自只读静态数据，不写入本地存储。

五组 A/B 图的类数分别为 10 + 12 + 10 + 9 + 8 = 49（图 5-1 为索引，不计类数；折叠桩类不重复计数），与第 2、3 节的对象编号一一对应，无重复、无遗漏。

### 5.9 表 5-7 关系—图号索引

| 主图 | 结构关系（27 关联 + 4 聚合 + 1 组合） | 依赖关系（34） | 合计 |
|---|---|---|---|
| 5-2A 外壳与路由 | R01、R03、R04 | R21、R65，注记 R02、R20 | 6 |
| 5-2B 存储与工具 | — | R32、R61–R64、R66 | 6 |
| 5-3A 慢病与症状 | R06、R07、R22、R23、R39 | R33、R52–R55 | 10 |
| 5-3B 饮食与睡眠 | R08、R09、R24、R25 | — | 4 |
| 5-4A 药品台账 | R10、R11、R19、R26、R31 | — | 5 |
| 5-4B 每日打卡 | R12、R13、R27、R40、R41 | R34、R46、R48、R56、R57 | 10 |
| 5-5A 首页与指数 | R18 | R42、R43，注记 R05、R35、R36、R60 | 7 |
| 5-5B 历史与图表 | R14、R15、R49、R50、R51 | R37、R44、R45、R58 | 9 |
| 5-6A 设置与配置 | R16、R17、R30 | R59 | 4 |
| 5-6B 花园养成 | R28、R29 | R38、R47 | 4 |
| 合计 | 32 | 34 | 66 |

三条说明：

1. **结构关系 32 条全部在图内逐条绘制**，无一条改为文字说明，这是竖切拆分的核心收益。
2. **依赖关系中 22 条画为实线、4 条以类框注记表达、8 条为「视图读取」**（R52–R60）。后两类若逐条绘制会从视图层斜穿控制器层，把图搅乱，故与 4.6 节的表配合阅读：R52–R55 见 5-3A/B，R56、R57 见 5-4B，R58、R60 见 5-5B/5-5A，R59 见 5-6A。
3. **编号不跨图重复**：R03、R04、R32 这类一对多的分组关系只在主图标注一次，其余图中以接口名代替。

### 5.10 校验结论

1. 完整性：49 个类的英文名全部出现在 10 张分域图中（另有 1 张索引图），B01–B12、C01–C14、E01–E11、V01–V06、U01–U06 无缺号、无重复；折叠桩类不重复计数。
2. 关系一致性：27 条关联、4 条聚合、1 条组合全部逐条绘制；34 条依赖以实线、注记、视图读取三种方式表达，R01–R66 全部可在正文 11 张图中定位（见 5.9）。
3. 多重性一致性：C13–E08、C13–E09、C14–E10 为 `1 : 1`；六个数组型存储键为 `1 : 0..*`；E06–E07 为 `1 : 1..*`；E07–E05 为 `0..* : 1`。
4. 命名一致性：类名与方法名沿用第 3 节，未引入别名；跨图桩类的接口名与主图一致。
5. 结构一致性：无继承层次、无控制类循环依赖、唯一双向关联为 B01–C01，与第 4 节结论一致。
6. 可复现性：十一图由 `docs/classdiagram/build_svg.py` 生成，`python build_svg.py && python shot_png.py` 可重出 SVG 与 2 倍 PNG；附录 A 的完整单图由 PlantUML 源码 `docs/03-classdiagram.puml` 生成。

### 5.11 与后续任务的衔接

1. 第 6 章的时序图与状态机直接使用本图的类名与第 3 节的方法名，参与者写作 `B0x`、`C0x`、`E0x`、`V0x`、`U0x`，编号与六张分图一致。
2. 第 7 章的状态机以 E08 `GardenState` 的 `status` 字段为对象：判定与恢复分别落在 3.3 节 C13 的 `evaluateStatus()`、`handleRecovery()`（实现落点见 7.1.1，恢复并入 `applyStatus` 分支），状态写入与衰减沿用 E08 的 `setStatus()`、`applyDailyDecay()`；状态集合、判定顺序与 8 条转移见 6.4，转移动作见第 7 章。
3. 系统设计阶段按本图的五类分组划分文件：`js/views/`、`js/controllers/`、`js/entities/`、`js/valueObjects/`、`js/utils/`；类图中的依赖方向直接约束模块导入方向，图 5-2 的「C02 单入口」对应设计 7.4 的事务边界。
4. 若后续调整类、方法或关系，必须同步回改第 3、4 节与 `build_svg.py` 中的类框定义，重跑脚本并核对 5.9 的合计仍为 32 + 34 = 66。

---

## 6 关键用例时序图与状态机

第 5 节给出静态结构，本章补充运行期的消息顺序与对象状态迁移。从 19 个用例中选取一条层次最完整的写链路绘制时序图，另以一个用例绘制状态机图，验证职责分配是否落在正确的对象上、静态关系是否足以支撑交互、状态规则是否有明确的归属者。

### 6.1 选取与绘制约定

选取原则：

1. 覆盖层次最完整的链路：只有「边界 → 控制 → 实体 → 存储」四层全部贯通的交互，才能同时验证无越层调用、写入单入口、派生值不落库三条结构约束。新增饮食记录（UC05）是这类链路的典型样本。
2. 覆盖状态迁移：健康花园的四个状态由水分区间与连续无记录天数共同判定，是需求中唯一的多状态对象，用状态机图表达比用顺序图更准确。
3. 控制图幅以保证可读：A4 单栏可用宽 17 cm 时，时序图的生命线不超过 7 条、消息不超过 22 条，带内文字才能不小于 8 pt。超出此限的链路改用文字说明，不强行绘图——一张需要放大才能读的图，信息传递效率低于同等篇幅的文字。

| 图号 | 文件 | 类型 | 对应用例 | 覆盖需求 | 图幅（px） | 排版宽 | 有效字号 | 主要验证点 |
|---|---|---|---|---|---|---|---|---|
| 6-1 | `docs/sequence/fig-6-1-diet-write` | 顺序图 | UC05 | FR‑05 | 776 × 952 | 17 cm | 8.1 pt | 写入经 C02 单入口；视图不越层调用聚合控制器 |
| 6-2 | `docs/sequence/fig-6-2-garden-state` | 状态机图 | UC18 | FR‑18 | 655 × 808 | 15 cm | 8.4 pt | 状态集合完整；守卫与衰减权重归属明确 |

未单独绘图的两条链路——每日服药打卡（UC08）与返回首页刷新健康指数（UC13）——见 6.3，其协作形态由第 4 节关系与文字共同约束。

绘制约定：

1. 参与者采用三段标签「编号 / 英文类名 / 中文名」，与第 2、3 节及类图完全一致；`User` 是唯一参与者，不建模为类。
2. 消息编号由 PlantUML `autonumber` 自动生成，正文表格沿用同一编号；实线为调用，虚线为返回，`«create»` 标注对象创建。
3. `alt` 表达分支，`note` 只写消息无法表达的口径与约束。为控制图幅，写入失败、轻提示等旁路分支以图底注记或正文说明表达，不逐条展开。
4. 激活条只施加在承担主流程的边界类与控制器上；系统所有交互均为单线程同步调用。
5. 图中不出现第 3 节未定义的方法；参数过长时以 `...` 省略，完整签名见第 3 节。
6. 状态机图的守卫表达式取自需求 5.6 的状态定义与惩罚规则，不另立阈值；判定顺序与恢复目标两处口径已回填至需求 5.6（v2.3），6.4 与其逐条对应，实现阶段不得自行隐含处理。

渲染命令（PlantUML，编码固定 UTF‑8）：

```powershell
java -jar plantuml.jar -charset UTF-8 -tsvg docs/sequence/fig-6-1-diet-write.puml
java -jar plantuml.jar -charset UTF-8 -tsvg docs/sequence/fig-6-2-garden-state.puml
```

### 6.2 图 6-1 新增饮食记录（写入链路）

![图 6-1 新增饮食记录（写入链路）](sequence/fig-6-1-diet-write.svg)

> 图 6-1 新增饮食记录（写入链路）（6 条生命线、20 步消息；源码 `sequence/fig-6-1-diet-write.puml`，矢量图 `sequence/fig-6-1-diet-write.svg`；排版建议单栏 17 cm）

参与者与职责：

| 参与者 | 职责 | 本图中的角色 |
|---|---|---|
| `User` | 使用者 | 触发表单并提交 |
| `B05 DietView` | 饮食列表与忌口统计 | 打开表单、发起创建、局部重绘 |
| `B12 FormDialog` | 通用表单容器 | 渲染控件、回读取值、展示字段错误 |
| `C05 DietController` | 饮食业务编排 | 校验、创建实体、读写存储 |
| `U01 Validator` | 字段规则校验 | 返回字段级中文错误数组 |
| `C02 StorageController` | 唯一存储入口 | 读写 `chealth.dietLogs`，失败时回滚 |

消息（1–20）：

| 步 | 发送者 → 接收者 | 消息 | 说明 |
|---|---|---|---|
| 1 | User → B05 | 点击「新增饮食」 | 入口事件，不经过路由 |
| 2 | B05 → B05 | `openForm()` | 视图自调用，组装字段配置 |
| 3 | B05 → B12 | `open(饮食表单)` | 复用全局弹窗，B12 只负责渲染与取值 |
| 4 | B12 ⇢ User | 显示表单 | 餐次、内容、备注、记录时间、忌口标签 |
| 5 | User → B12 | 填写并提交 | 触发 `bindSubmit` 注册的处理器 |
| 6 | B12 → B05 | `readValues()` | 原始输入交回业务视图，弹窗不做业务判断 |
| 7 | B05 → C05 | `create(values)` | 业务规则全部由控制类承担 |
| 8 | C05 → U01 | `validate("diet", values)` | 内容 1‑50 字、时间不晚于当前等规则；图中 `values` 以 `...` 省略 |
| 9 | U01 ⇢ C05 | `errors[]` | 空数组表示通过 |
| 10 | C05 ⇢ B05 | 字段级错误 | 分支 `errors 非空` |
| 11 | B05 → B12 | `showError(字段提示)` | 视图只做转交 |
| 12 | B12 ⇢ User | 提示修正重试 | 流程回到第 5 步 |
| 13 | C05 → C05 | `«create» DietLog` | 校验通过；id 由 `U06.next("diet")` 生成，实体自检 `validate()` 后入内存 |
| 14 | C05 → C02 | `read("chealth.dietLogs")` | 读取既有集合，fallback 为 `[]`，无数据返回空数组 |
| 15 | C02 ⇢ C05 | `logs[]` | 反序列化后的普通对象数组 |
| 16 | C05 → C05 | `logs.push(dietLog)` | 内存追加，不修改其它日期记录 |
| 17 | C05 → C02 | `write("chealth.dietLogs")` | 写入值为 `logs`；唯一写入入口，先 `snapshot` 再写 |
| 18 | C02 ⇢ C05 | `true` | 分支：写入成功 |
| 19 | C05 ⇢ B05 | `DietLog` | 返回新记录 |
| 20 | B05 ⇢ User | toast「已保存」 | 局部重绘列表后给成功反馈，轻提示由 U05 承担（R65） |

分支与异常：

1. 校验失败（10–12）：错误只回到当前视图与弹窗，不创建实体，也不触碰存储。
2. 写入失败（图底注记）：C02 先 `snapshot` 再落库，失败则 `restore(snapshot)` 并返回 `false`；C05 转译 `StorageError`，B05 经 U05 提示；内存中的 DietLog 不进入列表。
3. 写入成功（18–20）：先落库再渲染，避免界面显示未持久化的数据。

设计要点：

1. B05 只与 C05 和 B12 交互，不直接调用 C11；指数刷新必须经 B01 → B02 → C11（见 6.3.2），与 R08、R20、R03、R05 一致。
2. 表单取值与错误展示由 B12 统一承担（R20），五个业务视图共用同一弹窗，不重复实现表单逻辑。
3. C05 不直接操作 `localStorage`，而是经 C02 读写与回滚（R32），保证写入入口唯一。
4. 视图对实体的引用仅用于渲染（B05 读取 E03，R54），不改写实体状态。
5. 图中折叠了 U06、E03、U05 三个协作者：id 生成与实体自检以自消息表达，toast 归入视图对用户的反馈，三者的完整职责见 3.6 与 3.4。

### 6.3 未单独绘图的链路

以下两条链路的协作步骤分别为 6 步与 3 步，分支层级浅、协作者少，其静态依据已由第 4 节关系完整表达，绘图收益低于同等篇幅的文字说明。

#### 6.3.1 每日服药打卡与同日覆盖（UC08 / FR‑08、FR‑18）

协作顺序：

1. 进首页：`B02.render(today)` → `B08.render(today)` → `C09.getOrInitToday()`。
2. 取清单：`C09` → `C07.listActive()` → `C02.read("chealth.medicines")`，返回未归档药品；台账为空时直接给出空清单，首页显示「今日无服药任务」，按时服药维度记满分。
3. 建记录：当日无记录时，`U06.next("checkin")` 生成 id，对每个未归档药品 `«create» CheckinItem`，再 `«create» CheckinRecord(id, today, items)`，一次 `write("chealth.medicationCheckins")` 落库。
4. 同日覆盖：当日已有记录时直接复用，保留原有打卡项，不重建、不追加，保证一条记录对应当日一次提交。
5. 勾选：`B08` → `C09.toggle(medicineId, true)` → `E06.setTaken()` → `E07.toggle()`，仅改内存态。
6. 提交：`B08.submit()` → `C09.save(E06)` → `C02.write(...)`；`E06.toSummary()` 生成 `V05 CheckinSummary`，`B08.showSummary(V05)` 后 `U05.toast("打卡已保存")`。

三条约束：

1. 按日唯一：记录以日期为键，每个日期至多一条、跨日期累积多条，同日多次提交覆盖同一对象，与 R27 的 `1 : 0..*` 一致。
2. 组合创建时机：`E07` 只在 `E06` 创建时随构造一并传入，之后不再单独新增，对应 R40 的 `1 : 1..*` 组合语义。
3. 视图不越层：`B08` 只调用 `C09`，不直接触发 `C11.calcDaily` 或 `C13.onCheckinDone`；两者由 B02 在返回首页后统一发起。

#### 6.3.2 返回首页刷新健康指数（UC13 / FR‑17）

协作顺序：

1. `User` 点击导航 → `B01.mount("#/home")` → `B02.render()`。
2. `B02` → `C11.calcDaily(today)`：内部只读调用 `C03.tabooUnion()`、`C05.listByDate(today)`、`C06.listByDate(today)`、`C09.getByDate(today)`、`C07.listActive()`、`C14.get().sleepTargetHours`，按四维口径合成 `V01 HealthIndexResult`；其中 `C07.listActive()` 返回空数组即台账为空，按时服药维度直接记 25 分。
3. `C11 ⇢ B02` 返回 V01，`B02.renderIndexCard(V01)` 渲染指数卡片与四维分解。

三条约束：

1. 派生值不落库：全过程没有任何 `write` 消息，V01 只在内存中产生。
2. 口径唯一：首页、历史页与趋势图共用同一 `calcDaily` 实现，三处展示不会出现分数不一致。
3. 无反向依赖：`C10–C12` 均不持有 C02 引用，聚合控制器只读不写，与 5.5 结论一致。

### 6.4 图 6-2 植物状态机图

![图 6-2 植物状态机图](sequence/fig-6-2-garden-state.svg)

> 图 6-2 植物状态机图（4 个状态、8 条转移；源码 `sequence/fig-6-2-garden-state.puml`，矢量图 `sequence/fig-6-2-garden-state.svg`；排版建议单栏 15 cm）

触发上下文：状态判定不依赖定时器，只在进入首页时由 `B02` → `C13.onHomeEnter()` → `C13.settle()` 触发一次。`settle` 按 `U02.diffDays(lastSettleDate, today)` 得到未结算天数，逐日执行 `E08.applyDailyDecay(1)`，查询当日是否有记录（`C04`、`C05`、`C06` 的 `hasRecordOn` 与 `C09` 的 `hasTakenOn`，R38），再由 C13 的私有方法 `evaluateStatus()` 求状态、按需 `handleRecovery(date)` 解除恢复，最后一次性写回 `chealth.garden` 与 `chealth.waterWallet`。判定结果只经 `E08.setStatus()` 写入（R28），C13 不直接改写 `status` 字段。

状态定义：

| 状态 | 判定条件 | 表现 | 每日衰减 |
|---|---|---|---|
| 健康 | `water ≥ 60` 且 3 天内有记录 | 叶片舒展、微笑 | −20 |
| 口渴 | `30 ≤ water ≤ 59` | 叶片下垂 | −20 |
| 生病 | `water 10–29`，或连续 3 天无记录 | 叶片发黄 | −30 |
| 枯萎 | `water < 10`，或连续 7 天无记录 | 灰化、低头 | −20 |

判定顺序（与需求 5.6「判定与恢复口径」逐条对应，图 6-2 底注同此）：

1. 锁存态先看出口：若当前为生病，只走两条出口——前一自然日 2 条记录并浇水 1 次则本日解除为口渴；`water < 10` 或连续 7 天无记录则转枯萎。若当前为枯萎，连续 3 天各浇水 1 次且当日有记录则解除为口渴，否则维持枯萎，水分回升也不自动降级。依据是需求 5.6 的「次日恢复」与「连续 3 天…恢复」——若恢复与区间判定同时生效，一次浇水就能离开枯萎，三天浇水的恢复规则将失去意义。
2. 非锁存态先判连续无记录天数：满 7 天判枯萎，满 3 天判生病。该规则先于水分区间，否则两条时间守卫都会失效——连续 3 个空记录日后水分必不高于 40（从初始 60 出发已降至 0），若先按区间就直接判枯萎，「连续 3 天无记录判生病」与「连续 7 天无记录判枯萎」都无从生效。
3. 未命中上两条时按水分区间：`water ≥ 60` 且 3 天内有记录为健康，30–59 为口渴，10–29 为生病，低于 10 为枯萎。
4. 恢复出口统一落入口渴：生病态水分 10–29、枯萎态低于 10，浇水 +30 后即落入 30–59，与口渴区间重合，因此不为恢复另立目标状态；若次日衰减又使水分跌破 30，则回到第 3 条重新判为生病，属正常回落。

转移定义：

| 源 | 目标 | 守卫 | 触发方法 |
|---|---|---|---|
| 初始 | 健康 | `water = 60`；首启视为满足「3 天内有记录」 | `E08.fromJSON` 按默认值初始化 |
| 健康 | 口渴 | 日结算后水分落入 30–59 | `E08.applyDailyDecay` + `C13.evaluateStatus` |
| 健康 | 生病 | 连续 3 天无记录（水分此时必不高于 40，按时间规则判生病而非口渴） | `C13.evaluateStatus` |
| 口渴 | 健康 | 浇水 `+30` 后水分 ≥ 60，且 3 天内有记录 | `E08.addWater` + `C13.evaluateStatus` |
| 口渴 | 生病 | `water ≤ 29`，或连续 3 天无记录 | `C13.evaluateStatus` |
| 生病 | 口渴 | 前一自然日 2 条记录并浇水 1 次，本日结算时解除 | `C13.handleRecovery` |
| 生病 | 枯萎 | `water < 10`，或连续 7 天无记录 | `C13.evaluateStatus` |
| 枯萎 | 口渴 | 连续 3 天各浇水 1 次且当日有记录，解除后水分 ≥ 30 | `C13.handleRecovery` |

未画的边：健康 → 枯萎不画。连续 7 天无记录必先在第 3 天落到生病；单靠水分衰减也要先从 ≥ 60 经过 30–59 的口渴与 10–29 的生病，两条路径都不会一跳到底，因此图中只保留相邻迁移。单次 `settle` 补齐多日同样按日递推，不跨级跳变。

设计要点：

1. 状态值单入口：`evaluateStatus()` 与 `handleRecovery()`（实现为 `applyStatus` 的恢复分支，见 7.1.1）是 C13 的私有方法，负责按守卫求状态与解除恢复；`status` 字段只经 `E08.setStatus()` 写入（R28），实体不感知判定阈值，控制类也不直接赋值字段。
2. 衰减权重随状态变化：生病时 `applyDailyDecay` 用 −30，其余 −20，使「越病越干」的负反馈成立，与需求 5.6 的「蒸发提升至 −30/天」对应。
3. 枯萎惩罚：`wiltCount` 累计保存；首次枯萎恢复后成长值保持原值，第二次及以后恢复时回退至上一阶段起点，种子阶段保持 0 分。
4. 阶段与状态正交：`stage()` 由 `growthPoints` 推导（种子 0‑79、幼苗 80‑199、花苞 200‑359、盛开 360 以上），不参与本状态机的迁移判定。
5. 两个单例互不引用：`E08` 与 `E09` 之间没有直接关联（R28、R29 各自独立），二者由 C13 在一次 `settle` 中协同更新，保证写入顺序可控。
6. 生病态水分可能为 0：连续无记录第 3 天由判定顺序第 2 条判为生病，此时水分已被衰减至 0，低于生病区间下界属「或连续 3 天无记录」分支的正常结果，不视为状态与水分矛盾。

### 6.5 图与类图、职责的一致性校验

协作与静态关系的对应：

| 出处 | 协作 | 对应关系 |
|---|---|---|
| 图 6-1 | B05 → C05 新增饮食 | R08；写入经 C02 为 R32 |
| 图 6-1 | B05 → B12 表单取值与报错 | R20 |
| 图 6-1 | C05 → U01 校验 | R61 |
| 图 6-1 | C05 → E03、B05 ⇢ E03 | R24、R54 |
| 图 6-1 | B05 ⇢ User 轻提示 | R65（实现中由 U05 承担） |
| 图 6-2 | C13 → E08 读写花园状态 | R28 |
| 图 6-2 | C13 → E09 读写水滴账户 | R29 |
| 图 6-2 | 状态判定与恢复 | 3.3 节 C13 的 `evaluateStatus` / `handleRecovery`；状态写入与衰减用 3.4 节 E08 的 `setStatus` / `applyDailyDecay` |
| 6.3.1 | B02 → B08、B08 → C09 | R18、R13 |
| 6.3.1 | C09 → C07、C09 → E06；E06 组合 E07 | R34、R27、R40 |
| 6.3.2 | B02 → C11；C11 → C03–C09 只读 | R05、R36 |
| 6.3.2 | C11 ⇢ V01、B02 ⇢ V01 | R42、R60 |

方法与职责的对应：

1. 图中出现的控制类方法（`create`、`calcDaily`、`getOrInitToday`、`toggle`、`save`、`settle`、`onHomeEnter`、`evaluateStatus`、`handleRecovery`）均在第 3.3 节中定义，未引入新方法。
2. 实体类方法（`validate`、`setTaken`、`toggle`、`toSummary`、`applyDailyDecay`、`addWater`、`setStatus`、`resetForDate`）均在第 3.4 节中定义；`wiltCount++` 与 `lastSettleDate = today` 是字段赋值，不是新增方法。
3. 工具类方法（`validate`、`next`、`todayKey`、`diffDays`、`toast`、`error`）均在第 3.6 节中定义。
4. 边界类方法（`render`、`openForm`、`open`、`readValues`、`showError`、`renderIndexCard`、`renderItems`、`showSummary`、`submit`、`onDayRollover`、`mount`）均在第 3.2 节中定义。

校验结论：

1. 无越层写操作：业务视图只调用自己的专用控制器与全局弹窗，首页聚合控制器的调用统一由 B02 发起（R05）；图 6-1 与 6.3 的链路中不存在由视图直接发起的写入。
2. 无新增依赖：全部消息均落在第 4 节已有的关系上，未出现类图中不存在的协作边。
3. 写入唯一入口：所有 `write` 消息的接收者均为 C02，C10–C12 只发只读查询，C13 结算后的写入同样经 C02 落库（R32），与 5.6 节 ② 所述图 5-5 的「零写操作」一致。
4. 组合语义正确：E06 在创建时一次性接收打卡项，提交时整条覆盖，符合 R40 的 `1 : 1..*` 多重性。
5. 派生值不落库：V01、V05、V06 由控制类或实体在内存中创建，图中没有任何 `write` 消息指向值对象。
6. 状态规则有归属：图 6-2 的 8 条转移（T1–T8）的守卫集中在 C13 的 `evaluateStatus()` 与 `handleRecovery()` 两处，E08 只承载 `status` 字段的存取与衰减计算；状态常量只在 C13 内定义一次，视图与实体不重复引用，避免规则散落与前后不一致。

### 6.6 与任务 7 的衔接

1. 图 6-2 已给出完整的状态集合与逐条守卫，任务 7 只需补充转移动作的实现映射（`wiltCount` 递增、成长值回退的计算位置），不再重新定义状态划分。
2. 守卫表达式取自需求 5.6；判定顺序与恢复目标两处口径已回填至需求 5.6（v2.3），6.4 与其逐条对应，实现阶段沿用同一口径，若调整阈值或顺序须同步回改本节与需求文档。
3. 状态机中的恢复条件（生病：前一自然日 2 条记录并浇水 1 次；枯萎：连续 3 天各浇水 1 次且当日有记录）对应 `C13.handleRecovery(date)`，两处出口统一转口渴，不新增控制类方法。
4. 状态机不含阶段迁移：阶段由 `growthPoints` 推导，与 `status` 正交，任务 7 无需为其建模。

以上四条已在第 7 节落地：转移动作见 7.3，结算与恢复的执行顺序见 7.4，`wiltCount` 递增与成长值回退见 7.6。

---

## 7 植物状态机的转移动作与实现映射

本章在 6.4 的状态集合、判定顺序与 8 条转移之上，补足每条转移的进入动作、转移动作与退出动作及其实现落点，使状态机可以直接落到第 3 节的对象与方法上；不改变 6.4 已确认的状态划分、守卫与转移数量。

### 7.1 动作分层与归属约定

| 动作类别 | 执行时机 | 归属 | 约束 |
|---|---|---|---|
| 守卫 | 每次状态判定前 | C13 的 `evaluateStatus`（只求状态）与 `applyStatus` 的恢复分支 | 只读，不改字段；记录事实经 C04–C06 与 C09 查询（R38） |
| 转移动作 | 守卫成立、状态切换的瞬间，执行一次 | C13 编排，字段写入落在 E08 | 只改状态机字段，不碰界面与水滴余额 |
| 进入动作 | 进入目标状态时执行一次 | C13 + E08 | 仅枯萎有进入动作（`wiltCount` 递增） |
| 每日动作 | 每个自然日结算一次 | E08 的 `applyDailyDecay` | 权重取当日开始时的 `status` |
| 持久化 | 一次结算或一次操作结束时 | C02 的 `write` | 唯一写入入口（R32），不逐日写盘 |

约定：

1. 守卫与动作同处 C13，守卫成立后立即执行动作，不拆成“先判后改”两处调用。
2. `status` 只经 `E08.setStatus()` 写入（R28）；`wiltCount`、`lastSettleDate`、`lastRecordDate`、`lastWaterDate`、`waterCountToday`、`waterStreak` 为字段级赋值，与 6.5 第 2 条一致，不新增实体方法。
3. `E08.addGrowth` 同时承担成长与回退：正值用于浇水 `+8`，负值用于枯萎回退（见 7.6），结果下限 0。
4. 6.4 的触发上下文描述的是进入首页的惰性结算入口；浇水后的即时刷新复用同一个 `evaluateStatus`，两条路径共用守卫，不构成第二套规则。

#### 7.1.1 概念名与实现名对照

本章沿用「恢复」与「回退」这两个概念动作名来叙述状态机，实现时它们并入 C13 的 `applyStatus` 分支，不再各立一个方法。对照如下，表 7-2 与 7.6 中出现的概念名按此理解：

| 概念动作 | 实现落点 | 说明 |
|---|---|---|
| `evaluateStatus()` | `evaluateStatus(garden, today, facts)` | 同名，只**返回**目标状态，不写字段 |
| `handleRecovery(date)` | `applyStatus(garden, 'thirsty')` 的恢复分支 | 解除生病或枯萎、转回口渴；枯萎恢复时同时触发回退 |
| `rollbackGrowth()` | `rollbackTarget(growthPoints)` + `E08.addGrowth(负值)` | 前者只求目标值（360/200/80 → 200/80/0），后者负责裁剪到 0 以上 |
| `applyDecay()` | `E08.applyDailyDecay(days)` + `C13.dayFact` | 衰减权重在实体，逐日循环与状态判定在控制器 |

这样拆分的理由是：判定与写回分离后，`status` 仍只经 `E08.setStatus()` 落库（第 6.5 节第 2 条），而回退所需的「上一阶段起点」是一个纯函数，可以单独断言。

### 7.2 状态进入与退出动作

| 状态 | 进入动作 | 每日动作 | 退出动作 |
|---|---|---|---|
| 健康 | 无（首启由 T1 的默认值给出） | `−20` | 无 |
| 口渴 | 无 | `−20` | 无 |
| 生病 | 无 | `−30` | 无（恢复不清成长值） |
| 枯萎 | `wiltCount += 1`，每个枯萎期只加一次 | `−20` | `rollbackGrowth()`，仅 `wiltCount ≥ 2` 时执行 |

说明：

1. 生病没有“进入惩罚”，代价体现在每日 `−30`；枯萎的惩罚拆成两处——进入时计数、解除时按次数回退成长值，与需求 5.6 的“首次保持、第二次起回退”一一对应。
2. 枯萎是锁存态，未离开前不会再次触发进入动作，因此 `wiltCount` 精确等于累计枯萎次数，无需额外的去重标志。
3. 恢复只改 `status`，不回补水分、不清零成长值；枯萎回退是唯一会减少 `growthPoints` 的动作。

### 7.3 转移动作表

| # | 转移 | 触发点 | 守卫（见 6.4） | 转移动作 | 落点方法 | 写入字段 |
|---|---|---|---|---|---|---|
| T1 | 初始 → 健康 | 首次启动、存储缺失 | 默认值；首启视为 3 天内有记录 | 默认构造：`water = 60`、`growthPoints = 0`、`wiltCount = 0`、`status = 健康` | `C02.ensureDefaults` → `E08.fromJSON` | status、water、growthPoints、wiltCount、lastSettleDate、lastRecordDate |
| T2 | 健康 → 口渴 | 逐日结算 | 衰减后 `30 ≤ water ≤ 59` | `setStatus("口渴")` | `C13.evaluateStatus` | status |
| T3 | 健康 → 生病 | 逐日结算 | 连续 3 天无记录（先于水分区间） | `setStatus("生病")` | `C13.evaluateStatus` | status |
| T4 | 口渴 → 健康 | 浇水后即时 | 浇水 `+30` 后 `water ≥ 60` 且 3 天内有记录 | `setStatus("健康")` | `C13.water` → `C13.evaluateStatus` | water、status |
| T5 | 口渴 → 生病 | 逐日结算 | `water ≤ 29`，或连续 3 天无记录 | `setStatus("生病")` | `C13.evaluateStatus` | status |
| T6 | 生病 → 口渴 | 逐日结算 | 前一自然日 2 条记录并浇水 1 次 | `handleRecovery(d)` → `setStatus("口渴")` | `C13.evaluateStatus` → `C13.handleRecovery` | status |
| T7 | 生病 → 枯萎 | 逐日结算 | `water < 10`，或连续 7 天无记录 | `setStatus("枯萎")`；`wiltCount += 1` | `C13.evaluateStatus` | status、wiltCount |
| T8 | 枯萎 → 口渴 | 第三次连续浇水后即时，次日结算复核 | `waterStreak ≥ 3`、最后浇水日有记录、`water ≥ 30` | `handleRecovery(d)` → `setStatus("口渴")`；`wiltCount ≥ 2` 时 `rollbackGrowth()` | `C13.water` / `C13.evaluateStatus` → `handleRecovery` → `rollbackGrowth` | status、growthPoints |

T1–T8 与 6.4 转移定义表的 8 条边一一对应；编号仅本章使用，不替换 6.4 的“源 → 目标”表述。

### 7.4 逐日结算的执行顺序

`B02.render` → `C13.onHomeEnter()` → `C13.settle()`：

1. `today = U02.todayKey()`；`n = U02.diffDays(E08.lastSettleDate, today)`；`n ≤ 0` 直接返回，保证同日多次进入不重复衰减、不重复计数。
2. 对 `d = lastSettleDate + 1 … today` 逐日递推：
   1. `E08.resetDailyWaterIfNeeded(d)`：跨日清零 `waterCountToday`；`waterStreak` 不在此清零（见 7.7）。
   2. `C13.applyDecay()`：内部 `E08.applyDailyDecay(1)`，按本日开始时的 `status` 取 `−30` 或 `−20`，`water` 下限 0。
   3. 采集当日事实：由 `C04.hasRecordOn(d)`、`C05.hasRecordOn(d)`、`C06.hasRecordOn(d)`、`C09.hasTakenOn(d)` 取“有记录”（R38）；由 `C04.listByDate(d)`、`C05.listByDate(d)`、`C06.listByDate(d)` 的结果长度求和取“记录条数”。当日有记录时把 `lastRecordDate` 置为 `d`。
   4. `C13.evaluateStatus()`：按 6.4 判定顺序第 1–3 条求状态；命中 T6 或 T8 时转入 `handleRecovery(d)`。
   5. 推进游标：`lastSettleDate = d`。
3. 结算窗口结束后先 `wallet.resetForDate(today)` 清空当日 `earnedToday` 与 `sources`（保留 `balance`），再一并 `C02.write` 两个键（`chealth.garden`、`chealth.waterWallet`）。跨日归零必须落在结算内：否则当天尚未领取任何水滴时，首页卡片会显示上一日的「今日已获取」与旧来源。两键写入按同一多键事务处理，失败时逆序回滚，与 7.5 第 8 步一致。

说明：

1. “连续 N 天无记录”不另设计数器，直接用 `U02.diffDays(lastRecordDate, d)`；`lastRecordDate` 在步骤 2.3 随逐日推进更新，与逐日 `hasRecordOn` 查询的结果一致。`lastRecordDate` 缺失时由 T1 的默认值置为首次启动日，故“3 天内有记录”成立，初始状态为健康。
2. 先衰减后判状态：否则“连续 3 天无记录”的判据会少衰减一天，与 6.4 第 2 条的说明冲突。
3. 状态在窗口内逐日推进，不跨级跳变；多日未开页面时依次经过口渴、生病、枯萎，与 6.4“未画的边”一致。
4. 生病恢复读取的是 `d − 1`：记录条数 ≥ 2 且 `lastWaterDate = d − 1`。这是需求 5.6“次日恢复”的落点，达成当日仍显示生病。

### 7.5 浇水操作的动作序列

`B02` → `C13.water()`：

1. `today = U02.todayKey()`；`E08.resetDailyWaterIfNeeded(today)`。
2. `E08.canWaterOn(today)` 为假（同日已浇 3 次）→ 抛业务错误，由 B02 经 U05 提示“今日浇水次数已用完”。
3. `E09.spend(1)` 为假（余额为 0）→ 终止；按钮本应禁用，此处为兜底。
4. `E08.addWater(30)`：`water = min(100, water + 30)`。
5. `E08.addGrowth(8)`。
6. `E08.recordWater(today)`：同日再浇只累加 `waterCountToday`；跨日相邻则 `waterStreak += 1`（封顶 3），否则重置为 1；`lastWaterDate = today`。
7. `C13.evaluateStatus()`：可能触发 T4（口渴 → 健康）或 T8（枯萎 → 口渴）。
8. 两次 `C02.write`（`chealth.garden`、`chealth.waterWallet`）；两次写入前先各自 `snapshot`，任一失败即按写入的逆序 `restore` 并返回 false，C13 转译为 `StorageError` 交互提示——跨键事务的约定见设计 7.4。
9. 返回 `getView()`，B02 刷新花园卡片。

顺序约束：先校验次数与扣水滴，再改水分与成长，最后判状态；写入放在全部内存变更之后，任何一步失败都不留下“扣了水滴没加水”的中间态。

### 7.6 枯萎惩罚：`wiltCount` 递增与成长值回退

递增位置：T7 的转移动作内，由 `C13.evaluateStatus()` 在 `setStatus("枯萎")` 之后执行一次 `wiltCount += 1`。枯萎为锁存态，同一枯萎期不会重复进入，因此无需额外去重。

回退位置：T8 的转移动作内，由 `C13.handleRecovery(d)` 在 `setStatus("口渴")` 之后调用 `C13.rollbackGrowth()`，仅当 `wiltCount ≥ 2`；首次枯萎（`wiltCount = 1`）恢复时成长值保持原值。

回退计算：按 `E08.stage()` 取当前阶段，回退到当前阶段的**前一阶段起点**。

| 恢复前阶段 | `growthPoints` 区间 | 回退目标 |
|---|---|---|
| 种子 | 0–79 | 0 |
| 幼苗 | 80–199 | 0（种子阶段起点） |
| 花苞 | 200–359 | 80（幼苗阶段起点） |
| 盛开 | 360 及以上 | 200（花苞阶段起点） |

表中阶段名沿用开花品种的叫法（向日葵、雏菊）；绿萝、薄荷、多肉不开花，界面上把 `bud` 显示为「长叶」、`bloom` 显示为「繁茂」，阶段键与区间不变。

`rollbackGrowth()` 计算 `delta = target − growthPoints` 后调用 `E08.addGrowth(delta)`（负值），由 `addGrowth` 裁到 0 以上；不新增 `setGrowth`，任务 5 的接口清单不变。

口径说明：需求 5.6 的“上一阶段起点”按“当前阶段的前一阶段的起点”执行。种子阶段没有前一阶段，故单列为 0——这正是需求把“种子阶段保持 0 分”单写一句的原因。

### 7.7 “连续 3 天各浇水 1 次”的判定

需求 5.6 的枯萎恢复要求浇水落在 3 个连续自然日，仅靠 `lastWaterDate` 无法重建，因此在 E08 补充 `waterStreak`（连续浇水天数，封顶 3）：

| 项 | 规则 |
|---|---|
| 维护位置 | `E08.recordWater(date)`，与 `waterCountToday`、`lastWaterDate` 同一处更新 |
| 同日再浇 | `waterCountToday += 1`，`waterStreak` 不变（同一天多次浇水只算 1 天） |
| 跨日相邻 | `U02.diffDays(lastWaterDate, date) = 1` 时 `waterStreak += 1`，封顶 3 |
| 跨日断档 | 间隔 ≥ 2 天时 `waterStreak = 1`，从头计数 |
| 读取 | T8 守卫：`waterStreak ≥ 3`，且最后浇水日 `hasRecordOn` 为真，且当前 `water ≥ 30` |

1. 不因“当日未浇水”清零：清零会误伤“先浇水、后补记录”的顺序——记录补上后已无当日结算可复核；时效由水分本身约束，停止浇水后每日 `−20`，两天即跌破 30，守卫自然失效。
2. 该属性把“同日连浇 3 次”与“连续 3 天各浇 1 次”区分开：前者 `waterCountToday = 3`、`waterStreak = 1`，不满足恢复条件。
3. 与 6.4 的关系：本条只补足守卫的取数方式，不改变守卫本身；枯萎的出口仍只有“转口渴”一条，水分回升不自动降级。

### 7.8 与需求口径的对应与澄清

| 项 | 本章口径 | 依据 |
|---|---|---|
| 有记录 | 三类日志任一 `hasRecordOn`，或当日打卡 `hasTakenOn` | 6.4 的 R38 口径；与需求 5.4“有效记录天数”（排除仅打卡日）用途不同，不可混用 |
| 2 条记录 | 症状、饮食、睡眠三类日志条数之和 ≥ 2，打卡不计条数 | 打卡是布尔摘要，无条数语义；若计入，“仅打卡即可解除生病”与记录激励的意图不符 |
| 3 天内有记录 | `U02.diffDays(lastRecordDate, d) ≤ 2` | 需求 5.6 健康态的附加条件 |
| 上一阶段起点 | 当前阶段的前一阶段的起点，种子为 0 | 需求 5.6 枯萎惩罚与 AC‑28 |
| 枯萎恢复时点 | 第三次连续浇水当日即时判定，次日结算复核一次 | 需求只对生病写明“次日恢复”；图 6-2 的守卫也只要求连续 3 天与当日有记录 |

### 7.9 与既有产出的同步

本章只补充 1 个实现属性，其余复用第 3 节已有方法：

| 位置 | 变更 | 说明 |
|---|---|---|
| 2.4 节 E08 补充说明 | 追加 `waterStreak` | 与 `lastWaterDate`、`waterCountToday` 同批补充 |
| 3.3 节 C13 | 不新增方法 | 判定与动作落在既有的 `evaluateStatus`、`handleRecovery`、`rollbackGrowth`、`water` 上 |
| 3.4 节 E08 | 方法签名不变 | `waterStreak` 由 `recordWater` 内部维护 |
| 6.4 与图 6-2 | 不变 | 状态集合、判定顺序与 8 条边均不改 |
| 附录 A 附图 A-1 图幅 | `3703 × 2242` → `3703 × 2253` | 重渲染后同步；正文六张分图不受影响 |
| `03-classdiagram.puml` E08 | 增加 `- waterStreak : number` | 仅属性，不新增关系，R28 不变 |
| `docs/classdiagram/fig-5-6-garden` | 不重绘 | 分域图按 5.1 只列关键属性，`lastRecordDate`、`lastWaterDate` 同样未列入 |
| 需求 5.6 与 7.2 | 不变 | `waterStreak` 是分析层的实现属性，需求侧只约束行为与判定口径 |

---

## 附录 A 完整类图（电子版）

本章正文按业务域拆为十一张图（1 张总览 + 5 组 10 张分域），便于整页排版；49 类、66 条关系的完整单图另存为电子版，供检索与核对使用。

![附图 A-1 个人慢性病综合健康日志管理系统完整类图](03-classdiagram.svg)

> 附图 A-1 完整类图（49 类、66 条关系；3703 × 2253；源码 `03-classdiagram.puml`，矢量图 `03-classdiagram.svg`）。单图在 A4 版心下字号不足 2 pt，仅作电子查阅与缩略示意，正文论证以 5.2–5.7 的六张分图为准。

阅读提示：完整单图保留 PlantUML 自动布局与底色分类，适合在屏幕上整体浏览「哪些类连向 C02」「哪几个类没有任何出边」这类全局问题；逐条关系的阅读仍应回到分图与 5.9 的索引表。

---

## 后续章节（分任务追加）

| 章节 | 内容 | 状态 |
|---|---|---|
| 1 | 总体模块划分与分层 | 已完成 |
| 2 | 候选对象识别与分类 | 已完成 |
| 3 | 对象职责、方法与用例覆盖 | 已完成 |
| 4 | 对象关系与多重性 | 已完成 |
| 5 | 类图（六张分图，源码见 `docs/classdiagram/`） | 已完成 |
| 6 | 关键用例时序图与状态机图（源码见 `docs/sequence/`） | 已完成 |
| 7 | 植物状态机的转移动作与实现映射 | 已完成（见第 7 节） |
| 附录 A | 完整类图（电子版，源码见 `docs/03-classdiagram.puml`） | 已完成 |

