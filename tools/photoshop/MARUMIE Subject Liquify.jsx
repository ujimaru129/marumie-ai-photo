#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Subject Liquify：人物だけを「ゆがみ」で動かす。背景はゆがまない。
// 使い方：
//   1. このアクションを実行する（選択範囲はいらない）。
//   2. 人物だけを切り抜いたレイヤーで「ゆがみ」が開く。人物の外側（透明な所）は固定（マスク）されている。
//   3. 前方ワープツール（W）で、ブラシは大きめ・筆圧は低め（20〜30）にして、輪郭を内側へ少しずつ押す。
// やること：
//   グループ「MARUMIE Subject Liquify」の中に、
//     人物（ゆがみ）      … 見えている絵から「被写体を選択」で人物だけを切り抜いたレイヤー。ここをゆがみで動かす
//     背景（人物を消した） … 見えている絵の人物の所を「コンテンツに応じた塗りつぶし」で消したレイヤー。
//                            人物を細くしても、後ろから元の輪郭が見えない
//   を作り、人物の少し外側までを選択した状態で「ゆがみ」を開く（選択の外＝背景の透明な所は固定される）。
//   ゆがみをキャンセルしたら、作ったグループを消す。元の写真は触らない。
// 人物の切り抜きがずれたときは、人物レイヤーにマスクを付けて直すか、背景レイヤーをスタンプで直す。

(function () {
  var doc = M.doc(); if (!doc) return;
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var ch = null, g = null;
  try {
    var r = M.long(doc);
    g = M.topGroup(doc, 'MARUMIE Subject Liquify');
    var bg = M.stamp(doc, g, '背景（人物を消した）');
    ch = M.subject(doc, bg);
    if (!ch) { g.remove(); g = null; alert('人物が見つかりませんでした。人物が写っている写真で実行してください'); return; }

    // 人物だけを切り抜いたレイヤー（境目は少しだけなじませる）
    doc.activeLayer = bg;
    doc.selection.load(ch);
    doc.selection.feather(Math.max(0.5, r * 0.0004));
    executeAction(M.c('CpTL'), undefined, DialogModes.NO);   // 選択範囲をコピーしたレイヤー
    var subj = doc.activeLayer;
    subj.name = '人物（ゆがみ）';
    if (subj.parent != g) subj.move(g, ElementPlacement.INSIDE);
    subj.move(bg, ElementPlacement.PLACEBEFORE);

    // 背景：人物の所を少し広めに選んで、コンテンツに応じた塗りつぶしで消す
    doc.activeLayer = bg;
    doc.selection.load(ch);
    doc.selection.expand(Math.max(2, Math.round(r * 0.006)));
    var f = new ActionDescriptor();
    f.putEnumerated(M.c('Usng'), M.c('FlCn'), M.s('contentAware'));
    f.putUnitDouble(M.c('Opct'), M.c('#Prc'), 100);
    f.putEnumerated(M.c('Md  '), M.c('BlnM'), M.c('Nrml'));
    executeAction(M.c('Fl  '), f, DialogModes.NO);
    doc.selection.deselect();

    // 人物の少し外側までを選んで「ゆがみ」を開く（選択の外＝透明な背景は固定される）
    doc.activeLayer = subj;
    doc.selection.load(ch);
    doc.selection.expand(Math.max(4, Math.round(r * 0.015)));
    doc.selection.feather(Math.max(1, r * 0.002));
    ch.remove(); ch = null;
    doc.activeChannels = doc.componentChannels;
    if (!$.global.MARUMIE_NO_DIALOG) executeAction(M.c('LqFy'), undefined, DialogModes.ALL);
    doc.selection.deselect();
    doc.activeLayer = subj;
  } catch (e) {
    if (ch) try { ch.remove(); } catch (e1) {}
    try { doc.activeChannels = doc.componentChannels; doc.selection.deselect(); } catch (e2) {}
    if (/8007|cancel|キャンセル/i.test(String(e))) { if (g) try { g.remove(); } catch (e3) {} return; }
    alert('MARUMIE Subject Liquify でエラー: ' + e + '（' + e.line + '行目）');
  } finally {
    app.preferences.rulerUnits = units;
  }
})();
