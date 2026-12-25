# -*- coding: utf-8 -*-
"""
卡皮小医生 · 桌面宠物

窗口是一块逐像素透明（per-pixel alpha）的分层窗口，只显示卡皮巴拉和它
头顶的气泡，没有卡片边框。点一下人物，就在它旁边弹出一块小窗（同一个
Edge 应用窗口打开 index.html?panel=1，标题栏用窗口区域裁掉），再点一下
收起；右键菜单里另有「打开完整页面」。

拖动能挪位置，小窗跟着走；右键出菜单，提醒按时段轮换，位置记在本机。

为什么不用 Tk：Tk 在 Windows 上只认 -transparentcolor 这种整块抠色，
边缘抗锯齿像素要么留一圈描边、要么被啃掉。分层窗口交给系统按 alpha
合成，边缘才是真正透明的。绘制走 GDI+，只依赖 Python 标准库。
"""

import ctypes
import json
import os
import random
import subprocess
import sys
import time
from ctypes import wintypes
from datetime import datetime

# 声明 DPI 感知：窗口内容全是位图，交给系统缩放会把 240px 的位图拉成 360px，
# 气泡文字先糊再被二次插值。自己按物理像素画，1:1 上屏，字才清。
user32 = ctypes.WinDLL('user32', use_last_error=True)
gdi32 = ctypes.WinDLL('gdi32', use_last_error=True)
gdiplus = ctypes.WinDLL('gdiplus', use_last_error=True)

# ---------------- 外观 ----------------
#
# 下面这些量按 96 DPI 的 CSS 像素写，启动时乘上缩放比才是实际像素。
# 改大小只改这里，别在别处写死像素。

CSS_W = 170                # 窗口宽
CSS_PAD = 6                # 气泡到窗口边缘
CSS_BUBBLE_PAD_X = 11      # 文字到气泡边缘（横向）
CSS_BUBBLE_PAD_Y = 8       # 文字到气泡边缘（纵向）
CSS_BUBBLE_RADIUS = 10
CSS_TAIL_H = 7             # 气泡尾巴高度
CSS_PET_BOTTOM = 3         # 人物底边离窗口底
CSS_PET_H = 132            # 人物显示高度
CSS_TEXT_SIZE = 12.5
CSS_MAX_BUBBLE_H = 132     # 兜住极端长句，别让气泡长到顶出屏幕

# 桌面小窗：网页按 panel=1 打开，窗口裁掉标题栏后贴在桌宠旁边
PANEL_MARK = '小窗'        # 页面把标题设成「慢慢健康 · 小窗」，用来认窗口
PANEL_CSS_W = 400
PANEL_CSS_H = 620
PANEL_GAP = 10             # 小窗与桌宠的间隔
PANEL_RADIUS = 14          # 小窗四角的圆角，和站内卡片一个量级
# Chromium 自己画的标题栏与边框厚度（CSS px，左边 / 上边）：只用来在量到真值
# 之前把窗口摆个大概位置，量到之后一律以真值为准，换浏览器也不会错。
PANEL_INSET_GUESS = (7, 30)
PANEL_KEEP_SECONDS = 30    # 收起后最多留这么久，再点就重开一扇新的（数据别放旧了）

# 由 apply_scale() 按实际 DPI 填好，下面的代码只用这一组
W = H = 0
PAD = BUBBLE_PAD_X = BUBBLE_PAD_Y = BUBBLE_RADIUS = 0
TAIL_H = PET_BOTTOM = PET_H = MAX_BUBBLE_H = 0
TEXT_SIZE = 0.0
SCALE = 1.0

BUBBLE_FILL = 0xFFFDFCF7
BUBBLE_LINE = 0xFFDED7C7
INK = 0xFF3E4641

if getattr(sys, 'frozen', False):
    # PyInstaller 单文件 exe：图片随包解到 _MEIPASS，网页在 exe 所在目录（或上一级）。
    BUNDLE = getattr(sys, '_MEIPASS', os.path.dirname(os.path.abspath(sys.executable)))
    ASSETS = os.path.join(BUNDLE, 'assets')
    ROOT = os.path.dirname(os.path.abspath(sys.executable))
    if not os.path.isfile(os.path.join(ROOT, 'index.html')):
        ROOT = os.path.dirname(ROOT)
else:
    ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')

ONLINE_APP = 'https://ccccci888.github.io/manman-health/'


def app_url(suffix=''):
    """本地有 index.html 就用离线版；单独安装的 exe 回退到线上版。"""
    target = os.path.join(ROOT, 'index.html')
    if os.path.isfile(target):
        try:
            from pathlib import Path
            return Path(target).as_uri() + suffix
        except Exception:
            return 'file:///' + target.replace('\\', '/') + suffix
    return ONLINE_APP + suffix

SCENES = {
    'doctor': 'capybara-doctor.png',
    'meal': 'capybara-meal.png',
    'sleep': 'capybara-sleep.png',
    'symptom': 'capybara-symptom.png',
}

REMINDERS = {
    '07:30': ('meal', '该记早饭了。吃了什么，随手写一句就好。'),
    '09:00': ('doctor', '药吃了没？在首页点一下就算打卡。'),
    '12:30': ('meal', '午饭吃了吗？记下来，饮食规律这一项才计分。'),
    '15:00': ('doctor', '起来走两分钟，顺便喝口水。'),
    '19:00': ('meal', '晚饭记一笔，今天的指数就齐了。'),
    '22:30': ('sleep', '该准备睡了，屏幕放远一点。'),
    '23:30': ('sleep', '还没睡？熬夜对血压不友好。'),
}

IDLE_LINES = [
    '今天的记录，慢慢来就好。',
    '喝口水吧，顺手记一笔。',
    '坐久了，肩膀放松一下。',
    '有哪里不舒服，记下来比忍着强。',
    '花园里的水还够吗？',
    '不用一次记全，先留一条线索。',
    '今天的指数不重要，趋势才重要。',
    '记得按医嘱吃药，别自己加减。',
]

# ---------------- GDI+ 常量 ----------------

PIXEL_FORMAT_ARGB = 0x0026200A
SMOOTHING_ANTIALIAS = 4
INTERP_HIGH_QUALITY_BICUBIC = 7
PIXEL_OFFSET_HIGH_QUALITY = 2
TEXT_HINT_ANTIALIAS = 4
UNIT_PIXEL = 2
FILL_MODE_WINDING = 1
TRIM_ELLIPSIS = 3

# ---------------- Win32 常量 ----------------

WS_POPUP = 0x80000000
WS_EX_LAYERED = 0x00080000
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_TOPMOST = 0x00000008
ULW_ALPHA = 0x00000002
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040
GW_OWNER = 4
HTCLIENT = 1
HTTRANSPARENT = -1

WM_DESTROY = 0x0002
WM_TIMER = 0x0113
WM_LBUTTONDOWN = 0x0201
WM_LBUTTONUP = 0x0202
WM_MOUSEMOVE = 0x0200
WM_RBUTTONUP = 0x0205
WM_NCHITTEST = 0x0084
WM_NULL = 0x0000

MF_STRING = 0x0000
MF_SEPARATOR = 0x0800
MF_CHECKED = 0x0008
TPM_RETURNCMD = 0x0100
TPM_RIGHTBUTTON = 0x0002

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT,
                             wintypes.WPARAM, wintypes.LPARAM)


class GdiplusStartupInput(ctypes.Structure):
    _fields_ = [('GdiplusVersion', ctypes.c_uint32),
                ('DebugEventCallback', ctypes.c_void_p),
                ('SuppressBackgroundThread', wintypes.BOOL),
                ('SuppressExternalCodecs', wintypes.BOOL)]


class WNDCLASSW(ctypes.Structure):
    _fields_ = [('style', wintypes.UINT),
                ('lpfnWndProc', WNDPROC),
                ('cbClsExtra', ctypes.c_int),
                ('cbWndExtra', ctypes.c_int),
                ('hInstance', wintypes.HINSTANCE),
                ('hIcon', wintypes.HICON),
                ('hCursor', wintypes.HANDLE),
                ('hbrBackground', wintypes.HBRUSH),
                ('lpszMenuName', wintypes.LPCWSTR),
                ('lpszClassName', wintypes.LPCWSTR)]


class BLENDFUNCTION(ctypes.Structure):
    _fields_ = [('BlendOp', ctypes.c_ubyte),
                ('BlendFlags', ctypes.c_ubyte),
                ('SourceConstantAlpha', ctypes.c_ubyte),
                ('AlphaFormat', ctypes.c_ubyte)]


class RectF(ctypes.Structure):
    _fields_ = [('X', ctypes.c_float), ('Y', ctypes.c_float),
                ('Width', ctypes.c_float), ('Height', ctypes.c_float)]


class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [('biSize', wintypes.DWORD), ('biWidth', wintypes.LONG),
                ('biHeight', wintypes.LONG), ('biPlanes', wintypes.WORD),
                ('biBitCount', wintypes.WORD), ('biCompression', wintypes.DWORD),
                ('biSizeImage', wintypes.DWORD), ('biXPelsPerMeter', wintypes.LONG),
                ('biYPelsPerMeter', wintypes.LONG), ('biClrUsed', wintypes.DWORD),
                ('biClrImportant', wintypes.DWORD)]


