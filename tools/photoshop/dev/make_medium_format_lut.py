# MARUMIE Medium Format（中判の空気感）の 3D LUT を作る。
# 参考：GFX50S II ＋ GF55mm F1.7 の自然光の写真 4 枚（ユーザーが見せたもの。リポジトリには入れない）を数値で読み取った。
#   黒は (6,17,7) 前後まで緑に浮く／白は 225 前後で止まる（飛ばさない）／明るい所ほど色が抜ける
#   緑は黄緑がなく、青緑寄り（Lab の色相 145〜150 度・彩度 14 前後）で暗い
#   空は紫みのない水色（色相 215 度・彩度 21 前後）。枯れ葉・木の暖色は色相を変えずに残す
# 計算は Lab（D65）。暖色（肌・枯れ葉）には影の緑を弱くかけて、肌が緑に転ばないようにする。
# 使い方: python3 make_medium_format_lut.py <出力フォルダ>   → MARUMIE_Medium_Format_33.cube と _65.cube
import sys
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from make_hidamari_lut import smooth, bump
from make_palette_luts import pchip

XYZ = np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]])
WHITE = XYZ.sum(1)

def to_lab(rgb):
    lin = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
    t = lin @ XYZ.T / WHITE
    f = np.where(t > .008856, np.cbrt(t), 7.787 * t + 16 / 116)
    return 116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])

def to_rgb(L, a, b):
    fy = (L + 16) / 116
    f = np.stack([fy + a / 500, fy, fy - b / 200], -1)
    t = np.where(f > .206893, f ** 3, (f - 16 / 116) / 7.787)
    lin = np.clip(t * WHITE @ np.linalg.inv(XYZ).T, 0, 1)
    return np.where(lin <= .0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - .055)

# 明るさ（Lab の L）：黒 4.5、影は少し沈め、中間はそのまま、白 90 でゆるく止める
TONE_X = [0, 10, 25, 50, 75, 90, 100]
TONE_Y = [4.5, 10, 22, 47, 71.5, 83.5, 90]

# ポートレート用（2026-12-30）：明るい肌の色を抜かない（元の版は明るい所ほど色を抜くので、白い肌が灰色っぽくなる）。
# 肌を少しだけ明るく、黄みの強い影は少し赤み側へ。黒の浮きと緑かぶりは弱め、白は 240 前後まで使う
TONE_Y_PORTRAIT = [3, 9.5, 23.5, 50, 75.5, 87.5, 94]

def grade_portrait(rgb): return grade(rgb, True)

def grade(rgb, portrait=False):
    L, a, b = to_lab(np.clip(rgb, 0, 1))
    C, h = np.hypot(a, b), np.degrees(np.arctan2(b, a)) % 360
    colored = smooth(3, 14, C)                                   # ほぼ灰色の所では色相の処理をしない
    warm = smooth(80, 35, np.abs((h - 48 + 180) % 360 - 180)) * smooth(2, 9, C)   # 淡い肌にも効かせる
    green, sky = bump(h, 128, 52) * colored, bump(h, 268, 62) * colored

    dh = 20 * bump(h, 118, 45) - 54 * bump(h, 278, 60)           # 黄緑 → 青緑、青 → 水色
    sat = 0.84 - 0.44 * green - 0.10 * sky + 0.08 * warm
    C2 = C * sat
    C2 = np.where(C2 > 18, 18 + 26 * (1 - np.exp(-(C2 - 18) / 26)), C2)   # 強い色ほど抑える（色飽和をなめらかに）
    fade = 0.55 * (1 - 0.9 * warm) if portrait else 0.55
    C2 = C2 * (1 - fade * smooth(78, 100, L))                    # 明るい所ほど色を抜く
    if portrait:
        C2 = C2 * (1 + 0.14 * warm + 0.45 * warm * smooth(80, 94, L))   # 白く飛びかけた肌ほど色を戻す
        dh = dh - 8 * bump(h, 74, 26)                            # 黄みの強い肌を少し赤み側へ
    h2 = np.radians(h + dh * colored)

    L2 = pchip(TONE_X, TONE_Y_PORTRAIT if portrait else TONE_Y, np.clip(L, 0, 100))
    if portrait: L2 = L2 + 1.8 * warm * smooth(35, 60, L2) * smooth(92, 75, L2)   # 肌を少しだけ明るく
    L2 = L2 - 5.0 * green * smooth(4, 30, C) * smooth(8, 30, L2)  # 緑を深く
    L2 = L2 + 4.0 * sky * smooth(10, 45, C) * smooth(20, 45, L2)  # 青は重くしない

    keep = 1 - 0.95 * warm
    shadow, mid = smooth(48, 8, L2), smooth(8, 35, L2) * smooth(88, 55, L2)
    ta = -4.0 * shadow * keep - 2.2 * mid * keep - 0.9 * keep
    tb = 2.0 * shadow * keep + 0.6 * mid
    if portrait: ta, tb = ta * 0.6, tb * 0.6
    ta, tb = ta * smooth(-6, 6, L2), tb * smooth(-6, 6, L2)
    return np.clip(to_rgb(L2, C2 * np.cos(h2) + ta, C2 * np.sin(h2) + tb), 0, 1)

def write_cube(path, n, title='MARUMIE Medium Format', grade=grade):
    x = np.linspace(0, 1, n)
    b, g, r = np.meshgrid(x, x, x, indexing='ij')                # .cube は赤がいちばん速く変わる
    out = grade(np.stack([r, g, b], -1)).reshape(-1, 3)
    with open(path, 'w') as f:
        f.write(f'TITLE "{title}"\n# tools/photoshop/dev/make_medium_format_lut.py\n')
        f.write(f'LUT_3D_SIZE {n}\nDOMAIN_MIN 0.0 0.0 0.0\nDOMAIN_MAX 1.0 1.0 1.0\n')
        for v in out: f.write(f'{v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')

if __name__ == '__main__':
    for n in (33, 65):
        write_cube(f'{sys.argv[1]}/MARUMIE_Medium_Format_{n}.cube', n)
        write_cube(f'{sys.argv[1]}/MARUMIE_Medium_Format_Portrait_{n}.cube', n, 'MARUMIE Medium Format Portrait', grade_portrait)
