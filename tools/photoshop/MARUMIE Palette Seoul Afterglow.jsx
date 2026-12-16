#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Seoul Afterglow：雨の夜のネオン：ローズとコバルト。
// 4 色パレット（明るい色 #F2EDF6・差し色 #D47B9E・差し色 #3A589C・暗い色 #0C1020）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Seoul_Afterglow_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Seoul Afterglow」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Seoul Afterglow');