class BITMAPINFO(ctypes.Structure):
    _fields_ = [('bmiHeader', BITMAPINFOHEADER), ('bmiColors', wintypes.DWORD * 3)]


def _bind(lib, name, restype, *argtypes):
    fn = getattr(lib, name)
    fn.restype = restype
    fn.argtypes = list(argtypes)
    return fn


# ---- user32 ----
_RegisterClassW = _bind(user32, 'RegisterClassW', wintypes.WORD,
                        ctypes.POINTER(WNDCLASSW))
_CreateWindowExW = _bind(user32, 'CreateWindowExW', wintypes.HWND,
                         wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR,
                         wintypes.DWORD, ctypes.c_int, ctypes.c_int,
                         ctypes.c_int, ctypes.c_int, wintypes.HWND,
                         wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID)
_DefWindowProcW = _bind(user32, 'DefWindowProcW', LRESULT,
                        wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
_UpdateLayeredWindow = _bind(user32, 'UpdateLayeredWindow', wintypes.BOOL,
                             wintypes.HWND, wintypes.HDC, ctypes.POINTER(wintypes.POINT),
                             ctypes.POINTER(wintypes.SIZE), wintypes.HDC,
                             ctypes.POINTER(wintypes.POINT), wintypes.DWORD,
                             ctypes.POINTER(BLENDFUNCTION), wintypes.DWORD)
_GetDC = _bind(user32, 'GetDC', wintypes.HDC, wintypes.HWND)
_ReleaseDC = _bind(user32, 'ReleaseDC', ctypes.c_int, wintypes.HWND, wintypes.HDC)
_SetWindowPos = _bind(user32, 'SetWindowPos', wintypes.BOOL, wintypes.HWND,
                      wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                      ctypes.c_int, wintypes.UINT)
_GetWindowRect = _bind(user32, 'GetWindowRect', wintypes.BOOL, wintypes.HWND,
                       ctypes.POINTER(wintypes.RECT))
_GetCursorPos = _bind(user32, 'GetCursorPos', wintypes.BOOL, ctypes.POINTER(wintypes.POINT))
_SetCapture = _bind(user32, 'SetCapture', wintypes.HWND, wintypes.HWND)
_ReleaseCapture = _bind(user32, 'ReleaseCapture', wintypes.BOOL)
_SetTimer = _bind(user32, 'SetTimer', ctypes.c_size_t, wintypes.HWND, ctypes.c_size_t,
                  wintypes.UINT, ctypes.c_void_p)
_KillTimer = _bind(user32, 'KillTimer', wintypes.BOOL, wintypes.HWND, ctypes.c_size_t)
_ShowWindow = _bind(user32, 'ShowWindow', wintypes.BOOL, wintypes.HWND, ctypes.c_int)
_DestroyWindow = _bind(user32, 'DestroyWindow', wintypes.BOOL, wintypes.HWND)
_PostQuitMessage = _bind(user32, 'PostQuitMessage', None, ctypes.c_int)
_GetMessageW = _bind(user32, 'GetMessageW', wintypes.BOOL, ctypes.POINTER(wintypes.MSG),
                     wintypes.HWND, wintypes.UINT, wintypes.UINT)
_TranslateMessage = _bind(user32, 'TranslateMessage', wintypes.BOOL, ctypes.POINTER(wintypes.MSG))
_DispatchMessageW = _bind(user32, 'DispatchMessageW', LRESULT, ctypes.POINTER(wintypes.MSG))
_LoadCursorW = _bind(user32, 'LoadCursorW', wintypes.HANDLE, wintypes.HINSTANCE, wintypes.LPCWSTR)
_CreatePopupMenu = _bind(user32, 'CreatePopupMenu', wintypes.HMENU)
_AppendMenuW = _bind(user32, 'AppendMenuW', wintypes.BOOL, wintypes.HMENU,
                     wintypes.UINT, ctypes.c_size_t, wintypes.LPCWSTR)
_TrackPopupMenu = _bind(user32, 'TrackPopupMenu', wintypes.BOOL, wintypes.HMENU,
                        wintypes.UINT, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                        wintypes.HWND, ctypes.c_void_p)
_DestroyMenu = _bind(user32, 'DestroyMenu', wintypes.BOOL, wintypes.HMENU)
_SetForegroundWindow = _bind(user32, 'SetForegroundWindow', wintypes.BOOL, wintypes.HWND)
_PostMessageW = _bind(user32, 'PostMessageW', wintypes.BOOL, wintypes.HWND,
                      wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
_IsWindowVisible = _bind(user32, 'IsWindowVisible', wintypes.BOOL, wintypes.HWND)
_IsWindow = _bind(user32, 'IsWindow', wintypes.BOOL, wintypes.HWND)
WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
_EnumWindows = _bind(user32, 'EnumWindows', wintypes.BOOL, WNDENUMPROC, wintypes.LPARAM)
_GetWindowTextW = _bind(user32, 'GetWindowTextW', ctypes.c_int, wintypes.HWND,
                        wintypes.LPWSTR, ctypes.c_int)
_GetWindowTextLengthW = _bind(user32, 'GetWindowTextLengthW', ctypes.c_int, wintypes.HWND)
_GetClassNameW = _bind(user32, 'GetClassNameW', ctypes.c_int, wintypes.HWND,
                       wintypes.LPWSTR, ctypes.c_int)
_ShowWindowAsync = _bind(user32, 'ShowWindowAsync', wintypes.BOOL, wintypes.HWND, ctypes.c_int)
_IsIconic = _bind(user32, 'IsIconic', wintypes.BOOL, wintypes.HWND)
_GetSystemMetrics = _bind(user32, 'GetSystemMetrics', ctypes.c_int, ctypes.c_int)
_EnumChildWindows = _bind(user32, 'EnumChildWindows', wintypes.BOOL, wintypes.HWND,
                          WNDENUMPROC, wintypes.LPARAM)
_SetWindowRgn = _bind(user32, 'SetWindowRgn', ctypes.c_int, wintypes.HWND,
                      wintypes.HANDLE, wintypes.BOOL)
_GetWindowLongPtrW = getattr(user32, 'GetWindowLongPtrW', user32.GetWindowLongW)
_GetWindowLongPtrW.restype = ctypes.c_longlong
_GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
_SetWindowLongPtrW = getattr(user32, 'SetWindowLongPtrW', user32.SetWindowLongW)
_SetWindowLongPtrW.restype = ctypes.c_longlong
_SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_longlong]
_GetForegroundWindow = _bind(user32, 'GetForegroundWindow', wintypes.HWND)
_GetWindow = _bind(user32, 'GetWindow', wintypes.HWND, wintypes.HWND, wintypes.UINT)
_GetWindowThreadProcessId = _bind(user32, 'GetWindowThreadProcessId', wintypes.DWORD,
                                  wintypes.HWND, ctypes.POINTER(wintypes.DWORD))
_AttachThreadInput = _bind(user32, 'AttachThreadInput', wintypes.BOOL,
                           wintypes.DWORD, wintypes.DWORD, wintypes.BOOL)
_BringWindowToTop = _bind(user32, 'BringWindowToTop', wintypes.BOOL, wintypes.HWND)
_SetActiveWindow = _bind(user32, 'SetActiveWindow', wintypes.HWND, wintypes.HWND)
_GetCurrentThreadId = _bind(ctypes.windll.kernel32, 'GetCurrentThreadId', wintypes.DWORD)

# ---- gdi32 ----
_CreateCompatibleDC = _bind(gdi32, 'CreateCompatibleDC', wintypes.HDC, wintypes.HDC)
_DeleteDC = _bind(gdi32, 'DeleteDC', wintypes.BOOL, wintypes.HDC)
_SelectObject = _bind(gdi32, 'SelectObject', wintypes.HANDLE, wintypes.HDC, wintypes.HANDLE)
_DeleteObject = _bind(gdi32, 'DeleteObject', wintypes.BOOL, wintypes.HANDLE)
_GetDIBits = _bind(gdi32, 'GetDIBits', ctypes.c_int, wintypes.HDC, wintypes.HBITMAP,
                   wintypes.UINT, wintypes.UINT, ctypes.c_void_p,
                   ctypes.POINTER(BITMAPINFO), wintypes.UINT)
_CreateRectRgn = _bind(gdi32, 'CreateRectRgn', wintypes.HANDLE,
                       ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int)
_CreateRoundRectRgn = _bind(gdi32, 'CreateRoundRectRgn', wintypes.HANDLE,
                            ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                            ctypes.c_int, ctypes.c_int)
_GetDeviceCaps = _bind(gdi32, 'GetDeviceCaps', ctypes.c_int, wintypes.HDC, ctypes.c_int)
_GetWindowRgn = _bind(user32, 'GetWindowRgn', ctypes.c_int, wintypes.HWND, wintypes.HANDLE)
_GetRgnBox = _bind(gdi32, 'GetRgnBox', ctypes.c_int, wintypes.HANDLE,
                   ctypes.POINTER(wintypes.RECT))

# ---- GDI+ ----
_GdiplusStartup = _bind(gdiplus, 'GdiplusStartup', ctypes.c_int,
                        ctypes.POINTER(ctypes.c_size_t),
                        ctypes.POINTER(GdiplusStartupInput), ctypes.c_void_p)
_GdipCreateBitmapFromScan0 = _bind(gdiplus, 'GdipCreateBitmapFromScan0', ctypes.c_int,
                                   ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                   ctypes.c_int, ctypes.c_void_p,
                                   ctypes.POINTER(ctypes.c_void_p))
_GdipCreateBitmapFromFile = _bind(gdiplus, 'GdipCreateBitmapFromFile', ctypes.c_int,
                                  wintypes.LPCWSTR, ctypes.POINTER(ctypes.c_void_p))
_GdipDisposeImage = _bind(gdiplus, 'GdipDisposeImage', ctypes.c_int, ctypes.c_void_p)
_GdipGetImageWidth = _bind(gdiplus, 'GdipGetImageWidth', ctypes.c_int, ctypes.c_void_p,
                           ctypes.POINTER(ctypes.c_uint))
_GdipGetImageHeight = _bind(gdiplus, 'GdipGetImageHeight', ctypes.c_int, ctypes.c_void_p,
                            ctypes.POINTER(ctypes.c_uint))
_GdipGetImageGraphicsContext = _bind(gdiplus, 'GdipGetImageGraphicsContext', ctypes.c_int,
                                     ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p))
