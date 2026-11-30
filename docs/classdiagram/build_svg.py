# -*- coding: utf-8 -*-
"""按参考图风格生成 6 张分域类图（SVG）。

风格约定（对齐参考图）：
- 浅青底 #E4F3F6、青灰描边 #2E7B8E、直角、无阴影；
- 标题两行：中文类名（加粗居中）+ 「编号  英文类名」（小号）；
- 属性写作「类型 名称」，方法写作「返回类型 名称()」，不标可见性符号；
- 连线细线 + 开放箭头，关联/聚合/组合/依赖分别用实线、空心菱形、实心菱形、虚线；
- 线上标「编号 + 中文语义」，两端标多重性。
"""
import os
import re
import math

OUT = os.path.dirname(os.path.abspath(__file__))

FILL, STUB_FILL, STROKE = "#E4F3F6", "#F2F8F9", "#2E7B8E"
TITLE_C, SUB_C, TXT_C = "#16323B", "#4A7A88", "#1F3B45"
EDGE_C, LBL_C = "#8B8179", "#6B5F55"

FONT = "Microsoft YaHei, Segoe UI, sans-serif"


def tw(s, size):
    return sum(size * 1.0 if ord(c) > 127 else size * 0.56 for c in s)


# 成员文字折行宽度（px）。这个值决定了类框的最小宽度，而类框宽度之和又决定图幅宽，
# 图幅宽与打印宽度的比值最终决定字号——所以要抬字号，只能压这里，不能放大 font-size。
WRAP = 172


def _tokens(s):
    """切成可断行的最小片段：CJK 逐字可断，ASCII 按空格断，长单词整体保留。"""
    out, buf = [], ""
    for ch in s:
        if ord(ch) > 127:
            if buf:
                out.append(buf)
                buf = ""
            out.append(ch)
        elif ch == " ":
            buf += " "
            if buf.strip():
                out.append(buf)
            buf = ""
        else:
            buf += ch
    if buf:
        out.append(buf)
    return out


def wrap_lines(s, size, limit=None):
    """按宽度贪心折行；续行由调用方缩进，读者能看出是同一条成员。

    两个细节决定成品好不好看：
    1. 判宽用 rstrip 后的串，否则行尾空格会把本来放得下的词挤到下一行；
    2. 放不下时优先断在标点后，退而求其次才逐字断——不这么处理会出现
       「validateRange(start」/「,」/「end)」这种孤零零一个逗号的行。
    """
    limit = limit or WRAP
    if tw(s, size) <= limit:
        return [s]
    lines, cur = [], ""
    for tok in _tokens(s):
        cand = cur + tok
        if cur and tw(cand.rstrip(), size) > limit:
            lines.append(cur.rstrip())
            cur = tok.lstrip()
        else:
            cur = cand
    if cur.strip():
        lines.append(cur.rstrip())

    out = []
    for line in lines:
        while tw(line, size) > limit and len(line) > 1:
            cut = 0
            for i in range(1, len(line)):
                if tw(line[:i], size) > limit:
                    break
                if line[i - 1] in ",;:，。；：、）)":
                    cut = i
                elif line[i] == "(":
                    cut = i + 1        # 断在左括号后：estimateBytes( / base64)
            if not cut:
                cut = len(line) - 1
                while cut > 1 and tw(line[:cut], size) > limit:
                    cut -= 1
            out.append(line[:cut].rstrip())
            line = line[cut:].lstrip()
        out.append(line)
    return out


def use_wrap(px):
    """每张图按自己的列数设置折行宽度：列数少可以放宽，列数多要收紧。"""
    global WRAP
    WRAP = px


# 1pt = 0.352778mm；打印宽度 cm → 某字号实际 pt
def pt_at(font_px, target_cm, w_px):
    return font_px * target_cm * 10.0 / w_px / 0.352778


def _collapse_params(s):
    """把多参签名收敛成「(...)」。

    README 第 2 条本来就约定「参数类型在多参数方法中省略为 (...)」，
    这里让脚本在**放不下一行时**自动执行这条约定：能用一行说清就保留参数，
    说不清就把参数收成省略号，而不是折成「groupByDate(records / , / key)」这种断法。
    """
    m = re.search(r"\(([^()]*)\)\s*$", s)
    if not m or "," not in m.group(1):
        return None
    return s[: m.start()] + "(...)"


