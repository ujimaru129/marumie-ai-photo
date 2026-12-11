#target photoshop
// MARUMIE Elbow Smooth：ひじ・ひざのカサカサ（細かいしわ、粉をふいたような白っぽい粒）をなめらかにする。
// 仕組みは Cellulite Smooth と同じ周波数分離で、消す大きさをずっと小さくしたもの：
//   Smooth（しわを消した肌） … 見えている絵を少しぼかしたもの（半径＝長辺の0.35%）。カサカサのしわが消える
//   Grain（細かい粒）        … ごく細かい粒（半径＝長辺の0.05%より細かいもの）を 55% だけ戻す。のっぺりしないように
//   Brighten（くすみ）        … ひじの黒ずみを少し明るくするトーンカーブ。最初はオフ
// 輪郭（ひじと背景の境目）の近くは、背景の色がにじまないよう自動でよける。
// 最後に全体を隠すマスク（黒）を付けるので、白の柔らかいブラシで、カサカサの所だけなでる。

function marumieElbow() {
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
    var tex = Math.max(1, r * 0.0005);                 // これより細かいもの（ごく細かい粒）は半分残す
    var big = Math.max(tex * 4, r * 0.0035);            // カサカサのしわ・粉っぽさの大きさ。これを消す

    doc.activeLayer = doc.layers[0];
    group = doc.layerSets.add();
    group.name = 'MARUMIE Elbow Smooth';
    if (group.parent.typename == 'LayerSet') group.move(doc.layers[0], ElementPlacement.PLACEBEFORE);
    inner = group.layerSets.add();
    inner.name = 'Edge protect（輪郭は自動でよける）';

    // 先に、見えている絵のコピーを全部作る（加工前なので、どれも元の絵と同じ）
    var shape = stamp(inner, 'Smooth（しわを消した肌）');
    var texl = stamp(inner, 'Grain（細かい粒・不透明度で調整）');
    var tb = stamp(inner, 'MARUMIE_tmp_blur');
    var e = stamp(inner, 'MARUMIE_tmp_edge');
    var e2 = stamp(inner, 'MARUMIE_tmp_edge2');

    // Texture = 元 − 少しぼかした元
    tb.applyGaussianBlur(tex);
    doc.activeLayer = texl;
    applyImage(texl, 'MARUMIE_tmp_blur', true);
    texl.blendMode = BlendMode.LINEARLIGHT;
    texl.opacity = 55;   // 0 にすると つるつる、100 にすると細かい粒が全部戻る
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

    // くすみ（ひじの黒ずみ）を明るくするトーンカーブ。最初はオフ。目のアイコンで表示すると効く
    doc.activeLayer = texl;
    var cd = new ActionDescriptor(), cr = new ActionReference(), cl = new ActionDescriptor(), ad = new ActionDescriptor();
    cr.putClass(cTID('AdjL')); cd.putReference(cTID('null'), cr);
    var crv = new ActionDescriptor(), lst = new ActionList(), one = new ActionDescriptor(), chr = new ActionReference(), pts = new ActionList();
    chr.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('Cmps'));
    one.putReference(cTID('Chnl'), chr);
    var P = [[0, 0], [100, 116], [190, 200], [255, 255]];
    for (var i = 0; i < P.length; i++) { var p = new ActionDescriptor(); p.putDouble(cTID('Hrzn'), P[i][0]); p.putDouble(cTID('Vrtc'), P[i][1]); pts.putObject(cTID('Pnt '), p); }
    one.putList(cTID('Crv '), pts);
    lst.putObject(cTID('CrvA'), one);
    crv.putList(cTID('Adjs'), lst);
    cl.putObject(cTID('Type'), cTID('Crvs'), crv);
    cd.putObject(cTID('Usng'), cTID('AdjL'), cl);
    executeAction(cTID('Mk  '), cd, DialogModes.NO);
    var tone = doc.activeLayer;
    tone.name = 'Brighten（くすみ・オフ）';
    try { if (tone.parent != inner) tone.move(texl, ElementPlacement.PLACEBEFORE); } catch (e3) {}
    tone.visible = false;

    // 外のグループに全部隠すマスク → 白ブラシでなでた所だけ効く
    doc.activeLayer = group;
    makeMask('HdAl');

    var white = new SolidColor(); white.rgb.red = white.rgb.green = white.rgb.blue = 255;
    app.foregroundColor = white;
    try { var b = new ActionDescriptor(), br = new ActionReference(); br.putClass(cTID('PbTl')); b.putReference(cTID('null'), br); executeAction(cTID('slct'), b, DialogModes.NO); } catch (e2x) {}
  } catch (err) {
    alert('MARUMIE Elbow Smooth でエラー: ' + err + '（' + err.line + '行目）');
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

marumieElbow();
