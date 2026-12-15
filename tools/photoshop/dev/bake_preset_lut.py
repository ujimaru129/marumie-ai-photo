# Lightroom / Camera Raw のプリセット（.xmp）を、Camera Raw の計算そのままで 3D LUT に焼き込む（Mac・Photoshop が必要）。
# 書き出し済みの sRGB 画像にかけたときの色を、ほかのシステム（アプリ・Python など）で再現するためのもの。
#   1) 65³ のすべての色を 3×3 のかたまりで並べた 16bit の画像を作る（並びはアプリの帯と同じ：行 = G、列 = B×65 + R）
#   2) Photoshop で開いて sRGB を割り当て、Camera Raw フィルターの XMPp にプリセットを渡す（粒子は 0 にする：LUT では表せない）
#   3) かたまりの真ん中の色を読んで、.cube（33・65）とアプリ用の帯 PNG（33³ を 1089×33）に書き出す
# 位置で変わる処理（粒子・テクスチャ・明瞭度など）は 0 にしてから焼く。ほかに位置で変わる処理が残っていないか、かたまりの中がそろっているかで確かめる。
# 富士などのカメラプロファイルは Raw にしか効かないので、LUT には入らない（書き出し済みの画像にかけたときの色になる）。
# 使い方: python3 bake_preset_lut.py <プリセット.xmp> <名前（例 MARUMIE_Cinema）> <.cube の出力フォルダ> <PNG の出力フォルダ> [作業フォルダ]
import os, re, subprocess, sys, tempfile
import numpy as np
from PIL import Image

N, K = 65, 3
LOCAL_KEYS = ('GrainAmount', 'Texture', 'Clarity2012', 'Dehaze', 'PostCropVignetteAmount', 'GlowAmount')
W, H = N * N * K, N * K

def bake(preset, work):
    x = np.linspace(0, 1, N)
    g, b, r = np.meshgrid(x, x, x, indexing='ij')
    grid = np.stack([r, g, b], -1).reshape(N, N * N, 3)
    img = np.repeat(np.repeat(grid, K, 0), K, 1)
    open(f'{work}/in.raw', 'wb').write(np.round(img * 65535).astype('>u2').tobytes())
    s = open(preset, encoding='utf-8').read()
    # 位置で変わる処理（粒子・テクスチャ・明瞭度・かすみ・周辺光量・グロー）は LUT にできないので 0 にする
    for k in LOCAL_KEYS:
        s = re.sub(rf'crs:{k}="[^"]*"', f'crs:{k}="0"', s)
    open(f'{work}/preset.xmp', 'w', encoding='utf-8').write(s)
    js = f'''app.displayDialogs=DialogModes.NO; var B='{work}/';
var f=new File(B+'preset.xmp'); f.encoding='UTF-8'; f.open('r'); var xmp=f.read(); f.close();
var o=new RawFormatOpenOptions(); o.width={W}; o.height={H}; o.channelNumber=3; o.bitsPerChannel=16; o.byteOrder=ByteOrder.MACOS; o.interleaveChannels=true; o.headerSize=0; o.retainHeader=false;
var d=app.open(new File(B+'in.raw'), o); d.changeMode(ChangeMode.RGB); d.colorProfileName='sRGB IEC61966-2.1';
var a=new ActionDescriptor(); a.putString(charIDToTypeID('XMPp'), xmp); executeAction(stringIDToTypeID('Adobe Camera Raw Filter'), a, DialogModes.NO);
var so=new RawSaveOptions(); so.alphaChannels=false; so.spotColors=false; d.saveAs(new File(B+'out.raw'), so, true); d.close(SaveOptions.DONOTSAVECHANGES); 'ok';'''
    open(f'{work}/bake.jsx', 'w', encoding='utf-8').write(js)
    r = subprocess.run(['osascript', '-e', 'with timeout of 600 seconds',
                        '-e', f'tell application id "com.adobe.Photoshop" to do javascript (read POSIX file "{work}/bake.jsx" as «class utf8»)',
                        '-e', 'end timeout'], capture_output=True, text=True)
    if r.stdout.strip() != 'ok': raise SystemExit('Photoshop: ' + r.stdout + r.stderr)
    out = np.frombuffer(open(f'{work}/out.raw', 'rb').read(), '>u2').reshape(H, W, 3).astype(float)
    blk = out.reshape(N, K, N * N, K, 3)
    spread = (blk.max((1, 3)) - blk.min((1, 3))).max()
    # ハイライト・シャドウ・白・黒（PV2012）は周りの明るさで少し効き方が変わるので、8bit で 4 レベルまでは許す
    if spread > 1024: raise SystemExit(f'かたまりの中の色がそろっていない（{spread / 257:.1f} レベル）：位置で変わる処理が入っている')
    if spread > 1: print(f'注意：かたまりの中で最大 {spread / 257:.1f} レベルの差（周りの明るさで効き方が変わる処理）')
    return (out[1::K, 1::K] / 65535.0).reshape(N, N, N, 3)      # [g][b][r]

def write_cube(lut, path, title):
    n = lut.shape[0]
    with open(path, 'w') as f:
        f.write(f'TITLE "{title}"\n# baked from the Lightroom preset with Camera Raw (sRGB in/out, grain excluded)\n')
        f.write(f'LUT_3D_SIZE {n}\nDOMAIN_MIN 0.0 0.0 0.0\nDOMAIN_MAX 1.0 1.0 1.0\n')
        for v in lut.transpose(1, 0, 2, 3).reshape(-1, 3):          # [b][g][r]：赤がいちばん速く変わる
            f.write(f'{v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')

if __name__ == '__main__':
    preset, name, cube_dir, png_dir = sys.argv[1:5]
    work = sys.argv[5] if len(sys.argv) > 5 else tempfile.mkdtemp()
    os.makedirs(work, exist_ok=True)
    lut = bake(preset, work)
    l33 = lut[::2, ::2, ::2]                                         # 65 の格子を 1 つおき = 33 の格子
    write_cube(lut, f'{cube_dir}/{name}_65.cube', name.replace('_', ' '))
    write_cube(l33, f'{cube_dir}/{name}_33.cube', name.replace('_', ' '))
    strip = np.round(l33.reshape(33, 33 * 33, 3) * 255).astype(np.uint8)   # [g][b*33+r]
    Image.fromarray(strip, 'RGB').save(f'{png_dir}/{name}.png', optimize=True)
    print('ok', name, lut.shape)
