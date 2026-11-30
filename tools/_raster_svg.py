#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把报告引用的 SVG 图批量栅格化为 3 倍 PNG，供 docx 嵌入（Word 对 SVG 支持不稳）。"""
import os
import re
import struct
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', '_docx_assets')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
SCALE = 3

SVGS = [
    'docs/classdiagram/fig-5-1-clusters.svg',
    'docs/classdiagram/fig-5-2a-shell.svg',
    'docs/classdiagram/fig-5-2b-services.svg',
    'docs/classdiagram/fig-5-3a-disease.svg',
    'docs/classdiagram/fig-5-3b-diet-sleep.svg',
    'docs/classdiagram/fig-5-4a-medicine.svg',
    'docs/classdiagram/fig-5-4b-checkin.svg',
    'docs/classdiagram/fig-5-5a-home.svg',
    'docs/classdiagram/fig-5-5b-history-chart.svg',
    'docs/classdiagram/fig-5-6a-settings.svg',
    'docs/classdiagram/fig-5-6b-garden.svg',
    'docs/sequence/fig-6-1-diet-write.svg',
    'docs/sequence/fig-6-2-garden-state.svg',
    'docs/design/fig-2-1-architecture.svg',
    'docs/design/fig-2-2-startup.svg',
    'docs/design/fig-2-3-routing.svg',
    'docs/design/fig-5-1-er.svg',
]


def svg_size(text):
    m = re.search(r'<svg[^>]*>', text, re.S)
    head = m.group(0)
    def num(attr):
        mm = re.search(attr + r'\s*=\s*"([\d.]+)(px)?"', head)
        return float(mm.group(1)) if mm else None
    w, h = num('width'), num('height')
    if w and h:
        return int(round(w)), int(round(h))
    vb = re.search(r'viewBox\s*=\s*"([\d.\- ]+)"', head)
    if vb:
        parts = vb.group(1).replace(',', ' ').split()
        if len(parts) == 4:
            return int(round(float(parts[2]))), int(round(float(parts[3])))
    raise RuntimeError('cannot read svg size')


def png_size(path):
    with open(path, 'rb') as f:
        data = f.read(33)
    return struct.unpack('>II', data[16:24])


def main():
    os.makedirs(OUT, exist_ok=True)
    profile = os.path.join(os.environ.get('TEMP', '/tmp'), 'edge_svg_raster')
    rows = []
    for rel in SVGS:
        src = os.path.join(ROOT, rel)
        text = open(src, encoding='utf-8').read()
        w, h = svg_size(text)
        name = os.path.splitext(os.path.basename(rel))[0] + '.png'
        dst = os.path.join(OUT, name)
        url = 'file:///' + src.replace('\\', '/').replace(' ', '%20')
        cmd = [
            EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars',
            '--force-device-scale-factor=%d' % SCALE,
            '--window-size=%d,%d' % (w, h),
            '--user-data-dir=' + profile,
            '--screenshot=' + dst, url,
        ]
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
        if not os.path.exists(dst):
            print('FAIL', rel)
            continue
        pw, ph = png_size(dst)
        rows.append((name, w, h, pw, ph))
        print('%-34s svg %4dx%-4d png %4dx%-4d' % (name, w, h, pw, ph))
    print('done:', len(rows), '/', len(SVGS))


if __name__ == '__main__':
    sys.exit(main())
