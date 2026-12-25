#!/usr/bin/env python3
"""Package the portable application, the pet installer, or the course source files."""

import argparse
import tempfile
import zipfile
from pathlib import Path

from build_dist_paths import ROOT, runtime_files


PORTABLE = '慢慢健康-便携版'
PET = '慢慢健康-桌宠安装包'
COURSE = '慢慢健康_CodingAgent项目作业'
PET_EXE = ROOT / 'dist/pet/卡皮小医生.exe'


def collect(portable):
    files = set(runtime_files())
    files.update(ROOT / name for name in (
        'README.md', 'LICENSE', 'tools/demo-seed.html', 'tools/demo-data.json',
        'tools/make-shortcuts.ps1', 'pet/capybara_pet.pyw',
    ))
    files.update((ROOT / 'pet/assets').glob('*.png'))
    if portable:
        # 独立桌宠 exe 放在便携版根目录，与 index.html 同级，打开本地离线网页。
        if PET_EXE.is_file():
            files.add(PET_EXE)
    else:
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


def build_zip(target, entries):
    # 先写临时文件并验证，成功后原子替换目标 ZIP。
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        archive = Path(temp) / 'package.zip'
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as package:
            for source, arcname in entries:
                package.write(source, arcname)
        with zipfile.ZipFile(archive) as package:
            broken = package.testzip()
            if broken:
                raise RuntimeError(f'压缩包校验失败：{broken}')
        archive.replace(target)
    print(f'{target}\n文件 {len(entries)} 个，压缩后 {target.stat().st_size / 1024 / 1024:.1f} MB')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--portable', action='store_true', help='打包可直接运行的便携版')
    parser.add_argument('--pet', action='store_true', help='打包免 Python 的桌宠安装包')
    parser.add_argument('output', type=Path, nargs='?')
    args = parser.parse_args()

    if args.pet:
        if not PET_EXE.is_file():
            raise SystemExit('找不到桌宠 exe，请先打包到 dist/pet/卡皮小医生.exe')
        target = (args.output or ROOT / (PET + '.zip')).resolve()
        entries = [
            (PET_EXE, '卡皮小医生.exe'),
            (ROOT / 'tools/install-pet-shortcut.ps1', '安装桌面快捷方式.ps1'),
            (ROOT / 'tools/pet-readme.txt', '使用说明.txt'),
        ]
        build_zip(target, entries)
        return

    name = PORTABLE if args.portable else COURSE
    output_base = ROOT if args.portable else ROOT.parent
    target = (args.output or output_base / (name + '.zip')).resolve()
    entries = [
        (path, (Path(name) / path.name).as_posix() if path == PET_EXE
         else (Path(name) / path.relative_to(ROOT)).as_posix())
        for path in collect(args.portable)
    ]
    build_zip(target, entries)


if __name__ == '__main__':
    main()
