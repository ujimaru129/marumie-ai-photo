#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Grain Film 800：はっきり見える粒。夜・室内の写真に（Camera Raw の粒子 量 40・サイズ 35・粗さ 60。Lightroom のプリセット「MARUMIE Grain … Film 800」と同じ）。
// いちばん上にレイヤー「MARUMIE Grain（Film 800）」を作る（50% グレーに粒子、リニアライト 50%）。仕上げの最後にかける。
// 強さは不透明度で（50% が Lightroom と同じ、100% で 2 倍）。粒を変えるときはスマートフィルター「Camera Raw フィルター」をダブルクリック。
M.grain('Film 800', 40, 35, 60);
