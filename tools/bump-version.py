#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
给 index.html 里的 css / js 引用打上版本号，解决「部署了但用户看到的还是旧页面」。

线上网关对 css/js 只给 Last-Modified，没有 Cache-Control。浏览器于是按启发式规则
缓存（通常取文件年龄的 10%）：刚改完就部署，文件「年龄」很小，缓存期很短；
但只要用户在改动前打开过页面，标签页里跑的就是内存里那份旧脚本，普通刷新也可能
命中磁盘缓存，表现是「明明说改好了，点进去还是老样子」——这比 404 更难判断。

请求带上 ?v=202611020148 这类版本串，文件一变 URL 就变，浏览器必须重新取。

用法：
  python tools/bump-version.py                # 用当前时间生成版本号
  python tools/bump-version.py --stamp v7     # 指定版本号（便于复现）
  python tools/bump-version.py --check        # 只检查有没有漏打，不写文件
"""

import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / 'index.html'

# 只处理本地相对路径，外链与 data: 一律不动
REF = re.compile(r'(?P<attr>\b(?:href|src)=")(?P<path>(?:css|js)/[^"?#]+)(?:\?v=[^"#]*)?"')
BUILD = re.compile(r'(?P<attr>\bdata-build=")[^"]*(")')


def main():
    args = sys.argv[1:]
    check_only = '--check' in args
    stamp = None
    if '--stamp' in args:
        stamp = args[args.index('--stamp') + 1]
    if stamp is None:
        stamp = time.strftime('%Y%m%d%H%M')

    html = INDEX.read_text(encoding='utf-8')
    refs = list(REF.finditer(html))
    stale = [m.group('path') for m in refs if '?v=' not in m.group(0)]

    if check_only:
        if stale:
            print(f'有 {len(stale)} 处没打版本号：')
            for path in stale:
                print('  ' + path)
            return 1
        print(f'全部 {len(refs)} 处都已带版本号：{stamp if stamp else "（版本串不一致也算通过）"}')
        return 0

    def repl(m):
        return f'{m.group("attr")}{m.group("path")}?v={stamp}"'

    html = REF.sub(repl, html)
    html = BUILD.sub(lambda m: f'{m.group("attr")}{stamp}"', html)
    INDEX.write_text(html, encoding='utf-8')
    print(f'index.html：{len(refs)} 处引用已打版本号 v={stamp}，data-build 同步为 {stamp}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
