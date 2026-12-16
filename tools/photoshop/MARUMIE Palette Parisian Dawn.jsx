#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Parisian Dawn：朝の霧：くすんだローズと青灰。
// 4 色パレット（明るい色 #F8F2EC・差し色 #D6A4A8・差し色 #5E758E・暗い色 #171C24）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Parisian_Dawn_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Parisian Dawn」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Parisian Dawn');
