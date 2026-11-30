#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
按坐标生成 docs/design 的四张设计图（SVG），并光栅化为 PNG。

  图 2-1  系统四层架构总览      —— 四条分层带 + 跨层依赖走廊
  图 2-2  启动与首屏时序        —— 8 条生命线、11 条消息
  图 2-3  路由切换流程          —— 竖排判定流程 + 回落分支
  图 5-1  实体关系图            —— 11 个实体卡片、3 条关系

风格与 6-1 / 6-2 两张图及 8.5 主题令牌一致：
  浅蓝底 #F0F9FF、青灰描边 #94A3B8、主色 #0EA5E9、琥珀注记 #F59E0B、微软雅黑。

只用 Python 标准库；PNG 由本机 Edge 无头模式以 2 倍像素密度输出。
用法：python build_design_svg.py
"""

import math
import shutil
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
TMP = Path(tempfile.gettempdir())
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

INK = "#0F172A"
MUTED = "#64748B"
FAINT = "#94A3B8"
LINE = "#94A3B8"
ACCENT = "#0EA5E9"
ACCENT_D = "#0369A1"
BAND = "#F8FAFC"
BAND_B = "#E2E8F0"
CHIP = "#F0F9FF"
CHIP_B = "#94A3B8"
WHITE = "#FFFFFF"
SOFT = "#F1F5F9"
AMBER = "#F59E0B"
FONT = "Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif"
TITLE_H = 40.0


def tw(s, size):
    """粗略估算文本宽度：中日韩字符按 1em，其余按 0.55em。"""
    w = 0.0
    for ch in s:
        w += size * (1.0 if ord(ch) > 0x2E7F else 0.55)
    return w


class Svg:
    def __init__(self, w, h, title=""):
        self.w, self.h, self.title = w, h + TITLE_H, title
        self.p = []
        self.defs = []

    # ---- 基础 ----
    def add(self, s):
        self.p.append(s)

    def text(self, x, y, s, size=11.5, anchor="start", fill=INK, weight="normal", ls=0):
        s = (s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
        extra = f' letter-spacing="{ls}"' if ls else ""
        self.add(f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" '
                 f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{extra}>{s}</text>')

    def rect(self, x, y, w, h, fill=CHIP, stroke=CHIP_B, rx=0, sw=1, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
                 f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def path(self, pts, stroke=LINE, sw=1.1, dash=None, m_end=None, m_start=None, fill="none"):
        d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        da = f' stroke-dasharray="{dash}"' if dash else ""
        me = f' marker-end="url(#{m_end})"' if m_end else ""
        ms = f' marker-start="url(#{m_start})"' if m_start else ""
        self.add(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
                 f'stroke-linejoin="round" stroke-linecap="round"{da}{me}{ms}/>')

    def label(self, x, y, s, size=10.5, anchor="start", fill=ACCENT_D, bg=WHITE):
        """带白色底衬的连线标签。"""
        w = tw(s, size) + 6
        x0 = x - (w if anchor == "end" else w / 2 if anchor == "middle" else 0)
        self.add(f'<rect x="{x0:.1f}" y="{y - size + 1:.1f}" width="{w:.1f}" '
                 f'height="{size + 4:.1f}" fill="{bg}" opacity="0.92"/>')
        self.text(x, y, s, size=size, anchor=anchor, fill=fill)

    # ---- 组合 ----
    def chip(self, x, y, w, h, l1, l2="", fill=CHIP, stroke=CHIP_B, size1=11.5, size2=9.5):
        self.rect(x, y, w, h, fill=fill, stroke=stroke, rx=6)
        cx = x + w / 2
        if l2:
            self.text(cx, y + h / 2 - 2, l1, size=size1, anchor="middle", weight="600")
            self.text(cx, y + h / 2 + 12, l2, size=size2, anchor="middle", fill=MUTED)
        else:
            self.text(cx, y + h / 2 + 4, l1, size=size1, anchor="middle", weight="600")

    def diamond(self, cx, cy, w, h, s, size=10.5):
        pts = f"{cx} {cy - h / 2} {cx + w / 2} {cy} {cx} {cy + h / 2} {cx - w / 2} {cy}"
        self.add(f'<polygon points="{pts}" fill="{WHITE}" stroke="{FAINT}" stroke-width="1.1"/>')
        self.text(cx, cy + 4, s, size=size, anchor="middle")

    def cylinder(self, x, y, w, h, l1, l2=""):
        ry = 7
        d = (f"M {x} {y + ry} A {w/2} {ry} 0 0 1 {x+w} {y+ry} L {x+w} {y+h-ry} "
             f"A {w/2} {ry} 0 0 1 {x} {y+h-ry} Z")
        self.add(f'<path d="{d}" fill="{SOFT}" stroke="{FAINT}" stroke-width="1.1"/>')
        self.add(f'<path d="M {x} {y+ry} A {w/2} {ry} 0 0 0 {x+w} {y+ry}" fill="none" '
                 f'stroke="{FAINT}" stroke-width="1.1"/>')
        self.text(x + w / 2, y + h / 2 - 2, l1, size=11, anchor="middle", weight="600")
        if l2:
            self.text(x + w / 2, y + h / 2 + 12, l2, size=9.5, anchor="middle", fill=MUTED)

    def save(self, name):
        defs = (
            '<defs>'
            '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
            'orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="%s"/></marker>'
            '<marker id="aro" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" '
            'orient="auto"><path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="%s" stroke-width="1.4" '
            'stroke-linecap="round"/></marker>'
            '<marker id="aroS" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="8" markerHeight="8" '
            'orient="auto"><path d="M 9 1 L 1 5 L 9 9" fill="none" stroke="%s" stroke-width="1.4" '
            'stroke-linecap="round"/></marker>'
            '</defs>' % (ACCENT, ACCENT, ACCENT)
        )
        head = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
                f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w:.0f}" height="{self.h:.0f}" '
                f'viewBox="0 0 {self.w:.0f} {self.h:.0f}">\n'
                f'<rect width="{self.w:.0f}" height="{self.h:.0f}" fill="{WHITE}"/>\n{defs}\n')
        title = ""
        if self.title:
            title = (f'<text x="{self.w/2:.0f}" y="26" font-family="{FONT}" font-size="16" '
                     f'font-weight="600" fill="{INK}" text-anchor="middle">{self.title}</text>\n')
        body = f'<g transform="translate(0,{TITLE_H:.0f})">\n' + "\n".join(self.p) + "\n</g>\n"
        svg_path = HERE / f"{name}.svg"
        svg_path.write_text(head + title + body + "</svg>\n", encoding="utf-8")
        return svg_path


def rasterize(svg_path, w, h, name):
    wrap = TMP / f"{name}.wrap.html"
    wrap.write_text(
        '<!doctype html><html><head><meta charset="utf-8">'
        "<style>html,body{margin:0;padding:0;background:#fff}img{display:block}</style></head>"
        f'<body><img src="{svg_path.as_posix()}" width="{w:.0f}" height="{h:.0f}"></body></html>',
        encoding="utf-8")
    shot = TMP / f"{name}.shot.png"
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
                    "--user-data-dir=" + str(TMP / "edgeprof"),
                    "--force-device-scale-factor=2",
                    f"--screenshot={shot}", f"--window-size={int(w)},{int(h)}",
                    "file:///" + wrap.as_posix().replace("\\", "/")],
                   capture_output=True)
    if shot.exists():
        shutil.copyfile(shot, HERE / f"{name}.png")
    return (HERE / f"{name}.png").exists()


# ----------------------------------------------------------------------------
# 图 2-1 系统四层架构总览
# ----------------------------------------------------------------------------
def fig_architecture():
    W, H = 1000, 700
    s = Svg(W, H, "图 2-1  系统四层架构总览")

    BX, BW = 28, 944                      # 分层带
    bands = [
        (58, 110, "表现层", "B01–B12、C01 ｜ 只渲染与转发事件"),
        (208, 110, "业务层", "C03–C14 ｜ 编排用例，不碰 DOM"),
        (358, 110, "领域层", "E01–E11、V01–V06 ｜ 数据与不变量"),
        (508, 120, "基础层", "C02、U01–U06 ｜ 存储、校验、计算"),
    ]
    for y, h, name, note in bands:
        s.rect(BX, y, BW, h, fill=BAND, stroke=BAND_B, rx=8)
        s.text(BX + 12, y + 20, name, size=12, weight="700", fill="#475569")
        s.text(BX + BW - 12, y + 20, note, size=9.5, anchor="end", fill=MUTED)

    # 用户
    s.chip(40, 14, 128, 28, "用户", fill=WHITE)
    s.path([(104, 42), (104, 96)], m_end="ar")

    # 表现层
    s.chip(40, 96, 128, 46, "B01", "应用外壳")
    s.chip(211, 96, 128, 46, "C01", "Hash 路由")
    s.chip(382, 96, 236, 46, "B02–B07、B09–B11", "九个路由视图")
    s.chip(661, 96, 128, 46, "B08", "打卡面板（内嵌）")
    s.chip(832, 96, 128, 46, "B12", "表单弹窗（全局）")
    s.path([(168, 119), (211, 119)], m_end="ar", m_start="aroS")
    s.text(189.5, 110, "R01", size=9, anchor="middle", fill=ACCENT_D)

    # 业务层
    write_chips = [("C03–C07", "台账与三类日志", 40, 120), ("C09", "服药打卡", 174, 96),
                   ("C13", "健康花园", 284, 96), ("C14", "设置与主题", 394, 106)]
    read_chips = [("C08", "药品检索", 534, 96), ("C10", "历史查询", 644, 96),
                  ("C11", "健康指数", 754, 96), ("C12", "统计图表", 864, 96)]
    for l1, l2, x, w in write_chips + read_chips:
        s.chip(x, 246, w, 46, l1, l2)
    s.path([(517, 236), (517, 300)], stroke=FAINT, sw=1, dash="4 4")
    s.text(270, 310, "写入型 · 全部经 C02", size=9.5, anchor="middle", fill=ACCENT_D)
    s.text(747, 310, "只读型 · 不持有 C02 引用", size=9.5, anchor="middle", fill=MUTED)

    # 领域层
    s.chip(40, 396, 280, 46, "E01–E10", "持久化实体（九个键）")
    s.chip(350, 396, 280, 46, "E11", "药品库条目（只读）")
    s.chip(660, 396, 300, 46, "V01–V06", "值对象（内存计算，不落库）")

    # 基础层
    s.chip(30, 546, 250, 50, "U01–U06", "校验·日期·聚合·图片·通知·ID")
    s.chip(296, 546, 200, 50, "medicine-library.js", "只读演示库（C08 加载）")
    s.chip(512, 546, 218, 50, "C02 存储控制器", "唯一写入入口")
    s.cylinder(750, 540, 178, 62, "localStorage", "9 个 chealth.* 键")

    # 跨层
    s.path([(300, 168), (300, 208)], m_end="ar")
    s.label(308, 196, "视图调用对应控制类（B02–B10 → C03–C14）", size=9.5)
    s.path([(300, 318), (300, 358)], m_end="ar")
    s.label(308, 346, "创建 / 读取实体与值对象", size=9.5)
    s.path([(730, 571), (750, 571)], m_end="ar")

    # 侧边走廊：写入经 C02、调用工具类
    s.path([(972, 265), (986, 265), (986, 488), (621, 488), (621, 546)], m_end="ar")
    s.label(980, 478, "写入：C03–C07 / C09 / C13 / C14 → C02（唯一入口）", size=9.5, anchor="end")
    s.path([(28, 265), (14, 265), (14, 488), (155, 488), (155, 546)], m_end="ar")
    s.label(22, 478, "校验 / 日期 / 聚合 / 图片 / 提示", size=9.5)

    # 图例
    s.path([(28, 656), (58, 656)], m_end="ar")
    s.text(66, 660, "调用", size=9.5, fill=MUTED)
    s.path([(110, 656), (140, 656)], m_end="ar", m_start="aroS")
    s.text(148, 660, "双向关联", size=9.5, fill=MUTED)
    s.rect(216, 648, 22, 16, fill=BAND, stroke=BAND_B, rx=3)
    s.text(244, 660, "分层边界", size=9.5, fill=MUTED)
    s.text(320, 660, "层内协作（视图 ⇄ 组件、控制类之间）见图 2-2、图 2-3 与表 3-4，图中只画跨层依赖",
           size=9.5, fill=MUTED)
    return s, W, H + TITLE_H


# ----------------------------------------------------------------------------
# 图 2-2 启动、首屏与跨日刷新时序
# ----------------------------------------------------------------------------
def fig_startup():
    lanes = [("main.js", ""), ("C02", "存储"), ("C14", "设置"), ("C01", "路由"),
             ("B01", "外壳"), ("B02", "首页"), ("C13", "花园"), ("C11", "指数")]
    x0, step, bw = 64, 106, 96
    xs = [x0 + i * step for i in range(len(lanes))]
    top, bh = 56, 40
    msgs = [
        (0, 1, "ensureDefaults()", False),
        (1, 0, "9 个键已就绪", True),
        (0, 2, "get() + applyTheme()", False),
        (0, 3, "init() / register(ROUTES)", False),
        (3, 4, 'mount("#/home")', False),
        (4, 5, "render()", False),
        (5, 6, "onHomeEnter() → settle()", False),
        (6, 5, "GardenView", True),
        (5, 7, "calcDaily(today)", False),
        (7, 5, "HealthIndexResult", True),
        (5, 6, "grantForIndex(result)", False),
        (6, 5, "水滴已发放", True),
        (5, 4, "首屏内容就绪", True),
    ]
    y_first, y_step = 128, 32
    H = y_first + y_step * len(msgs) + 26
    s = Svg(884, H, "图 2-2  启动、首屏与跨日刷新时序")

    for x, (n, c) in zip(xs, lanes):
        s.chip(x - bw / 2, top, bw, bh, n, c, size1=11, size2=9.5)
        s.path([(x, top + bh), (x, H - 8)], stroke="#CBD5E1", sw=1, dash="4 4")

    for i, (a, b, label, ret) in enumerate(msgs):
        y = y_first + i * y_step
        xa, xb = xs[a], xs[b]
        if a == b:
            continue
        s.path([(xa, y), (xb, y)], sw=1.15, dash="4 3" if ret else None,
               m_end="aro" if ret else "ar")
        s.text(min(xa, xb) + 10, y - 7, label, size=10.5,
               fill=MUTED if ret else ACCENT_D)
    s.text(xs[0] - bw / 2, H - 12, "① 实线 = 调用，虚线 = 返回；② 步骤 5–7 在 B02.render() 内依次执行",
           size=9, fill=MUTED)
    return s, 884, H + TITLE_H


# ----------------------------------------------------------------------------
# 图 2-3 路由切换流程
# ----------------------------------------------------------------------------
def fig_routing():
    W, H = 720, 700
    s = Svg(W, H, "图 2-3  路由切换流程")
    cx, bw2 = 240, 360
    x1, x2 = cx - bw2 / 2, cx + bw2 / 2

    s.chip(x1, 60, bw2, 34, "hashchange / 首屏进入", fill=WHITE)
    s.path([(cx, 94), (cx, 118)], m_end="ar")
    s.diamond(cx, 148, 220, 60, "hash 为空或未知？")
    # 是 → 回落 home
    s.path([(330, 148), (575, 148), (575, 168)], m_end="ar")
    s.text(452, 142, "是", size=9.5, anchor="end", fill=ACCENT_D)
    s.chip(500, 168, 150, 32, "回落 #/home", fill=WHITE)
    # 否 ↓
    s.path([(cx, 178), (cx, 208)], m_end="ar")
    s.text(cx + 8, 198, "否", size=9.5, fill=ACCENT_D)
    s.chip(x1, 208, bw2, 34, "规范化 hash 并匹配 ROUTES", fill=WHITE)
    s.path([(cx, 242), (cx, 266)], m_end="ar")
    s.diamond(cx, 296, 180, 60, "命中？")
    s.path([(cx, 326), (cx, 356)], m_end="ar")
    s.text(cx + 8, 346, "是", size=9.5, fill=ACCENT_D)
    s.path([(330, 296), (575, 296), (575, 200)], m_end="ar")
    s.text(452, 290, "否", size=9.5, anchor="end", fill=ACCENT_D)

    steps = [
        (356, "保存旧视图滚动位置"),
        (410, "执行离场回调（图表 / 候选 / 弹窗）"),
        (464, "隐藏旧 section，显示新 section"),
        (518, "目标视图 render()"),
        (572, "恢复滚动、更新导航与标题"),
        (626, "检查日期键并按需跨日结算"),
    ]
    for y, t in steps:
        s.chip(x1, y, bw2, 36, t, fill=WHITE)
    for i in range(len(steps) - 1):
        y0 = steps[i][0] + 36
        y1 = steps[i + 1][0]
        s.path([(cx, y0), (cx, y1)], m_end="ar")

    s.text(x1, 682, "说明：两条错误分支都直接回落到 #/home，不再进入离场回调；命中后 6 个步骤与 2.5.3 的路由生命周期一致。",
           size=9, fill=MUTED)
    return s, W, H + TITLE_H


# ----------------------------------------------------------------------------
# 图 5-1 实体关系图
# ----------------------------------------------------------------------------
ER_ENTITIES = [
    # key, 中文名, 英文名, 字段[(名, 类型, 约束)], 列, 行, 说明注记
    ("DISEASE", "慢性病", "DISEASE",
     [("id", "string", "PK"), ("name", "string", "1–20 字"), ("tabooTags", "string[]", "0–10 个"),
      ("archived", "boolean", "—"), ("createdAt", "datetime", "—")], 0, 0),
    ("SYMPTOM_LOG", "症状日志", "SYMPTOM_LOG",
     [("id", "string", "PK"), ("diseaseId", "string", "FK"), ("severity", "number", "1–10"),
      ("description", "string", "1–50 字"), ("recordedAt", "datetime", "—")], 1, 0),
    ("DIET_LOG", "饮食日志", "DIET_LOG",
     [("id", "string", "PK"), ("mealType", "string", "4 值"), ("content", "string", "1–50 字"),
      ("recordedAt", "datetime", "—"), ("tabooTags", "string[]", "快照")], 2, 0),
    ("SLEEP_LOG", "睡眠日志", "SLEEP_LOG",
     [("id", "string", "PK"), ("bedTime", "datetime", "—"), ("wakeTime", "datetime", "—"),
      ("sleepDate", "date", "归属日"), ("durationMinutes", "number", "0–2879"),
      ("rating", "number", "1–5")], 3, 0),
    ("MEDICINE", "药品", "MEDICINE",
     [("id", "string", "PK"), ("name", "string", "1–20 字"), ("dosage", "string", "1–20 字"),
      ("frequency", "string", "1–20 字"), ("imageData", "string|null", "≤100KB"),
      ("archived", "boolean", "—")], 0, 1),
    ("CHECKIN_ITEM", "打卡项", "CHECKIN_ITEM",
     [("medicineId", "string", "FK"), ("taken", "boolean", "—")], 1, 1),
    ("CHECKIN_RECORD", "打卡记录", "CHECKIN_RECORD",
     [("id", "string", "PK"), ("date", "date", "全库唯一"), ("items", "CheckinItem[]", "1..*")], 2, 1),
    ("GARDEN_STATE", "花园状态", "GARDEN_STATE",
     [("growthPoints", "number", "≥0"), ("water", "number", "0–100"),
      ("status", "string", "4 值"), ("wiltCount", "number", "≥0"),
      ("lastSettleDate", "date", "—")], 0, 2),
    ("WATER_WALLET", "水滴账户", "WATER_WALLET",
     [("balance", "number", "0–30"), ("date", "date", "—"),
      ("earnedToday", "number", "0–7"), ("sources", "string[]", "去重")], 1, 2),
    ("SETTINGS", "系统设置", "SETTINGS",
     [("theme", "string", "2 值"), ("sleepTargetHours", "number", "0.5–14"),
      ("plantType", "string", "5 值")], 2, 2),
    ("MED_LIB_ITEM", "药品库条目", "MEDICINE_LIBRARY_ITEM",
     [("name", "string", "库内唯一"), ("aliases", "string[]", "—"), ("pinyin", "string", "全拼"),
      ("initials", "string", "首字母"), ("defaultDosage", "string", "—")], 3, 2),
]


def fig_er():
    CW, GX = 228, 36
    colx = [30 + i * (CW + GX) for i in range(4)]
    roww = [78, 300, 500]
    ROW_H, HEAD = 18, 40

    boxes = {}
    for key, cn, en, fields, c, r in ER_ENTITIES:
        boxes[key] = (colx[c], roww[r], CW, HEAD + len(fields) * ROW_H + 8)

    W, H = colx[3] + CW + 30, 720
    s = Svg(W, H, "图 5-1  实体关系图")
    s.text(30, 56, "实体 11 个 · 存储实体 10 个 · 结构关系 3 条（2 条外键关联 + 1 条组合）",
           size=9.5, fill=MUTED)

    # 单例 / 只读分组底框
    gh = max(boxes[k][3] for k in ("GARDEN_STATE", "WATER_WALLET", "SETTINGS", "MED_LIB_ITEM")) + 44
    s.rect(18, 486, W - 36, gh, fill=SOFT, stroke=BAND_B, rx=8, dash="5 4")
    s.text(30, 486 + gh - 14,
           "单例与只读数据：三个单例与一个只读库，彼此无直接引用，由 C13 / C08 在内存中协同",
           size=9.5, fill=MUTED)

    for key, cn, en, fields, c, r in ER_ENTITIES:
        x, y, w, h = boxes[key]
        s.rect(x, y, w, h, fill=WHITE, stroke=CHIP_B, rx=4)
        s.rect(x, y, w, HEAD, fill=CHIP, stroke=CHIP_B, rx=4)
        s.rect(x, y + HEAD - 6, w, 6, fill=CHIP, stroke="none")
        s.path([(x, y + HEAD), (x + w, y + HEAD)], stroke=CHIP_B, sw=1)
        s.text(x + 10, y + 17, cn, size=11.5, weight="700")
        s.text(x + 10, y + 32, en, size=8.5, fill=MUTED, ls=0.2)
        for i, (f, t, cst) in enumerate(fields):
            yy = y + HEAD + i * ROW_H + 12
            s.text(x + 9, yy, f, size=9.5)
            s.text(x + 120, yy, t, size=8.5, fill=MUTED)
            if cst and cst != "—":
                key_ = cst in ("PK", "FK")
                s.text(x + w - 9, yy, cst, size=8.5, anchor="end",
                       fill=ACCENT_D if key_ else MUTED, weight="700" if key_ else "normal")

    def rel(src, dst, y, foot="right", mul=("1", "N")):
        xs, ys, ws, _ = boxes[src]
        xd, yd, wd, _ = boxes[dst]
        if foot == "right":                       # 目标在右侧，鸦爪朝右
            x_from, x_foot = xs + ws, xd
            s.path([(x_from, y), (x_foot - 9, y)], stroke=ACCENT, sw=1.1)
            for dy in (-7, 0, 7):
                s.path([(x_foot - 9, y + dy), (x_foot, y)], stroke=ACCENT, sw=1.0)
            s.text(x_from + 5, y - 6, mul[0], size=8.5, fill=ACCENT_D)
            s.text(x_foot - 14, y - 6, mul[1], size=8.5, fill=ACCENT_D)
        else:                                     # 目标在左侧
            x_from, x_foot = xs, xd + wd
            s.path([(x_from, y), (x_foot + 9, y)], stroke=ACCENT, sw=1.1)
            for dy in (-7, 0, 7):
                s.path([(x_foot + 9, y + dy), (x_foot, y)], stroke=ACCENT, sw=1.0)
            s.text(x_from - 10, y - 6, mul[0], size=8.5, anchor="end", fill=ACCENT_D)
            s.text(x_foot + 13, y - 6, mul[1], size=8.5, fill=ACCENT_D)

    rel("DISEASE", "SYMPTOM_LOG", 174)
    rel("MEDICINE", "CHECKIN_ITEM", 336)
    rel("CHECKIN_RECORD", "CHECKIN_ITEM", 380, foot="left")

    s.text(30, 700, "1—N 标在连线两端；PK / FK 标在字段行右端。E03.tabooTags 与 E01 为逻辑对应、非外键，"
                    "E11 与 E05 亦无持久外键，故不画线（见 5.1 关系清单）。", size=9, fill=MUTED)
    return s, W, H + TITLE_H


def main():
    for builder in (fig_architecture, fig_startup, fig_routing, fig_er):
        s, w, h = builder()
        name = {
            fig_architecture: "fig-2-1-architecture",
            fig_startup: "fig-2-2-startup",
            fig_routing: "fig-2-3-routing",
            fig_er: "fig-5-1-er",
        }[builder]
        svg = s.save(name)
        ok = rasterize(svg, w, h, name)
        print(f"{name:24s} {int(w):5d} × {int(h):<5d} "
              f"24cm={13 * 907.1 / w * 0.75:5.1f}pt 16cm={13 * 604.7 / w * 0.75:5.1f}pt "
              f"PNG={'OK' if ok else 'FAIL'}")


if __name__ == "__main__":
    main()
