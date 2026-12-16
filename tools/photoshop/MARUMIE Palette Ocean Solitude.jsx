#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Ocean Solitude：月夜の海霧：水色と深い紺。
// 4 色パレット（明るい色 #EAF3F5・差し色 #78B0BE・差し色 #244A73・暗い色 #07111F）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Ocean_Solitude_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Ocean Solitude」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Ocean Solitude');
