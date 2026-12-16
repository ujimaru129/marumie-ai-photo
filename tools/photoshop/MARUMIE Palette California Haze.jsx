#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette California Haze：夕方の海岸：オレンジの光と紫の影。
// 4 色パレット（明るい色 #FCE3C4・差し色 #E08266・差し色 #6A587B・暗い色 #181722）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_California_Haze_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – California Haze」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('California Haze');