class Box:
    LINE = 16.0          # 成员行高
    MEMBER_GAP = 3.0     # 相邻成员之间留一点缝，续行靠缩进区分

    def __init__(self, nid, title, sub, attrs=None, meths=None, stub=False):
        self.id, self.title, self.sub = nid, title, sub
        self.attrs, self.meths, self.stub = attrs or [], meths or [], stub
        # 副标题也要折行：像「B02–B07、B09–B11 共 9 个」这种折叠说明单行就能把类框撑宽 60px，
        # 而类框宽度直接线性抬高图幅宽、压低头字。
        self.sub_lines = wrap_lines(sub, 10, WRAP * 1.02)
        self.attr_lines = [self._fit(a) for a in self.attrs]
        self.meth_lines = [self._fit(m) for m in self.meths]
        flat = [ln for group in self.attr_lines + self.meth_lines for ln in group]
        ws = [tw(title, 13.5)] + [tw(ln, 10) for ln in self.sub_lines] + [tw(ln, 12) for ln in flat]
        self.w = max(126.0, max(ws) + 24)
        self.h_t = 38.0 + 13.0 * len(self.sub_lines)
        self.h_a = (6 + sum(self.LINE * len(g) + self.MEMBER_GAP for g in self.attr_lines) + 4) if self.attr_lines else 0.0
        self.h_m = (6 + sum(self.LINE * len(g) + self.MEMBER_GAP for g in self.meth_lines) + 4) if self.meth_lines else 0.0
        self.h = self.h_t + self.h_a + self.h_m
        self.x = self.y = 0.0

    @staticmethod
    def _fit(text):
        lines = wrap_lines(text, 12)
        if len(lines) > 1:
            short = _collapse_params(text)
            if short and tw(short, 12) <= WRAP:
                return [short]
        return lines

    cx = property(lambda s: s.x + s.w / 2)
    cy = property(lambda s: s.y + s.h / 2)
    r = property(lambda s: s.x + s.w)
    b = property(lambda s: s.y + s.h)


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def clip(box, px, py):
    cx, cy = box.cx, box.cy
    dx, dy = px - cx, py - cy
    if abs(dx) < 1e-6 and abs(dy) < 1e-6:
        return cx, cy
    hw, hh = box.w / 2, box.h / 2
    s = min(hw / abs(dx) if dx else 1e9, hh / abs(dy) if dy else 1e9)
    return cx + dx * s, cy + dy * s


def arrow_head(x, y, ang, size=8.0):
    a1, a2 = ang + math.radians(152), ang - math.radians(152)
    p1 = (x + size * math.cos(a1), y + size * math.sin(a1))
    p2 = (x + size * math.cos(a2), y + size * math.sin(a2))
    return (f'<path d="M{p1[0]:.1f},{p1[1]:.1f} L{x:.1f},{y:.1f} L{p2[0]:.1f},{p2[1]:.1f}" '
            f'fill="none" stroke="{EDGE_C}" stroke-width="1.1"/>')


def diamond(x, y, ang, hollow=True, size=8.0):
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    a = (x + dx * size * 1.15, y + dy * size * 1.15)
    b = (x + dx * size * 0.55 + nx * size * 0.62, y + dy * size * 0.55 + ny * size * 0.62)
    c = (x, y)
    d = (x + dx * size * 0.55 - nx * size * 0.62, y + dy * size * 0.55 - ny * size * 0.62)
    pts = " ".join(f"{p[0]:.1f},{p[1]:.1f}" for p in (a, b, c, d))
    return (f'<polygon points="{pts}" fill="{"#FFFFFF" if hollow else STROKE}" '
            f'stroke="{STROKE}" stroke-width="1.1"/>')


def label(text, x, y, anchor="middle"):
    w = tw(text, 11) + 9
    bx = x - w / 2 if anchor == "middle" else (x if anchor == "start" else x - w)
    return (f'<rect x="{bx:.1f}" y="{y-9:.1f}" width="{w:.1f}" height="17.5" fill="#FFFFFF" opacity="0.9"/>'
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="11" fill="{LBL_C}" '
            f'text-anchor="{anchor}" dominant-baseline="central">{esc(text)}</text>')


def multi(text, x, y, anchor="middle"):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="10.5" fill="{LBL_C}" '
            f'text-anchor="{anchor}" dominant-baseline="central">{esc(text)}</text>')


