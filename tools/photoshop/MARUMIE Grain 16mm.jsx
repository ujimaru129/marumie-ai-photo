#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Grain 16mm：粗くて強い粒（Camera Raw の粒子 量 60・サイズ 55・粗さ 70。Lightroom のプリセット「MARUMIE Grain … 16mm」と同じ）。
// いちばん上にレイヤー「MARUMIE Grain（16mm）」を作る（50% グレーに粒子、リニアライト 50%）。仕上げの最後にかける。
// 強さは不透明度で（50% が Lightroom と同じ、100% で 2 倍）。粒を変えるときはスマートフィルター「Camera Raw フィルター」をダブルクリック。
M.grain('16mm', 60, 55, 70);
