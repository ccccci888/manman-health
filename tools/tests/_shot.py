# -*- coding: utf-8 -*-
"""
按屏幕坐标截一块矩形存成 BMP，用来核对桌宠的画面对不对。

本机没有 PIL，PowerShell 加载 System.Drawing 又被拦，
所以直接走 GDI：BitBlt 到内存位图，GetDIBits 取像素，手写 BMP 头。

用法：python tools/tests/_shot.py out.bmp x y w h
"""
import ctypes
import sys
import struct
from ctypes import wintypes as wt

user32 = ctypes.WinDLL('user32', use_last_error=True)
gdi32 = ctypes.WinDLL('gdi32', use_last_error=True)

# 声明 DPI 感知：否则本进程看到的是缩放后的坐标，BitBlt 又会把整块屏幕
# 缩放回来，截出来的位置对不上，还糊。声明后，参数就是真实屏幕像素。
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)
except Exception:
    try:
        user32.SetProcessDPIAware()
    except Exception:
        pass

user32.GetDC.restype = wt.HDC
user32.GetDC.argtypes = [wt.HWND]
gdi32.CreateCompatibleDC.restype = wt.HDC
gdi32.CreateCompatibleDC.argtypes = [wt.HDC]
gdi32.CreateCompatibleBitmap.restype = wt.HBITMAP
gdi32.CreateCompatibleBitmap.argtypes = [wt.HDC, ctypes.c_int, ctypes.c_int]
gdi32.SelectObject.restype = wt.HANDLE
gdi32.SelectObject.argtypes = [wt.HDC, wt.HANDLE]
gdi32.BitBlt.argtypes = [wt.HDC, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                         wt.HDC, ctypes.c_int, ctypes.c_int, wt.DWORD]
gdi32.GetDIBits.argtypes = [wt.HDC, wt.HBITMAP, wt.UINT, wt.UINT,
                            ctypes.c_void_p, ctypes.c_void_p, wt.UINT]
gdi32.GetDIBits.restype = ctypes.c_int
gdi32.DeleteObject.argtypes = [wt.HANDLE]
gdi32.DeleteDC.argtypes = [wt.HDC]
user32.ReleaseDC.argtypes = [wt.HWND, wt.HDC]

BMP_HEADER = struct.Struct('<2sIHHI')
INFO_HEADER = struct.Struct('<IiiHHIIiiII')


def grab(x, y, w, h, out):
    screen = user32.GetDC(None)
    mem = gdi32.CreateCompatibleDC(screen)
    bmp = gdi32.CreateCompatibleBitmap(screen, w, h)
    old = gdi32.SelectObject(mem, bmp)
    try:
        if not gdi32.BitBlt(mem, 0, 0, w, h, screen, x, y, 0x00CC0020):  # SRCCOPY
            raise OSError('抓屏失败')
        info = INFO_HEADER.pack(40, w, h, 1, 32, 0, w * h * 4, 0, 0, 0, 0)
        buf = ctypes.create_string_buffer(w * h * 4)
        if gdi32.GetDIBits(mem, bmp, 0, h, buf, info, 0) == 0:
            raise OSError('读像素失败')
    finally:
        gdi32.SelectObject(mem, old)
        gdi32.DeleteObject(bmp)
        gdi32.DeleteDC(mem)
        user32.ReleaseDC(None, screen)

    pixels = buf.raw
    offset = BMP_HEADER.size + len(info)
    with open(out, 'wb') as handle:
        handle.write(b'BM')
        handle.write(struct.pack('<IHHI', offset + len(pixels), 0, 0, offset))
        handle.write(info)
        handle.write(pixels)
    return w, h


if __name__ == '__main__':
    x, y, w, h = (int(v) for v in sys.argv[2:6])
    print('%dx%d %s' % (w, h, grab(x, y, w, h, sys.argv[1])))
