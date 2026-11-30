# -*- coding: utf-8 -*-
"""把 fig-*.svg 转成 2 倍分辨率 PNG（Edge 无头模式；Edge 无权限写项目目录，故先写临时目录再搬回）"""
import re, glob, os, shutil, subprocess, tempfile

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.gettempdir()

def shot(svg):
    s = open(svg, encoding="utf-8").read()
    w, h = re.search(r'width="(\d+)" height="(\d+)"', s).groups()
    html = svg.replace(".svg", ".html")
    with open(html, "w", encoding="utf-8") as f:
        f.write('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}'
                f'img{{display:block}}</style><img src="%s" width="%s" height="%s">' % (os.path.basename(svg), w, h))
    dst = os.path.join(TMP, "shot_" + os.path.basename(svg)[:-4] + ".png")
    url = "file:///" + html.replace("\\", "/").replace(" ", "%20")
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
                    "--user-data-dir=" + os.path.join(TMP, "edgeprof"),
                    "--force-device-scale-factor=2", "--screenshot=" + dst,
                    "--window-size=%s,%s" % (w, h), url], capture_output=True)
    if os.path.exists(dst):
        shutil.move(dst, svg.replace(".svg", ".png"))
        print("PNG", os.path.basename(svg).replace(".svg", ".png"), w, "x", h)
    else:
        print("FAIL", svg)

for f in sorted(glob.glob(os.path.join(HERE, "fig-*.svg"))):
    shot(f)
