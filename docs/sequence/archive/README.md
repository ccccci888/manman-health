# 归档图说明

本目录保存第 6 章早期版本的时序图，**已被现行版本取代，不参与文档引用与交付**。

| 归档文件 | 原用途 | 被谁取代 |
|---|---|---|
| `fig-6-1-diet-index` | 新增饮食后返回首页刷新健康指数 | `../fig-6-1-diet-write`（写入链路）+ `03-analysis.md` 6.3.2 文字说明 |
| `fig-6-2-checkin` | 每日服药打卡与同日覆盖 | `03-analysis.md` 6.3.1 文字说明 |
| `fig-6-3-garden-settle` | 进首页时植物惰性结算 | `../fig-6-2-garden-state`（状态机图）+ `03-analysis.md` 6.4 触发上下文 |

保留原因：便于对比取舍过程（一张写链路时序图 + 一张状态机图，图幅与信息密度优于三张时序图）。现行图幅约定见 `03-analysis.md` 6.1。

如需重新生成归档图，命令与现行图相同：

```powershell
java -jar plantuml.jar -charset UTF-8 -tsvg docs/sequence/archive/<file>.puml
```
