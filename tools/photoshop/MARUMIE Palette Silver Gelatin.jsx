#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Silver Gelatin：モノクロ：銀塩プリントのような白黒。
// 4 色パレット（明るい色 #F4F3EE・差し色 #BAB8B1・差し色 #545558・暗い色 #0D0E10）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Silver_Gelatin_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Silver Gelatin」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Silver Gelatin');
