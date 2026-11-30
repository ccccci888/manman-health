#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成发布目录 dist/：只放线上跑得起来的文件。

线上不需要文档、截图、测试脚本和 35MB 的原始素材（页面引用的是
assets/ 里已压缩的 WebP），所以先裁一份出来再上传，链接更干净、上传更快。

用法：python tools/build-dist.py
"""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'

# 运行必需
INCLUDE = ['index.html', 'css', 'js', 'assets']


def main():
    DIST.mkdir(parents=True, exist_ok=True)

    for name in INCLUDE:
        src = ROOT / name
        if not src.exists():
            print(f'  跳过（不存在）：{name}')
            continue
        if src.is_dir():
            # 增量覆盖，不删目录：dist 里可能被手工放过别的东西
            shutil.copytree(src, DIST / name, dirs_exist_ok=True)
        else:
            shutil.copy2(src, DIST / name)

    files = [p for p in DIST.rglob('*') if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    print(f'{DIST}')
    print(f'  文件 {len(files)} 个，合计 {total / 1024:.0f} KB')
    for p in sorted(files):
        if p.suffix == '.html' and p.parent == DIST:
            print(f'  入口 {p.relative_to(DIST)}')


if __name__ == '__main__':
    main()
