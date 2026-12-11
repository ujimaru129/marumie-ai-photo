#target photoshop
// MARUMIE Shadow Lift：影（暗い所）だけを少し明るくする。明るい所・中間はほとんど変えない。
// いちばん上にトーンカーブの調整レイヤーを1枚作る（描画モード：輝度なので、色は濃くならない）。
//   カーブ：48 → 60、110 → 116、180 → 180（暗い所ほど持ち上がる）
// 強さは不透明度で調整。効かせたくない所はマスクを黒でなでる。元の写真は触らない。

(function () {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var cTID = function (s) { return app.charIDToTypeID(s); };
  try {
    doc.activeLayer = doc.layers[0];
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
    if (tone.parent.typename == 'LayerSet') tone.move(doc.layers[0], ElementPlacement.PLACEBEFORE);
    tone.name = 'MARUMIE Shadow Lift（影だけ明るく）';
    tone.blendMode = BlendMode.LUMINOSITY;
  } catch (e) {
    alert('MARUMIE Shadow Lift でエラー: ' + e);
  }
})();
