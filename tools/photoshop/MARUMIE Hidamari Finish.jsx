#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Hidamari Finish（陽だまり）：昼の室内・夕方の窓の光に合う、フィルム風の仕上げ。
// 参考写真（窓の光が差す部屋の人物写真）の色を数値で読み取って作った LUT「MARUMIE Hidamari」をかける。
//   黒を少し浮かせる（29/255）・白は少し抑える（228/255）
//   影は青緑、中間は黄み、ハイライトは少し冷たい白
//   彩度は少し下げる。黄・オレンジ・緑は控えめ、緑は青緑へ寄せる。青・赤（服・唇）は残す
// LUT の式は dev/make_hidamari_lut.py、元の LUT は assets/luts/MARUMIE_Hidamari_33.cube（Lightroom などでも使える）。
// Photoshop では同じフォルダの MARUMIE_Hidamari.icc（.cube をデバイスリンクにしたもの。中身は同じ）を使う。
//
// グループ「MARUMIE Hidamari（仕上げ）」の中に、
//   Hidamari Grain（粒子）  … 50% グレーにノイズを足したオーバーレイ。不要なら非表示に
//   MARUMIE Hidamari        … カラールックアップ（LUT）100%
// を作る。強さはグループの不透明度で調整する（いちばん上に置く最後の仕上げ）。

(function () {
  var doc = M.doc(); if (!doc) return;
  var icc = new File(File($.fileName).parent.fsName + '/MARUMIE_Hidamari.icc');
  if (!icc.exists) { alert('MARUMIE_Hidamari.icc が見つかりません。スクリプトと同じフォルダに置いてください'); return; }
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  try {
    icc.encoding = 'BINARY'; icc.open('r'); var data = icc.read(); icc.close();
    var r = M.long(doc);
    var g = M.topGroup(doc, 'MARUMIE Hidamari（仕上げ）');

    // LUT（カラールックアップの調整レイヤー）
    doc.activeLayer = g;
    var desc = new ActionDescriptor(), ref = new ActionReference();
    ref.putClass(M.s('adjustmentLayer'));
    desc.putReference(M.c('null'), ref);
    var lay = new ActionDescriptor(), cl = new ActionDescriptor();
    cl.putEnumerated(M.s('lookupType'), M.s('colorLookupType'), M.s('deviceLinkProfile'));
    cl.putString(M.c('Nm  '), 'MARUMIE Hidamari');
    cl.putBoolean(M.c('Dthr'), true);
    cl.putData(M.s('profile'), data);
    lay.putObject(M.c('Type'), M.s('colorLookup'), cl);
    desc.putObject(M.c('Usng'), M.s('adjustmentLayer'), lay);
    executeAction(M.c('Mk  '), desc, DialogModes.NO);
    var look = doc.activeLayer;
    look.name = 'MARUMIE Hidamari';
    if (look.parent != g) look.move(g, ElementPlacement.INSIDE);

    // 粒子：50% グレー → ノイズ（白黒・ガウス）→ ほんの少しぼかして粒を丸く → オーバーレイ
    var grain = doc.artLayers.add();
    grain.name = 'Hidamari Grain（粒子）';
    if (grain.parent != g) grain.move(g, ElementPlacement.INSIDE);
    grain.move(look, ElementPlacement.PLACEBEFORE);
    var gray = new SolidColor(); gray.rgb.red = gray.rgb.green = gray.rgb.blue = 128;
    doc.selection.selectAll(); doc.selection.fill(gray); doc.selection.deselect();
    grain.applyAddNoise(6, NoiseDistribution.GAUSSIAN, true);
    grain.applyGaussianBlur(Math.max(0.3, r * 0.00012));
    grain.blendMode = BlendMode.OVERLAY;
    grain.opacity = 55;

    doc.activeLayer = g;
  } catch (e) {
    alert('MARUMIE Hidamari Finish でエラー: ' + e + '（' + e.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }
})();
