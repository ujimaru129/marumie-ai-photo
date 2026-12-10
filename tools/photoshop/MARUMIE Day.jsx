#target photoshop
// MARUMIE Day：アプリと同じ色調（LUT「MARUMIE DayTeal Smoky」）を、カラールックアップの調整レイヤーとしてかける。
// 強さはアプリと同じ不透明度 70%（夜の屋上だけ 80%）。あとから不透明度で調整できる。
// LUT は同じフォルダの MARUMIE_Day.icc（.cube を Photoshop のデバイスリンク形式にしたもの。中身は .cube と同じ）。
// ソフトライトのグループがすでに上にあるときは、その下に入れる（アプリと同じく 色調 → ソフトライト の順）。

function marumieLook() {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  if (doc.mode != DocumentMode.RGB) { alert('RGB の写真で実行してください（イメージ > モード > RGB カラー）'); return; }
  var icc = new File(File($.fileName).parent.fsName + '/MARUMIE_Day.icc');
  if (!icc.exists) { alert('MARUMIE_Day.icc が見つかりません。スクリプトと同じフォルダに置いてください'); return; }
  icc.encoding = 'BINARY'; icc.open('r'); var data = icc.read(); icc.close();
  var c = function (s) { return app.charIDToTypeID(s); }, s = function (x) { return app.stringIDToTypeID(x); };
  var top = doc.layers[0];
  doc.activeLayer = (top.name.indexOf('MARUMIE Soft Light') == 0 && doc.layers.length > 1) ? doc.layers[1] : top;
  var desc = new ActionDescriptor(), ref = new ActionReference();
  ref.putClass(s('adjustmentLayer'));
  desc.putReference(c('null'), ref);
  var lay = new ActionDescriptor(), cl = new ActionDescriptor();
  cl.putEnumerated(s('lookupType'), s('colorLookupType'), s('deviceLinkProfile'));
  cl.putString(c('Nm  '), 'MARUMIE Day');
  cl.putBoolean(c('Dthr'), true);
  cl.putData(s('profile'), data);
  lay.putObject(c('Type'), s('colorLookup'), cl);
  desc.putObject(c('Usng'), s('adjustmentLayer'), lay);
  executeAction(c('Mk  '), desc, DialogModes.NO);
  var l = doc.activeLayer;
  l.name = 'MARUMIE Day';
  l.opacity = 70;
}

if (!app.documents.length) alert('写真を開いてから実行してください');
else app.activeDocument.suspendHistory('MARUMIE Day', 'marumieLook()');
