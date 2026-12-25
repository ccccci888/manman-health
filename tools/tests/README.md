# 验收脚本

这二十个脚本是 04-design 12.2 / 12.3 里那些数字的来源。全部用 Chrome DevTools Protocol 直连浏览器，不依赖 npm 包、不启动服务器——脚本自己用 `file://` 打开 `index.html`，测的就是双击运行的真实路径。另有 `run-all.mjs` 作统一入口、`_browser.mjs` 作浏览器探测，两者都不算验收脚本。

## 运行前提

- Node 22 及以上。脚本用的是全局 `fetch` 与 `WebSocket`，后者在 Node 20 上默认不可用，会以 `WebSocket is not defined` 直接崩在入口。
- Edge / Chrome / Chromium 任一（Chromium 内核，脚本用 CDP 驱动无头模式）。`_browser.mjs` 按平台探测安装路径与 PATH，找不到时打印提示；装在非默认位置或想在 CI 里固定版本，用环境变量 `EDGE_BIN` 指定完整路径。
- 每个脚本用独立的临时 `--user-data-dir`，不会碰本机浏览器的真实数据。

## 脚本清单

| 脚本 | 覆盖内容 | 断言 / 输出 | 端口 |
|---|---|---|---|
| `probe-wiring.mjs` | `index.html` 登记表：js 文件全覆盖且不重复、引用能落到真实文件、按层成组、tokens 与 app.css 首尾、全相对路径、都带 `?v=` | 10 项断言（不启浏览器） | — |
| `test-views2.mjs` | 九路由切换、四类记录增删改、打卡覆盖、历史筛选与趋势、跨页编辑交接、宽度无溢出 | 36 项断言 + 截图 | 9353 |
| `test-garden.mjs` | 花园状态机 12 条边界、阶段推进、衰减、三项上限、打卡发滴、品种切换、七档宽度 | 82 项断言 + 截图 | 9361 |
| `probe-plant-gallery.mjs` | 设置页品种形态图鉴：详情按钮结构、悬停浮出、44×44 热区四边可点、点开弹窗看 6 形态、图片解码、不误触品种切换、Esc / 知道了关闭、窄屏常显、离开路由清理 | 27 项断言 | 9393 |
| `probe-assistant.mjs` | 卡皮小医生：本地问答与昨夜睡眠、远程授权与会话隔离、模拟接口成功及失败回落、导出排除配置、九键与面板交互 | 40 项断言 | 9396 |
| `test-settings.mjs` | 主题切换、目标睡眠、品种、导出、清空（测 `tools/settings-preview.html`） | 断言 + 截图 | 9354 |
| `probe-import.mjs` | 从真实设置页导入：校验外层形态与记录内容、确认覆盖、中途失败回滚、兼容旧睡眠记录、保留当前设备的接口配置 | 33 项断言 | 9367 |
| `probe-seed.mjs` | `tools/demo-seed.html` 按当天造数，跳转首页后指数与花园状态正确 | 14 项断言 | 9368 |
| `probe-art.mjs` | 植物插画是否真的生效：DOM 里是 `<img>` 还是 SVG、图片是否解码出像素 | 9 项打印 | 9379 |
| `shot-online.mjs` | 对线上发布地址核验：构建号、标题、首屏、卡皮巴拉与插画加载（含症状页，空库时先造一条慢病）、毛玻璃生效、路由切换，并截图 | 截图 + 打印 | 9381 |
| `probe-value-objects.mjs` | V03 / V04 / V05 是否冻结、方法是否在原型、`JSON.stringify` 是否混入方法、`ratio` 与 `checkinSummary` 口径、历史页文案 | 27 项断言 | 浏览器临时分配 |
| `probe-nfr.mjs` | 造 1000 条记录后测首屏、历史 120 天渲染、单次操作、存储占用、花园结算幂等、非本地请求数 | 指标打印 | 9362 |
| `probe-media.mjs` | 图片压缩（三种源图）、超软上限写入被拒、损坏 JSON 自愈 | 指标打印 | 9364 |
| `probe-quota-ui.mjs` | 软上限压低后保存被拦、旧数据不变、弹出「存储空间不足」、恢复上限后可写入 | 6 项断言 | 9365 |
| `test-matrix.mjs` | 九页 × 六档宽度 × 双主题共 108 组合：横向溢出、文字截断、主题生效、窄屏触控 44px；另抽 36 组合算文字对比度 | 组合统计 + `PASS/FAIL` 结论，加 `--shots` 出 36 张截图 | 9371 |
| `shot-report.mjs` | 造演示数据（3 条慢病、3 种药品、14 天记录与打卡、花园逐日推进）后截九页，并拼成图 R-1 / R-2 交给 `docs/07-report.md` | 20 张截图 + 2 张拼图 | 9372 |
| `probe-fixes.mjs` | 数据落盘与刷新后仍在、药品用量 / 次数 / 时机控件、三个品种图标、关于页无课程字样、饮食保存后右侧同步、饮食与睡眠页插画 | 61 项断言 | 9385 |
| `probe-symptom.mjs` | 症状页侧栏插画、保存后右侧同步（双模式）、编辑态跟手、刷新回落、删空回落、移动端；顺带出 2 张截图 | 31 项断言 | 9387 |
| `shot-medicine.mjs` | 药品表单桌面与移动端截图，用于人工确认新控件观感 | 2 张截图 | 9389 |
| `probe-sleep-limit.mjs` | 睡眠时长三道闸门（同刻、起床早于入睡、超 24 小时）、存量超限标「时长待核对」且不进统计、品牌标记 | 断言 + 2 张截图 | 9388 |

