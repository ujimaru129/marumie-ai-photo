#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Cellulite Smooth：脚・腕のセルライトなど、肌表面の凹凸（影のボコボコ）をならす。
// 仕組み（周波数分離）：
//   「被写体を選択」で人物だけを切り抜き、その中だけで大きくぼかす（Shape：形と陰影）。
//   その上に、元の細かい質感（毛穴・肌のきめ）を重ねる（Texture：リニアライト）。
//   → 中くらいの大きさの凹凸だけが消える。背景や服の色は平均に混ざらないので、輪郭ぎりぎりまで効いて、輪郭はボケない。
// 全体を隠すマスク（黒）が付くので、白の柔らかいブラシで、直したい所だけなでる。強すぎたらグループの不透明度を下げる。

(function () {
  var doc = M.doc(); if (!doc) return;
  M.smoothCut(doc, {
    name: 'MARUMIE Cellulite Smooth（強）', innerName: 'Subject（人物だけに効く）',
    smoothName: 'Shape（形と陰影）', texName: 'Texture（質感）',
    tex: 0.0012, big: 0.016, grain: 100, area: 'subject', hide: true
  });
})();
