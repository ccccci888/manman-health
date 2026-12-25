#!/usr/bin/env python3
"""Package the portable application or the course source files."""

import argparse
import tempfile
import zipfile
from pathlib import Path

from build_dist_paths import ROOT, runtime_files


PORTABLE = '慢慢健康-便携版'
COURSE = '慢慢健康_CodingAgent项目作业'


def collect(portable):
    files = set(runtime_files())
    files.update(ROOT / name for name in (
        'README.md', 'LICENSE', 'tools/demo-seed.html', 'tools/demo-data.json',
        'tools/make-shortcuts.ps1', 'pet/capybara_pet.pyw',
    ))
    files.update((ROOT / 'pet/assets').glob('*.png'))
    if not portable:
        files.update((ROOT / 'OO').glob('*.md'))
        files.update(path for path in (ROOT / 'docs').rglob('*')
                     if path.suffix in {'.md', '.png', '.svg', '.puml', '.mmd'}
                     and not path.name.startswith(('08-course-report', '_')))
        files.update((ROOT / 'tools/tests').glob('*.mjs'))
        files.update(ROOT / name for name in (
            'tools/tests/README.md', 'tools/settings-preview.html', 'tools/about-preview.html', 'tools/pack.py',
            'tools/build-dist.py', 'tools/build_dist_paths.py', 'tools/bump-version.py',
        ))
    return sorted(files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--portable', action='store_true', help='打包可直接运行的便携版')
    parser.add_argument('output', type=Path, nargs='?')
    args = parser.parse_args()
    name = PORTABLE if args.portable else COURSE
    output_base = ROOT if args.portable else ROOT.parent
    target = (args.output or output_base / (name + '.zip')).resolve()
    files = collect(args.portable)

    # 先写临时文件并验证，成功后原子替换目标 ZIP。
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        archive = Path(temp) / 'package.zip'
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as package:
            for path in files:
                package.write(path, (Path(name) / path.relative_to(ROOT)).as_posix())
        with zipfile.ZipFile(archive) as package:
            broken = package.testzip()
            if broken:
                raise RuntimeError(f'压缩包校验失败：{broken}')
        archive.replace(target)

    print(f'{target}\n文件 {len(files)} 个，压缩后 {target.stat().st_size / 1024 / 1024:.1f} MB')


if __name__ == '__main__':
    main()
