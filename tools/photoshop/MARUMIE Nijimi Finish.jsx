#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Nijimi Finish：最後にかけて全体のトーンをそろえる仕上げ。
// 元にしたもの：stilllife さんの Lightroom プリセット「Nijimi」（CineStill 800T 風）。
//
// グループ「MARUMIE Nijimi（仕上げ）」の中に 2 つ作る：
//  1. Nijimi Look（Camera Raw）… 見えている絵をスマートオブジェクトにして、Camera Raw フィルターでプリセットの数値をかける。
//     コントラスト +25、ハイライト −15、黒 −5、自然な彩度 −5
//     カラーグレーディング：シャドウ 228°/26（青み）、中間 183°/9、ハイライト 50°/8、バランス −15、ブレンド 50
//     HSL：色相 ブルー −12・アクア −5・グリーン +12／彩度 グリーン −20・イエロー −10・レッド +5／輝度 レッド −8・ブルー −5
//     粒子：量 22、サイズ 30、粗さ 45
//     スマートフィルターなので、ダブルクリックで Camera Raw を開いて数値を直せる。
//  2. Nijimi Glow（光のにじみ）… プリセットの「Glow」の代わり（Camera Raw 18 のフィルターには Glow がないため）。
//     明るい所だけ取り出してぼかし、赤橙に染めて「スクリーン」で重ねる。光のまわりに赤いにじみが出る。
//     強さはこのグループの不透明度（最初は 60%）で。
// 写真全体にかかる（マスクなし）。弱めたいときは外側のグループの不透明度を下げる。

(function () {
  var doc = M.doc(); if (!doc) return;
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var g = null;
  try {
    var r = M.long(doc);
    g = M.topGroup(doc, 'MARUMIE Nijimi（仕上げ）');
    var base = M.stamp(doc, g, 'Nijimi Look（Camera Raw）');

    // 2. にじみ：明るい所 → ぼかす → 赤橙に染める → スクリーン
    var gg = g.layerSets.add();
    gg.name = 'Nijimi Glow（光のにじみ）';
    var glow = base.duplicate(gg, ElementPlacement.INSIDE);
    glow.name = 'Glow 光（明るい所）';
    doc.activeLayer = glow;
    glow.desaturate();
    glow.adjustLevels(215, 250, 1.0, 0, 255);          // 光っている所だけ（肌はふつう光らない）
    glow.applyGaussianBlur(Math.max(2, r * 0.008));
    glow.adjustLevels(0, 110, 1.0, 0, 255);            // ぼけたすそを持ち上げて、にじみを広げる
    glow.applyGaussianBlur(Math.max(1, r * 0.006));
    doc.activeLayer = glow;
    var d = new ActionDescriptor(), ref = new ActionReference(), cl = new ActionDescriptor(), sc = new ActionDescriptor(), rgb = new ActionDescriptor();
    ref.putClass(M.s('contentLayer'));
    d.putReference(M.c('null'), ref);
    rgb.putDouble(M.c('Rd  '), 255); rgb.putDouble(M.c('Grn '), 82); rgb.putDouble(M.c('Bl  '), 40);
    sc.putObject(M.c('Clr '), M.c('RGBC'), rgb);
    cl.putObject(M.c('Type'), M.s('solidColorLayer'), sc);
    d.putObject(M.c('Usng'), M.s('contentLayer'), cl);
    executeAction(M.c('Mk  '), d, DialogModes.NO);
    var tint = doc.activeLayer;
    tint.name = 'Glow 色（赤橙）';
    tint.blendMode = BlendMode.MULTIPLY;
    if (tint.parent != gg) tint.move(glow, ElementPlacement.PLACEBEFORE);
    gg.blendMode = BlendMode.SCREEN;
    gg.opacity = 70;

    // 1. Camera Raw フィルター（スマートフィルター）
    doc.activeLayer = base;
    executeAction(M.s('newPlacedLayer'), undefined, DialogModes.NO);
    base = doc.activeLayer;
    base.name = 'Nijimi Look（Camera Raw）';
    var v = {
      'Cr12': 25, 'Hi12': -15, 'Bk12': -5, 'Vibr': -5,
      'STSH': 228, 'STSS': 26, 'CgMH': 183, 'CgMS': 9, 'STHH': 50, 'STHS': 8, 'STB ': -15, 'CgBl': 50,
      'HA_B': -12, 'HA_A': -5, 'HA_G': 12,
      'SA_G': -20, 'SA_Y': -10, 'SA_R': 5,
      'LA_R': -8, 'LA_B': -5,
      'GRNA': 22, 'GRNS': 30, 'GRNF': 45
    };
    var acr = new ActionDescriptor();
    for (var k in v) acr.putInteger(M.c(k), v[k]);
    executeAction(M.s('Adobe Camera Raw Filter'), acr, DialogModes.NO);

    doc.activeLayer = g;
  } catch (e) {
    alert('MARUMIE Nijimi Finish でエラー: ' + e + '（' + e.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }
})();
