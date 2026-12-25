# 慢慢健康

个人慢性病健康日志。可记录症状、饮食、睡眠与服药，回看健康指数和趋势，并用记录获得的水滴养护植物。

## 运行

1. 解压便携版到一个文件夹，或打开完整的源码目录。
2. 用 Chrome 或 Edge 双击打开 `index.html`。网页端无需安装依赖或启动服务器。
3. 想快速展示功能时，打开 `tools/demo-seed.html`，点击「生成并打开首页」。**演示数据会覆盖当前浏览器中的记录，已有数据时请先在设置中导出 JSON。**

Windows 桌宠是可选入口，双击 `卡皮小医生.exe` 即可运行，无需安装 Python；运行 `安装桌面快捷方式.ps1` 可在桌面生成启动图标。单独使用桌宠安装包时，点击桌宠打开线上版网页（需联网）；把 exe 放进便携版目录（与 `index.html` 同级）则打开本地离线版。完整源码中另保留 `pet/capybara_pet.pyw`，安装 Python 3 后同样可运行。如需为源码目录创建快捷方式，运行 `powershell -ExecutionPolicy Bypass -File tools/make-shortcuts.ps1`；目录移动后重跑一次即可。

## 数据与问答

- 健康记录保存在当前浏览器。迁移电脑、浏览器或访问地址前，可先导出 JSON，再到新环境导入。导入有覆盖确认，坏记录会在写入前报告位置。
- 卡皮小医生默认本地回答。配置 HTTPS 模型接口并确认后，提问会向该服务发送健康摘要和本次远程会话的近期消息。启用或更换接口会开启新会话，备份会排除密钥和接口配置。
- 昨夜问答以昨天为入睡归属日。健康指数的睡眠维度按所选日期的入睡记录计算。
- 日志、指数和问答用于个人记录与回顾。诊断和用药请遵照医嘱。

## 验收与打包

以下命令在完整源码目录运行。浏览器验收需要 Node.js 22+ 和 Edge、Chrome 或 Chromium。打包需要 Python 3。

```powershell
node tools/tests/run-all.mjs
python tools/build-dist.py
python tools/pack.py --portable
python tools/pack.py --pet
```

`build-dist.py` 生成静态发布目录。`pack.py --portable` 在项目根目录生成含桌宠 exe 的 `慢慢健康-便携版.zip`，`pack.py --pet` 生成免 Python 的 `慢慢健康-桌宠安装包.zip`（桌宠 exe 由 PyInstaller 打包到 `dist/pet/卡皮小医生.exe` 后纳入）。完整源码中的课程报告见 [项目报告](docs/07-report.md)，测试口径见 [终检记录](docs/06-acceptance.md)。
