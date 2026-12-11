#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Redness Fix：ひざ・ひじ・手の甲・すねなどの赤みを、まわりの肌色に寄せる。
// 色相・彩度の調整レイヤーで、赤い系統の色だけを「少し黄色寄り・少し淡く・少し明るく」する。
//   レッド系（315°〜45°）：色相 +6、彩度 −25、明度 +4
// 全体を隠すマスク（黒）が付くので、白の柔らかいブラシで、赤い所だけなでる。強さは不透明度で。

(function () {
  var doc = M.doc(); if (!doc) return;
  try {
    var g = M.topGroup(doc, 'MARUMIE Redness Fix');
    var hs = new ActionDescriptor(), list = new ActionList(), a = new ActionDescriptor();
    hs.putEnumerated(M.s('presetKind'), M.s('presetKindType'), M.s('presetKindCustom'));
    hs.putBoolean(M.c('Clrz'), false);
    a.putInteger(M.c('LclR'), 1);
    a.putInteger(M.c('BgnR'), 315); a.putInteger(M.c('BgnS'), 345); a.putInteger(M.c('EndS'), 15); a.putInteger(M.c('EndR'), 45);
    a.putInteger(M.c('H   '), 6); a.putInteger(M.c('Strt'), -25); a.putInteger(M.c('Lght'), 4);
    list.putObject(M.c('Hst2'), a);
    hs.putList(M.c('Adjs'), list);
    M.adjustIn(doc, g, M.c('HStr'), hs, 'Redness（赤みを肌色に）');
    doc.activeLayer = g;
    M.mask('HdAl');
    M.whiteBrush();
  } catch (e) { alert('MARUMIE Redness Fix でエラー: ' + e + '（' + e.line + '行目）'); }
})();
