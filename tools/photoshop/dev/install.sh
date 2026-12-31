#!/bin/zsh
# リポジトリの tools/photoshop にあるスクリプト類を、書類 > MARUMIE_Photoshop にコピーする（Mac で実行）。
# .atn は build_atn.py で作り直す。
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HOME/Documents/MARUMIE_Photoshop"
mkdir -p "$DST"
cp "$SRC"/*.jsx "$SRC"/MARUMIE_lib.jsxinc "$SRC"/README.md "$SRC"/HANDOFF.md "$DST"/
# Hidamari の LUT を Photoshop 用の ICC にして置く（Day / Night の ICC はインストール先に置いてあるものを使う）
python3 "$SRC"/cube2icc.py "$SRC"/../../assets/luts/MARUMIE_Hidamari_65.cube "$DST"/MARUMIE_Hidamari.icc "MARUMIE Hidamari"
cp "$SRC"/../../assets/luts/MARUMIE_Hidamari_33.cube "$DST"/   # Lightroom・Camera Raw のプロファイル用
# 中判の空気感（Medium Format）の LUT と、Lightroom・Camera Raw のプロファイル・プリセット
python3 "$SRC"/cube2icc.py "$SRC"/../../assets/luts/MARUMIE_Medium_Format_65.cube "$DST"/MARUMIE_Medium_Format.icc "MARUMIE Medium Format"
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_33.cube "$DST"/
python3 "$SRC"/cube2icc.py "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Portrait_65.cube "$DST"/MARUMIE_Medium_Format_Portrait.icc "MARUMIE Medium Format Portrait"
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Portrait_33.cube "$DST"/
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Profile.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Medium Format.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Medium Format Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Portrait_Profile.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Medium Format Portrait.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Medium_Format_Portrait_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Medium Format Portrait Preset.xmp"
# 4 色パレット 10 種の LUT（Palette アクション用の ICC と、ほかのアプリ用の .cube）
for f in "$SRC"/../../assets/luts/MARUMIE_Palette_*_33.cube; do
  b="$(basename "$f" _33.cube)"
  python3 "$SRC"/cube2icc.py "$f" "$DST/$b.icc" "${b//_/ }"
  cp "$f" "$DST"/
done
ls "$DST" | wc -l
# Lightroom Classic・Camera Raw のプロファイル（Camera Raw の設定フォルダに置く。Lightroom は開き直すと出てくる）
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_Profile.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema.xmp"
# Lightroom Classic・Camera Raw の現像プリセット（グループ「MARUMIE」：Cinema（= Hidamari）適用量 50 ＋ 粒子＋カーブ／Nijimi）
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_Portrait_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema Portrait Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_Portrait_Strong_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema Portrait Strong Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_HDR_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema HDR Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Cinema_HDR_TIFF_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Cinema HDR TIFF Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Nijimi_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Nijimi Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Nijimi_Pro_Neg_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Nijimi Pro Neg Preset.xmp"
cp "$SRC"/../../assets/luts/MARUMIE_Astia_Portrait_Preset.xmp "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Astia Portrait Preset.xmp"
# 仕上げの粒子（グループ「MARUMIE Grain」：Off / Fine / Film 400 / Film 800 / 16mm）
for f in "$SRC"/../../assets/luts/MARUMIE_Grain_*_Preset.xmp; do
  b="$(basename "$f" _Preset.xmp)"
  cp "$f" "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/${b//_/ } Preset.xmp"
done
# 写真集用（グループ「MARUMIE Photobook」：Clear / Editorial / Moody / Matte Film / Mono Soft / Mono Contrast）
for f in "$SRC"/../../assets/luts/MARUMIE_Photobook_*_Preset.xmp; do
  b="$(basename "$f" _Preset.xmp)"
  cp "$f" "$HOME/Library/Application Support/Adobe/CameraRaw/Settings/${b//_/ } Preset.xmp"
done
# Lightroom Classic のマスクの「効果」プリセット（キャッチライト。Lightroom を開き直すと「効果」の一覧に出る）
LAP="$HOME/Library/Application Support/Adobe/Lightroom/Local Adjustment Presets"
mkdir -p "$LAP"
cp "$SRC"/../../assets/luts/MARUMIE_Catchlight.lrtemplate "$LAP/MARUMIE Catchlight.lrtemplate"
cp "$SRC"/../../assets/luts/MARUMIE_Catchlight_Soft.lrtemplate "$LAP/MARUMIE Catchlight（控えめ）.lrtemplate"
