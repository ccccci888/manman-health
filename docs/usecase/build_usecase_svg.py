"""生成需求文档 10.1 的两张用例图（SVG）。

设计目标：单栏 16 cm 排版、图内字号 ≥ 9 pt、无长距离交叉连线。
因此每张图采用「单列用例 + 左侧参与者 + 右侧走廊」的版式，
include / extend 只在相邻行之间直连，跨行的走右侧走廊。
"""
import os
import subprocess

OUT = os.path.dirname(os.path.abspath(__file__))
FONT = "Microsoft YaHei, Segoe UI, sans-serif"

BG = "#FFFFFF"
SOFT = "#F0F9FF"
CHIP_B = "#94A3B8"
ACCENT = "#0EA5E9"
INK = "#0F172A"
MUTED = "#64748B"


def esc(s):
    return (s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


class Svg:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.body = []

    def rect(self, x, y, w, h, fill="none", stroke="none", sw=1, rx=0, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.body.append(
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def ellipse(self, cx, cy, rx, ry, fill="#FFFFFF", stroke=ACCENT, sw=1.2):
        self.body.append(
            f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')

    def path(self, pts, stroke=CHIP_B, sw=1.2, dash=None, head=True):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        p = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.body.append(f'<polyline points="{p}" fill="none" stroke="{stroke}" '
                         f'stroke-width="{sw}" stroke-linejoin="round"{d}/>')
        if head:
            (x1, y1), (x2, y2) = pts[-2], pts[-1]
            import math
            a = math.atan2(y2 - y1, x2 - x1)
            L, W_ = 7.0, 3.4
            xa, ya = x2 - L * math.cos(a), y2 - L * math.sin(a)
            self.body.append(
                f'<polygon points="{x2:.1f},{y2:.1f} {xa - W_ * math.sin(a):.1f},'
                f'{ya + W_ * math.cos(a):.1f} {xa + W_ * math.sin(a):.1f},'
                f'{ya - W_ * math.cos(a):.1f}" fill="{stroke}"/>')

    def text(self, x, y, s, size=12, fill=INK, anchor="middle", weight="normal", rot=None):
        t = f' transform="rotate(-90 {x:.1f} {y:.1f})"' if rot else ""
        self.body.append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" '
            f'fill="{fill}" text-anchor="{anchor}" font-weight="{weight}"{t}>{esc(s)}</text>')

    def actor(self, cx, cy):
        """火柴人，总高约 76 px，返回连线的出口点。"""
        self.body.append(f'<circle cx="{cx}" cy="{cy-30}" r="9" fill="none" stroke="{INK}" stroke-width="1.4"/>')
        self.path([(cx, cy - 21), (cx, cy + 4)], stroke=INK, sw=1.4, head=False)
        self.path([(cx - 15, cy - 12), (cx + 15, cy - 12)], stroke=INK, sw=1.4, head=False)
        self.path([(cx, cy + 4), (cx - 13, cy + 24)], stroke=INK, sw=1.4, head=False)
        self.path([(cx, cy + 4), (cx + 13, cy + 24)], stroke=INK, sw=1.4, head=False)
        self.text(cx, cy + 44, "用户", size=12.5, weight="700")

    def save(self, name):
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
                f'viewBox="0 0 {self.w} {self.h}">\n'
                f'<rect width="{self.w}" height="{self.h}" fill="{BG}"/>\n')
        open(os.path.join(OUT, name), "w", encoding="utf-8").write(head + "\n".join(self.body) + "\n</svg>\n")


def build(name, boundary_title, items, links):
    """items: [(id, 用例名)]，按列自上而下；links: [(from, to, kind)]，kind 为 include/extend。"""
    W = 566
    top, row_h = 66, 70
    n = len(items)
    H = top + n * row_h + 34

    s = Svg(W, H)
    # 系统边界
    s.rect(134, 18, W - 134 - 18, H - 36, fill=SOFT, stroke=CHIP_B, sw=1.2, rx=8)
    s.text(134 + (W - 152) / 2, 40, boundary_title, size=12, fill=MUTED)

    cx, rx, ry = 352, 156, 24
    cy = {}
    for i, (uid, label) in enumerate(items):
        cy[uid] = top + i * row_h + 16
        s.ellipse(cx, cy[uid], rx, ry, fill="#FFFFFF", stroke=ACCENT, sw=1.2)
        s.text(cx, cy[uid] + 4.5, label, size=12)

    # 参与者与关联线（扇入到各用例左端）
    ax, ay = 62, H / 2 - 6
    s.actor(ax, ay)
    for uid, _ in items:
        s.path([(ax + 22, ay - 4), (cx - rx + 4, cy[uid])], stroke=CHIP_B, sw=1.0, head=False)

    # include / extend：相邻行走左侧短跳，跨行走右侧走廊并分配不同走廊列
    corridors = [514, 528]
    used = 0
    for f, t, kind in links:
        y1, y2 = cy[f], cy[t]
        if abs(y1 - y2) <= row_h + 1:                    # 相邻行：左侧直连
            x = cx - rx - 30
            s.path([(cx - rx, y1), (x, y1), (x, y2), (cx - rx, y2)],
                   stroke=MUTED, sw=1.0, dash="5,4")
            s.text(x - 13, (y1 + y2) / 2 + 3.5, f"«{kind}»", size=9.5, fill=MUTED, rot=True)
        else:                                            # 跨行：右侧走廊
            x = corridors[used % len(corridors)]
            used += 1
            s.path([(cx + rx, y1), (x, y1), (x, y2), (cx + rx, y2)],
                   stroke=MUTED, sw=1.0, dash="5,4")
            s.text(x + 13, (y1 + y2) / 2, f"«{kind}»", size=9.5, fill=MUTED, rot=True)

    s.save(name)
    return W, H


FIG1 = [
    ("UC01", "进入首页仪表盘"),
    ("UC02", "管理自定义慢性病"),
    ("UC16", "归档慢病条目"),
    ("UC03", "新增症状日志"),
    ("UC04", "编辑删除症状日志"),
    ("UC05", "新增饮食记录"),
    ("UC06", "编辑删除饮食记录"),
    ("UC09", "新增睡眠记录"),
    ("UC10", "编辑删除睡眠记录"),
]

FIG2 = [
    ("UC17", "归档药品条目"),
    ("UC07", "维护药品台账"),
    ("UC08", "每日服药打卡"),
    ("UC19", "搜索药品库添加药品"),
    ("UC13", "查看今日健康指数"),
    ("UC12", "查看趋势图表"),
    ("UC11", "按日期区间查询历史"),
    ("UC14", "修改主题与目标睡眠"),
    ("UC18", "浇灌养成植物"),
    ("UC15", "查看关于与免责"),
]

if __name__ == "__main__":
    print("fig-10-1", build(
        "fig-10-1-records.svg", "个人慢性病综合健康日志管理系统 · 记录与台账",
        FIG1,
        [("UC02", "UC16", "include")]))
    print("fig-10-2", build(
        "fig-10-2-review.svg", "个人慢性病综合健康日志管理系统 · 打卡、回顾与设置",
        FIG2,
        [("UC07", "UC17", "include"), ("UC19", "UC07", "extend"),
         ("UC08", "UC07", "include"), ("UC13", "UC08", "include"),
         ("UC13", "UC12", "include")]))
