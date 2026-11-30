#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
打成提交用的 zip。

排除项：
  .workbuddy/   项目内的协作记忆，不属于交付内容
  dist/         打包输出目录本身
  __pycache__/  字节码
  plantsfigures/ 待接入的植物美术素材（35MB PNG），页面当前用内联 SVG，未引用
  作业介绍.pdf   课程提供的材料，不是本项目产出

用法：python tools/pack.py [输出路径]
默认输出到项目上一级目录：../慢慢健康_CodingAgent项目作业.zip
"""

import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'.workbuddy', 'node_modules', '.git', 'dist', '__pycache__', 'plantsfigures'}
SKIP_FILES = {'Coding Agent项目作业介绍.pdf'}
SKIP_SUFFIX = {'.pyc', '.tmp'}


def collect():
    out = []
    for f in sorted(ROOT.rglob('*')):
        if not f.is_file():
            continue
        rel = f.relative_to(ROOT)
        if set(rel.parts) & SKIP_DIRS:
            continue
        if f.name in SKIP_FILES or f.suffix in SKIP_SUFFIX:
            continue
        out.append((f, rel))
    return out


def main():
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else \
        ROOT.parent / '慢慢健康_CodingAgent项目作业.zip'
    items = collect()
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for f, rel in items:
            z.write(f, arcname=str(Path('慢慢健康') / rel))

    size = target.stat().st_size / 1024 / 1024
    raw = sum(f.stat().st_size for f, _ in items) / 1024 / 1024
    print(f'{target}')
    print(f'  文件 {len(items)} 个　原始 {raw:.1f} MB　压缩后 {size:.1f} MB')

    # 分层统计，便于核对有没有漏打
    from collections import Counter
    c = Counter()
    for f, rel in items:
        c[rel.parts[0] if len(rel.parts) > 1 else '(根目录)'] += 1
    for k, v in c.most_common():
        print(f'    {k:14s} {v:4d} 个')


if __name__ == '__main__':
    main()
