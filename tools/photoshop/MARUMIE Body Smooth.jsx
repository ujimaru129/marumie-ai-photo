#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Body Smooth（旧 Elbow Smooth）：ひじ・ひざ・腕・脚などのカサカサ（細かいしわ、粉をふいたような白っぽい粒）をなめらかにする。
// グループ「MARUMIE Body Smooth」ができる（最初は隠れている）。白の柔らかいブラシで、カサカサの所だけなでる。
//   ぼかし＝長辺の 0.3%、細かい粒（長辺の 0.025% より細かいもの）を 60% 戻す、Shadow Lift（影だけ明るく）はオン。
// 顔には Face Smooth を使う（毛穴を残す）。
M.skinSmooth({ title: 'MARUMIE Body Smooth', big: 0.003, tex: 0.00025, grain: 60, lift: true });
