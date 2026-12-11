#target photoshop
// MARUMIE Shadow Lift：肌の影（暗い所）だけを少し明るくする。明るい所・中間はほとんど変えない。
// 黒い服や髪などは変えないよう、「色域指定」の「スキントーン」で肌の範囲を選び、そこだけに効くマスクを付ける。
// いちばん上にトーンカーブの調整レイヤーを1枚作る（描画モード：輝度なので、色は濃くならない）。
//   カーブ：48 → 60、110 → 116、180 → 180（暗い所ほど持ち上がる）
// 強さは不透明度で調整。マスクを白でなでると効く所が増え、黒でなでると減る。元の写真は触らない。

(function () {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var cTID = function (s) { return app.charIDToTypeID(s); };
  var sTID = function (s) { return app.stringIDToTypeID(s); };
  var tmp = null, skin = false;
  try {
    // 見えている絵のコピーで肌の範囲を選ぶ
    doc.activeLayer = doc.layers[0];
    doc.selection.selectAll();
    doc.selection.copy(true);
    doc.selection.deselect();
    doc.paste();
    tmp = doc.activeLayer;
    if (tmp.parent.typename == 'LayerSet') tmp.move(doc.layers[0], ElementPlacement.PLACEBEFORE);
    tmp.translate(-tmp.bounds[0].as('px'), -tmp.bounds[1].as('px'));
    try {
      var cr0 = new ActionDescriptor();
      cr0.putInteger(cTID('Fzns'), 40);
      cr0.putEnumerated(cTID('Clrs'), cTID('Clrs'), sTID('skinTone'));
      cr0.putBoolean(sTID('UseFacesKey'), false);
      executeAction(cTID('ClrR'), cr0, DialogModes.NO);
      var r = Math.max(doc.width.as('px'), doc.height.as('px'));
      doc.selection.feather(Math.max(1, r * 0.002));
      skin = true;
    } catch (e1) { doc.selection.deselect(); }
    tmp.remove(); tmp = null;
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
    doc.selection.deselect();
    if (!skin) alert('肌の範囲を自動で選べなかったので、写真全体にかけました。黒い服などはマスクを黒でなでて外してください。');
  } catch (e) {
    if (tmp) try { tmp.remove(); } catch (e2) {}
    alert('MARUMIE Shadow Lift でエラー: ' + e);
  }
})();
