#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Palette Nordic Winter：冬の曇り空：淡い水色と深い青緑。
// 4 色パレット（明るい色 #EFF4F6・差し色 #9CB8C6・差し色 #335B5E・暗い色 #0D171C）に写真の色を寄せる LUT をかける。
// LUT の式は dev/make_palette_luts.py、元の LUT は assets/luts/MARUMIE_Palette_Nordic_Winter_33.cube（ほかのアプリでも使える）。
// グループ「MARUMIE Palette – Nordic Winter」の中にカラールックアップ（100%）を作る。強さはグループの不透明度で調整する。
M.palette('Nordic Winter');
