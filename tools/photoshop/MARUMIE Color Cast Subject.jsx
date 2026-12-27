#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Color Cast（人物）：人物の色かぶりだけを直す。背景の色は変えない。
// そのまま実行すると、肌の色を自動で探して、自然な肌の色合いに寄せる。基準にしたい肌（ほおなど）を囲んでから実行すると、そこを基準にする。
// 明るさは変わらない。強さはグループの不透明度で（最初は 85%）。
M.colorCast('subj');
