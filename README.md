# 慢慢健康

个人慢性病健康日志。可记录症状、饮食、睡眠与服药，回看健康指数和趋势，并用记录获得的水滴养护植物。

## 运行

直接用 Chrome 或 Edge 打开线上版：<https://ccccci888.github.io/manman-health/>，无需安装。也可以打开完整源码目录里的 `index.html` 本地运行，同样无需依赖或服务器。

想快速展示功能时，打开 `tools/demo-seed.html`，点击「生成并打开首页」。**演示数据会覆盖当前浏览器中的记录，已有数据时请先在设置中导出 JSON。**

Windows 桌宠是可选入口，从 [Releases](https://github.com/ccccci888/manman-health/releases) 下载 `capybara-pet.exe`（卡皮小医生）双击即可运行，无需安装 Python；点击桌宠会弹出小窗打开线上版网页。源码中也保留 `pet/capybara_pet.pyw`，安装 Python 3 后同样可运行；如需桌面快捷方式，在项目目录运行 `powershell -ExecutionPolicy Bypass -File tools/make-shortcuts.ps1`。

## 数据与问答

- 健康记录保存在当前浏览器。迁移电脑、浏览器或访问地址前，可先导出 JSON，再到新环境导入。导入有覆盖确认，坏记录会在写入前报告位置。
- 卡皮小医生默认本地回答。配置 HTTPS 模型接口并确认后，提问会向该服务发送健康摘要和本次远程会话的近期消息。启用或更换接口会开启新会话，备份会排除密钥和接口配置。
- 昨夜问答以昨天为入睡归属日。健康指数的睡眠维度按所选日期的入睡记录计算。
- 日志、指数和问答用于个人记录与回顾。诊断和用药请遵照医嘱。

## 验收与构建

以下命令在完整源码目录运行。浏览器验收需要 Node.js 22+ 和 Edge、Chrome 或 Chromium。

```powershell
node tools/tests/run-all.mjs
python tools/build-dist.py
```

`build-dist.py` 生成静态发布目录，由 GitHub Actions 自动部署到 Pages。完整源码中的课程报告见 [项目报告](docs/07-report.md)，测试口径见 [终检记录](docs/06-acceptance.md)。