def render(boxes, ranks, edges, fname, mode="grid", gap_x=64, gap_y=88, margin=46, target_cm=16.0):
    nslot = max(len(r) for r in ranks)

    if mode == "grid":
        slot_w = max(b.w for b in boxes.values()) + gap_x
        W = margin * 2 + slot_w * nslot
        col_cx = [margin + slot_w * (i + 0.5) for i in range(nslot)]
    else:
        widest = 0
        for r in ranks:
            ids = [b for b in r if b]
            widest = max(widest, sum(boxes[i].w for i in ids) + gap_x * (len(ids) - 1))
        W = widest + margin * 2

    y = margin
    for rank in ranks:
        ids = [b for b in rank if b]
        hmax = max(boxes[i].h for i in ids)
        if mode == "grid":
            for i, bid in enumerate(rank):
                if bid:
                    boxes[bid].x = col_cx[i] - boxes[bid].w / 2
        else:
            total = sum(boxes[i].w for i in ids) + gap_x * (len(ids) - 1)
            xx = (W - total) / 2
            for i in ids:
                boxes[i].x = xx
                xx += boxes[i].w + gap_x
        for i in ids:
            boxes[i].y = y + (hmax - boxes[i].h) / 2
        y += hmax + gap_y
    H = y - gap_y + margin

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" '
           f'viewBox="0 0 {W:.0f} {H:.0f}">',
           f'<rect width="{W:.0f}" height="{H:.0f}" fill="#FFFFFF"/>']

    edges_svg, labels_svg = [], []
    for e in edges:
        s, d = boxes[e["s"]], boxes[e["d"]]
        kind = e.get("kind", "assoc")
        dash = ' stroke-dasharray="5,4"' if kind == "dep" else ""

        if e.get("corr"):
            side, off = e["corr"]
            if side == "B":                      # 行间走廊：上→下→横→上
                cy_ = max(s.b, d.b) + off
                pts = [clip(s, s.cx, cy_), (s.cx, cy_), (d.cx, cy_), clip(d, d.cx, cy_)]
            else:                                # 图幅左右走廊，从目标上方进入，避免穿越同排类框
                cx_ = off if side == "L" else W - off
                pts = [clip(s, cx_, s.cy), (cx_, s.cy), (cx_, d.y - 20),
                       (d.cx, d.y - 20), (d.cx, d.y)]
        elif e.get("via"):
            pts = [clip(s, *e["via"][0])] + list(e["via"]) + [clip(d, *e["via"][-1])]
        elif abs(s.cy - d.cy) < 8 and abs(s.cx - d.cx) > 1:
            pts = [(s.r, s.cy), (d.x, d.cy)] if d.cx > s.cx else [(s.x, s.cy), (d.r, d.cy)]
        else:
            pts = [clip(s, d.cx, d.cy), clip(d, s.cx, s.cy)]

        poly = " ".join(f"{p[0]:.1f},{p[1]:.1f}" for p in pts)
        edges_svg.append(f'<polyline points="{poly}" fill="none" stroke="{EDGE_C}" stroke-width="1.1"'
                         f'{dash} stroke-linejoin="round"/>')

        ex, ey = pts[-1]
        ang = math.atan2(ey - pts[-2][1], ex - pts[-2][0])
        if e.get("both"):
            sx, sy = pts[0]
            edges_svg.append(arrow_head(sx, sy, math.atan2(sy - pts[1][1], sx - pts[1][0])))
        if kind in ("agg", "comp"):
            sx, sy = pts[0]
            edges_svg.append(diamond(sx, sy, math.atan2(pts[1][1] - sy, pts[1][0] - sx),
                                     hollow=(kind == "agg")))
        else:
            edges_svg.append(arrow_head(ex, ey, ang))

        # ---- 关系标签 ----
        segs = list(zip(pts, pts[1:]))
        seg = max(segs, key=lambda t: math.dist(*t))
        mx, my = (seg[0][0] + seg[1][0]) / 2, (seg[0][1] + seg[1][1]) / 2
        lx, ly, anch = mx, my, "middle"
        if abs(seg[0][0] - seg[1][0]) < 4:          # 竖直段：标签放线右侧
            lx, anch = mx + 10, "start"
            if lx + tw(e.get("label", ""), 11) > W - 6:
                lx, anch = mx - 10, "end"
        elif abs(seg[0][1] - seg[1][1]) < 4:        # 水平段：标签放线上方
            ly = my - 15
        if e.get("lp"):
            lx, ly = e["lp"]
            anch = e.get("la", "middle")
        if e.get("label"):
            labels_svg.append(label(e["label"], lx, ly, anch))

        # ---- 多重性 ----
        for key, idx, other in (("m1", 0, 1), ("m2", -1, -2)):
            if not e.get(key):
                continue
            p = pts[idx]
            q = pts[other]
            L = math.dist(p, q) or 1
            ux, uy = (q[0] - p[0]) / L, (q[1] - p[1]) / L
            k = min(24, L * 0.42)
            tx, ty = p[0] + ux * k, p[1] + uy * k
            if abs(ux) > abs(uy):      # 水平线：多重性写在线下方
                tx, ty = tx, ty + 12
            else:                       # 竖直线：写在左侧
                tx, ty = tx - 12, ty
            labels_svg.append(multi(e[key], tx, ty))

    placed = {i for r in ranks for i in r if i}
    assert placed == set(boxes), "未参与布局的类框：" + str(set(boxes) - placed)

    body = []
    for b in boxes.values():
        body.append(f'<rect x="{b.x:.1f}" y="{b.y:.1f}" width="{b.w:.1f}" height="{b.h:.1f}" '
                    f'fill="{STUB_FILL if b.stub else FILL}" stroke="{STROKE}" stroke-width="1.1"/>')
        body.append(f'<text x="{b.cx:.1f}" y="{b.y+22:.1f}" text-anchor="middle" font-family="{FONT}" '
                    f'font-size="13.5" font-weight="600" fill="{TITLE_C}">{esc(b.title)}</text>')
        sy = b.y + 39
        for ln in b.sub_lines:
            body.append(f'<text x="{b.cx:.1f}" y="{sy:.1f}" text-anchor="middle" font-family="{FONT}" '
                        f'font-size="10" fill="{SUB_C}">{esc(ln)}</text>')
            sy += 13
        yy = b.y + b.h_t
        body.append(f'<line x1="{b.x:.1f}" y1="{yy:.1f}" x2="{b.r:.1f}" y2="{yy:.1f}" '
                    f'stroke="{STROKE}" stroke-width="1.1"/>')
        if b.attr_lines:
            ty = yy + 18
            for group in b.attr_lines:
                for i, ln in enumerate(group):
                    tx = b.x + 11 + (12 if i else 0)
                    body.append(f'<text x="{tx:.1f}" y="{ty:.1f}" font-family="{FONT}" font-size="12" '
                                f'fill="{TXT_C}">{esc(ln)}</text>')
                    ty += Box.LINE
                ty += Box.MEMBER_GAP
            yy += b.h_a
            if b.h_m:
                body.append(f'<line x1="{b.x:.1f}" y1="{yy:.1f}" x2="{b.r:.1f}" y2="{yy:.1f}" '
                            f'stroke="{STROKE}" stroke-width="1.1"/>')
        if b.meth_lines:
            ty = yy + 19
            for group in b.meth_lines:
                for i, ln in enumerate(group):
                    tx = b.x + 11 + (12 if i else 0)
                    body.append(f'<text x="{tx:.1f}" y="{ty:.1f}" font-family="{FONT}" font-size="12" '
                                f'fill="{TXT_C}">{esc(ln)}</text>')
                    ty += Box.LINE
                ty += Box.MEMBER_GAP

    out += edges_svg + body + labels_svg
    out.append("</svg>")
    with open(os.path.join(OUT, fname), "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    print(f"{fname}  {W:.0f}x{H:.0f}  成员 {pt_at(12, target_cm, W):.1f}pt @ {target_cm}cm"
          f"  标签 {pt_at(11, target_cm, W):.1f}pt")
    return W, H


