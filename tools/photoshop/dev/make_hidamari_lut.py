# MARUMIE Hidamari（陽だまり）の 3D LUT を作る。
# 昼の室内・夕方の窓の光に合わせた、フィルム風の仕上げ。
#   黒を少し浮かせ、白は少し抑える／影は青緑、中間は黄み、ハイライトは少し冷たい白
#   彩度は少し下げ、黄・オレンジは控えめ、緑は青緑へ寄せる（肌の赤みは残す）
# 使い方: python3 make_hidamari_lut.py <出力フォルダ>
#   → MARUMIE_Hidamari_33.cube と MARUMIE_Hidamari_65.cube を書き出す
import sys
import numpy as np

# 明るさのカーブ（入力 → 出力）。黒 0.115（29/255）、白 0.895（228/255）
TONE = [(0.0, 0.115), (0.10, 0.150), (0.25, 0.250), (0.50, 0.470), (0.75, 0.730), (0.90, 0.845), (1.0, 0.895)]

def tone(x):
    xs, ys = np.array(TONE).T
    # 区分的エルミート（単調）でなめらかにつなぐ
    d = np.diff(ys) / np.diff(xs)
    m = np.zeros_like(ys)
    m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 / (1 / d[:-1] + 1 / d[1:]), 0)
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xs, x, side='right') - 1, 0, len(xs) - 2)
    h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h
    return (ys[i] * (2*t**3 - 3*t**2 + 1) + h * m[i] * (t**3 - 2*t**2 + t)
            + ys[i + 1] * (-2*t**3 + 3*t**2) + h * m[i + 1] * (t**3 - t**2))

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def bump(h, center, width):
    """色相 h（度）が center に近いほど 1、width 離れると 0。"""
    d = np.abs((h - center + 180) % 360 - 180)
    return smooth(width, 0, d)

def grade(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    # 色の向き（色相）と強さ
    u = rgb - l[..., None]
    hue = np.degrees(np.arctan2(np.sqrt(3) * (g - b), 2 * r - g - b)) % 360

    # 1) 色相ごとの彩度と、緑 → 青緑の回転
    sat = 0.86 + 0.0 * hue
    sat = sat - 0.14 * bump(hue, 55, 35)      # 黄・オレンジ（壁の日なた・木）を控えめに
    sat = sat - 0.16 * bump(hue, 115, 45)     # 緑を控えめに
    sat = sat + 0.10 * bump(hue, 200, 40)     # 青緑・青は残す（服・影の色）
    sat = sat + 0.12 * bump(hue, 355, 30)     # 赤（さくらんぼ・唇）は残す
    sat = sat + 0.04 * bump(hue, 25, 15)      # 肌の色相は下げすぎない
    rot = np.radians(14 * bump(hue, 115, 50))  # 緑を青緑側へ
    k = np.ones(3) / np.sqrt(3)
    cos, sin = np.cos(rot)[..., None], np.sin(rot)[..., None]
    u = u * cos + np.cross(k, u) * sin        # 灰色の軸のまわりに回す（u は k と直交）
    rgb = l[..., None] + u * sat[..., None]

    # 2) 明るさのカーブ（各チャンネル）
    rgb = tone(np.clip(rgb, 0, 1))

    # 3) スプリットトーン（出力の明るさで重みをつける）
    lo = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    ws = smooth(0.42, 0.12, lo)                       # 影
    wm = smooth(0.20, 0.45, lo) * smooth(0.82, 0.58, lo)  # 中間
    wh = smooth(0.70, 0.88, lo)                       # ハイライト
    rgb = rgb + ws[..., None] * np.array([-0.024, 0.006, 0.022])
    rgb = rgb + wm[..., None] * np.array([0.010, 0.002, -0.030])
    rgb = rgb + wh[..., None] * np.array([-0.018, 0.004, 0.010])
    rgb = rgb + np.array([-0.006, 0.0, 0.0])          # 全体の赤を少し抜く
    return np.clip(rgb, 0, 1)

def write_cube(path, n, title):
    x = np.linspace(0, 1, n)
    b, g, r = np.meshgrid(x, x, x, indexing='ij')     # .cube は赤がいちばん速く変わる
    out = grade(np.stack([r, g, b], -1)).reshape(-1, 3)
    with open(path, 'w') as f:
        f.write(f'TITLE "{title}"\n# MARUMIE Hidamari: daylight interior / golden hour film finish\n')
        f.write(f'LUT_3D_SIZE {n}\nDOMAIN_MIN 0.0 0.0 0.0\nDOMAIN_MAX 1.0 1.0 1.0\n')
        for v in out:
            f.write(f'{v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')

if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else '.'
    for n in (33, 65):
        write_cube(f'{d}/MARUMIE_Hidamari_{n}.cube', n, 'MARUMIE Hidamari')
