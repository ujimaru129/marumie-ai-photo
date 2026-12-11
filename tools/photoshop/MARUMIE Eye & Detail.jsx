#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Eye & Detail：目・まつ毛・唇などを、少しくっきり・少し明るくする（仕上げの最後に）。
//   Detail（くっきり） … 見えている絵を白黒にしてハイパス（半径＝長辺の0.08%）→ オーバーレイ 70%
//   Brighten（明るく） … トーンカーブ 128 → 138（描画モード：輝度、不透明度60%）
// 全体を隠すマスク（黒）が付くので、白の柔らかいブラシで、瞳・まつ毛・眉・唇だけをなでる。

(function () {
  var doc = M.doc(); if (!doc) return;
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  try {
    var g = M.topGroup(doc, 'MARUMIE Eye & Detail');
    var hp = M.stamp(doc, g, 'Detail（くっきり）');
    hp.desaturate();
    hp.applyHighPass(Math.max(1, M.long(doc) * 0.0008));
    hp.blendMode = BlendMode.OVERLAY;
    hp.opacity = 70;
    var br = M.curvesIn(doc, g, [[0, 0], [128, 138], [255, 255]], 'Brighten（明るく）');
    br.blendMode = BlendMode.LUMINOSITY;
    br.opacity = 60;
    doc.activeLayer = g;
    M.mask('HdAl');
    M.whiteBrush();
  } catch (e) {
    alert('MARUMIE Eye & Detail でエラー: ' + e + '（' + e.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }
})();
