#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Medium Format（中判の空気感）：APS-C などで撮った写真を、中判で撮ったような階調と色に寄せる仕上げ。
// 参考写真（GFX50S II ＋ GF55mm F1.7、森・池・空）の色と明るさを数値で読み取って作った。
//
// グループ「MARUMIE Medium Format（中判の空気感）」の中に、
//   色（LUT）          … カラールックアップ。黒が緑に少し浮く・白は飛ばさず止まる・緑は青緑で深く・空は水色・肌と枯れ葉の暖色は残す
//   階調と質感（Camera Raw） … ハイライトを抑え、輪郭の強調を弱め、光をわずかににじませる。ダブルクリックで数値を直せる
// を作る。強さはグループの不透明度で調整する。
// ぼけの量は変えない。人物の背景をもっとぼかしたいときは、先に「背景をぼかす」をかけてから実行する。
// LUT の式は dev/make_medium_format_lut.py。同じ数値の Lightroom プリセットは dev/make_lr_presets.py の MEDIUM_FORMAT。
(function () {
  var doc = M.doc(); if (!doc) return;
  var icc = new File(File($.fileName).parent.fsName + '/MARUMIE_Medium_Format.icc');
  if (!icc.exists) { alert(icc.name + ' が見つかりません。スクリプトと同じフォルダに置いてください'); return; }
  var g = null;
  try {
    icc.encoding = 'BINARY'; icc.open('r'); var data = icc.read(); icc.close();
    g = M.topGroup(doc, 'MARUMIE Medium Format（中判の空気感）');

    // 階調と質感（スマートフィルター）
    var base = M.stamp(doc, g, '階調と質感（Camera Raw）');
    doc.activeLayer = base;
    executeAction(M.s('newPlacedLayer'), undefined, DialogModes.NO);
    base = doc.activeLayer;
    base.name = '階調と質感（Camera Raw）';
    var v = {
      Version: '19.0', ProcessVersion: '15.4',
      Highlights2012: '-35', Shadows2012: '+8', Whites2012: '-8', Texture: '-8', Clarity2012: '-6',
      PostCropVignetteAmount: '-8', PostCropVignetteMidpoint: '50', PostCropVignetteFeather: '50', PostCropVignetteStyle: '1',
      GrainAmount: '12', GrainSize: '20', GrainFrequency: '45',
      Glow: '18', GlowRange: '50', GlowWarmth: '0', GlowSpread: '40', GlowStyle: '0'
    }, a = [];
    for (var k in v) a.push('crs:' + k + '="' + v[k] + '"');
    var acr = new ActionDescriptor();
    acr.putString(M.c('XMPp'), '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" ' + a.join(' ') + '/></rdf:RDF></x:xmpmeta>');
    executeAction(M.s('Adobe Camera Raw Filter'), acr, DialogModes.NO);

    // 色（LUT）
    var desc = new ActionDescriptor(), ref = new ActionReference(), lay = new ActionDescriptor(), cl = new ActionDescriptor();
    ref.putClass(M.s('adjustmentLayer'));
    desc.putReference(M.c('null'), ref);
    cl.putEnumerated(M.s('lookupType'), M.s('colorLookupType'), M.s('deviceLinkProfile'));
    cl.putString(M.c('Nm  '), 'MARUMIE Medium Format');
    cl.putBoolean(M.c('Dthr'), true);
    cl.putData(M.s('profile'), data);
    lay.putObject(M.c('Type'), M.s('colorLookup'), cl);
    desc.putObject(M.c('Usng'), M.s('adjustmentLayer'), lay);
    executeAction(M.c('Mk  '), desc, DialogModes.NO);
    var look = doc.activeLayer;
    look.name = '色（LUT）';
    if (look.parent != g) look.move(g, ElementPlacement.INSIDE);
    look.move(base, ElementPlacement.PLACEBEFORE);
    doc.activeLayer = g;
  } catch (e) {
    if (g) try { g.remove(); } catch (e1) {}
    alert('MARUMIE Medium Format でエラー: ' + e + '（' + e.line + '行目）');
  }
})();
