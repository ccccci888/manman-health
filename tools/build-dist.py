#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成发布目录 dist/：只放线上跑得起来的文件。

线上不需要文档、截图、测试脚本和 35MB 的原始素材（页面引用的是
assets/ 里已压缩的 WebP），所以先裁一份出来再上传，链接更干净、上传更快。

用法：python tools/build-dist.py
"""

import argparse
import shutil
from pathlib import Path

from build_dist_paths import ROOT, runtime_files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'dist')
    dist = parser.parse_args().output.resolve()
    files = list(runtime_files())
    for source in files:
        target = dist / source.relative_to(ROOT)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    total = sum(path.stat().st_size for path in files)
    print(f'{dist}\n  运行文件 {len(files)} 个，合计 {total / 1024:.0f} KB\n  入口 index.html')


if __name__ == '__main__':
    main()
