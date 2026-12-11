#target photoshop
// MARUMIE Elbow Smooth：ひじ・ひざのカサカサ（細かいしわ、粉をふいたような白っぽい粒）をなめらかにする。
// 仕組み（周波数分離）：
//   Smooth（しわを消した肌） … 人物だけを切り抜いた絵をぼかしたもの（半径＝長辺の0.3%）。カサカサのしわが消える
//   Grain（細かい粒）        … ごく細かい粒（半径＝長辺の0.025%より細かいもの）を 60% 戻す。のっぺりしないように
//   Shadow Lift（影だけ明るく）… 暗い所だけを少し明るくするトーンカーブ（描画モード：輝度）
// カサカサはひじの輪郭ぎりぎりにあることが多いので、輪郭はよけずに、
// 「被写体を選択」で人物だけを切り抜いてからぼかす（背景の色が肌ににじまない）。
// 最後に全体を隠すマスク（黒）を付けるので、白の柔らかいブラシで、カサカサの所だけなでる。

function marumieElbow() {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var cTID = function (s) { return app.charIDToTypeID(s); };
  var sTID = function (s) { return app.stringIDToTypeID(s); };
  var group, inner, subj = null;
  try {
    var w = doc.width.as('px'), h = doc.height.as('px'), r = Math.max(w, h);
    var tex = Math.max(1, r * 0.00025);                 // これより細かいもの（ごく細かい粒）は半分残す
    var big = Math.max(tex * 4, r * 0.003);             // カサカサのしわの大きさ。これを消す

    doc.activeLayer = doc.layers[0];
    group = doc.layerSets.add();
    group.name = 'MARUMIE Elbow Smooth';
    if (group.parent.typename == 'LayerSet') group.move(doc.layers[0], ElementPlacement.PLACEBEFORE);
    inner = group.layerSets.add();
    inner.name = 'Subject（人物だけに効く）';

    // 見えている絵のコピー（Grain 用と、人物の切り抜き用）
    var texl = stamp(inner, 'Grain（細かい粒・不透明度で調整）');
    var cut = stamp(inner, 'MARUMIE_tmp_cut');

    // 被写体を選択 → 人物の範囲をチャンネルに保存
    doc.activeLayer = cut;
    var sd = new ActionDescriptor();
    sd.putBoolean(sTID('sampleAllLayers'), false);
    executeAction(sTID('autoCutout'), sd, DialogModes.NO);
    subj = doc.channels.add();
    subj.name = 'MARUMIE tmp subject';
    doc.selection.store(subj);
    // 人物の境目のぼけた所（半透明）をくっきりさせる。境目より外（背景）には効かない
    doc.activeChannels = [subj];
    var lv = new ActionDescriptor(), la = new ActionList(), lo = new ActionDescriptor(), lr = new ActionReference(), li = new ActionList();
    lv.putEnumerated(sTID('presetKind'), sTID('presetKindType'), sTID('presetKindCustom'));
    lr.putEnumerated(cTID('Chnl'), cTID('Ordn'), cTID('Trgt'));
    lo.putReference(cTID('Chnl'), lr);
    li.putInteger(100); li.putInteger(156);
    lo.putList(cTID('Inpt'), li);
    la.putObject(cTID('LvlA'), lo);
    lv.putList(cTID('Adjs'), la);
    executeAction(cTID('Lvls'), lv, DialogModes.NO);
    doc.activeChannels = doc.componentChannels;
    doc.selection.load(subj);
    // 人物の外を消す
    doc.selection.invert();
    doc.activeLayer = cut;
    doc.selection.clear();
    doc.selection.deselect();

    // 人物だけをぼかす（外の透明は混ざらない）→ 何枚か重ねて不透明にする
    var shape = blurSolid(cut, big, 'Smooth（しわを消した肌）');
    var tb = blurSolid(cut, tex, 'MARUMIE_tmp_blur');
    cut.remove();

    // Grain = 元 − 少しぼかした人物
    shape.move(texl, ElementPlacement.PLACEAFTER);
    doc.activeLayer = texl;
    applyImage(texl, 'MARUMIE_tmp_blur', true);
    texl.blendMode = BlendMode.LINEARLIGHT;
    texl.opacity = 60;   // 0 にすると つるつる、100 にすると細かい粒が全部戻る
    tb.remove();

    // 人物の範囲だけに効くマスク
    doc.activeLayer = inner;
    doc.selection.load(subj);
    makeMask('RvlS');
    doc.selection.deselect();
    subj.remove(); subj = null;
    doc.activeChannels = doc.componentChannels;

    // 影（ひじの黒ずみ）だけを少し明るくするトーンカーブ。不要なら目のアイコンでオフ、強さは不透明度で
    doc.activeLayer = texl;
    var cd = new ActionDescriptor(), cr = new ActionReference(), cl = new ActionDescriptor(), ad = new ActionDescriptor();
    cr.putClass(cTID('AdjL')); cd.putReference(cTID('null'), cr);
    var crv = new ActionDescriptor(), lst = new ActionList(), one = new ActionDescriptor(), chr = new ActionReference(), pts = new ActionList();
    chr.putEnumerated(cTID('Chnl'), cTID('Chnl'), cTID('Cmps'));
    one.putReference(cTID('Chnl'), chr);
    var P = [[0, 0], [48, 60], [110, 116], [180, 180], [255, 255]];   // 暗い所だけ少し上げる（明るい所は変えない）
    for (var i = 0; i < P.length; i++) { var p = new ActionDescriptor(); p.putDouble(cTID('Hrzn'), P[i][0]); p.putDouble(cTID('Vrtc'), P[i][1]); pts.putObject(cTID('Pnt '), p); }
    one.putList(cTID('Crv '), pts);
    lst.putObject(cTID('CrvA'), one);
    crv.putList(cTID('Adjs'), lst);
    cl.putObject(cTID('Type'), cTID('Crvs'), crv);
    cd.putObject(cTID('Usng'), cTID('AdjL'), cl);
    executeAction(cTID('Mk  '), cd, DialogModes.NO);
    var tone = doc.activeLayer;
    tone.name = 'Shadow Lift（影だけ明るく）';
    tone.blendMode = BlendMode.LUMINOSITY;   // 明るさだけ変える（色が濃くならない）
    try { if (tone.parent != inner) tone.move(texl, ElementPlacement.PLACEBEFORE); } catch (e3) {}

    // 外のグループに全部隠すマスク → 白ブラシでなでた所だけ効く
    doc.activeLayer = group;
    makeMask('HdAl');

    var white = new SolidColor(); white.rgb.red = white.rgb.green = white.rgb.blue = 255;
    app.foregroundColor = white;
    try { var b = new ActionDescriptor(), br = new ActionReference(); br.putClass(cTID('PbTl')); b.putReference(cTID('null'), br); executeAction(cTID('slct'), b, DialogModes.NO); } catch (e2x) {}
  } catch (err) {
    if (subj) try { subj.remove(); } catch (e9) {}
    alert('MARUMIE Elbow Smooth でエラー: ' + err + '（' + err.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }

  // 透明のあるレイヤーをぼかすと、色は中身（人物）だけで平均される。
  // 端が半透明になるので、同じものを重ねて不透明に近づける（色は変わらない）
  function blurSolid(src, radius, name) {
    var l = src.duplicate();
    l.name = name;
    l.applyGaussianBlur(radius);
    for (var i = 0; i < 4; i++) { var d = l.duplicate(); l = d.merge(); }
    l.name = name;
    return l;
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
