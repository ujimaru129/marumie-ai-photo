#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Grain Fine：細かく控えめな粒。肌のアップ向き（Camera Raw の粒子 量 15・サイズ 15・粗さ 35。Lightroom のプリセット「MARUMIE Grain … Fine」と同じ）。
// いちばん上にレイヤー「MARUMIE Grain（Fine）」を作る（50% グレーに粒子、リニアライト 50%）。仕上げの最後にかける。
// 強さは不透明度で（50% が Lightroom と同じ、100% で 2 倍）。粒を変えるときはスマートフィルター「Camera Raw フィルター」をダブルクリック。
M.grain('Fine', 15, 15, 35);
