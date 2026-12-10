#target photoshop
// MARUMIE Soft Light 60 (Light Flare)：アプリと同じソフトライト（強さ 60%）＋グレイン 0.3 をかける。
// 新しい6本のうち、水辺の逆光・雨の街・雨ガラスと百合・夜の電車・映画館は 100%、光のフレアは 60%。
// MARUMIE ソフトライト（アプリの src/finish/core.ts の softLight と、グレインを Photoshop で再現する）
// 元の写真は触らず、いちばん上に「MARUMIE Soft Light」グループを作り、その中にレイヤーを重ねる。
// あとから各レイヤーの不透明度で強さを調整できる。
// 中身：
//   1. 光のにじみ … 見えている絵を複製 → レベル補正で明るさ約67%より暗い所を黒に → ぼかし（長辺の2.5%）→ スクリーン 50%
//   2. 隅からの光 … 右上（画面の外）から暖かい白、左上から少し青い円形グラデーション → スクリーン
//   3. グレイン   … 50%グレーにノイズ（白黒）→ リニアライト（アプリの粒子とほぼ同じ見え方。完全一致ではない）
// AMOUNT（1 = 通常、0.6 = 光のフレア）は、読み込む側のファイルで決める。

function marumieSoftLight(AMOUNT, GRAIN) {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var cTID = function (s) { return app.charIDToTypeID(s); };
  try {
    var w = doc.width.as('px'), h = doc.height.as('px'), r = Math.max(w, h);

    // いちばん上にグループを作る
    doc.activeLayer = doc.layers[0];
    var group = doc.layerSets.add();   // 選んでいるレイヤー（いちばん上）の上にできる
    group.name = 'MARUMIE Soft Light' + (AMOUNT < 1 ? ' ' + Math.round(AMOUNT * 100) + '%' : '');

    // 1. 光のにじみ
    doc.selection.selectAll();
    doc.selection.copy(true);              // 結合部分をコピー（見えている絵そのまま）
    doc.selection.deselect();
    doc.activeLayer = group;
    doc.paste();
    var glow = doc.activeLayer;
    glow.name = 'Glow（光のにじみ）';
    try { glow.move(group, ElementPlacement.INSIDE); } catch (e1) {}
    glow.translate(-glow.bounds[0].as('px'), -glow.bounds[1].as('px'));   // 左上にそろえる
    glow.adjustLevels(170, 255, 1.0, 0, 255);                              // 明るさ 2/3 以下を黒に
    glow.applyGaussianBlur(Math.min(1000, r * 0.025));
    glow.blendMode = BlendMode.SCREEN;
    glow.opacity = 50 * AMOUNT;

    // 2. 隅からの光
    flare(group, 'Flare（右上・暖かい白）', w * 0.78, -h * 0.05, r * 0.75, [255, 246, 232], 40 * AMOUNT);
    flare(group, 'Flare（左上・青）', w * 0.15, h * 0.18, r * 0.35, [190, 220, 255], 18 * AMOUNT);

    // 3. グレイン
    if (GRAIN > 0) {
      var g = group.artLayers.add();
      g.name = 'Grain（粒子）';
      g.move(group, ElementPlacement.PLACEATBEGINNING);
      doc.activeLayer = g;
      var gray = new SolidColor(); gray.rgb.red = gray.rgb.green = gray.rgb.blue = 128;
      doc.selection.selectAll(); doc.selection.fill(gray); doc.selection.deselect();
      g.applyAddNoise(2, NoiseDistribution.GAUSSIAN, true);
      var cell = Math.max(1, Math.round(r / 1400));                       // 大きい写真は粒も少し大きく
      if (cell > 1) g.applyGaussianBlur(cell * 0.35);
      g.blendMode = BlendMode.LINEARLIGHT;
      g.opacity = Math.min(100, 117 * GRAIN * (cell > 1 ? 1.4 : 1));
    }
    doc.activeLayer = group;
  } catch (e) {
    alert('MARUMIE Soft Light でエラー: ' + e);
  } finally {
    app.preferences.rulerUnits = units;
  }

  // 円形グラデーション（中心の色 → 透明）の塗りつぶしレイヤーを作る（あとから編集できる）
  // Photoshop の円形グラデーションは、比率100%で半径＝画像の幅の半分、位置のずれは幅・高さに対する%
  function flare(parent, name, cx, cy, rad, rgb, opacity) {
    var sTID = function (x) { return app.stringIDToTypeID(x); };
    doc.activeLayer = parent;
    var d = new ActionDescriptor(), ref = new ActionReference();
    ref.putClass(sTID('contentLayer'));
    d.putReference(cTID('null'), ref);
    var cl = new ActionDescriptor(), g = new ActionDescriptor();
    g.putEnumerated(cTID('Type'), cTID('GrdT'), cTID('Rdl '));
    g.putUnitDouble(cTID('Scl '), cTID('#Prc'), rad / (w / 2) * 100);
    g.putBoolean(cTID('Algn'), true);
    var o = new ActionDescriptor();
    o.putUnitDouble(cTID('Hrzn'), cTID('#Prc'), (cx / w - 0.5) * 100);
    o.putUnitDouble(cTID('Vrtc'), cTID('#Prc'), (cy / h - 0.5) * 100);
    g.putObject(cTID('Ofst'), cTID('Pnt '), o);
    var gr = new ActionDescriptor();
    gr.putString(cTID('Nm  '), name);
    gr.putEnumerated(cTID('GrdF'), cTID('GrdF'), cTID('CstS'));
    gr.putDouble(cTID('Intr'), 0);   // なめらかさ0 = まっすぐ薄くなる（アプリと同じ）
    var colors = new ActionList();
    for (var i = 0; i < 2; i++) {
      var st = new ActionDescriptor(), c = new ActionDescriptor();
      c.putDouble(cTID('Rd  '), rgb[0]); c.putDouble(cTID('Grn '), rgb[1]); c.putDouble(cTID('Bl  '), rgb[2]);
      st.putObject(cTID('Clr '), cTID('RGBC'), c);
      st.putEnumerated(cTID('Type'), cTID('Clry'), cTID('UsrS'));
      st.putInteger(cTID('Lctn'), i * 4096);
      st.putInteger(cTID('Mdpn'), 50);
      colors.putObject(cTID('Clrt'), st);
    }
    gr.putList(cTID('Clrs'), colors);
    var alphas = new ActionList();
    for (var j = 0; j < 2; j++) {
      var t = new ActionDescriptor();
      t.putUnitDouble(cTID('Opct'), cTID('#Prc'), j ? 0 : 100);
      t.putInteger(cTID('Lctn'), j * 4096);
      t.putInteger(cTID('Mdpn'), 50);
      alphas.putObject(cTID('TrnS'), t);
    }
    gr.putList(cTID('Trns'), alphas);
    g.putObject(cTID('Grad'), cTID('Grdn'), gr);
    cl.putObject(cTID('Type'), sTID('gradientLayer'), g);
    d.putObject(cTID('Usng'), sTID('contentLayer'), cl);
    executeAction(cTID('Mk  '), d, DialogModes.NO);
    var l = doc.activeLayer;
    l.name = name;
    try { l.move(parent, ElementPlacement.PLACEATBEGINNING); } catch (e2) {}
    l.blendMode = BlendMode.SCREEN;
    l.opacity = opacity;
  }
}

if (!app.documents.length) alert('写真を開いてから実行してください');
else app.activeDocument.suspendHistory('MARUMIE Soft Light 60 (Light Flare)', 'marumieSoftLight(0.6, 0.3)');
