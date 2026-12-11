#target photoshop
// MARUMIE Cellulite Smooth：脚のセルライトなど、肌表面の凹凸（影のボコボコ）をならす。
// 仕組み（周波数分離）：
//   見えている絵を 2 枚にコピーし、
//   Texture … 細かい質感（毛穴・肌のきめ）だけを取り出した層（リニアライト）
//   Smooth  … 質感を抜いた明るさ・色の層に「ぼかし（表面）」をかけ、凹凸の影だけをならした層
//   を重ねると、質感はそのままで凹凸だけが消える。
// 最後に全体を隠すマスク（黒）を付けるので、白の柔らかいブラシで、直したい所だけなでる。
// 強すぎたらグループの不透明度を下げる。元の写真は触らない。


function marumieCellulite(LEVEL, LABEL) {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var cTID = function (s) { return app.charIDToTypeID(s); };
  var sTID = function (s) { return app.stringIDToTypeID(s); };
  try {
    var w = doc.width.as('px'), h = doc.height.as('px'), r = Math.max(w, h);
    var tex = Math.max(2, r * 0.0012);                         // これより細かいものは「質感」として残す
    var rad = Math.round(Math.min(100, Math.max(6, r * LEVEL.rad)));  // 凹凸をならす範囲
    var thr = LEVEL.thr;                                        // これ以上の明るさの差（脚と背景の境目など）は残す

    doc.activeLayer = doc.layers[0];
    var group = doc.layerSets.add();
    group.name = 'MARUMIE Cellulite Smooth（' + LABEL + '）';
    if (group.parent.typename == 'LayerSet') group.move(doc.layers[0], ElementPlacement.PLACEBEFORE);

    var low = stamp('Smooth（なめらか）');
    var high = stamp('Texture（質感）');
    high.move(low, ElementPlacement.PLACEBEFORE);

    // Smooth：質感を抜く
    low.applyGaussianBlur(tex);
    // Texture：元 − Smooth（質感だけ）
    doc.activeLayer = high;
    applyImageFrom(low.name);
    high.blendMode = BlendMode.LINEARLIGHT;
    // Smooth：凹凸の影をならす（境目は残る「ぼかし（表面）」）
    doc.activeLayer = low;
    var d = new ActionDescriptor();
    d.putUnitDouble(cTID('Rds '), cTID('#Pxl'), rad);
    d.putInteger(cTID('Thsh'), thr);
    executeAction(sTID('surfaceBlur'), d, DialogModes.NO);
    // 「ぼかし（表面）」は R・G・B を別々に判定するので、色によってならし方がずれて赤い粒が出ることがある。
    // 直後に「フェード」で描画モードを輝度にして、明るさだけをならす（色はそのまま）。
    var f = new ActionDescriptor();
    f.putUnitDouble(cTID('Opct'), cTID('#Prc'), 100);
    f.putEnumerated(cTID('Md  '), cTID('BlnM'), cTID('Lmns'));
    executeAction(cTID('Fade'), f, DialogModes.NO);

    // グループに全部隠すマスク → 白ブラシでなでた所だけ効く
    doc.activeLayer = group;
    var m = new ActionDescriptor(), mr = new ActionReference();
    m.putClass(cTID('Nw  '), cTID('Chnl'));
    mr.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('Msk '));
    m.putReference(cTID('At  '), mr);
    m.putEnumerated(cTID('Usng'), cTID('UsrM'), cTID('HdAl'));
    executeAction(cTID('Mk  '), m, DialogModes.NO);

    // 白・ブラシにしておく
    var white = new SolidColor(); white.rgb.red = white.rgb.green = white.rgb.blue = 255;
    app.foregroundColor = white;
    try { var b = new ActionDescriptor(), br = new ActionReference(); br.putClass(cTID('PbTl')); b.putReference(cTID('null'), br); executeAction(cTID('slct'), b, DialogModes.NO); } catch (e2) {}
  } catch (e) {
    alert('MARUMIE Cellulite Smooth でエラー: ' + e);
  } finally {
    app.preferences.rulerUnits = units;
  }

  // 見えている絵をグループの中に新しいレイヤーとしてコピー
  function stamp(name) {
    doc.selection.selectAll();
    doc.selection.copy(true);
    doc.selection.deselect();
    doc.activeLayer = group;
    doc.paste();
    var l = doc.activeLayer;
    try { l.move(group, ElementPlacement.INSIDE); } catch (e1) {}
    l.translate(-l.bounds[0].as('px'), -l.bounds[1].as('px'));
    l.name = name;
    return l;
  }
  // 選んでいるレイヤー − 指定レイヤー（8bit：減算 スケール2 オフセット128 / 16bit：反転して加算）
  function applyImageFrom(srcName) {
    var d = new ActionDescriptor(), c = new ActionDescriptor(), ref = new ActionReference();
    ref.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('RGB '));
    ref.putName(cTID('Lyr '), srcName);
    c.putReference(cTID('T   '), ref);
    if (doc.bitsPerChannel == BitsPerChannelType.EIGHT) {
      c.putEnumerated(cTID('Clcl'), cTID('Clcn'), cTID('Sbtr'));
      c.putDouble(cTID('Scl '), 2);
      c.putInteger(cTID('Ofst'), 128);
    } else {
      c.putBoolean(cTID('Invr'), true);
      c.putEnumerated(cTID('Clcl'), cTID('Clcn'), cTID('Add '));
      c.putDouble(cTID('Scl '), 2);
      c.putInteger(cTID('Ofst'), 0);
    }
    d.putObject(cTID('With'), cTID('Clcl'), c);
    executeAction(cTID('AppI'), d, DialogModes.NO);
  }
}

marumieCellulite({ rad: 0.006, thr: 15 }, '弱');
