#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Grain Film 400：ふつうのフィルムの粒（Camera Raw の粒子 量 25・サイズ 25・粗さ 50。Lightroom のプリセット「MARUMIE Grain … Film 400」と同じ）。
// いちばん上にレイヤー「MARUMIE Grain（Film 400）」を作る（50% グレーに粒子、リニアライト 50%）。仕上げの最後にかける。
// 強さは不透明度で（50% が Lightroom と同じ、100% で 2 倍）。粒を変えるときはスマートフィルター「Camera Raw フィルター」をダブルクリック。
M.grain('Film 400', 25, 25, 50);
