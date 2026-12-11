#target photoshop
// MARUMIE Arm Slim：腕が体にくっついている写真で、腕だけを「ゆがみ」で細くする。
// 使い方：
//   1. なげなわツール（L）で、細くしたい腕（二の腕など）を大まかに囲む。
//      腕の外側（背景側）は少し広めに入れ、体（胸・おなか・脇）には線をかけない。
//   2. このアクションを実行 → 選んだ範囲だけ動く「ゆがみ」が開く（範囲の外＝体は動かない）。
//   3. 前方ワープツール（W）で、ブラシは大きめ・筆圧は低め（20〜30）にして、輪郭を内側へ少しずつ押す。
// 見えている絵を「MARUMIE Arm Slim（ゆがみ）」レイヤーにコピーしてから変形するので、元の写真は触らない。

(function () {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  var has = true;
  try { doc.selection.bounds; } catch (e0) { has = false; }
  if (!has) {
    alert('先に、なげなわツール（L）で細くしたい腕を大まかに囲んでから実行してください。\n' +
          '腕の外側は少し広めに、体には線をかけないのがコツです。');
    return;
  }
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var tmp = null, l = null;
  try {
    var r = Math.max(doc.width.as('px'), doc.height.as('px'));
    tmp = doc.channels.add();
    tmp.name = 'MARUMIE tmp';
    doc.selection.store(tmp);
    doc.activeChannels = doc.componentChannels;   // 作ったチャンネルが選ばれたままだとコピーできない
    doc.activeLayer = doc.layers[0];
    doc.selection.selectAll();
    doc.selection.copy(true);
    doc.selection.deselect();
    doc.paste();
    l = doc.activeLayer;
    if (l.parent.typename == 'LayerSet') l.move(doc.layers[0], ElementPlacement.PLACEBEFORE);   // グループの中に入ったら、いちばん上へ出す
    l.translate(-l.bounds[0].as('px'), -l.bounds[1].as('px'));
    l.name = 'MARUMIE Arm Slim（ゆがみ）';
    doc.selection.load(tmp);
    tmp.remove(); tmp = null;
    doc.activeChannels = doc.componentChannels;
    doc.selection.feather(Math.max(1, r * 0.002));   // 範囲の境目をなじませる
    executeAction(app.charIDToTypeID('LqFy'), undefined, DialogModes.ALL);
    doc.selection.deselect();
  } catch (e) {
    if (tmp) try { tmp.remove(); } catch (e1) {}
    if (/8007|cancel|キャンセル/i.test(String(e))) { if (l) l.remove(); return; }
    alert('MARUMIE Arm Slim でエラー: ' + e);
  } finally {
    app.preferences.rulerUnits = units;
  }
})();