# ============================ 图 5-1 类簇总览 ============================
def fig51():
    # 总览只是索引图：每簇四行说清「有哪些类」，方法一列给代表性接口，
    # 明细交给 5-2A…5-6B。折行放宽到 150，类框变矮，三行布局才装得下一页。
    use_wrap(150)
    B = {b.id: b for b in [
        Box("REV", "回顾与分析簇", "图 5-5A / 5-5B · 9 类", [
            "B02 首页视图、B09 历史视图",
            "C10 历史、C11 指数、C12 图表",
            "V01 指数、V02 指标、V03 数据集、V04 分组",
            "特征：唯一零写操作簇"], [
            "calcDaily(date)  buildDataset(days)"]),
        Box("REC", "健康记录簇", "图 5-3A / 5-3B · 12 类", [
            "B03–B06 四个记录视图",
            "C03–C06 四个记录控制器",
            "E01 慢病、E02–E04 三类日志",
            "特征：慢病是症状的父实体"], [
            "create / update / remove  tabooUnion()"]),
        Box("MED", "药品与打卡簇", "图 5-4A / 5-4B · 10 类", [
            "B07 药品视图、B08 打卡面板",
            "C07 药品、C08 检索、C09 打卡",
            "E05 药品、E06 记录、E07 打卡项、E11 库条目",
            "V05 打卡摘要"], [
            "generateItems()  toggle(id, taken)  save()"]),
        Box("GRD", "花园与配置簇", "图 5-6A / 5-6B · 8 类", [
            "B10 设置视图、B11 关于视图",
            "C13 花园控制器、C14 设置控制器",
            "E08 花园、E09 水滴、E10 设置",
            "特征：三个 1:1 单例状态"], [
            "water()  settle()  getView()"]),
        Box("FND", "基础支撑簇", "图 5-2A / 5-2B · 10 类", [
            "B01 应用外壳、B12 通用表单弹窗",
            "C01 路由控制器、C02 存储控制器",
            "U01–U06 校验 / 日期 / 聚合 / 图片 / 通知 / 标识",
            "特征：C02 是唯一存储入口"], [
            "read(key)  write(key, value)"]),
    ]}
    ranks = [["REV"], ["REC", "MED", "GRD"], ["FND"]]
    E = [
        dict(s="REC", d="REV", kind="dep", label="R35 记录查询"),
        dict(s="MED", d="REV", kind="dep", label="R27 摘要"),
        dict(s="GRD", d="REV", kind="dep", label="R38 判定"),
        dict(s="FND", d="MED", kind="dep", label="R32 / R61–R66"),
    ]
    render(B, ranks, E, "fig-5-1-clusters.svg", mode="flow",
           gap_x=26, gap_y=52, margin=24, target_cm=16.0)


