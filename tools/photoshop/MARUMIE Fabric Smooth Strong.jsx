#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Fabric Smooth（強）：服の大きめのシワ（引っぱりジワ・折れジワ）までならす。細かいシワだけなら通常版を使う。
// 使い方：
//   1. オブジェクト選択ツール（W）で服をクリックして選ぶ（なげなわで囲んでもよい）。
//   2. 実行 → 選んだ服の中だけで大きくぼかし（半径＝長辺の1.2%）、生地の目を80%戻す。
//      肌や背景は平均に混ざらないので、服の端に肌色がにじまない。
//   3. 全体を隠すマスク（黒）が付くので、白ブラシでシワの気になる所だけなでる。
// 通常版より大きいシワまで消える代わりに、生地の陰影も少し平らになる。強すぎたらグループの不透明度を下げる。

(function () {
  var doc = M.doc(); if (!doc) return;
  if (!M.hasSelection(doc)) {
    alert('先に、オブジェクト選択ツール（W）で服をクリックして選んでから実行してください。\nなげなわで囲んでも大丈夫です。');
    return;
  }
  M.smoothCut(doc, {
    name: 'MARUMIE Fabric Smooth（強）', innerName: 'Fabric（選んだ服だけに効く）',
    smoothName: 'Smooth（シワを消した生地）', texName: 'Grain（生地の目・不透明度で調整）',
    tex: 0.0006, big: 0.012, grain: 80, area: 'selection', hide: true
  });
})();
