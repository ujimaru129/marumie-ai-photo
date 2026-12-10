"""MARUMIE AI PHOTO のアプリアイコン（案C：赤地に白い M、黒い輪、白いきらめき）を作る。
MARUMIE CAMERA のアイコンと同じ M とレンズの形・寸法（1024 の中で M は x 268〜756、y 243〜780）。
使い方: python3 scripts/make-app-icon.py   → assets/images/ の icon・android-icon-*・favicon・splash-icon を書き換える
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'images'
INK, CREAM, RED = (26, 26, 26, 255), (248, 246, 239, 255), (215, 67, 67, 255)
S = 4  # なめらかにするため4倍で描いて縮める


def mark(size, scale, m=CREAM, ring=INK, hole=RED, spark=CREAM, bg=(0, 0, 0, 0)):
    """size 四方の画像の真ん中に、マーク（1024 で描いたときの大きさ × scale）を描く"""
    N = size * S
    im = Image.new('RGBA', (N, N), bg)
    d = ImageDraw.Draw(im)
    k = N / 1024 * scale
    o = N / 2 - 512 * k  # 真ん中に置く（1024 の中心 512 を合わせる）
    oy = N / 2 - 511.5 * k
    P = lambda x, y: (o + x * k, oy + y * k)
    d.polygon([P(268, 243), P(358, 243), P(358, 780), P(268, 780)], fill=m)
    d.polygon([P(666, 243), P(756, 243), P(756, 780), P(666, 780)], fill=m)
    d.polygon([P(348, 243), P(512, 425), P(512, 560), P(358, 388), P(358, 243)], fill=m)
    d.polygon([P(676, 243), P(512, 425), P(512, 560), P(666, 388), P(666, 243)], fill=m)
    circ = lambda cx, cy, r, col: d.ellipse([*P(cx - r, cy - r), *P(cx + r, cy + r)], fill=col)
    circ(512, 604, 150, ring)
    circ(512, 604, 74, hole)
    pts = []
    for i in range(16):
        a = math.pi / 2 * (i / 4)
        r = 46 if i % 4 == 0 else (46 * 0.28 if i % 4 == 2 else 46 * 0.35)
        pts.append(P(512 + r * math.cos(a), 604 - r * math.sin(a)))
    d.polygon(pts, fill=spark)
    return im.resize((size, size), Image.LANCZOS)


# iOS / 共通のアイコン：赤地、角は四角のまま（角丸は OS がつける）。透明なしの RGB
mark(1024, 1.0, bg=RED).convert('RGB').save(OUT / 'icon.png')
# Android アダプティブアイコン：見える範囲は真ん中の 2/3 なので、マークを 2/3 に縮めて iOS と同じ見た目に
mark(1024, 2 / 3).save(OUT / 'android-icon-foreground.png')
Image.new('RGBA', (1024, 1024), RED).save(OUT / 'android-icon-background.png')
# モノクロ（テーマアイコン）：形だけ。輪の内側ときらめきは抜く
W = (255, 255, 255, 255); T = (0, 0, 0, 0)
mark(1024, 2 / 3, m=W, ring=W, hole=T, spark=W).save(OUT / 'android-icon-monochrome.png')
# ファビコンと起動画面のマーク
mark(48, 1.0, bg=RED).save(OUT / 'favicon.png')
mark(600, 1.0).crop((128, 128, 472, 472)).save(OUT / 'splash-icon.png')
print('ok')
