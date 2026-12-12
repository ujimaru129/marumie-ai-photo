#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Skin Tone Match：顔と体の肌の色をそろえる（体を顔の色に寄せる）。
// 使い方：
//   1. なげなわツール（L）で、顔の肌を小さく囲む（ほお〜こめかみあたり。チーク・影・髪は入れない）。
//   2. 実行 → 囲んだ所の平均の色を調べ、その色の「べた塗りレイヤー」を描画モード：カラー、不透明度50%で作る。
//      カラーモードなので、明るさ（陰影）は変わらず、色味だけが顔に寄る。
//   3. 全体を隠すマスク（黒）が付くので、白の柔らかいブラシで、色を合わせたい体の所をなでる。強さは不透明度で。

(function () {
  var doc = M.doc(); if (!doc) return;
  if (!M.hasSelection(doc)) {
    alert('先に、なげなわツール（L）で顔の肌を小さく囲んでから実行してください。\n（ほお〜こめかみあたり。チーク・影・髪は入れない）');
    return;
  }
  var ch = null, tmp = null;
  try {
    ch = M.storeSelection(doc);
    var g = M.topGroup(doc, 'MARUMIE Skin Tone Match');
    tmp = M.stamp(doc, g, 'MARUMIE_tmp_sample');
    doc.activeLayer = tmp;
    doc.selection.load(ch);
    var rgb = [];
    for (var i = 0; i < 3; i++) {
      var h = doc.channels[i].histogram, n = 0, s = 0;
      for (var v = 0; v < 256; v++) { n += h[v]; s += v * h[v]; }
      rgb.push(n ? s / n : 128);
    }
    doc.selection.deselect();
    tmp.remove(); tmp = null;
    ch.remove(); ch = null;
    doc.activeChannels = doc.componentChannels;
    // べた塗りレイヤー（グループの中）
    var t = g.artLayers.add();
    doc.activeLayer = t;
    var d = new ActionDescriptor(), r = new ActionReference(), cl = new ActionDescriptor(), sc = new ActionDescriptor(), col = new ActionDescriptor();
    r.putClass(M.s('contentLayer')); d.putReference(M.c('null'), r);
    col.putDouble(M.c('Rd  '), rgb[0]); col.putDouble(M.c('Grn '), rgb[1]); col.putDouble(M.c('Bl  '), rgb[2]);
    sc.putObject(M.c('Clr '), M.c('RGBC'), col);
    cl.putObject(M.c('Type'), M.s('solidColorLayer'), sc);
    d.putObject(M.c('Usng'), M.s('contentLayer'), cl);
    executeAction(M.c('Mk  '), d, DialogModes.NO);
    try { t.remove(); } catch (e3) {}   // 空のレイヤーは、べた塗りを作ると置き換わって消えていることがある
    var fill = null;
    for (var j = 0; j < g.layers.length; j++) if (g.layers[j].kind == LayerKind.SOLIDFILL) fill = g.layers[j];
    if (!fill) fill = doc.activeLayer;
    fill.name = 'Face Tone（顔の肌色 R' + Math.round(rgb[0]) + ' G' + Math.round(rgb[1]) + ' B' + Math.round(rgb[2]) + '）';
    fill.blendMode = BlendMode.COLORBLEND;
    fill.opacity = 50;
    doc.activeLayer = g;
    M.mask('HdAl');
    M.whiteBrush();
  } catch (e) {
    if (tmp) try { tmp.remove(); } catch (e1) {}
    if (ch) try { ch.remove(); } catch (e2) {}
    alert('MARUMIE Skin Tone Match でエラー: ' + e + '（' + e.line + '行目）');
  }
})();
