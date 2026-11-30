#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
按坐标生成 docs/report 的两张报告图（SVG），并光栅化为 PNG。

  图 R-3  开发过程：16 轮迭代与门禁   —— 四个阶段 × 每轮一格
  图 R-4  缺陷收敛：四轮测试与修复     —— 四条来源的横向条形 + 修法

版式与配色沿用 docs/design 的图 2-1 ~ 5-1：浅蓝底 #F0F9FF、青灰描边、
主色 #0EA5E9、琥珀注记 #F59E0B、微软雅黑。数据全部写在脚本里，改数即重出图。

只用 Python 标准库；PNG 由本机 Edge 无头模式以 2 倍像素密度输出。
用法：python docs/report/build_report_svg.py
"""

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
GREEN = "#15803D"
GREEN_S = "#ECFDF5"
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

    def add(self, s):
        self.p.append(s)

    def text(self, x, y, s, size=11.5, anchor="start", fill=INK, weight="normal", ls=0):
        s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        extra = f' letter-spacing="{ls}"' if ls else ""
        self.add(f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" '
                 f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{extra}>{s}</text>')

    def rect(self, x, y, w, h, fill=CHIP, stroke=CHIP_B, rx=0, sw=1, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
                 f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def path(self, pts, stroke=LINE, sw=1.1, dash=None, m_end=None, fill="none"):
        d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        da = f' stroke-dasharray="{dash}"' if dash else ""
        me = f' marker-end="url(#{m_end})"' if m_end else ""
        self.add(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
                 f'stroke-linejoin="round" stroke-linecap="round"{da}{me}/>')

    def circle(self, cx, cy, r, fill=ACCENT, stroke="none", sw=0):
        self.add(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{fill}" '
                 f'stroke="{stroke}" stroke-width="{sw}"/>')

    def save(self, name):
        defs = (
            '<defs>'
            '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
            f'orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="{ACCENT}"/></marker>'
            '</defs>'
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
                    "--user-data-dir=" + str(TMP / "edgeprof-report"),
                    "--force-device-scale-factor=2",
                    f"--screenshot={shot}", f"--window-size={int(w)},{int(h)}",
                    "file:///" + wrap.as_posix().replace("\\", "/")],
                   capture_output=True)
    if shot.exists():
        shutil.copyfile(shot, HERE / f"{name}.png")
    return (HERE / f"{name}.png").exists()


# ----------------------------------------------------------------------------
# 图 R-3  开发过程：16 轮迭代，四个阶段
# ----------------------------------------------------------------------------
STAGES = [
    (0, "阶段一  需求与分析", "6 轮 · 10-18 ~ 10-29", 6, [
        ("0", "需求规格 · 17 条 FR、30 条 AC"),
        ("1", "模块与对象 · 16 模块、49 对象"),
        ("2", "职责与关系 · 66 条关系"),
        ("3", "类图 · 单图 3703 px 过宽"),
        ("4", "时序图 · 三张撤为一张"),
        ("5", "状态机 · 动作与判定顺序"),
    ], "4 轮一次通过，2 轮返工（图幅与呈现）", "warn"),
    (1, "阶段二  系统设计", "4 轮 · 10-30 ~ 10-31", 4, [
        ("6", "系统设计 · 十二章 + 四张图"),
        ("7", "设计修订 · 14 条问题逐条改"),
        ("8", "复查 · 11 项，P0 三项最致命"),
        ("9", "整改 · 拆图、补日志、修 7 条"),
    ], "2 轮返工，整改后全部关闭", "warn"),
    (2, "阶段三  前端实现", "3 轮 · 10-31 ~ 11-01", 3, [
        ("10", "视觉层 · 令牌/玻璃/外壳/组件"),
        ("11", "视图迁移 · 六页真实视图"),
        ("12", "花园与聚合 · M14 + B02"),
    ], "69 项 + 81 项断言，全部 FAIL 0", "ok"),
    (3, "阶段四  终检收尾", "3 轮 · 11-01", 3, [
        ("13", "类图重排 · 6 → 11 张，8.0–9.8 pt"),
        ("14", "NFR · 首屏 158–245 ms"),
        ("15", "全矩阵 · 108 组合 67 → 0"),
    ], "D‑06 闭环，全矩阵无问题", "ok"),
]


def fig_process():
    W, H = 960, 372
    s = Svg(W, H, "图 R-3  开发过程：16 轮迭代与 16 次门禁")

    BX, BW = 28, 904
    CW = (BW - 20) / 2
    CH = 132

    for idx, (no, name, when, _cnt, rounds, gate, state) in enumerate(STAGES):
        col, row = idx % 2, idx // 2
        x = BX + col * (CW + 20)
        y = 52 + row * (CH + 18)
        ok = state == "ok"

        s.rect(x, y, CW, CH, fill=WHITE, stroke=BAND_B, rx=8)
        # 顶条
        s.rect(x, y, CW, 34, fill=BAND, stroke="none", rx=8)
        s.rect(x, y + 22, CW, 12, fill=BAND, stroke="none")
        s.add(f'<line x1="{x:.1f}" y1="{y+34:.1f}" x2="{x+CW:.1f}" y2="{y+34:.1f}" '
              f'stroke="{BAND_B}" stroke-width="1"/>')
        s.circle(x + 21, y + 17, 10, fill=ACCENT)
        s.text(x + 21, y + 21, str(idx + 1), size=11, anchor="middle", fill=WHITE, weight="700")
        s.text(x + 37, y + 22, name, size=13, weight="700")
        s.text(x + CW - 14, y + 21, when, size=11, anchor="end", fill=MUTED)

        # 要点两列
        per = (len(rounds) + 1) // 2
        for i, (num, text) in enumerate(rounds):
            cx = x + 16 + (i // per) * 212
            cy = y + 54 + (i % per) * 21
            s.text(cx, cy, num, size=11.5, fill=ACCENT, weight="700")
            s.text(cx + 17, cy, text, size=11.5, fill=INK)

        # 门禁
        gy = y + CH - 12
        s.add(f'<line x1="{x+16:.1f}" y1="{gy-14:.1f}" x2="{x+CW-16:.1f}" y2="{gy-14:.1f}" '
              f'stroke="{BAND_B}" stroke-width="1" stroke-dasharray="3 3"/>')
        s.circle(x + 20, gy - 4, 3.2, fill=GREEN if ok else AMBER)
        s.text(x + 29, gy, gate, size=11, fill=GREEN if ok else "#B45309")

    s.text(BX, H - 14,
           "橙点＝当轮验收不通过、当轮返工；绿点＝一次通过。返工几乎都落在「图幅」与「文档一致性」上——"
           "先出图再目检，比先自查再出图更容易发现问题。",
           size=11.5, fill=FAINT)
    return s, W, H


# ----------------------------------------------------------------------------
# 图 R-4  缺陷收敛：四轮测试共 95 处
# ----------------------------------------------------------------------------
SOURCES = [
    ("迭代 7  设计评审", [("doc", 14)], "阈值、签名、路由不同源"),
    ("迭代 8  全项目复查", [("doc", 11)], "P0：单图 1.6 pt、日志缺失"),
    ("迭代 14  实现自检", [("impl", 3)], "软上限不拦截、失败无提示"),
    ("迭代 15  全矩阵", [("clip", 2), ("touch", 36), ("contrast", 29)], "分三类，见图例"),
]

COLORS = {"clip": "#94A3B8", "touch": AMBER, "contrast": ACCENT,
          "doc": "#CBD5E1", "impl": "#CBD5E1"}

LEGEND = [
    ("clip", "文字截断 2"),
    ("touch", "触控 < 44 px 36"),
    ("contrast", "对比度 < 4.5:1 29"),
    ("doc", "文档与规格 25"),
    ("impl", "实现缺口 3"),
]


def fig_defects():
    W, H = 760, 418
    s = Svg(W, H, "图 R-4  缺陷收敛：四轮测试 95 处，全部当轮清零")

    X0, MAXW, TOTAL = 126, 356, 67
    ROW_Y, ROW_H = 44, 52

    for tick in (0, 20, 40, 60):
        x = X0 + MAXW * tick / TOTAL
        s.add(f'<line x1="{x:.1f}" y1="{ROW_Y-8:.1f}" x2="{x:.1f}" y2="{ROW_Y+ROW_H*4-28:.1f}" '
              f'stroke="#EEF2F6" stroke-width="1"/>')
        s.text(x, ROW_Y - 14, str(tick), size=9.5, anchor="middle", fill=FAINT)

    for i, (label, parts, note) in enumerate(SOURCES):
        y = ROW_Y + i * ROW_H
        last = i == 3
        s.text(X0 - 12, y + 16, label, size=11, anchor="end",
               fill=INK if last else MUTED, weight="600" if last else "normal")
        cx = X0
        total = sum(n for _, n in parts)
        for key, n in parts:
            w = max(7.0, MAXW * n / TOTAL)
            s.rect(cx, y, w, 24, fill=COLORS[key], stroke="none", rx=3)
            if w >= 20:
                s.text(cx + w / 2, y + 16, str(n), size=10.5, anchor="middle",
                       fill=WHITE if key != "doc" and key != "impl" else "#475569", weight="600")
            cx += w + 1.5
        if total < 20:
            s.text(cx + 7, y + 16, str(total), size=10.5, fill=MUTED, weight="600")
        s.text(X0 + MAXW + 16, y + 16, "→ 0", size=12, weight="700", fill=GREEN)
        s.text(X0 + MAXW + 58, y + 16, note, size=10.5, fill=MUTED)

    # 图例
    ly = ROW_Y + ROW_H * 4 + 4
    lx = X0
    for key, name in LEGEND:
        s.rect(lx, ly - 9, 11, 11, fill=COLORS[key], stroke="none", rx=2)
        s.text(lx + 16, ly, name, size=10.5, fill=MUTED)
        lx += 26 + tw(name, 10.5)

    # 结论
    cy = 286
    s.rect(28, cy, W - 56, 112, fill=BAND, stroke=BAND_B, rx=8)
    s.text(44, cy + 24, "三类修法的落点", size=12, weight="700", fill="#475569")
    lines = [
        "截断：存储键名不再用省略号，改 overflow-wrap: anywhere 折行。",
        "触控：12 类控件统一读 --touch-target；图标按钮保持 32 px 视觉，用 ::after 把热区补到 44。",
        "对比度：令牌按最差背景反推；品牌色拆「纯色版（图形）+ -ink（小字）」两支。",
        "复跑 test-matrix.mjs 跑满 108 组合，末行 PASS 全矩阵无问题。",
    ]
    for i, line in enumerate(lines):
        s.text(44, cy + 46 + i * 18, line, size=10.5, fill=MUTED)
    return s, W, H


def main():
    for builder, name in ((fig_process, "fig-r-3-process"),
                          (fig_defects, "fig-r-4-defects")):
        s, w, h = builder()
        svg = s.save(name)
        ok = rasterize(svg, w, h, name)
        # 24 cm 整页版心宽 680 pt：图上最小的正文是 11.5 px / 10.5 px
        min_px = 11.5 if builder is fig_process else 10.5
        print(f"{name:20s} {int(w):4d} × {int(h):<4d} "
              f"最小字号 {min_px * 680 / w:4.1f} pt @ 24cm（图高 {h * 680 / w / 28.35:4.1f} cm）"
              f"  PNG={'OK' if ok else 'FAIL'}")


if __name__ == "__main__":
    main()
