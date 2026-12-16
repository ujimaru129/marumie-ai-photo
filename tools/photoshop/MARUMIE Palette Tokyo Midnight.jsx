#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Tokyo Midnight：雨の夜の街灯：暖かいオレンジと深い青緑。
// 4 色パレット（明るい色 #F4E6D2・差し色 #E59654・差し色 #1F6E6A・暗い色 #0A1114）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Tokyo_Midnight_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Tokyo Midnight」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Tokyo Midnight');
