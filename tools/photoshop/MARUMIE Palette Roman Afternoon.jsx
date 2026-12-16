#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Roman Afternoon：夏の午後：テラコッタとオリーブ。
// 4 色パレット（明るい色 #FAF1E1・差し色 #D97B54・差し色 #5E6B47・暗い色 #1C1612）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Roman_Afternoon_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Roman Afternoon」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Roman Afternoon');
