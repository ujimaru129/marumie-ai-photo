#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Medium Format Portrait（中判の空気感・人物）：人物写真用の「中判の空気感」。
// 標準の版との違い：明るい肌の色を抜かない（白く飛びかけた所ほど色を戻す）・肌を少しだけ明るく・黄みの強い肌は少し赤み側へ。
// 黒の浮き・緑かぶり・周辺光量・粒子・グローは弱め。背景の青緑の雰囲気は残る。
// グループ「MARUMIE Medium Format Portrait（中判の空気感・人物）」に、色（LUT）と 階調と質感（Camera Raw）を作る。強さはグループの不透明度で。
// 数値は Lightroom のプリセット「MARUMIE Medium Format Portrait」（dev/make_lr_presets.py の MEDIUM_FORMAT_PORTRAIT）と同じ。
M.mediumFormat({
  title: 'MARUMIE Medium Format Portrait', group: 'MARUMIE Medium Format Portrait（中判の空気感・人物）', icc: 'MARUMIE_Medium_Format_Portrait.icc',
  values: { Highlights2012: '-42', Shadows2012: '+10', Whites2012: '-4', Texture: '-6', Clarity2012: '-4',
    PostCropVignetteAmount: '-5', GrainAmount: '8', Glow: '10' }
});
