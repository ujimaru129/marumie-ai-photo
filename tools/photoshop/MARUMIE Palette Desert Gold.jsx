#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Desert Gold：砂漠の光：アイボリーと琥珀・ブロンズ。
// 4 色パレット（明るい色 #FAF0DC・差し色 #E2AF6F・差し色 #9E5B34・暗い色 #1A130F）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Desert_Gold_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Desert Gold」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Desert Gold');
