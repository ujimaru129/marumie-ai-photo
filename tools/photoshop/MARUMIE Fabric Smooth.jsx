#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Fabric Smooth：服（水着・サテン・ニットなど）の細かいシワや毛羽立ちをならす。
// 使い方：
//   1. オブジェクト選択ツール（W）で服をクリックして選ぶ（なげなわで囲んでもよい）。
//   2. 実行 → 選んだ服の中だけでぼかし、細かい質感（生地の目・ツヤの粒）を70%戻す。
//      肌や背景は平均に混ざらないので、服の端に肌色がにじまない。
//   3. 全体を隠すマスク（黒）が付くので、白ブラシでシワの気になる所だけなでる。
// 大きなシワ（体の動きでできる流れ）は残り、細かいシワだけ消える。

(function () {
  var doc = M.doc(); if (!doc) return;
  if (!M.hasSelection(doc)) {
    alert('先に、オブジェクト選択ツール（W）で服をクリックして選んでから実行してください。\nなげなわで囲んでも大丈夫です。');
    return;
  }
  M.smoothCut(doc, {
    name: 'MARUMIE Fabric Smooth', innerName: 'Fabric（選んだ服だけに効く）',
    smoothName: 'Smooth（シワを消した生地）', texName: 'Grain（生地の目・不透明度で調整）',
    tex: 0.0004, big: 0.004, grain: 70, area: 'selection', hide: true
  });
})();