# ============================ 图 5-2A 外壳与路由 ============================
# 拆分依据：5-2 原本 12 个类框挤在 1590px 宽里，打印只有 3.4pt。按「界面骨架」与
# 「存储与工具」竖切后，每图 5–7 框、3 列布局，16cm 单栏下单字回到 9pt 以上。
def fig52a():
    use_wrap(132)
    B = {b.id: b for b in [
        Box("B01", "应用外壳", "B01  AppShell", [
            "String currentRoute", "String theme（R02 由 C14 写入）"], [
            "init()", "mount(route)", "renderNav(route)",
            "applyTheme(theme)", "onDayRollover()"]),
        Box("C01", "路由控制器", "C01  RouterController", [], [
            "init()", "register(route, view)", "navigate(route)",
            "resolve(hash)", "current()"]),
        Box("SV", "路由视图（折叠）", "B02–B07、B09–B11 共 9 个", [
            "只做渲染与事件转发",
            "B08 内嵌面板不占路由"], [], stub=True),
        Box("B12", "通用表单弹窗", "B12  FormDialog", [
            "R20 被 B03–B07 复用"], [
            "open(title, fields)", "close()", "showError(field, msg)",
            "readValues()", "bindSubmit(handler)"]),
        Box("U05", "通知器", "U05  Notifier", [], [
            "toast(message, type)", "confirm(message)", "error(message)"]),
    ]}
    ranks = [["B01"], ["C01", "SV", "B12"], [None, "U05", None]]
    E = [
        dict(s="B01", d="C01", label="R01 双向", m1="1", m2="1", both=True),
        dict(s="B01", d="SV", kind="agg", label="R03 聚合", m1="1", m2="1..*"),
        dict(s="B01", d="B12", kind="agg", label="R04 聚合", m1="1", m2="0..1"),
        dict(s="C01", d="SV", kind="dep", label="R21 挂载"),
        dict(s="SV", d="U05", kind="dep", label="R65 提示"),
    ]
    render(B, ranks, E, "fig-5-2a-shell.svg", gap_x=48, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-2B 存储与工具 ============================
def fig52b():
    use_wrap(132)
    B = {b.id: b for b in [
        Box("SC", "业务控制器（折叠）", "C03–C14 共 12 个", [
            "8 个写入类经 C02 读写",
            "C10/C11/C12 只读"], [], stub=True),
        Box("C02", "存储控制器", "C02  StorageController", [], [
            "read(key, fallback)", "write(key, value)", "ensureDefaults()",
            "estimateUsage()", "snapshot(key)", "restore(key, data)"]),
        Box("U01", "校验器", "U01  Validator", [], [
            "required(value)", "lengthBetween(v, min, max)",
            "notFuture(dateTime)", "validate(formType, values)"]),
        Box("U02", "日期工具", "U02  DateUtils", [], [
            "todayKey()", "weekRange(date)", "enumerateDays(start, end)",
            "isCrossDay(bed, wake)", "minutesBetween(bed, wake)"]),
        Box("U03", "聚合工具", "U03  Aggregator", [], [
            "groupByDate(records, key)", "dailyAverage(records, key)",
            "average(values)", "sortByTimeDesc(records, key)"]),
        Box("U04", "图片处理器", "U04  ImageProcessor", [], [
            "validate(file)", "compress(file, edge, quality)",
            "estimateBytes(base64)"]),
        Box("U06", "标识生成器", "U06  IdGenerator", [], ["next(prefix)"]),
    ]}
    ranks = [["U01", "U02", "U03"], ["U04", "SC", "U06"], [None, "C02", None]]
    E = [
        dict(s="SC", d="C02", kind="dep", label="R32 写入口"),
        dict(s="SC", d="U01", kind="dep", label="R61 校验"),
        dict(s="SC", d="U02", kind="dep", label="R62 日期"),
        dict(s="SC", d="U03", kind="dep", label="R63 聚合"),
        dict(s="SC", d="U04", kind="dep", label="R64 图片"),
        dict(s="SC", d="U06", kind="dep", label="R66 标识"),
    ]
    render(B, ranks, E, "fig-5-2b-services.svg", gap_x=48, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-3A 慢病与症状 ============================
def fig53a():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("B03", "慢病视图", "B03  DiseaseView", [], [
            "render()", "openCreate()", "openEdit(id)", "archive(id)"]),
        Box("B04", "症状视图", "B04  SymptomView", [], [
            "render()", "openForm(logId)", "remove(id)", "renderDiseaseOptions()"]),
        Box("C03", "慢病控制器", "C03  DiseaseController", [], [
            "Disease[] listActive()", "Disease[] listAll()", "Disease create(...)",
            "Disease update(...)", "Boolean archive(id)", "String[] tabooUnion()",
            "Boolean existsName(name)"]),
        Box("C04", "症状控制器", "C04  SymptomController", [], [
            "SymptomLog[] listByDate(date)", "SymptomLog create(...)",
            "SymptomLog update(...)", "Boolean remove(id)",
            "Boolean hasRecordOn(date)"]),
        Box("E01", "慢性病", "E01  Disease", [
            "String id", "String name", "String[] tabooTags",
            "Boolean archived", "String createdAt"], [
            "Boolean isArchived()", "Boolean hasTaboo(tag)", "void rename(name)",
            "void archive()", "String[] validate()"]),
        Box("E02", "症状日志", "E02  SymptomLog", [
            "String id", "String diseaseId", "int severity",
            "String description", "String recordedAt"], [
            "Boolean belongsTo(date)", "void update(...)", "String[] validate()"]),
    ]}
    ranks = [["B03", "B04"], ["C03", "C04"], ["E01", "E02"]]
    E = [
        dict(s="B03", d="C03", label="R06 委托", m1="1", m2="1"),
        dict(s="B04", d="C04", label="R07 委托", m1="1", m2="1"),
        dict(s="C03", d="E01", label="R22 管理", m1="1", m2="0..*"),
        dict(s="C04", d="E02", label="R23 管理", m1="1", m2="0..*"),
        dict(s="E01", d="E02", label="R39 引用", m1="1", m2="0..*"),
        dict(s="C04", d="C03", kind="dep", label="R33 校验"),
    ]
    render(B, ranks, E, "fig-5-3a-disease.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-3B 饮食与睡眠 ============================
def fig53b():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("B05", "饮食视图", "B05  DietView", [], [
            "render()", "openForm(logId)", "remove(id)", "renderTabooOptions()"]),
        Box("B06", "睡眠视图", "B06  SleepView", [], [
            "render()", "openForm(logId)", "remove(id)", "previewDuration(bed, wake)"]),
        Box("C05", "饮食控制器", "C05  DietController", [], [
            "DietLog[] listByDate(date)", "DietLog create(...)",
            "DietLog update(...)", "Boolean remove(id)",
            "Boolean hasRecordOn(date)"]),
        Box("C06", "睡眠控制器", "C06  SleepController", [], [
            "SleepLog[] listByDate(date)", "SleepLog create(...)",
            "SleepLog update(...)", "Boolean remove(id)",
            "int calcDuration(bed, wake)", "String resolveSleepDate(bed)"]),
        Box("E03", "饮食日志", "E03  DietLog", [
            "String id", "String mealType", "String content", "String note",
            "String recordedAt", "String[] tabooTags"], [
            "Boolean hasTaboo()", "Boolean belongsTo(date)", "void update(...)"]),
        Box("E04", "睡眠日志", "E04  SleepLog", [
            "String id", "String bedTime", "String wakeTime", "String sleepDate",
            "int durationMinutes", "int rating"], [
            "void setDuration(minutes)", "Double durationHours()",
            "Boolean belongsTo(date)"]),
    ]}
    ranks = [["B05", "B06"], ["C05", "C06"], ["E03", "E04"]]
    E = [
        dict(s="B05", d="C05", label="R08 委托", m1="1", m2="1"),
        dict(s="B06", d="C06", label="R09 委托", m1="1", m2="1"),
        dict(s="C05", d="E03", label="R24 管理", m1="1", m2="0..*"),
        dict(s="C06", d="E04", label="R25 管理", m1="1", m2="0..*"),
        dict(s="C06", d="C05", kind="dep", label="R25 跨天判定只在 C06", m1="", m2="",
             lp=(0, 0)),
    ]
    E.pop()   # 该图为两条独立纵列，跨列依赖见正文，不画穿线
    render(B, ranks, E, "fig-5-3b-diet-sleep.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-4A 药品台账 ============================
def fig54a():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("B07", "药品视图", "B07  MedicineView", [], [
            "render()", "openForm(medicineId)", "onSearchInput(keyword)",
            "onCandidateSelected(item)", "onImageSelected(file)", "archive(id)"]),
        Box("SB08", "打卡面板（折叠）", "B08  见图 5-4B", [
            "R19 聚合"], [], stub=True),
        Box("C08", "药品检索控制器", "C08  MedicineSearchController", [], [
            "loadLibrary(items)", "search(keyword)", "toDraft(item)"]),
        Box("C07", "药品控制器", "C07  MedicineController", [], [
            "Medicine[] listActive()", "Medicine create(...)", "Medicine update(...)",
            "Medicine setImage(id, file)", "Boolean archive(id)"]),
        Box("E11", "药品库条目", "E11  MedicineLibraryItem", [
            "String name", "String[] aliases", "String pinyin",
            "String initials", "String defaultDosage"], [
            "Boolean matches(keyword)", "int matchScore(keyword)", "toDraft()"]),
        Box("E05", "药品", "E05  Medicine", [
            "String id", "String name", "String dosage", "String frequency",
            "String imageData", "Boolean archived"], [
            "Boolean isArchived()", "Boolean hasImage()", "void setImage(data)",
            "void archive()", "String[] validate()"]),
    ]}
    ranks = [["B07", "SB08"], ["C08", "C07"], ["E11", "E05"]]
    E = [
        dict(s="B07", d="C07", label="R10 委托", m1="1", m2="1"),
        dict(s="B07", d="C08", label="R11 委托", m1="1", m2="1"),
        dict(s="B07", d="SB08", kind="agg", label="R19 聚合", m1="1", m2="0..1"),
        dict(s="C08", d="E11", label="R31 只读加载", m1="1", m2="0..*"),
        dict(s="C07", d="E05", label="R26 管理", m1="1", m2="0..*"),
    ]
    render(B, ranks, E, "fig-5-4a-medicine.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-4B 每日打卡 ============================
def fig54b():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("B08", "打卡面板", "B08  CheckinPanel", [
            "R19 被 B07 聚合（图 5-4A）"], [
            "render(date)", "toggle(medicineId)", "submit()",
            "showSummary(summary)"]),
        Box("V05", "打卡摘要", "V05  CheckinSummary", [
            "int total", "int takenCount", "Boolean allTaken"], [
            "Double ratio()", "Boolean isComplete()"]),
        Box("C09", "打卡控制器", "C09  CheckinController", [
            "R12 由 B07 调用；R34 经 C07（图 5-4A）"], [
            "CheckinRecord getOrInitToday()", "CheckinItem[] generateItems()",
            "CheckinRecord toggle(id, taken)", "Boolean save(record)",
            "CheckinSummary summarize(date)", "Boolean hasTakenOn(date)"]),
        Box("E06", "打卡记录", "E06  CheckinRecord", [
            "String id", "String date", "CheckinItem[] items"], [
            "Boolean isTaken(medicineId)", "void setTaken(id, taken)",
            "int takenCount()", "Boolean allTaken()", "CheckinSummary toSummary()"]),
        Box("E07", "打卡项", "E07  CheckinItem", [
            "String medicineId（指向 E05，图 5-4A）", "Boolean taken"], [
            "void toggle()"]),
    ]}
    ranks = [["B08", "V05"], ["C09", "E06"], [None, "E07"]]
    E = [
        dict(s="B08", d="C09", label="R13 委托", m1="1", m2="1"),
        dict(s="C09", d="E06", label="R27 管理", m1="1", m2="0..*"),
        dict(s="C09", d="V05", kind="dep", label="R46 使用"),
        dict(s="E06", d="V05", kind="dep", label="R48 创建"),
        dict(s="E06", d="E07", kind="comp", label="R40 组合", m1="1", m2="1..*"),
    ]
    render(B, ranks, E, "fig-5-4b-checkin.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-5A 首页与指数 ============================
def fig55a():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("SB08", "打卡面板（折叠）", "B08  见图 5-4B", [], [], stub=True),
        Box("B02", "首页视图", "B02  HomeView", [
            "R05 读取 C04–C06/C09/C11/C13",
            "R60 渲染 V01/V02/V05/V06"], [
            "render()", "refresh()", "onQuickEntry(route)"]),
        Box("C11", "指数控制器", "C11  IndexController", [], [
            "HealthIndexResult calcDaily(date)", "WeeklyMetrics calcWeekly(date)",
            "int calcStreak(date)", "String levelOf(total)"]),
        Box("SV05", "打卡摘要（折叠）", "V05  见图 5-4B", [], [], stub=True),
        Box("V01", "健康指数结果", "V01  HealthIndexResult", [
            "int total", "int dietScore", "int tabooScore",
            "int sleepScore", "int medicationScore", "String level"], [
            "Boolean isQualified()", "String levelLabel()", "int[] dimensionScores()"]),
        Box("V02", "本周指标", "V02  WeeklyMetrics", [
            "int activeDays", "Double avgSleepHours",
            "Double avgSeverity", "int adherenceDays"], [
            "Boolean hasData()", "String formatSleepHours()"]),
    ]}
    ranks = [["SB08", "B02"], ["C11", "SV05"], ["V01", "V02"]]
    E = [
        dict(s="B02", d="SB08", kind="agg", label="R18 聚合", m1="1", m2="0..1"),
        dict(s="C11", d="V01", kind="dep", label="R42 创建"),
        dict(s="C11", d="V02", kind="dep", label="R43 创建"),
        dict(s="B02", d="SV05", kind="dep", label="R60 渲染", corr=("B", 22)),
    ]
    render(B, ranks, E, "fig-5-5a-home.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-5B 历史与图表 ============================
def fig55b():
    use_wrap(136)
    B = {b.id: b for b in [
        Box("B09", "历史视图", "B09  HistoryView", [
            "R58 渲染 V04"], [
            "render()", "applyRange(start, end)", "showGroups(groups)", "showEmpty()"]),
        Box("C10", "历史控制器", "C10  HistoryController", [], [
            "HistoryGroup[] query(...)", "Boolean validateRange(...)"]),
        Box("C12", "图表控制器", "C12  ChartController", [], [
            "ChartDataset buildDataset(days)", "render(container, data)",
            "switchWindow(days)", "destroy()"]),
        Box("SC11", "指数控制器（折叠）", "C11  见图 5-5A", [
            "R37 逐日取值"], [], stub=True),
        Box("V04", "历史分组", "V04  HistoryGroup", [
            "String date", "HealthIndexResult index",
            "CheckinSummary checkin", "Object[] records"], [
            "int recordCount()", "Boolean hasCheckin()"]),
        Box("V03", "图表数据集", "V03  ChartDataset", [
            "String[] labels", "Double[] sleepSeries",
            "Double[] severitySeries", "Double[] indexSeries"], [
            "Boolean isEmpty()", "int pointCount()"]),
        Box("SLOG", "三类日志（折叠）", "E02–E04", [
            "只读引用，不复制字段"], [], stub=True),
    ]}
    ranks = [["B09"], ["C10", "C12", "SC11"], ["V04", "SLOG", "V03"]]
    E = [
        dict(s="B09", d="C10", label="R14 委托", m1="1", m2="1"),
        dict(s="B09", d="C12", label="R15 委托", m1="1", m2="0..1"),
        dict(s="C10", d="V04", kind="dep", label="R45 创建"),
        dict(s="C12", d="V03", kind="dep", label="R44 创建"),
        dict(s="C12", d="SC11", kind="dep", label="R37 取值"),
        dict(s="V04", d="SLOG", label="R51 引用"),
    ]
    render(B, ranks, E, "fig-5-5b-history-chart.svg", gap_x=44, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-6A 设置与配置 ============================
def fig56a():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("B11", "关于视图", "B11  AboutView", [
            "纯静态视图，无控制器协作"], ["render()"]),
        Box("SB01", "应用外壳（折叠）", "B01  见图 5-2A", [], [], stub=True),
        Box("B10", "设置视图", "B10  SettingsView", [], [
            "render(settings)", "onThemeChange(theme)",
            "onSleepTargetChange(hours)", "onPlantChange(type)"]),
        Box("C14", "设置控制器", "C14  SettingsController", [], [
            "Settings get()", "Settings save(patch)",
            "Settings setTheme(theme)", "Settings setSleepTarget(hours)",
            "Settings setPlantType(type)", "String plantLabel(key)"]),
        Box("E10", "系统设置", "E10  Settings", [
            "String theme", "Double sleepTargetHours", "String plantType"], [
            "void switchTheme(theme)", "void setSleepTarget(hours)",
            "void selectPlant(type)", "String[] validate()"]),
    ]}
    ranks = [["B11", "SB01"], ["B10", "C14"], [None, "E10"]]
    E = [
        dict(s="B10", d="SB01", kind="dep", label="R17 主题"),
        dict(s="B10", d="C14", label="R16 委托", m1="1", m2="1"),
        dict(s="C14", d="E10", label="R30 单例配置", m1="1", m2="1"),
        dict(s="B10", d="E10", kind="dep", label="R59 渲染", corr=("L", 18)),
    ]
    render(B, ranks, E, "fig-5-6a-settings.svg", gap_x=66, gap_y=56, margin=24, target_cm=17.0)


