# MARUMIE Palette（映画のワンシーン風の 4 色パレット 10 種）の 3D LUT を作る。
# ユーザーが見せたパレット画像（明るい色・暖かい差し色・冷たい差し色・暗い色の 4 色）を、写真の色に寄せる仕上げにする。
#   1) 黒は「暗い色」、白は「明るい色」になるように、チャンネルごとに直線で置きかえる（フィルムのように黒が少し浮き、白が少し落ちる）
#   2) 差し色 2 つは、その色の明るさのあたりの中間調に、その色の色み（色 − 灰色）を足す（カラーグレーディングのホイールと同じ考え方）
#   3) 彩度を少しだけ下げて、パレットの色を目立たせる
#   モノクロ（Silver Gelatin）は、明るさを 4 つの灰色をなめらかにつなぐ曲線で置きかえる
# 使い方: python3 make_palette_luts.py <出力フォルダ> [サイズ（33）]
import os, sys
import numpy as np

# 名前, 明るい色, 暖かい差し色, 冷たい差し色, 暗い色, モノクロか
PALETTES = [
    ('Tokyo Midnight',  'F4E6D2', 'E59654', '1F6E6A', '0A1114', False),
    ('California Haze', 'FCE3C4', 'E08266', '6A587B', '181722', False),
    ('Hong Kong 1962',  'F7DFC2', 'B23532', '265952', '120A0A', False),
    ('Parisian Dawn',   'F8F2EC', 'D6A4A8', '5E758E', '171C24', False),
    ('Desert Gold',     'FAF0DC', 'E2AF6F', '9E5B34', '1A130F', False),
    ('Seoul Afterglow', 'F2EDF6', 'D47B9E', '3A589C', '0C1020', False),
    ('Nordic Winter',   'EFF4F6', '9CB8C6', '335B5E', '0D171C', False),
    ('Roman Afternoon', 'FAF1E1', 'D97B54', '5E6B47', '1C1612', False),
    ('Ocean Solitude',  'EAF3F5', '78B0BE', '244A73', '07111F', False),
    ('Silver Gelatin',  'F4F3EE', 'BAB8B1', '545558', '0D0E10', True),
]
TINT = 0.28      # 差し色の強さ（色み × この値 を、その明るさの中間調に足す）
WIDTH = 0.22     # 差し色が効く明るさの幅
SAT = 0.94       # 全体の彩度

def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float64) / 255
def lum(x): return x[..., 0] * 0.2126 + x[..., 1] * 0.7152 + x[..., 2] * 0.0722

def pchip(xs, ys, x):
    """単調な 3 次補間（行き過ぎない）"""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    h = np.diff(xs); d = np.diff(ys) / h
    m = np.zeros_like(ys)
    for k in range(1, len(xs) - 1):
        if d[k - 1] * d[k] > 0:
            w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]
            m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = (x - xs[i]) / h[i]
    h00, h10, h01, h11 = 2*t**3 - 3*t**2 + 1, t**3 - 2*t**2 + t, -2*t**3 + 3*t**2, t**3 - t**2
    return h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1]

def grade(rgb, pal):
    _, H, A, C, S, mono = pal
    H, A, C, S = map(hexrgb, (H, A, C, S))
    L = lum(rgb)
    if mono:
        xs = [0, 0.30, 0.72, 1]
        return np.clip(np.stack([pchip(xs, [S[k], C[k], A[k], H[k]], L) for k in range(3)], -1), 0, 1)
    out = S + (H - S) * rgb                       # 黒 → 暗い色、白 → 明るい色
    for P in (C, A):
        w = np.exp(-((L - lum(P)) / WIDTH) ** 2)[..., None]
        out = out + TINT * w * (P - lum(P))       # 差し色の色み（色 − 灰色）を、その明るさのあたりに足す
    l2 = lum(out)[..., None]
    out = l2 + (out - l2) * SAT
    return np.clip(out, 0, 1)

def write_cube(path, title, n, pal):
    x = np.linspace(0, 1, n)
    b, g, r = np.meshgrid(x, x, x, indexing='ij')         # 赤がいちばん速く変わる
    out = grade(np.stack([r, g, b], -1).reshape(-1, 3), pal)
    with open(path, 'w') as f:
        f.write(f'TITLE "{title}"\n# MARUMIE Palette: 4-color film palette grade (tools/photoshop/dev/make_palette_luts.py)\n')
        f.write(f'LUT_3D_SIZE {n}\nDOMAIN_MIN 0.0 0.0 0.0\nDOMAIN_MAX 1.0 1.0 1.0\n')
        for v in out: f.write(f'{v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')

def slug(name): return 'MARUMIE_Palette_' + name.replace(' ', '_')

if __name__ == '__main__':
    out = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 33
    os.makedirs(out, exist_ok=True)
    for p in PALETTES:
        write_cube(f'{out}/{slug(p[0])}_{n}.cube', 'MARUMIE Palette ' + p[0], n, p)
    print('ok', len(PALETTES))
