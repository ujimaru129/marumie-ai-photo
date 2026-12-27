#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Color Cast（背景）：背景の色かぶりだけを直す。人物の色は変えない。
// そのまま実行すると、背景の中の白・グレーの所を自動で探して基準にする。白かグレーのはずの所を囲んでから実行すると、そこを基準にする。
// 明るさは変わらない。強さはグループの不透明度で（最初は 85%）。
M.colorCast('bg');
