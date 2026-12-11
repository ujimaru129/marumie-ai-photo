#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Dodge & Burn：明るくする所・暗くする所を描いて、立体感（陰影）をつける。
// 「Dodge（明るく）」「Burn（暗く）」の2枚のトーンカーブを、どちらも全部隠すマスク付きで作る（描画モード：輝度）。
//   Dodge：128 → 150、Burn：128 → 106
// 使い方：白のブラシ、不透明度 5〜10% くらいで、何度も重ねてなでる。
//   Dodge のマスク … ハイライトを足したい所（鎖骨の上、すね・太ももの中心、ほお骨）
//   Burn のマスク  … 影を足したい所（脚・腕の外側の輪郭沿い、くびれ、あごの下）
// 実行後は Dodge のマスクが選ばれている。Burn を描くときは、Burn のマスクをクリックしてから。

(function () {
  var doc = M.doc(); if (!doc) return;
  try {
    var g = M.topGroup(doc, 'MARUMIE Dodge & Burn');
    var burn = M.curvesIn(doc, g, [[0, 0], [128, 106], [255, 255]], 'Burn（暗く）');
    burn.blendMode = BlendMode.LUMINOSITY;
    M.invertMask();
    var dodge = M.curvesIn(doc, g, [[0, 0], [128, 150], [255, 255]], 'Dodge（明るく）');
    dodge.blendMode = BlendMode.LUMINOSITY;
    M.invertMask();
    M.whiteBrush();
  } catch (e) { alert('MARUMIE Dodge & Burn でエラー: ' + e + '（' + e.line + '行目）'); }
})();
