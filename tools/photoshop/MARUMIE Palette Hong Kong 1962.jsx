#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Hong Kong 1962：電球の廊下：赤と翡翠色の影。
// 4 色パレット（明るい色 #F7DFC2・差し色 #B23532・差し色 #265952・暗い色 #120A0A）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Hong_Kong_1962_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Hong Kong 1962」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Hong Kong 1962');
