"""Shared list of runtime inputs for the web and portable builds."""

from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


def runtime_files():
    yield ROOT / 'index.html'
    for directory in ('css', 'js', 'assets'):
        base = ROOT / directory
        if not base.is_dir():
            raise FileNotFoundError(base)
        yield from (path for path in base.rglob('*') if path.is_file())
