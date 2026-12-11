#target photoshop
// MARUMIE Contour：脚などの輪郭のガタつきを直す下準備。
// 見えている絵を「MARUMIE Contour（ゆがみ）」レイヤーにコピーして、「ゆがみ」を開く。
// 開いたら左の「スムーズツール」（ショートカット E）を選び、ガタついた輪郭を沿うようになでる。
// ブラシのサイズは輪郭のガタつきより少し大きめ、筆圧（密度）は低め（30前後）がおすすめ。
// 元の写真は触らない。気に入らなければこのレイヤーを消せば戻る。

(function () {
  if (!app.documents.length) { alert('写真を開いてから実行してください'); return; }
  var doc = app.activeDocument;
  doc.activeLayer = doc.layers[0];
  doc.selection.selectAll();
  doc.selection.copy(true);
  doc.selection.deselect();
  doc.paste();
  var l = doc.activeLayer;
  if (l.parent.typename == 'LayerSet') l.move(doc.layers[0], ElementPlacement.PLACEBEFORE);   // グループの中に入ったら、いちばん上へ出す
  l.translate(-l.bounds[0].as('px'), -l.bounds[1].as('px'));
  l.name = 'MARUMIE Contour（ゆがみ）';
  try {
    executeAction(app.charIDToTypeID('LqFy'), undefined, DialogModes.ALL);
  } catch (e) {
    // キャンセルしたときはレイヤーを残さない
    if (String(e).indexOf('8007') >= 0 || /cancel|キャンセル/i.test(String(e))) { l.remove(); return; }
    alert('MARUMIE Contour でエラー: ' + e);
  }
})();
