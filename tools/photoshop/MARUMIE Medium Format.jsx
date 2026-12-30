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
M.mediumFormat({ title: 'MARUMIE Medium Format', group: 'MARUMIE Medium Format（中判の空気感）', icc: 'MARUMIE_Medium_Format.icc', values: {} });