_GdipDeleteGraphics = _bind(gdiplus, 'GdipDeleteGraphics', ctypes.c_int, ctypes.c_void_p)
_GdipGraphicsClear = _bind(gdiplus, 'GdipGraphicsClear', ctypes.c_int,
                           ctypes.c_void_p, ctypes.c_uint)
_GdipSetSmoothingMode = _bind(gdiplus, 'GdipSetSmoothingMode', ctypes.c_int,
                              ctypes.c_void_p, ctypes.c_int)
_GdipSetInterpolationMode = _bind(gdiplus, 'GdipSetInterpolationMode', ctypes.c_int,
                                  ctypes.c_void_p, ctypes.c_int)
_GdipSetPixelOffsetMode = _bind(gdiplus, 'GdipSetPixelOffsetMode', ctypes.c_int,
                                ctypes.c_void_p, ctypes.c_int)
_GdipSetTextRenderingHint = _bind(gdiplus, 'GdipSetTextRenderingHint', ctypes.c_int,
                                  ctypes.c_void_p, ctypes.c_int)
_GdipDrawImageRectI = _bind(gdiplus, 'GdipDrawImageRectI', ctypes.c_int,
                            ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int,
                            ctypes.c_int, ctypes.c_int, ctypes.c_int)
_GdipCreateSolidFill = _bind(gdiplus, 'GdipCreateSolidFill', ctypes.c_int,
                             ctypes.c_uint, ctypes.POINTER(ctypes.c_void_p))
_GdipDeleteBrush = _bind(gdiplus, 'GdipDeleteBrush', ctypes.c_int, ctypes.c_void_p)
_GdipCreatePen1 = _bind(gdiplus, 'GdipCreatePen1', ctypes.c_int, ctypes.c_uint,
                        ctypes.c_float, ctypes.c_int, ctypes.POINTER(ctypes.c_void_p))
_GdipDeletePen = _bind(gdiplus, 'GdipDeletePen', ctypes.c_int, ctypes.c_void_p)
_GdipCreatePath = _bind(gdiplus, 'GdipCreatePath', ctypes.c_int, ctypes.c_int,
                        ctypes.POINTER(ctypes.c_void_p))
_GdipDeletePath = _bind(gdiplus, 'GdipDeletePath', ctypes.c_int, ctypes.c_void_p)
_GdipAddPathArc = _bind(gdiplus, 'GdipAddPathArc', ctypes.c_int, ctypes.c_void_p,
                        ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_float,
                        ctypes.c_float, ctypes.c_float)
_GdipAddPathPolygon = _bind(gdiplus, 'GdipAddPathPolygon', ctypes.c_int, ctypes.c_void_p,
                            ctypes.POINTER(ctypes.c_float), ctypes.c_int)
_GdipClosePathFigure = _bind(gdiplus, 'GdipClosePathFigure', ctypes.c_int, ctypes.c_void_p)
_GdipFillPath = _bind(gdiplus, 'GdipFillPath', ctypes.c_int, ctypes.c_void_p,
                      ctypes.c_void_p, ctypes.c_void_p)
_GdipDrawPath = _bind(gdiplus, 'GdipDrawPath', ctypes.c_int, ctypes.c_void_p,
                      ctypes.c_void_p, ctypes.c_void_p)
_GdipCreateFontFamilyFromName = _bind(gdiplus, 'GdipCreateFontFamilyFromName', ctypes.c_int,
                                      wintypes.LPCWSTR, ctypes.c_void_p,
                                      ctypes.POINTER(ctypes.c_void_p))
_GdipDeleteFontFamily = _bind(gdiplus, 'GdipDeleteFontFamily', ctypes.c_int, ctypes.c_void_p)
_GdipCreateFont = _bind(gdiplus, 'GdipCreateFont', ctypes.c_int, ctypes.c_void_p,
                        ctypes.c_float, ctypes.c_int, ctypes.c_int,
                        ctypes.POINTER(ctypes.c_void_p))
_GdipDeleteFont = _bind(gdiplus, 'GdipDeleteFont', ctypes.c_int, ctypes.c_void_p)
_GdipCreateStringFormat = _bind(gdiplus, 'GdipCreateStringFormat', ctypes.c_int,
                                ctypes.c_int, wintypes.WORD,
                                ctypes.POINTER(ctypes.c_void_p))
_GdipDeleteStringFormat = _bind(gdiplus, 'GdipDeleteStringFormat', ctypes.c_int,
                                ctypes.c_void_p)
_GdipSetStringFormatAlign = _bind(gdiplus, 'GdipSetStringFormatAlign', ctypes.c_int,
                                  ctypes.c_void_p, ctypes.c_int)
_GdipSetStringFormatLineAlign = _bind(gdiplus, 'GdipSetStringFormatLineAlign', ctypes.c_int,
                                      ctypes.c_void_p, ctypes.c_int)
_GdipSetStringFormatTrimming = _bind(gdiplus, 'GdipSetStringFormatTrimming', ctypes.c_int,
                                     ctypes.c_void_p, ctypes.c_int)
_GdipSetStringFormatFlags = _bind(gdiplus, 'GdipSetStringFormatFlags', ctypes.c_int,
                                  ctypes.c_void_p, ctypes.c_int)
_GdipMeasureString = _bind(gdiplus, 'GdipMeasureString', ctypes.c_int, ctypes.c_void_p,
                           wintypes.LPCWSTR, ctypes.c_int, ctypes.c_void_p,
                           ctypes.POINTER(RectF), ctypes.c_void_p,
                           ctypes.POINTER(RectF), ctypes.POINTER(ctypes.c_int),
                           ctypes.POINTER(ctypes.c_int))
_GdipDrawString = _bind(gdiplus, 'GdipDrawString', ctypes.c_int, ctypes.c_void_p,
                        wintypes.LPCWSTR, ctypes.c_int, ctypes.c_void_p,
                        ctypes.POINTER(RectF), ctypes.c_void_p, ctypes.c_void_p)
_GdipCreateHBITMAPFromBitmap = _bind(gdiplus, 'GdipCreateHBITMAPFromBitmap', ctypes.c_int,
                                     ctypes.c_void_p, ctypes.POINTER(wintypes.HBITMAP),
                                     ctypes.c_uint)


def _startup_gdiplus():
    token = ctypes.c_size_t()
    data = GdiplusStartupInput(1, None, False, False)
    if _GdiplusStartup(ctypes.byref(token), ctypes.byref(data), None) != 0:
        raise OSError('GDI+ 没能启动')
    return token


def _check(status, what):
    if status != 0:
        raise OSError('GDI+ %s 失败（%d）' % (what, status))


def enable_dpi_awareness():
    """按物理像素作图。必须在建第一个窗口之前调用。"""
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)   # PER_MONITOR_AWARE_V2 的近亲
        return
    except Exception:
        pass
    try:
        ctypes.windll.user32.SetProcessDPIAware()
    except Exception:
        pass


def display_scale():
    dc = _GetDC(None)
    try:
        dpi = _GetDeviceCaps(dc, 88) or 96       # LOGPIXELSX
    finally:
        _ReleaseDC(None, dc)
    return max(1.0, round(dpi / 96.0, 3))


