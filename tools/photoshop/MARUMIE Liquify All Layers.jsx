#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Liquify All Layers：いま見えている写真全体（すべてのレイヤー）に「ゆがみ」をかける。
// 使い方：
//   1. 調整レイヤーやグループを作り終えた状態で、このアクションを実行する。
//   2. 「ゆがみ」が開くので、写真全体を見ながら形を直して OK を押す。
// やること：
//   すべてのレイヤー（背景・調整レイヤー・グループ・マスクも含む）を 1 枚のスマートオブジェクト
//   「MARUMIE Liquify（全レイヤー）」にまとめ、そこに「ゆがみ」をスマートフィルターとしてかける。
//   中のレイヤーは消えないので、あとからでも直せる。
//     ・ゆがみを直す … レイヤーパネルのスマートフィルター「ゆがみ」をダブルクリック
//     ・中の調整レイヤーを直す … スマートオブジェクトのサムネールをダブルクリックして開き、直して保存（⌘S）。
//       ゆがみは自動でかけ直される
//   ゆがみをキャンセルしたら、実行する前の状態に戻す。
// 選択範囲があっても使わない（写真全体が対象）。

(function () {
  var doc = M.doc(); if (!doc) return;
  var before = doc.activeHistoryState;
  try {
    if (M.hasSelection(doc)) doc.selection.deselect();

    // いちばん上のレイヤーから背景まで、すべてを選ぶ
    var top = doc.layers, ids = [];
    for (var i = 0; i < top.length; i++) ids.push(top[i].id);
    for (var j = 0; j < ids.length; j++) {
      var ref = new ActionReference();
      ref.putIdentifier(M.c('Lyr '), ids[j]);
      var d = new ActionDescriptor();
      d.putReference(M.c('null'), ref);
      if (j > 0) d.putEnumerated(M.s('selectionModifier'), M.s('selectionModifierType'), M.s('addToSelection'));
      d.putBoolean(M.c('MkVs'), false);
      executeAction(M.c('slct'), d, DialogModes.NO);
    }

    // 1 枚のスマートオブジェクトにまとめる
    executeAction(M.s('newPlacedLayer'), undefined, DialogModes.NO);
    var so = doc.activeLayer;
    so.name = 'MARUMIE Liquify（全レイヤー）';

    // スマートフィルターとして「ゆがみ」を開く
    if (!$.global.MARUMIE_NO_DIALOG) executeAction(M.c('LqFy'), undefined, DialogModes.ALL);
  } catch (e) {
    if (/8007|cancel|キャンセル/i.test(String(e))) { try { doc.activeHistoryState = before; } catch (e1) {} return; }
    alert('MARUMIE Liquify All Layers でエラー: ' + e + '（' + e.line + '行目）');
  }
})();
