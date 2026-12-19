#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Face Smooth：顔の肌のくすみ・ムラ・細かいしわをなめらかにする。毛穴やきめは残す（つるっとした人形のような肌にしない）。
// グループ「MARUMIE Face Smooth」ができる（最初は隠れている）。白の柔らかいブラシで、頬・額・あごなど、なめらかにしたい所だけなでる。
// 目・まゆ・まつ毛・唇・鼻の穴・髪の生え際はなでない（くっきりさせておきたい所）。
//   ぼかし＝長辺の 0.25%、毛穴くらいの細かいもの（長辺の 0.06% より細かいもの）を 100% 戻す、Shadow Lift（影だけ明るく）は最初はオフ。
// ニキビ・ほくろなどの点は消えないので、Clone Layer（スタンプ）かスポット修復ブラシで消す。
M.skinSmooth({ title: 'MARUMIE Face Smooth', big: 0.0025, tex: 0.0006, grain: 100, lift: false });