def apply_scale(scale):
    """把 CSS 尺寸换算成物理像素：字要清，就得按屏幕真实像素画。"""
    global SCALE, W, H, PAD, BUBBLE_PAD_X, BUBBLE_PAD_Y, BUBBLE_RADIUS
    global TAIL_H, PET_BOTTOM, PET_H, MAX_BUBBLE_H, TEXT_SIZE

    SCALE = scale

    def px(value):
        return max(1, int(round(value * scale)))

    W = px(CSS_W)
    PAD = px(CSS_PAD)
    BUBBLE_PAD_X = px(CSS_BUBBLE_PAD_X)
    BUBBLE_PAD_Y = px(CSS_BUBBLE_PAD_Y)
    BUBBLE_RADIUS = px(CSS_BUBBLE_RADIUS)
    TAIL_H = px(CSS_TAIL_H)
    PET_BOTTOM = px(CSS_PET_BOTTOM)
    PET_H = px(CSS_PET_H)
    MAX_BUBBLE_H = px(CSS_MAX_BUBBLE_H)
    TEXT_SIZE = round(CSS_TEXT_SIZE * scale * 4) / 4.0
    H = PAD + TAIL_H + PET_H + PET_BOTTOM


def state_path():
    base = os.environ.get('APPDATA') or os.path.expanduser('~')
    folder = os.path.join(base, 'manman-health')
    try:
        os.makedirs(folder, exist_ok=True)
    except Exception:
        return os.path.join(os.path.expanduser('~'), '.manman-health-pet.json')
    return os.path.join(folder, 'pet.json')


def load_state():
    try:
        with open(state_path(), 'r', encoding='utf-8') as handle:
            return json.load(handle)
    except Exception:
        return {}


def save_state(data):
    try:
        with open(state_path(), 'w', encoding='utf-8') as handle:
            json.dump(data, handle)
    except Exception:
        pass


def log_error(where, error):
    """出错写一份日志，桌宠是 pythonw 起的，没有控制台可看。"""
    try:
        folder = os.path.dirname(state_path())
        with open(os.path.join(folder, 'pet-error.log'), 'a', encoding='utf-8') as handle:
            handle.write('%s  %s: %s\n' % (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), where, error))
    except Exception:
        pass


TRACE_AT = [0.0]


def trace(msg):
    """临时排查用：设了 MMH_TRACE 才写时间轴，正常跑什么都不做。"""
    if not os.environ.get('MMH_TRACE'):
        return
    try:
        folder = os.path.dirname(state_path())
        if not TRACE_AT[0]:
            TRACE_AT[0] = time.time()
        with open(os.path.join(folder, 'pet-trace.log'), 'a', encoding='utf-8') as handle:
            handle.write('%6dms  %s\n' % (int((time.time() - TRACE_AT[0]) * 1000), msg))
    except Exception:
        pass


def region_box(hwnd):
    """读回窗口当前的区域范围，用来确认 SetWindowRgn 有没有真的生效。"""
    hrgn = _CreateRectRgn(0, 0, 1, 1)
    try:
        kind = _GetWindowRgn(hwnd, hrgn)
        if kind == 0:
            return 'none'
        box = wintypes.RECT()
        _GetRgnBox(hrgn, ctypes.byref(box))
        return '%dx%d@%d,%d' % (box.right - box.left, box.bottom - box.top, box.left, box.top)
    finally:
        _DeleteObject(hrgn)