# ============================ 图 5-6B 花园养成 ============================
def fig56b():
    use_wrap(205)
    B = {b.id: b for b in [
        Box("SRC", "数据源控制器（折叠）", "C04–C06 / C09 / C11", [
            "只读判定当日记录与指数"], [], stub=True),
        Box("C13", "花园控制器", "C13  GardenController", [], [
            "GardenView getView(today)", "GardenState settle(today)",
            "GardenView onHomeEnter(today)", "int onLogCreated(type, today)",
            "int onCheckinDone(today)", "GardenView water(today)"]),
        Box("E08", "花园状态", "E08  GardenState", [
            "int growthPoints", "int water", "String status", "int wiltCount",
            "String lastSettleDate", "int waterCountToday"], [
            "String stage()", "void applyDailyDecay(days)", "void addWater(amount)",
            "void addGrowth(points)", "Boolean canWaterOn(date)"]),
        Box("E09", "水滴账户", "E09  WaterWallet", [
            "int balance", "String date", "int earnedToday", "String[] sources"], [
            "void resetForDate(date)", "Boolean canEarn(source, date)",
            "int earn(amount, source, date)", "Boolean spend(amount)"]),
        Box("V06", "花园视图", "V06  GardenView", [
            "String stage", "String condition", "int water",
            "Double growthPercent", "Boolean canWater"], [
            "String statusLabel()", "String stageLabel()", "String statusHint()"]),
    ]}
    ranks = [["SRC", "C13"], ["E08", "E09"], [None, "V06"]]
    E = [
        dict(s="C13", d="SRC", kind="dep", label="R38 判定与奖励"),
        dict(s="C13", d="E08", label="R28 单例状态", m1="1", m2="1"),
        dict(s="C13", d="E09", label="R29 单例账户", m1="1", m2="1"),
        dict(s="C13", d="V06", kind="dep", label="R47 创建", corr=("R", 16), lp=(598, 352), la="end"),
    ]
    render(B, ranks, E, "fig-5-6b-garden.svg", gap_x=66, gap_y=50, margin=24, target_cm=17.0)


if __name__ == "__main__":
    fig51()
    fig52a(); fig52b()
    fig53a(); fig53b()
    fig54a(); fig54b()
    fig55a(); fig55b()
    fig56a(); fig56b()
