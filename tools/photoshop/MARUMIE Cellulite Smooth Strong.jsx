#target photoshop
// MARUMIE Cellulite Smooth：脚・腕のセルライトなど、肌表面の凹凸（影のボコボコ）をならす。
// 仕組み（3つの大きさに分ける周波数分離）：
//   Texture（質感）   … 毛穴・肌のきめなど、いちばん細かいもの。そのまま残す（リニアライト）
//   凹凸（セルライト） … 中くらいの大きさの影のボコボコ。これを消す
//   Shape（形と陰影） … 脚・腕の丸みの陰影など、大きな明るさの変化。そのまま残す
//   見えている絵を大きくぼかした Shape に Texture を重ねると、中くらいの凹凸だけが消える。
//   R・G・B を同じようにぼかすので、影の色だけが残って赤くなる、ということが起きない。
// 輪郭（脚と服・背景の境目）の近くは、ぼかすと暗い色がにじむので、自動でよける（Edge protect のマスク）。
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
  var group, inner;
  try {
    var w = doc.width.as('px'), h = doc.height.as('px'), r = Math.max(w, h);
    var tex = Math.max(2, r * 0.0012);                 // これより細かいものは「質感」として残す
    var big = Math.max(tex * 3, r * LEVEL.big);         // これより小さい凹凸を消す（大きい陰影は残す）

    doc.activeLayer = doc.layers[0];
    group = doc.layerSets.add();
    group.name = 'MARUMIE Cellulite Smooth（' + LABEL + '）';
    if (group.parent.typename == 'LayerSet') group.move(doc.layers[0], ElementPlacement.PLACEBEFORE);
    inner = group.layerSets.add();
    inner.name = 'Edge protect（輪郭は自動でよける）';

    // 先に、見えている絵のコピーを全部作る（加工前なので、どれも元の絵と同じ）
    var shape = stamp(inner, 'Shape（形と陰影）');
    var texl = stamp(inner, 'Texture（質感）');
    var tb = stamp(inner, 'MARUMIE_tmp_blur');
    var e = stamp(inner, 'MARUMIE_tmp_edge');
    var e2 = stamp(inner, 'MARUMIE_tmp_edge2');

    // Texture = 元 − 少しぼかした元
    tb.applyGaussianBlur(tex);
    doc.activeLayer = texl;
    applyImage(texl, 'MARUMIE_tmp_blur', true);
    texl.blendMode = BlendMode.LINEARLIGHT;
    tb.remove();

    // Shape = 大きくぼかした元
    shape.applyGaussianBlur(big);

    // 輪郭よけのマスク：はっきりした境目（脚と服・背景など）とその周りを黒に。
    // 少しぼかした絵と大きくぼかした絵の差で見るので、しわや凹凸そのものは「境目」とみなさない
    e.applyGaussianBlur(big * 0.7);
    e2.applyGaussianBlur(big * 3);
    e2.move(e, ElementPlacement.PLACEBEFORE);
    e2.blendMode = BlendMode.DIFFERENCE;
    e2.merge();
    e = layerByName(inner, 'MARUMIE_tmp_edge');
    e.desaturate();
    e.adjustLevels(10, 40, 1.0, 0, 255);
    e.applyMaximum(Math.min(500, Math.max(1, big * 0.6)));
    e.applyGaussianBlur(Math.max(1, big * 0.5));
    e.invert();
    // 並び：Texture が上、Shape が下
    texl.move(shape, ElementPlacement.PLACEBEFORE);
    e.visible = false;

    doc.activeLayer = inner;
    makeMask('RvlA');
    applyImage(null, 'MARUMIE_tmp_edge', false);
    e.remove();

    // 外のグループに全部隠すマスク → 白ブラシでなでた所だけ効く
    doc.activeLayer = group;
    makeMask('HdAl');

    var white = new SolidColor(); white.rgb.red = white.rgb.green = white.rgb.blue = 255;
    app.foregroundColor = white;
    try { var b = new ActionDescriptor(), br = new ActionReference(); br.putClass(cTID('PbTl')); b.putReference(cTID('null'), br); executeAction(cTID('slct'), b, DialogModes.NO); } catch (e2x) {}
  } catch (err) {
    alert('MARUMIE Cellulite Smooth でエラー: ' + err + '（' + err.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }

  function stamp(parent, name) {
    doc.selection.selectAll();
    doc.selection.copy(true);
    doc.selection.deselect();
    doc.activeLayer = parent;
    doc.paste();
    var l = doc.activeLayer;
    try { if (l.parent != parent) l.move(parent, ElementPlacement.INSIDE); } catch (e1) {}
    l.translate(-l.bounds[0].as('px'), -l.bounds[1].as('px'));
    l.name = name;
    return l;
  }
  function layerByName(parent, name) {
    for (var i = 0; i < parent.layers.length; i++) if (parent.layers[i].name == name) return parent.layers[i];
    return parent.layers[0];
  }
  function makeMask(how) {
    var m = new ActionDescriptor(), mr = new ActionReference();
    m.putClass(cTID('Nw  '), cTID('Chnl'));
    mr.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('Msk '));
    m.putReference(cTID('At  '), mr);
    m.putEnumerated(cTID('Usng'), cTID('UsrM'), cTID(how));
    executeAction(cTID('Mk  '), m, DialogModes.NO);
  }
  // subtract=true：選んでいるレイヤー − 指定レイヤー（8bit：減算 スケール2 オフセット128 / 16bit：反転して加算）
  // subtract=false：指定レイヤーをそのまま（選んでいるマスクへ）写す
  function applyImage(target, srcName, subtract) {
    var d = new ActionDescriptor(), c = new ActionDescriptor(), ref = new ActionReference();
    ref.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('RGB '));
    ref.putName(cTID('Lyr '), srcName);
    c.putReference(cTID('T   '), ref);
    if (!subtract) {
      c.putEnumerated(cTID('Clcl'), cTID('Clcn'), cTID('Nrml'));
    } else if (doc.bitsPerChannel == BitsPerChannelType.EIGHT) {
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

marumieCellulite({ big: 0.016 }, '強');