def find_browser():
    """找一个能开「无界面外壳」窗口的 Chromium 内核浏览器。"""
    env = os.environ
    if env.get('MMH_BROWSER') and os.path.exists(env['MMH_BROWSER']):
        return env['MMH_BROWSER']
    candidates = [
        os.path.join(env.get('ProgramFiles(x86)', ''), 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        os.path.join(env.get('ProgramFiles', ''), 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        os.path.join(env.get('LOCALAPPDATA', ''), 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        os.path.join(env.get('ProgramFiles', ''), 'Google', 'Chrome', 'Application', 'chrome.exe'),
        os.path.join(env.get('ProgramFiles(x86)', ''), 'Google', 'Chrome', 'Application', 'chrome.exe'),
        os.path.join(env.get('LOCALAPPDATA', ''), 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ]
    for path in candidates:
        if path and os.path.exists(path):
            return path
    return None


def focus_window(hwnd):
    """把窗口提到最前。

    系统有「前台锁」：不是前台的进程直接 SetForegroundWindow 会被忽略。
    先把自己的线程挂到当前前台窗口的输入队列上，调用就合法了。
    """
    restore_window(hwnd)
    owner = _GetForegroundWindow()
    mine = _GetCurrentThreadId()
    other = _GetWindowThreadProcessId(owner, None) if owner else 0
    attached = False
    if other and other != mine:
        attached = bool(_AttachThreadInput(mine, other, True))
    try:
        _BringWindowToTop(hwnd)
        _SetForegroundWindow(hwnd)
        _SetActiveWindow(hwnd)
    finally:
        if attached:
            _AttachThreadInput(mine, other, False)


def restore_window(hwnd, tries=12):
    """把最小化的窗口叫回来。

    ShowWindowAsync 只是把请求投进对方的消息队列，立刻 SetWindowPos 仍然作用在
    最小化状态上（位置会被忽略、窗口继续缩在任务栏）。所以这里轮询等它真的恢复。
    """
    for _ in range(tries):
        if not _IsIconic(hwnd):
            return True
        _ShowWindow(hwnd, 9)        # SW_RESTORE
        _ShowWindowAsync(hwnd, 9)   # 跨进程窗口，异步那条路更稳
        time.sleep(0.15)
    return not _IsIconic(hwnd)


def window_title(hwnd):
    length = _GetWindowTextLengthW(hwnd)
    if length <= 0:
        return ''
    buf = ctypes.create_unicode_buffer(length + 1)
    _GetWindowTextW(hwnd, buf, length + 1)
    return buf.value


def _app_windows(include_hidden=False):
    """所有正在显示健康日志的窗口（应用窗口和普通标签页都算）。"""
    hits = []

    def walk(hwnd, _):
        if not include_hidden and not _IsWindowVisible(hwnd):
            return True
        title = window_title(hwnd)
        if '慢慢健康' not in title:
            return True
        cls = ctypes.create_unicode_buffer(128)
        _GetClassNameW(hwnd, cls, 128)
        if not cls.value.startswith('Chrome_WidgetWin'):
            return True
        hits.append(hwnd)
        return True

    callback = WNDENUMPROC(walk)
    _EnumWindows(callback, 0)
    return hits


def find_app_window():
    """完整页面：标题里没有小窗标记的那个。"""
    for hwnd in _app_windows():
        if PANEL_MARK not in window_title(hwnd):
            return hwnd
    return None


def find_panel_window(include_hidden=False):
    for hwnd in _app_windows(include_hidden):
        if PANEL_MARK in window_title(hwnd):
            return hwnd
    return None


def chrome_frames():
    """所有 Chromium 的顶层窗口，不看标题、不看可见性。

    认新窗口只能靠这个：页面还没跑起来时标题是文件路径（甚至空），
    按「慢慢健康 · 小窗」找要等网页加载完，那几百毫秒里大窗口已经亮着了。
    Edge 的应用窗口都是 Chrome_WidgetWin_1、没有属主；Chrome_WidgetWin_0
    是拼字、提示之类的辅助窗口，一律排除。
    """
    hits = []

    def walk(hwnd, _):
        cls = ctypes.create_unicode_buffer(128)
        _GetClassNameW(hwnd, cls, 128)
        if cls.value != 'Chrome_WidgetWin_1':
            return True
        if _GetWindow(hwnd, GW_OWNER):
            return True
        hits.append(hwnd)
        return True

    callback = WNDENUMPROC(walk)
    _EnumWindows(callback, 0)
    return hits


def panel_region(ix, iy, width, height, radius=0):
    """小窗的可见区域：内容区那一块，四角可以带圆角。

    区域之外不是「黑色」而是洞——不绘制、鼠标直接穿到桌面。
    """
    if radius > 0:
        d = radius * 2
        return _CreateRoundRectRgn(ix, iy, ix + width, iy + height, d, d)
    return _CreateRectRgn(ix, iy, ix + width, iy + height)


def hide_region():
    """1×1 的区域：窗口还在屏幕上、照常排版，但一个像素都看不见。"""
    return _CreateRectRgn(0, 0, 1, 1)


def content_box(hwnd):
    """量出网页内容区在窗口里的位置和大小。

    Chromium 的标题栏是它自己画在客户区里的，改窗口样式去不掉；
    但网页内容单独放在 Chrome_RenderWidgetHostHWND 里，量这个子窗口
    就知道标题栏和边框一共占了多少，后面按它裁。
    """
    frame = wintypes.RECT()
    if not _GetWindowRect(hwnd, ctypes.byref(frame)):
        return None, None
    found = []

    def walk(child, _):
        buf = ctypes.create_unicode_buffer(128)
        _GetClassNameW(child, buf, 128)
        if buf.value == 'Chrome_RenderWidgetHostHWND':
            box = wintypes.RECT()
            if _GetWindowRect(child, ctypes.byref(box)) and box.right > box.left:
                found.append((box.left - frame.left, box.top - frame.top,
                              box.right - box.left, box.bottom - box.top))
        return True

    callback = WNDENUMPROC(walk)
    _EnumChildWindows(hwnd, callback, 0)
    size = (frame.right - frame.left, frame.bottom - frame.top)
    return size, (found[0] if found else None)


def shape_panel(hwnd, width, height):
    """把窗口的客户区调到 width×height，返回内容区相对窗口左上角的偏移。

    只调尺寸、不裁形：裁形要等窗口挪到最终位置之后再做，否则用户会看见它
    在左上角整块一闪再跳过去。

    改窗口尺寸那一下，Chromium 会重建渲染子窗口，紧接着的测量常常量不到
    （子窗口短暂不存在或宽度为 0）。所以这里不能「量不到就放弃」，要等一等
    再量；真的量不到，就按最后一次量到的边框厚度和刚设的尺寸算。
    """
    inset = None
    for _ in range(10):
        frame_size, box = content_box(hwnd)
        if box:
            ix, iy, iw, ih = box
            inset = (ix, iy)
            if (iw, ih) == (width, height):
                break
            _SetWindowPos(hwnd, None, 0, 0,
                          width + (frame_size[0] - iw), height + (frame_size[1] - ih),
                          SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE)
        time.sleep(0.12)
    return inset


def round_rect(path, x, y, w, h, r):
    d = r * 2
    _GdipAddPathArc(path, x, y, d, d, 180, 90)
    _GdipAddPathArc(path, x + w - d, y, d, d, 270, 90)
    _GdipAddPathArc(path, x + w - d, y + h - d, d, d, 0, 90)
    _GdipAddPathArc(path, x, y + h - d, d, d, 90, 90)
    _GdipClosePathFigure(path)


class Pet(object):
    def __init__(self):
        self.state = load_state()
        self.token = _startup_gdiplus()
        self.hwnd = None
        self.hbmp = None
        self.mask = None
        self.images = {}
        self.sizes = {}
        self.scene = 'doctor'
        self.text = ''
        self.h = H
        self.bubble_h = 0
        self.topmost = bool(self.state.get('topmost', True))
        self.last_fired = ''
        self.idle_ticks = 0
        self.in_menu = False
        self.drag_origin = None
        self.moved = False
        self.panel_hwnd = None
        self.panel_inset = None
        self.panel_size = None
        self.panel_at = None
        self.panel_hidden_at = 0.0      # 上次收起的时刻，用来判断留着的那块还新不新
        self.settle_until = 0.0         # 新窗口摆好后盯到什么时候（Edge 会回写位置）

        self._make_fonts()
        self._create_window()
        self._load_image('doctor')
        self.redraw()

    # ---------------- 字体 ----------------

    def _make_fonts(self):
        family = ctypes.c_void_p()
        for name in ('Microsoft YaHei UI', 'Microsoft YaHei', 'SimSun', 'Arial'):
            if _GdipCreateFontFamilyFromName(name, None, ctypes.byref(family)) == 0:
                break
        if not family.value:
            raise OSError('一个能用的字体都没有')
        self.family = family

        self.font = ctypes.c_void_p()
        _check(_GdipCreateFont(family, TEXT_SIZE, 0, UNIT_PIXEL, ctypes.byref(self.font)),
               '创建字体')

        fmt = ctypes.c_void_p()
        _GdipCreateStringFormat(0, 0, ctypes.byref(fmt))
        _GdipSetStringFormatAlign(fmt, 0)
        _GdipSetStringFormatLineAlign(fmt, 0)
        _GdipSetStringFormatTrimming(fmt, TRIM_ELLIPSIS)
        _GdipSetStringFormatFlags(fmt, 0)
        self.fmt = fmt

        brush = ctypes.c_void_p()
        _GdipCreateSolidFill(INK, ctypes.byref(brush))
        self.ink_brush = brush

    # ---------------- 窗口 ----------------

    def _create_window(self):
        hinst = ctypes.windll.kernel32.GetModuleHandleW(None)
        hinst = wintypes.HINSTANCE(hinst)
        self._wndproc = WNDPROC(self._on_message)
        cls = WNDCLASSW()
        cls.style = 0
        cls.lpfnWndProc = self._wndproc
        cls.cbClsExtra = 0
        cls.cbWndExtra = 0
        cls.hInstance = hinst
        cls.hIcon = None
        cls.hCursor = None          # 不设光标，鼠标进窗口保持系统箭头
        cls.hbrBackground = None
        cls.lpszMenuName = None
        cls.lpszClassName = 'ManmanPetWindow'
        _RegisterClassW(ctypes.byref(cls))

        x, y = self._initial_position()
        self.hwnd = _CreateWindowExW(
            WS_EX_LAYERED | WS_EX_TOOLWINDOW | (WS_EX_TOPMOST if self.topmost else 0),
            'ManmanPetWindow', '卡皮小医生', WS_POPUP, x, y, W, H,
            None, None, hinst, None)
        if not self.hwnd:
            raise OSError('窗口建不起来')
        _ShowWindow(self.hwnd, 8)  # SW_SHOWNA：不抢焦点
        _SetTimer(self.hwnd, 1, 15000, None)
        _SetTimer(self.hwnd, 2, 600, None)  # 先打个招呼

    def _initial_position(self):
        # 记的是底边不是顶边：气泡长短会改窗口高度，底边稳住人物才不会跳
        screen_w = _GetSystemMetrics(0)
        screen_h = _GetSystemMetrics(1)
        x = self.state.get('x')
        if not isinstance(x, int):
            x = screen_w - W - 60
        bottom = self.state.get('bottom')
        if not isinstance(bottom, int):
            legacy = self.state.get('y')
            bottom = legacy + H if isinstance(legacy, int) else screen_h - 40
        x = max(0, min(x, screen_w - W))
        bottom = max(H, min(bottom, screen_h))
        return x, bottom - H

    def _load_image(self, scene):
        if scene in self.images:
            return self.images[scene]
        name = SCENES.get(scene)
        path = os.path.join(ASSETS, name) if name else None
        image = None
        if path and os.path.exists(path):
            ptr = ctypes.c_void_p()
            if _GdipCreateBitmapFromFile(path, ctypes.byref(ptr)) == 0 and ptr.value:
                width, height = ctypes.c_uint(), ctypes.c_uint()
                _GdipGetImageWidth(ptr, ctypes.byref(width))
                _GdipGetImageHeight(ptr, ctypes.byref(height))
                self.sizes[scene] = (width.value, height.value)
                image = ptr
        self.images[scene] = image
        return image

    def _rect(self):
        box = wintypes.RECT()
        _GetWindowRect(self.hwnd, ctypes.byref(box))
        return box.left, box.top, box.right, box.bottom

    # ---------------- 画面 ----------------

    def redraw(self):
        bubble_h = int(self._measure_bubble())
        total = PAD + bubble_h + (TAIL_H if bubble_h else 0) + PET_H + PET_BOTTOM
        self.bubble_h = bubble_h
        if total != self.h:
            # 底边钉住、气泡往上长：人物在屏幕上不跟着跳。
            # 用实际窗口矩形算底边，不拿 self.h 反推——差一点点会越积越偏。
            left, top, _, bottom = self._rect()
            _SetWindowPos(self.hwnd, None, left, max(0, bottom - total), W, total,
                          SWP_NOZORDER | SWP_NOACTIVATE)
            self.h = total

        surface, bmp = self._new_canvas()
        try:
            _GdipGraphicsClear(surface, 0x00000000)
            _GdipSetSmoothingMode(surface, SMOOTHING_ANTIALIAS)
            _GdipSetInterpolationMode(surface, INTERP_HIGH_QUALITY_BICUBIC)
            _GdipSetPixelOffsetMode(surface, PIXEL_OFFSET_HIGH_QUALITY)
            _GdipSetTextRenderingHint(surface, TEXT_HINT_ANTIALIAS)
            self._draw_bubble(surface)
            self._draw_pet(surface)
        finally:
            _GdipDeleteGraphics(surface)

        hbmp = wintypes.HBITMAP()
        _check(_GdipCreateHBITMAPFromBitmap(bmp, ctypes.byref(hbmp), 0), '转位图')
        _GdipDisposeImage(bmp)

        if self.hbmp:
            _DeleteObject(self.hbmp)
        self.hbmp = hbmp
        self._blit(hbmp)
        self._rebuild_mask(hbmp)

    def _new_canvas(self, height=None):
        bmp = ctypes.c_void_p()
        _check(_GdipCreateBitmapFromScan0(W, height or self.h, 0, PIXEL_FORMAT_ARGB,
                                          None, ctypes.byref(bmp)), '建画布')
        surface = ctypes.c_void_p()
        _check(_GdipGetImageGraphicsContext(bmp, ctypes.byref(surface)), '取画布')
        return surface, bmp

    def _measure_bubble(self):
        """单独量一次文字高度，用来决定窗口多高。"""
        if not self.text:
            return 0
        surface, bmp = self._new_canvas(MAX_BUBBLE_H + BUBBLE_PAD_Y * 2)
        try:
            _GdipSetTextRenderingHint(surface, TEXT_HINT_ANTIALIAS)
            _, height = self._bubble_metrics(surface)
        finally:
            _GdipDeleteGraphics(surface)
            _GdipDisposeImage(bmp)
        return height

    def _bubble_metrics(self, surface):
        text_w = W - PAD * 2 - BUBBLE_PAD_X * 2
        rect = RectF(PAD + BUBBLE_PAD_X, PAD + BUBBLE_PAD_Y, text_w, MAX_BUBBLE_H)
        box = RectF()
        _GdipMeasureString(surface, self.text, -1, self.font, ctypes.byref(rect),
                           self.fmt, ctypes.byref(box), None, None)
        height = box.Height + BUBBLE_PAD_Y * 2
        height = max(TEXT_SIZE + BUBBLE_PAD_Y * 2, min(height, MAX_BUBBLE_H))
        return text_w, int(round(height))

    def _draw_bubble(self, surface):
        if not self.text:
            return
        text_w, height = W - PAD * 2 - BUBBLE_PAD_X * 2, self.bubble_h
        left, top = PAD, PAD
        right, bottom = W - PAD, PAD + height

        path = ctypes.c_void_p()
        _check(_GdipCreatePath(FILL_MODE_WINDING, ctypes.byref(path)), '建气泡')
        try:
            round_rect(path, left, top, right - left, bottom - top, BUBBLE_RADIUS)
            cx = (left + right) / 2.0
            tail = (ctypes.c_float * 6)(cx - 8, bottom - 1, cx + 8, bottom - 1,
                                        cx - 2, bottom + TAIL_H)
            _GdipAddPathPolygon(path, tail, 3)

            fill = ctypes.c_void_p()
            _GdipCreateSolidFill(BUBBLE_FILL, ctypes.byref(fill))
            _GdipFillPath(surface, fill, path)
            _GdipDeleteBrush(fill)

            pen = ctypes.c_void_p()
            _GdipCreatePen1(BUBBLE_LINE, 1.2, UNIT_PIXEL, ctypes.byref(pen))
            _GdipDrawPath(surface, pen, path)
            _GdipDeletePen(pen)
        finally:
            _GdipDeletePath(path)

        rect = RectF(left + BUBBLE_PAD_X, top + BUBBLE_PAD_Y, text_w,
                     height - BUBBLE_PAD_Y * 2 + 2)
        _GdipDrawString(surface, self.text, -1, self.font, ctypes.byref(rect),
                        self.fmt, self.ink_brush)

    def _draw_pet(self, surface):
        image = self._load_image(self.scene)
        if not image:
            return
        src_w, src_h = self.sizes.get(self.scene, (PET_H, PET_H))
        width = max(1, int(round(src_w * PET_H / float(src_h or PET_H))))
        x = (W - width) // 2
        y = self.h - PET_BOTTOM - PET_H
        _GdipDrawImageRectI(surface, image, x, y, width, PET_H)

    def _blit(self, hbmp):
        x, y = self._rect()[:2]
        screen_dc = _GetDC(None)
        mem_dc = _CreateCompatibleDC(screen_dc)
        old = _SelectObject(mem_dc, hbmp)
        try:
            size = wintypes.SIZE(W, self.h)
            src = wintypes.POINT(0, 0)
            dst = wintypes.POINT(x, y)
            blend = BLENDFUNCTION(0, 0, 255, 1)
            ok = _UpdateLayeredWindow(self.hwnd, screen_dc, ctypes.byref(dst),
                                      ctypes.byref(size), mem_dc, ctypes.byref(src),
                                      0, ctypes.byref(blend), ULW_ALPHA)
            if not ok:
                sys.stderr.write('UpdateLayeredWindow 失败 error=%d\n'
                                 % ctypes.get_last_error())
        finally:
            _SelectObject(mem_dc, old)
            _DeleteDC(mem_dc)
            _ReleaseDC(None, screen_dc)

    def _rebuild_mask(self, hbmp):
        """把 alpha 抄一份出来，判断鼠标是不是落在人物身上。"""
        mem_dc = _CreateCompatibleDC(None)
        info = BITMAPINFO()
        info.bmiHeader.biSize = ctypes.sizeof(BITMAPINFOHEADER)
        info.bmiHeader.biWidth = W
        info.bmiHeader.biHeight = -self.h
        info.bmiHeader.biPlanes = 1
        info.bmiHeader.biBitCount = 32
        info.bmiHeader.biCompression = 0
        buf = ctypes.create_string_buffer(W * self.h * 4)
        got = _GetDIBits(mem_dc, hbmp, 0, self.h, buf, ctypes.byref(info), 0)
        _DeleteDC(mem_dc)
        self.mask = bytearray(buf.raw[3::4]) if got else None

    def _hit(self, screen_x, screen_y):
        if not self.mask:
            return True
        left, top = self._rect()[:2]
        cx, cy = screen_x - left, screen_y - top
        if 0 <= cx < W and 0 <= cy < self.h:
            return self.mask[cy * W + cx] > 30
        return False

    # ---------------- 说话 ----------------

    def say(self, text, scene=None):
        self.text = text
        if scene:
            self.scene = scene
        self.redraw()

    def greet(self):
        hour = datetime.now().hour
        if hour < 11:
            self.say('早上好。今天也慢慢来，先记一条就好。', 'meal')
        elif hour < 14:
            self.say('中午了。午饭吃了什么？', 'meal')
        elif hour < 19:
            self.say('下午好。坐久了记得起来走两步。', 'doctor')
        elif hour < 23:
            self.say('晚上好。今天记了几条了？', 'doctor')
        else:
            self.say('夜深了，早点睡吧。', 'sleep')

    # ---------------- 定时 ----------------

    def _on_timer(self, timer_id):
        if timer_id == 3:
            hwnd = self.panel_hwnd
            if not hwnd or time.time() > self.settle_until:
                _KillTimer(self.hwnd, 3)
                return
            if _IsWindowVisible(hwnd):
                self._place_panel(hwnd)
            return
        if timer_id == 2:
            _KillTimer(self.hwnd, 2)
            self.say('我是卡皮巴拉小医生，今天身体觉得如何？', 'doctor')
            return
        now = datetime.now()
        key = now.strftime('%H:%M')
        if key != self.last_fired and key in REMINDERS:
            scene, text = REMINDERS[key]
            self.last_fired = key
            self.say(text, scene)
        self.idle_ticks += 1
        if self.idle_ticks >= 16 and not self.in_menu:   # 约 4 分钟
            self.idle_ticks = 0
            if random.random() < 0.7:
                self.say(random.choice(IDLE_LINES), 'doctor')

    # ---------------- 打开页面 ----------------

    def open_app(self):
        hwnd = find_app_window()
        if hwnd:
            restore_window(hwnd)
            _SetForegroundWindow(hwnd)
            self.say('已经开着啦，把它提到前面了。', 'doctor')
            return

        browser = find_browser()
        if not browser:
            self.say('没找到浏览器，双击项目里的 index.html 吧。', 'doctor')
            return

        url = app_url()

        # 只传 --app。带上 --window-position 时 Edge 会把新窗口丢成最小化，
        # 位置改为窗口出来以后自己摆。
        before = set(_app_windows())
        try:
            subprocess.Popen([browser, '--app=' + url], cwd=ROOT, close_fds=True)
        except Exception:
            self.say('打不开浏览器，双击 index.html 试试。', 'doctor')
            return

        for _ in range(16):
            time.sleep(0.25)
            fresh = set(_app_windows()) - before
            if fresh:
                self._place_app(fresh.pop())
                return

    def _open_app_safe(self):
        """点一下就要有反应：出错在气泡里说，别让异常静默吞掉这次点击。"""
        try:
            self.open_app()
        except Exception as error:
            log_error('open_app', error)
            self.say('没能打开日志，双击项目里的 index.html 也可以。', 'doctor')

    def _place_app(self, hwnd):
        screen_w = _GetSystemMetrics(0)
        screen_h = _GetSystemMetrics(1)
        width = min(screen_w - 40, max(int(900 * SCALE), int(screen_w * 0.84)))
        height = min(screen_h - 40, max(int(640 * SCALE), int(screen_h * 0.88)))
        x = (screen_w - width) // 2
        y = max(0, (screen_h - height) // 2 - 10)
        # Edge 会记住上次的窗口状态，常见是压成最小化；先真恢复再摆位
        restore_window(hwnd)
        # 先顶到最前再取消置顶：光靠 SetForegroundWindow 常被系统拦下来
        _SetWindowPos(hwnd, wintypes.HWND(-1), x, y, width, height, SWP_SHOWWINDOW)
        _SetWindowPos(hwnd, wintypes.HWND(-2), 0, 0, 0, 0,
                      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        _SetForegroundWindow(hwnd)

    # ---------------- 桌面小窗 ----------------
    #
    # 点一下人物就贴着它弹出一块小窗。窗口是同一个 Edge 应用窗口，只是打开时
    # 带 panel=1、并且把 Chromium 自己画的标题栏用窗口区域裁掉——裁掉的地方
    # 是洞，鼠标直接穿过去，不是看不见的死区。

    def panel_window(self, include_hidden=False):
        """当前这块小窗的窗口句柄：先认缓存的那个，再按标题找。"""
        hwnd = self.panel_hwnd
        if hwnd and _IsWindow(hwnd):
            if include_hidden or _IsWindowVisible(hwnd):
                return hwnd
        return find_panel_window(include_hidden)

    def open_panel(self):
        hwnd = self.panel_window(include_hidden=True)
        if hwnd and not _IsWindowVisible(hwnd) and \
                time.time() - self.panel_hidden_at > PANEL_KEEP_SECONDS:
            # 收起来放久了：页面里那份数据可能已经和别处对不上（另一个窗口刚记过）。
            # 真关掉重开一次——重开是全新的一扇，加载过程被 1×1 区域藏着，看不见。
            self.close_panel(discard=True)
            hwnd = None
        if hwnd:
            # 收起来的那块（还留着）或者已经开着的，先露出来再摆位。
            # 露之前先裁成 1×1：Chromium 每次显示/还原都会把自己的圆角区域盖回来，
            # 那一下量到的是一块没裁形的方窗口，先藏住再摆，用户看不到这道中间态。
            if not _IsWindowVisible(hwnd):
                _SetWindowRgn(hwnd, hide_region(), True)
            _ShowWindow(hwnd, 5)        # SW_SHOW
            restore_window(hwnd)
            self._place_panel(hwnd)
            focus_window(hwnd)
            return

        browser = find_browser()
        if not browser:
            self.say('没找到浏览器，双击项目里的 index.html 吧。', 'doctor')
            return

        url = app_url('?panel=1#/home')

        width = int(PANEL_CSS_W * SCALE)
        height = int(PANEL_CSS_H * SCALE)
        known = set(chrome_frames())        # 打开之前就在的窗口，别认错
        try:
            # 后面三条：小窗加载时是「停在屏幕外」的，默认会被浏览器当成被遮挡，
            # 渲染进程被降到 1fps，露出来的头几百毫秒就是一块空白。关掉这套让路
            # 逻辑，页面照常逐帧画，挪到位时第一帧已经是内容。
            subprocess.Popen([browser, '--app=' + url,
                              '--window-size=%d,%d' % (width, height),
                              '--disable-features=CalculateNativeWinOcclusion',
                              '--disable-backgrounding-occluded-windows',
                              '--disable-renderer-backgrounding'],
                             cwd=ROOT, close_fds=True)
        except Exception:
            self.say('打不开浏览器，双击 index.html 试试。', 'doctor')
            return

        # 认窗口不能看标题。实测：点击后约 8ms 窗口就建好（还藏着），80ms 内容区
        # 就能量，但网页要 700ms 左右才画出第一帧；标题这时还是 URL 编码的文件路径。
        # 所以认「新冒出来的 Chromium 顶层窗口」，一见着（哪怕它还藏着）就裁成 1×1：
        # 窗口仍然可见、仍然排版着色，只是屏幕上只有 1 个像素。
        # 不能改成挪到屏幕外或者 SW_HIDE：Chromium 判定窗口被遮挡/隐藏就停止排版，
        # 内容区量出来是空的，裁形和摆位都会失败。
        hwnd = None
        strays = []                         # 顺带藏起来的别的窗口，回头放出来
        deadline = time.time() + 15
        while time.time() < deadline:
            for cand in chrome_frames():
                if cand in known:
                    continue
                _SetWindowRgn(cand, hide_region(), True)
                if hwnd is None:
                    hwnd = cand
                    trace('见到新窗口 %s，区域=%s' % (cand, region_box(cand)))
                elif cand != hwnd and cand not in strays:
                    strays.append(cand)
            if hwnd:
                break
            time.sleep(0.004)
        if not hwnd:
            # 没认出新窗口（例如浏览器把请求交给了已经开着的标签页），退回按标题找
            hwnd = find_panel_window()
            if hwnd:
                _SetWindowRgn(hwnd, hide_region(), True)
        if not hwnd:
            self.say('小窗没能打开，试试右键打开完整页面。', 'doctor')
            return

        # 窗口第一次被看见的那一刻必须已经有内容：网页要几百毫秒才排出第一帧，
        # 这中间窗口只要真露在屏幕上，就是一块空白面板——用户说的那下「闪」。
        # 做法：先把窗口摆到最终的位置和尺寸，却用一个 1×1 的窗口区域把它裁掉。
        # 屏幕上只剩一个像素，Chromium 仍把它当「在场」（窗口矩形压在桌面上，
        # 不算被遮挡），照常逐帧排版着色；等页面把标题改成带「小窗」的——那是它
        # 真画完一帧之后才做的——再把区域换成真正的圆角内容区，一帧到位。
        # 不能改成「挪到屏幕外」：实测那样 Chromium 会把渲染进程降频，露出来反而空白。
        target = self._panel_target()
        guess_x = int(PANEL_INSET_GUESS[0] * SCALE)
        guess_y = int(PANEL_INSET_GUESS[1] * SCALE)
        _SetWindowPos(hwnd, None, target[0] - guess_x, target[1] - guess_y,
                      width + guess_x * 2, height + guess_y + guess_x,
                      SWP_NOZORDER | SWP_NOACTIVATE)

        size = box = None
        ready_at = resized_at = 0.0
        opened_at = time.time()
        beat = 0.0
        while time.time() - opened_at < 4.0:
            # 每轮补一次：Chromium 在显示、改尺寸时会把自己的圆角区域盖回来
            _SetWindowRgn(hwnd, hide_region(), True)
            size, box = content_box(hwnd)
            title = window_title(hwnd)
            if time.time() >= beat:
                beat = time.time() + 0.5
                trace('等：box=%s 可见=%s 标题=%r' % (box, _IsWindowVisible(hwnd), title))
            if box and size:
                # 边框厚度 = 窗口 - 内容区，按它把窗口调成「内容正好是目标尺寸」
                fx, fy = size[0] - box[2], size[1] - box[3]
                # 差一两个像素不重设：每次改尺寸都要重排重绘，多改一次就多一次空白
                if abs(box[2] - width) > 2 or abs(box[3] - height) > 2:
                    _SetWindowPos(hwnd, None, 0, 0, width + fx, height + fy,
                                  SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE)
                    resized_at = time.time()
            if not ready_at and PANEL_MARK in title:
                ready_at = time.time()
            # 改完尺寸要重排重绘，标题就绪后再留一帧，露出来看到的才是新画面
            if ready_at and time.time() >= max(ready_at, resized_at) + 0.10:
                break
            if not ready_at and time.time() - opened_at > 1.6:
                # 标题一直不带标记（页面出错，或浏览器把请求交给了别的实例）：
                # 别让用户干等，按现在的样子露出来，位置和裁形照样是对的。
                trace('标题迟迟没来，先露出来')
                break
            time.sleep(0.01)
        trace('就绪 ready=%s box=%s' % (bool(ready_at), box))

        if box:
            self.panel_inset = (box[0], box[1])
            self.panel_size = (width, height)
            # 露之前就把形裁好：露出来的那一帧直接是最终的样子，不带标题栏
            _SetWindowRgn(hwnd, panel_region(box[0], box[1], width, height,
                                             int(PANEL_RADIUS * SCALE)), True)
            self._place_panel(hwnd)
        else:
            # 内容区一直量不到（页面没起来）：按估计的厚度露一块出来，
            # 顶多露一条标题栏，总比「点了没反应」强，用户还能关掉重开。
            trace('内容区没量到，按估计露出来')
            _SetWindowRgn(hwnd, panel_region(guess_x, guess_y, width, height,
                                             int(PANEL_RADIUS * SCALE)), True)
            self.panel_hwnd = hwnd
        trace('摆位完成，可见=%s 区域=%s' % (_IsWindowVisible(hwnd), region_box(hwnd)))
        focus_window(hwnd)
        # 同时开窗的巧合下可能多藏了一个别人的窗口，不是这块小窗就撤掉那片区域
        for other in strays:
            if other != hwnd and _IsWindow(other) and PANEL_MARK not in window_title(other):
                _SetWindowRgn(other, None, True)
        # 窗口加载完的那几百毫秒里，Edge 还会把它记住的窗口位置写回来、也会把
        # 自己的圆角区域盖回来。隔 40ms 看几眼，飘了就摆回去。
        self.settle_until = time.time() + 1.5
        _SetTimer(self.hwnd, 3, 40, None)

    def _panel_target(self):
        """小窗优先摆桌宠左边，其次是右边，两边都放不下才落到上方。"""
        width = int(PANEL_CSS_W * SCALE)
        height = int(PANEL_CSS_H * SCALE)
        gap = int(PANEL_GAP * SCALE)
        margin = int(8 * SCALE)
        screen_w = _GetSystemMetrics(0)
        screen_h = _GetSystemMetrics(1)
        left, top, right, bottom = self._rect()
        x, y = left - gap - width, bottom - height
        if x < margin:
            x = right + gap
            if x + width > screen_w - margin:
                x, y = right - width, top - gap - height
        x = max(margin, min(x, screen_w - width - margin))
        y = max(margin, min(y, screen_h - height - margin))
        return x, y

    def _place_panel(self, hwnd, force=False):
        """把窗口摆到桌宠旁边，并裁成只剩网页内容。位置已经对了就什么都不做。"""
        width = int(PANEL_CSS_W * SCALE)
        height = int(PANEL_CSS_H * SCALE)
        x, y = self._panel_target()
        if force or self.panel_inset is None or self.panel_size != (width, height):
            # 要改尺寸就先裁成 1×1：调尺寸的过程中窗口会闪过各种中间宽度
            if _IsWindowVisible(hwnd):
                _SetWindowRgn(hwnd, hide_region(), True)
            inset = shape_panel(hwnd, width, height)
            if inset is None:
                return False
            self.panel_inset = inset
            self.panel_size = (width, height)
        ix, iy = self.panel_inset
        # 比的是窗口现在的位置，不是上次记下的位置：Edge 会在窗口加载完之后
        # 把它自己记住的位置写回来，缓存里那份「我已经摆好了」会骗到自己。
        frame = wintypes.RECT()
        _GetWindowRect(hwnd, ctypes.byref(frame))
        if force or (frame.left, frame.top) != (x - ix, y - iy):
            _SetWindowPos(hwnd, None, x - ix, y - iy, 0, 0,
                          SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE)
        # 跟着桌宠的置顶状态：小窗是它的附件，被别的窗口压住就等于没弹出来。
        # 系统有前台锁，SetForegroundWindow 常被拒，置顶这条更可靠。
        _SetWindowPos(hwnd, wintypes.HWND(-1 if self.topmost else -2), 0, 0, 0, 0,
                      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        # 位置落定了才把真面目露出来：裁掉标题栏，剩下的区域就是网页内容。
        # 四角带圆角，和站内的卡片同一个语气；裁掉的洞鼠标直接穿过去，
        # 不是看不见的死区。每次摆位都重设一遍——Chromium 在还原窗口时
        # 会顺手把自己的区域写回来，只设一次会被它覆盖成方的。
        _SetWindowRgn(hwnd, panel_region(ix, iy, width, height,
                                         int(PANEL_RADIUS * SCALE)), True)
        self.panel_at = (x, y)
        self.panel_hwnd = hwnd
        return True

    def follow_panel(self):
        """桌宠被拖动时小窗跟着走，两者不会分家。"""
        hwnd = self.panel_hwnd or find_panel_window()
        if not hwnd or not _IsWindowVisible(hwnd):
            self.panel_at = None
            return
        self._place_panel(hwnd)

    def close_panel(self, discard=False):
        """收起小窗：窗口留着，只是藏起来，再点一下能立刻露出来。

        discard=True 才真的关掉（退出桌宠时用）。留着的好处是省掉一次
        「开浏览器 → 加载页面 → 裁形 → 摆位」，再点就是瞬间出现、不闪。
        """
        hwnd = self.panel_window(include_hidden=True)
        if not hwnd:
            self.panel_at = None
            self.panel_hwnd = None
            return False
        if discard:
            _PostMessageW(hwnd, 0x0010, 0, 0)   # WM_CLOSE
            # 等它真的消失再返回。窗口关到一半时可见性和标题都还在，这时候再点
            # 一次桌宠会走「已经开着」那条路把它摆回去，看起来就是点了没反应。
            for _ in range(15):
                time.sleep(0.1)
                if not find_panel_window(include_hidden=True):
                    break
            self.panel_inset = None
            self.panel_hwnd = None
        else:
            _ShowWindow(hwnd, 0)                # SW_HIDE
            self.panel_hwnd = hwnd
            self.panel_hidden_at = time.time()
        self.panel_at = None
        return True

    def toggle_panel(self):
        """点一下弹出来，再点一下收起来。最小化的小窗视为「没开」。"""
        hwnd = self.panel_window(include_hidden=True)
        if hwnd and _IsWindowVisible(hwnd) and not _IsIconic(hwnd):
            self.close_panel()
            return
        self.open_panel()

    def _toggle_panel_safe(self):
        try:
            self.toggle_panel()
        except Exception as error:
            log_error('toggle_panel', error)
            self.say('小窗没能打开，双击项目里的 index.html 也可以。', 'doctor')

    # ---------------- 交互 ----------------

    def _on_message(self, hwnd, msg, wparam, lparam):
        if msg == WM_NCHITTEST:
            pt = wintypes.POINT()
            _GetCursorPos(ctypes.byref(pt))
            return HTCLIENT if self._hit(pt.x, pt.y) else HTTRANSPARENT

        if msg == WM_LBUTTONDOWN:
            pt = wintypes.POINT()
            _GetCursorPos(ctypes.byref(pt))
            self.drag_origin = (pt.x, pt.y, self._rect()[:2])
            self.moved = False
            _SetCapture(hwnd)
            return 0

        if msg == WM_MOUSEMOVE:
            if self.drag_origin:
                pt = wintypes.POINT()
                _GetCursorPos(ctypes.byref(pt))
                sx, sy, (wx, wy) = self.drag_origin
                dx, dy = pt.x - sx, pt.y - sy
                if abs(dx) > 5 or abs(dy) > 5:
                    self.moved = True
                if self.moved:
                    _SetWindowPos(hwnd, None, wx + dx, wy + dy, 0, 0,
                                  SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE)
                    self.follow_panel()
            return 0

        if msg == WM_LBUTTONUP:
            _ReleaseCapture()
            if self.drag_origin and not self.moved:
                self._toggle_panel_safe()
            elif self.drag_origin:
                self._remember_position()
                self.follow_panel()
            self.drag_origin = None
            return 0

        if msg == WM_RBUTTONUP:
            self._show_menu()
            return 0

        if msg == WM_TIMER:
            if not self.in_menu:
                self._on_timer(wparam)
            return 0

        if msg == WM_DESTROY:
            self._remember_position()
            # 藏着的小窗没有主人了，顺手真关掉，别留个看不见的窗口占内存
            self.close_panel(discard=True)
            _PostQuitMessage(0)
            return 0

        return _DefWindowProcW(hwnd, msg, wparam, lparam)

    def _remember_position(self):
        left, _, _, bottom = self._rect()
        self.state['x'] = left
        self.state['bottom'] = bottom
        self.state.pop('y', None)
        self.state['topmost'] = self.topmost
        save_state(self.state)

    def _show_menu(self):
        menu = _CreatePopupMenu()
        has_panel = self.panel_window() is not None
        _AppendMenuW(menu, MF_STRING, 105, '收起桌面小窗' if has_panel else '打开桌面小窗')
        _AppendMenuW(menu, MF_STRING, 100, '打开完整页面')
        _AppendMenuW(menu, MF_STRING, 101, '换句话')
        _AppendMenuW(menu, MF_SEPARATOR, 0, None)
        for offset, (key, label) in enumerate(
                (('doctor', '医生'), ('meal', '吃饭'), ('sleep', '睡觉'), ('symptom', '不舒服'))):
            _AppendMenuW(menu, MF_STRING, 110 + offset, '换个形象：' + label)
        _AppendMenuW(menu, MF_SEPARATOR, 0, None)
        flags = MF_STRING | (MF_CHECKED if self.topmost else 0)
        _AppendMenuW(menu, flags, 120, '总在最前')
        _AppendMenuW(menu, MF_SEPARATOR, 0, None)
        _AppendMenuW(menu, MF_STRING, 130, '退出')

        pt = wintypes.POINT()
        _GetCursorPos(ctypes.byref(pt))
        self.in_menu = True
        try:
            _SetForegroundWindow(self.hwnd)
            command = _TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON,
                                      pt.x, pt.y, 0, self.hwnd, None)
            _PostMessageW(self.hwnd, WM_NULL, 0, 0)
        finally:
            self.in_menu = False
            _DestroyMenu(menu)

        if command == 100:
            self._open_app_safe()
        elif command == 105:
            self._toggle_panel_safe()
        elif command == 101:
            self.say(random.choice(IDLE_LINES), 'doctor')
        elif 110 <= command <= 113:
            key = ('doctor', 'meal', 'sleep', 'symptom')[command - 110]
            self.say(self.text or random.choice(IDLE_LINES), key)
        elif command == 120:
            self.topmost = not self.topmost
            _SetWindowPos(self.hwnd, wintypes.HWND(-1 if self.topmost else -2), 0, 0, 0, 0,
                          SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
            self._remember_position()
        elif command == 130:
            _DestroyWindow(self.hwnd)

    def run(self):
        msg = wintypes.MSG()
        while _GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            _TranslateMessage(ctypes.byref(msg))
            _DispatchMessageW(ctypes.byref(msg))


if __name__ == '__main__':
    try:
        enable_dpi_awareness()
        apply_scale(display_scale())
        Pet().run()
    except Exception as error:      # 桌宠起不来不该甩一屏红字
        sys.stderr.write('桌宠没能启动：%s\n' % error)
        raise
