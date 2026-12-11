#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE SNS Export：開いている写真を、SNS 投稿用の JPEG に書き出す（元の写真は変えない）。
//   ・Instagram 用：縦 4:5、1080 × 1350 px。人物の頭が切れないよう「被写体を選択」で位置を合わせて切り抜く
//   ・X 用：切り抜かずに、長い辺を 2048 px に（元が小さければそのまま）
// どちらも sRGB に変換し、縮小後に軽くシャープをかけて、画質 11 の JPEG で保存する。
// 保存先：写真と同じフォルダの「MARUMIE_SNS」フォルダ（まだ保存していない写真はデスクトップの MARUMIE_SNS）。

function marumieSnsExport(doc, quiet) {
  var units = app.preferences.rulerUnits;
  app.preferences.rulerUnits = Units.PIXELS;
  var d = null;
  try {
    var base = null;
    try { base = doc.path; } catch (e0) { base = Folder.desktop; }
    var out = new Folder(base.fsName + '/MARUMIE_SNS');
    if (!out.exists) out.create();
    var name = doc.name.replace(/\.[^.]+$/, '');

    d = doc.duplicate(name + '_sns', true);   // 結合したコピー
    if (d.bitsPerChannel != BitsPerChannelType.EIGHT) d.bitsPerChannel = BitsPerChannelType.EIGHT;
    try { d.convertProfile('sRGB IEC61966-2.1', Intent.RELATIVECOLORIMETRIC, true, false); } catch (e1) {}
    var W = d.width.as('px'), H = d.height.as('px');

    // 人物の範囲（頭の位置を知るため）
    var sb = null;
    try {
      var sd = new ActionDescriptor();
      sd.putBoolean(M.s('sampleAllLayers'), true);
      executeAction(M.s('autoCutout'), sd, DialogModes.NO);
      var b = d.selection.bounds;
      sb = [b[0].as('px'), b[1].as('px'), b[2].as('px'), b[3].as('px')];
      d.selection.deselect();
    } catch (e2) { sb = null; }

    // X 用
    var x = d.duplicate(name + '_x', true);
    var L = Math.max(W, H);
    if (L > 2048) {
      if (W >= H) x.resizeImage(UnitValue(2048, 'px'), UnitValue(Math.round(H * 2048 / W), 'px'), 72, ResampleMethod.BICUBICSHARPER);
      else x.resizeImage(UnitValue(Math.round(W * 2048 / H), 'px'), UnitValue(2048, 'px'), 72, ResampleMethod.BICUBICSHARPER);
    }
    x.activeLayer.applyUnSharpMask(40, 0.5, 0);
    save(x, out, name + '_X.jpg');
    x.close(SaveOptions.DONOTSAVECHANGES);

    // Instagram 用（4:5）
    var cw, ch, x0, y0;
    if (W / H > 0.8) {          // 横に広い → 左右を切る（人物の中心に合わせる）
      ch = H; cw = Math.round(H * 0.8); y0 = 0;
      var cx = sb ? (sb[0] + sb[2]) / 2 : W / 2;
      x0 = Math.round(Math.min(Math.max(cx - cw / 2, 0), W - cw));
    } else {                    // 縦に長い → 上下を切る（頭の上に少し余白を残す）
      cw = W; ch = Math.round(W / 0.8); x0 = 0;
      var top = sb ? sb[1] - ch * 0.06 : (H - ch) * 0.35;
      y0 = Math.round(Math.min(Math.max(top, 0), H - ch));
    }
    d.crop([UnitValue(x0, 'px'), UnitValue(y0, 'px'), UnitValue(x0 + cw, 'px'), UnitValue(y0 + ch, 'px')]);
    d.resizeImage(UnitValue(1080, 'px'), UnitValue(1350, 'px'), 72, ResampleMethod.BICUBICSHARPER);
    d.activeLayer.applyUnSharpMask(50, 0.5, 0);
    save(d, out, name + '_Instagram.jpg');
    d.close(SaveOptions.DONOTSAVECHANGES); d = null;
    app.activeDocument = doc;
    if (!quiet) alert('書き出しました：\n' + out.fsName + '\n（' + name + '_Instagram.jpg と ' + name + '_X.jpg）');
    return out;
  } catch (err) {
    if (d) try { d.close(SaveOptions.DONOTSAVECHANGES); } catch (e3) {}
    if (!quiet) alert('MARUMIE SNS Export でエラー: ' + err + '（' + err.line + '行目）');
    else throw err;
  } finally {
    app.preferences.rulerUnits = units;
  }

  function save(dd, folder, fname) {
    var o = new JPEGSaveOptions();
    o.quality = 11; o.embedColorProfile = true; o.formatOptions = FormatOptions.STANDARDBASELINE;
    dd.saveAs(new File(folder.fsName + '/' + fname), o, true, Extension.LOWERCASE);
  }
}

if (typeof MARUMIE_NO_RUN == 'undefined') {
  var _d = M.doc();
  if (_d) marumieSnsExport(_d, false);
}