`_browser.mjs` 是共用的浏览器探测模块（`EDGE` / `BROWSER_NAME`），不计入脚本数。

`test-*` 会往 `screenshots/` 写截图（`test-matrix` 只在带 `--shots` 时写 `screenshots/matrix/`）；`probe-*` 只打印指标，不落文件。

## 运行

```bash
node tools/tests/run-all.mjs          # 跑默认的 17 个断言脚本，出总账与退出码
node tools/tests/run-all.mjs --all    # 连 3 个出图脚本一起跑
node tools/tests/run-all.mjs --only test-garden,probe-wiring
node tools/tests/run-all.mjs --list
```

单个脚本也可以直接跑。部分脚本会在断言失败时返回 1，包括 `probe-value-objects`。有些脚本只输出失败计数，`run-all.mjs` 同时检查退出码和输出并汇总，任一脚本失败时返回 1。固定端口互不相同，值对象探针使用浏览器分配的端口。

**导航后不要用固定 `sleep` 等就绪。** 早先脚本在 `Page.navigate` 后等 700–1600ms，本机够用，CI 的 runner 上 Edge 冷启动加新建 profile 的扫描还没跑完 50 个脚本，求值时直接 `CHealth is not defined`。现在统一 `await waitForApp(call)`（等 `CHealth.controllers` 挂上）或 `await waitFor(call, 表达式)`，超时会报出最后一次求值结果，能区分「环境慢」与「页面真坏了」。

值对象探针通过 `_browser.mjs` 在启动浏览器时打开应用，并直接连接该页面的 DevTools。浏览器自行分配端口。启动、连接和命令都有单独的超时，连接断开会结束挂起的请求。首页与历史页均等待目标内容出现后再断言。

**造数时间不要写死。** 早期几个脚本把「今天」的记录写成 `今天 14:10` 这种固定时刻，白天跑没事，凌晨跑就全成了未来时间，被实体校验拒掉，表现为「今日记录数少了几条」这种莫名其妙的失败。现在统一按「此刻之前」反推分钟数，跨零点也能跑。写新脚本时请照抄这个写法，别再用固定时刻。

## 抓屏小工具

`_shot.py` 不算验收脚本（不计入上面的 20 个），用来核对桌宠这类非网页界面：`python tools/tests/_shot.py out.bmp x y w h` 按屏幕坐标抓一块存成 BMP，直接看就行。走 GDI `BitBlt` 加手写 BMP 头，不依赖 PIL；开头先声明 DPI 感知，所以参数是真实屏幕像素——不声明的话本进程看到的是缩放后的坐标，`BitBlt` 又会把整块屏幕缩放回来，截出来的位置对不上还糊。

## 口径说明

- **首屏**：从 `Page.navigate` 到「`readyState === 'complete'` 且 `CHealth.controllers` 存在且首个可见视图有子节点」，含 CDP 往返误差。
- **历史渲染**：点「查询」按钮到 `refreshList` 同步结束的 `performance.now()` 差，包含数据构建与 DOM 生成，不含浏览器绘制。
- **断网**：用 CDP `Network.emulateNetworkConditions({ offline: true })`。该模式会让 `file://` 的脚本请求也走 network service 重试，首屏数字明显偏高，因此只用来证明「非本地请求 0 个」，不用于首屏指标。
- **软上限**：`probe-quota-ui` 通过临时压低 `LIMITS.STORAGE_SOFT_LIMIT` 模拟「已写满」，不改产品代码；真实配额在 `file://` 下较难稳定触发。
- **文字截断**：元素有直接文字子节点，且 `scrollWidth > clientWidth + 1`；省略号、`overflow-x: hidden|clip`、单行 `nowrap` 竖向裁切三种都算。
- **对比度**：把文字色与祖先链上的 `background-color` 逐层做 alpha 合成，再按 WCAG 公式算比值；毛玻璃卡片是半透明的，只看元素自身背景会算错。正文需 ≥4.5，大字（≥24px，或 ≥18.66px 加粗）≥3。
- **触控目标**：仅在 <768px 的档位检查，要求可点元素宽高**都** ≥44px；正文行内链接豁免。
