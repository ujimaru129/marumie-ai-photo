# Lightroom Classic / Camera Raw の現像プリセットを作る（グループ「MARUMIE」）。
#   MARUMIE Cinema … プロファイル MARUMIE Cinema（= Photoshop の Hidamari の LUT、適用量 50）＋ 粒子 15/25/50 ＋ トーンカーブ（範囲）
#   MARUMIE Nijimi   … stilllife さんの Nijimi と同じ数値（Photoshop の Nijimi Finish と同じ）。プロファイルは Adobe カラー
#   MARUMIE Nijimi（Pro Neg） … 強さを半分にした数値（half()）で、プロファイルは富士フイルムの「Camera Pro Neg Std」（富士フイルムの Raw 用）。
#     書き方は Lightroom が保存した FT Classic Chrome.xmp と同じ（crs:CameraProfile だけ、Look なし）
#   MARUMIE Astia Portrait … 肌を少し明るく・白く見せるポートレート用。プロファイルは富士フイルムの「Camera ASTIA/Soft」（富士フイルムの Raw 用）。
#     参考：GFX100S・アスティアで撮った窓明かりの人物写真（ユーザーが見せたもの。リポジトリには入れない）
#   MARUMIE Medium Format … 中判の空気感。プロファイル MARUMIE Medium Format（LUT、適用量 100）＋ 階調・質感・弱いグロー（Photoshop の Medium Format と同じ数値）
# どのプリセットも同じ項目の組を必ず書く（ほかのプリセットの数値を初期値に戻す）。
# こうしておくと、プリセットを切り替えても前の設定が残らない。
# 使い方: python3 make_lr_presets.py <出力フォルダ>
import re, sys, uuid
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from make_hidamari_profile import profile_xmp
from make_medium_format_lut import grade as medium_format_grade, grade_portrait

NIJIMI = {
    'Contrast2012': '+25', 'Highlights2012': '-15', 'Blacks2012': '-5', 'Vibrance': '-5',
    'SplitToningShadowHue': '228', 'SplitToningShadowSaturation': '26',
    'ColorGradeMidtoneHue': '183', 'ColorGradeMidtoneSat': '9',
    'SplitToningHighlightHue': '50', 'SplitToningHighlightSaturation': '8',
    'SplitToningBalance': '-15', 'ColorGradeBlending': '50',
    'HueAdjustmentBlue': '-12', 'HueAdjustmentAqua': '-5', 'HueAdjustmentGreen': '+12',
    'SaturationAdjustmentGreen': '-20', 'SaturationAdjustmentYellow': '-10', 'SaturationAdjustmentRed': '+5',
    'LuminanceAdjustmentRed': '-8', 'LuminanceAdjustmentBlue': '-5',
    'GrainAmount': '22', 'GrainSize': '30', 'GrainFrequency': '45',
    'Glow': '80', 'GlowRange': '55', 'GlowWarmth': '0', 'GlowSpread': '30', 'GlowStyle': '2',
    'GlowDirection': '0', 'GlowDirectionalSoftness': '50',
}
# 「何もしない」値（Hidamari 側で Nijimi の項目を戻すため）
NEUTRAL = {k: '0' for k in NIJIMI}
NEUTRAL.update({'ColorGradeBlending': '50', 'GrainSize': '25', 'GrainFrequency': '50',
                'GlowRange': '50', 'GlowSpread': '50', 'GlowStyle': '0', 'GlowDirectionalSoftness': '50'})
# 強さを半分にした Nijimi（Pro Neg 版で使う。ユーザーの希望 2026-12-14「全体を 50%」）。
# 量の項目だけ 0 に向けて半分にする（四捨五入は 0 から遠い側）。色相・ブレンド・粒子のサイズと粗さ・グローの範囲などはそのまま。
HALF_KEYS = ('Contrast2012', 'Highlights2012', 'Blacks2012', 'Vibrance',
             'SplitToningShadowSaturation', 'ColorGradeMidtoneSat', 'SplitToningHighlightSaturation', 'SplitToningBalance',
             'HueAdjustmentBlue', 'HueAdjustmentAqua', 'HueAdjustmentGreen',
             'SaturationAdjustmentGreen', 'SaturationAdjustmentYellow', 'SaturationAdjustmentRed',
             'LuminanceAdjustmentRed', 'LuminanceAdjustmentBlue', 'GrainAmount', 'Glow')

def half(values):
    out = dict(values)
    for k in HALF_KEYS:
        v = int(values[k]); h = (abs(v) + 1) // 2 * (1 if v >= 0 else -1)
        out[k] = ('+%d' % h) if values[k].startswith('+') and h > 0 else str(h)
    return out

# トーンカーブ（範囲）。Hidamari はユーザーが Lightroom で決めた値（2026-12-14）、Nijimi は初期値に戻す
CURVE_HIDAMARI = {'ParametricHighlights': '-5', 'ParametricLights': '0', 'ParametricDarks': '-18', 'ParametricShadows': '+5',
                  'ParametricShadowSplit': '20', 'ParametricMidtoneSplit': '60', 'ParametricHighlightSplit': '76'}
CURVE_NEUTRAL = {'ParametricHighlights': '0', 'ParametricLights': '0', 'ParametricDarks': '0', 'ParametricShadows': '0',
                 'ParametricShadowSplit': '25', 'ParametricMidtoneSplit': '50', 'ParametricHighlightSplit': '75'}
# Astia Portrait で使う項目（ほかのプリセットではここを初期値に戻す）
EXTRA_NEUTRAL = {k: '0' for k in (
    'Shadows2012', 'Whites2012', 'Texture', 'Clarity2012', 'Saturation',
    'HueAdjustmentRed', 'HueAdjustmentOrange', 'HueAdjustmentYellow',
    'SaturationAdjustmentOrange', 'LuminanceAdjustmentOrange', 'LuminanceAdjustmentYellow')}
# Cinema と Nijimi（Adobe カラー）は土台を Adobe Standard にそろえる（Astia / Pro Neg から切り替えたとき、富士の土台が残らないように）
HIDAMARI = dict(NEUTRAL, GrainAmount='15', GrainSize='25', GrainFrequency='50', **CURVE_HIDAMARI, **EXTRA_NEUTRAL, CameraProfile='Adobe Standard')
NIJIMI = dict(NIJIMI, **CURVE_NEUTRAL, **EXTRA_NEUTRAL, CameraProfile='Adobe Standard')

# Astia Portrait（2026-12-14）。参考写真：黒はしっかり沈む・窓の光は白く飛ぶ・全体は少し暖色・肌は彩度低めのピーチ。
# ユーザーの希望「もう少し肌が白くてもいい、綺麗に見えるポートレート用」、続けて「赤み・黄色みを抑えめで肌をもう少し白く」→ オレンジ（肌）の輝度を上げて彩度を下げる、質感を少し落とす。
ASTIA = dict(NEUTRAL, **CURVE_NEUTRAL, **EXTRA_NEUTRAL)
ASTIA.update({
    'Contrast2012': '+5', 'Highlights2012': '-12', 'Shadows2012': '0', 'Whites2012': '+6', 'Blacks2012': '-8',
    'Texture': '-12', 'Clarity2012': '-6', 'Saturation': '-4',
    'HueAdjustmentOrange': '0',
    'SaturationAdjustmentRed': '-12', 'SaturationAdjustmentOrange': '-24', 'SaturationAdjustmentYellow': '-18',
    'LuminanceAdjustmentRed': '+12', 'LuminanceAdjustmentOrange': '+33', 'LuminanceAdjustmentYellow': '+10',
    'SplitToningShadowHue': '35', 'SplitToningShadowSaturation': '5',
    'ColorGradeMidtoneHue': '30', 'ColorGradeMidtoneSat': '0',
    'SplitToningHighlightHue': '210', 'SplitToningHighlightSaturation': '3',
    'ParametricLights': '+5', 'ParametricDarks': '-3', 'ParametricShadows': '-4',
})

# ---- 写真集用（2026-12-18、グループ「MARUMIE Photobook」）----
# ユーザーの希望「写真集の絵変わり用と、綺麗に見せるプリセット」。選んだのは
#   雑誌のようなモデルポートレート・モノクロ・暗くしっとり（ムーディー）・色あせたフィルム（マット）・肌重視の透明感。見せ方は画面と印刷の両方。
# 写真集の写真はレタッチ済みの TIF（Photoshop で編集）なので、富士フイルムのプロファイルは効かない。プロファイルは書かず、
# 露出と WB も書かない（写真ごとに決めたものを残す）。それ以外の色と階調の項目はすべて書く。
# 写真集用で新しく使う項目（全 HSL・モノクロ・白黒ミックス・周辺光量・かすみ・カラーグレーディングの輝度と全体・トーンカーブの点）は、
# ほかの MARUMIE プリセットにも初期値で書く（モノクロやマットから Cinema などに切り替えたとき、元に戻るように）。
COLORS = ('Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta')
FULL_NEUTRAL = {f'{a}Adjustment{c}': '0' for a in ('Hue', 'Saturation', 'Luminance') for c in COLORS}
FULL_NEUTRAL.update({f'GrayMixer{c}': '0' for c in COLORS})
FULL_NEUTRAL.update({
    'Dehaze': '0', 'ConvertToGrayscale': 'False',
    'ColorGradeShadowLum': '0', 'ColorGradeMidtoneLum': '0', 'ColorGradeHighlightLum': '0',
    'ColorGradeGlobalHue': '0', 'ColorGradeGlobalSat': '0', 'ColorGradeGlobalLum': '0',
    'PostCropVignetteAmount': '0', 'PostCropVignetteMidpoint': '50', 'PostCropVignetteFeather': '50',
    'PostCropVignetteRoundness': '0', 'PostCropVignetteStyle': '1', 'PostCropVignetteHighlightContrast': '0',
    'ToneCurveName2012': 'Linear',
})
LINEAR = [(0, 0), (255, 255)]
HIDAMARI = dict(FULL_NEUTRAL, **HIDAMARI)
NIJIMI = dict(FULL_NEUTRAL, **NIJIMI)
ASTIA = dict(FULL_NEUTRAL, **ASTIA)
PB_BASE = dict(FULL_NEUTRAL, **NEUTRAL, **CURVE_NEUTRAL, **EXTRA_NEUTRAL)
PB_BASE['GrainAmount'] = '0'   # 粒子は MARUMIE Grain をあとから押す

def pb(**kw):
    d = dict(PB_BASE)
    for k, v in kw.items():
        d[k] = (('+%d' % v) if v > 0 else str(v)) if isinstance(v, int) else v
    return d

# (名前, 数値, トーンカーブの点)。数値は PV2012 のスライダー。
PHOTOBOOK = [
    # 1 透明感：肌を明るく澄んだ色に。くすみ（彩度の低い黄み）と赤みを抑え、ハイライトに少しだけ青み。写真集全体の土台に
    ('MARUMIE Photobook 1 Clear', pb(
        Contrast2012=-4, Highlights2012=-14, Shadows2012=10, Whites2012=8, Blacks2012=-4,
        Texture=-8, Clarity2012=-4, Dehaze=2, Vibrance=6, Saturation=-4,
        SaturationAdjustmentRed=-8, SaturationAdjustmentOrange=-12, SaturationAdjustmentYellow=-10,
        LuminanceAdjustmentRed=8, LuminanceAdjustmentOrange=18, LuminanceAdjustmentYellow=6,
        HueAdjustmentOrange=-2,
        SplitToningShadowHue='220', SplitToningShadowSaturation='4',
        SplitToningHighlightHue='205', SplitToningHighlightSaturation='4',
        ParametricLights=8, ParametricDarks=3), LINEAR),
    # 2 雑誌のモデルポートレート：階調は締めて、色は少し抑える（服や背景が強く出すぎない）。肌は明るく、影は少し冷たく・光は少し暖かく
    ('MARUMIE Photobook 2 Editorial', pb(
        Contrast2012=20, Highlights2012=-24, Shadows2012=8, Whites2012=14, Blacks2012=-16,
        Texture=6, Clarity2012=6, Vibrance=4, Saturation=-10,
        SaturationAdjustmentRed=-18, LuminanceAdjustmentMagenta=-6, SaturationAdjustmentOrange=-6, SaturationAdjustmentBlue=-10, SaturationAdjustmentMagenta=-10,
        LuminanceAdjustmentOrange=8, LuminanceAdjustmentRed=4,
        SplitToningShadowHue='205', SplitToningShadowSaturation='8',
        SplitToningHighlightHue='40', SplitToningHighlightSaturation='6', SplitToningBalance=10,
        ParametricDarks=-6, ParametricLights=4,
        PostCropVignetteAmount=-8), LINEAR),
    # 3 暗くしっとり：光を抑えて黒を沈め、影に青緑・光に少し暖色。色は控えめ。肌の明るさは残す
    ('MARUMIE Photobook 3 Moody', pb(
        Contrast2012=8, Highlights2012=-45, Shadows2012=-14, Whites2012=-22, Blacks2012=-22,
        Texture=-4, Clarity2012=-8, Vibrance=-12, Saturation=-16,
        HueAdjustmentRed=4, SaturationAdjustmentRed=-28, LuminanceAdjustmentRed=-14,
        HueAdjustmentGreen=10, SaturationAdjustmentGreen=-30, SaturationAdjustmentMagenta=-20,
        SaturationAdjustmentBlue=-20, LuminanceAdjustmentBlue=-10,
        SaturationAdjustmentOrange=-10, LuminanceAdjustmentOrange=8,
        SplitToningShadowHue='205', SplitToningShadowSaturation='24',
        ColorGradeMidtoneHue='30', ColorGradeMidtoneSat='4',
        SplitToningHighlightHue='45', SplitToningHighlightSaturation='8',
        SplitToningBalance=-25, ColorGradeBlending='60',
        ParametricHighlights=-15, ParametricLights=-14, ParametricDarks=-10,
        PostCropVignetteAmount=-22), LINEAR),
    # 4 色あせたフィルム：黒を浮かせて白を少し落とす（トーンカーブ）、色を抑えて黄みと青緑に寄せる
    ('MARUMIE Photobook 4 Matte Film', dict(pb(
        Contrast2012=-10, Highlights2012=-10, Shadows2012=10, Whites2012=-10, Blacks2012=6,
        Clarity2012=-4, Vibrance=-14, Saturation=-12,
        SaturationAdjustmentRed=-12, SaturationAdjustmentOrange=-6, HueAdjustmentYellow=-6, SaturationAdjustmentYellow=-15,
        HueAdjustmentGreen=15, SaturationAdjustmentGreen=-25, LuminanceAdjustmentGreen=5,
        HueAdjustmentBlue=-8, SaturationAdjustmentBlue=-20, SaturationAdjustmentMagenta=-15,
        SplitToningShadowHue='190', SplitToningShadowSaturation='10',
        SplitToningHighlightHue='50', SplitToningHighlightSaturation='10', SplitToningBalance=10),
        ToneCurveName2012='Custom'),
        [(0, 34), (64, 76), (128, 131), (192, 188), (255, 234)]),
    # 5 モノクロ（やわらか）：肌を明るく、背景の赤は少し落とす。階調はなだらか
    ('MARUMIE Photobook 5 Mono Soft', pb(
        ConvertToGrayscale='True',
        GrayMixerRed=0, GrayMixerOrange=18, GrayMixerYellow=6, GrayMixerGreen=-10, GrayMixerAqua=-10,
        GrayMixerBlue=-15, GrayMixerPurple=0, GrayMixerMagenta=-6,
        Contrast2012=-6, Highlights2012=-16, Shadows2012=14, Whites2012=6, Blacks2012=-6,
        Texture=-4, Clarity2012=-4, ParametricLights=4), LINEAR),
    # 6 モノクロ（強い）：黒を締め、白を立てる。背景の赤は暗くして人物を浮かせる
    ('MARUMIE Photobook 6 Mono Contrast', pb(
        ConvertToGrayscale='True',
        GrayMixerRed=-12, GrayMixerOrange=12, GrayMixerYellow=4, GrayMixerGreen=-15, GrayMixerAqua=-15,
        GrayMixerBlue=-25, GrayMixerPurple=-10, GrayMixerMagenta=-15,
        Contrast2012=30, Highlights2012=-20, Shadows2012=-8, Whites2012=18, Blacks2012=-24,
        Texture=8, Clarity2012=12, Dehaze=4, ParametricDarks=-10, ParametricLights=8,
        PostCropVignetteAmount=-10), LINEAR),
]

ADOBE_COLOR = '''   <crs:Look>
    <rdf:Description
     crs:Name="Adobe Color"
     crs:Amount="1"
     crs:UUID="B952C231111CD8E0ECCF14B86BAA7077"
     crs:SupportsAmount="false"
     crs:SupportsMonochrome="false"
     crs:SupportsOutputReferred="false"
     crs:Copyright="© 2018 Adobe Systems, Inc."
     crs:Stubbed="true">
    <crs:Group>
     <rdf:Alt>
      <rdf:li xml:lang="x-default">Profiles</rdf:li>
     </rdf:Alt>
    </crs:Group>
    </rdf:Description>
   </crs:Look>
'''

def hidamari_look(amount):
    return lut_look('MARUMIE Cinema', amount, *profile_xmp())

def lut_look(name, amount, xmp, uid, h):
    table = re.search(r'crs:Table_%s="([^"]+)"' % h, xmp).group(1)
    return f'''   <crs:Look>
    <rdf:Description
     crs:Name="{name}"
     crs:Amount="{amount}"
     crs:UUID="{uid}"
     crs:SupportsAmount="true"
     crs:SupportsMonochrome="false"
     crs:SupportsOutputReferred="true"
     crs:Copyright="MARUMIE">
    <crs:Group>
     <rdf:Alt>
      <rdf:li xml:lang="x-default">MARUMIE</rdf:li>
     </rdf:Alt>
    </crs:Group>
    <crs:Parameters>
     <rdf:Description
      crs:Version="19.0"
      crs:ProcessVersion="15.4"
      crs:ConvertToGrayscale="False"
      crs:RGBTable="{h}"
      crs:Table_{h}="{table}"/>
    </crs:Parameters>
    </rdf:Description>
   </crs:Look>
'''

# 中判の空気感（2026-12-30）。参考：GFX50S II ＋ GF55mm F1.7 の自然光の写真（ユーザーが見せたもの。リポジトリには入れない）。
# 色は LUT（make_medium_format_lut.py）、ここでは階調と質感だけ：明るい所を残し、輪郭の強調を弱め、光をわずかににじませる。
# 数値は Photoshop の MARUMIE Medium Format.jsx とそろえる。
MEDIUM_FORMAT = dict(FULL_NEUTRAL, **NEUTRAL, **CURVE_NEUTRAL, **EXTRA_NEUTRAL, CameraProfile='Adobe Standard')
MEDIUM_FORMAT.update({
    'Highlights2012': '-35', 'Shadows2012': '+8', 'Whites2012': '-8', 'Texture': '-8', 'Clarity2012': '-6',
    'PostCropVignetteAmount': '-8', 'GrainAmount': '12', 'GrainSize': '20', 'GrainFrequency': '45',
    'Glow': '18', 'GlowRange': '50', 'GlowSpread': '40', 'GlowStyle': '0',
})

# ポートレート用。明るい肌を残すためハイライトを少し強めに戻し、質感・周辺光量・粒子・グローは弱め。露出と WB は書かない（写真ごとに決める）
MEDIUM_FORMAT_PORTRAIT = dict(MEDIUM_FORMAT, **{
    'Highlights2012': '-42', 'Shadows2012': '+10', 'Whites2012': '-4', 'Texture': '-6', 'Clarity2012': '-4',
    'PostCropVignetteAmount': '-5', 'GrainAmount': '8', 'Glow': '10',
})

# Cinema の人物用（2026-12-30）。ユーザーが Lightroom で仕上げた 1 枚の設定を、カタログから読み取った値のまま。
# 背景は冷たく、肌には血色を残す：Cinema 120 ＋ 肌（顔・体）のマスク ＋ ポイントカラー ＋ 粒子。露光量と色温度も書く。
CINEMA_PORTRAIT = dict(FULL_NEUTRAL, **NEUTRAL, **CURVE_NEUTRAL, **EXTRA_NEUTRAL)
CINEMA_PORTRAIT.update({
    'WhiteBalance': 'Custom', 'IncrementalTemperature': '+1', 'IncrementalTint': '0',
    'Exposure2012': '+0.20', 'Contrast2012': '-10', 'Highlights2012': '-25', 'Shadows2012': '-10', 'Whites2012': '0', 'Blacks2012': '+10',
    'ColorGradeShadowLum': '+8', 'GrainAmount': '20', 'GrainSize': '35', 'GrainFrequency': '60',
})
# 強め（Cinema 200）。200 の画面の設定に、黒を締める・コントラストを戻す・肌の黄緑を抑える補正を足したもの
CINEMA_PORTRAIT_STRONG = dict(CINEMA_PORTRAIT, Saturation='-5', Blacks2012='0', Contrast2012='0')
CINEMA_PORTRAIT_SKIN = {'LocalTemperature': '0.056058', 'LocalTint': '0.060718', 'LocalSaturation': '0.077645', 'LocalTexture': '0.081414'}
CINEMA_PORTRAIT_STRONG_SKIN = dict(CINEMA_PORTRAIT_SKIN, LocalTint='0.11')
# Cinema HDR（2026-12-31、画面・SNS 用。RAW 向け）。HDR 編集をオンにして、Cinema 80 の上でライトと反射だけを光らせる。
# 肌はマスクで抑え、明るい肌が画面の白（1.0）を超えないようにする。上限 2.3 段はスマホの画面に合わせた値。
# CameraProfile は書かない（写真で選んでいるフィルムシミュレーションを土台に残す）。露出と WB も書かない。
CINEMA_HDR = {k: v for k, v in HIDAMARI.items() if k != 'CameraProfile'}
CINEMA_HDR.update({'HDREditMode': '1', 'HDRMaxValue': '+2.3'})
CINEMA_HDR_SKIN = {'LocalExposure2012': '-0.025', 'LocalHighlights2012': '-0.6',
                   'LocalTemperature': '0.056058', 'LocalTint': '0.060718', 'LocalSaturation': '0.077645'}
# 並び：元の色相・彩度・輝度、色相・彩度・輝度の変化、範囲、色相の範囲 4 つ、彩度の範囲 4 つ、輝度の範囲 4 つ
CINEMA_PORTRAIT_POINT = [5.62223, 0.451157, 0.283033, 0, -0.1, 0, 0.5, 0, 0.33, 0.67, 1, 0, 0.27, 0.63, 1, 0, 0.39, 0.75, 1]

def point_color_xml(values):
    return ('   <crs:PointColors>\n    <rdf:Seq>\n     <rdf:li>' + ', '.join('%.6f' % v for v in values)
            + '</rdf:li>\n    </rdf:Seq>\n   </crs:PointColors>\n')

LOCAL_XMP = ('Exposure', 'Hue', 'Saturation', 'Contrast', 'Clarity', 'Sharpness', 'Brightness', 'ToningHue', 'ToningSaturation',
             'Exposure2012', 'Contrast2012', 'Highlights2012', 'Shadows2012', 'Whites2012', 'Blacks2012', 'Clarity2012', 'Dehaze',
             'LuminanceNoise', 'Moire', 'Defringe', 'Temperature', 'Tint', 'Texture')

def skin_mask_xml(name, values):
    """人物の「顔の肌」（2）と「体の肌」（4）のマスク。書き方は Adobe の Adaptive - Portrait のプリセットと同じ（写真ごとに検出し直される）"""
    sid = lambda k: uuid.uuid5(uuid.NAMESPACE_URL, f'marumie/mask/{name}/{k}').hex.upper()
    local = ''.join(f'       crs:Local{k}="{values.get("Local" + k, "0")}"\n' for k in LOCAL_XMP)
    masks = ''.join(f'''        <rdf:li
         crs:What="Mask/Image"
         crs:MaskActive="true"
         crs:MaskName="{label}"
         crs:MaskBlendMode="0"
         crs:MaskInverted="false"
         crs:MaskSyncID="{sid(cat)}"
         crs:MaskValue="1"
         crs:MaskVersion="1"
         crs:MaskSubType="3"
         crs:MaskSubCategoryID="{cat}"
         crs:ReferencePoint="0.500000 0.500000"
         crs:ErrorReason="0"/>
''' for cat, label in ((2, '顔の肌'), (4, '体の肌')))
    return f'''   <crs:MaskGroupBasedCorrections>
    <rdf:Seq>
     <rdf:li>
      <rdf:Description
       crs:What="Correction"
       crs:CorrectionAmount="1"
       crs:CorrectionActive="true"
       crs:CorrectionName="肌（血色）"
       crs:CorrectionSyncID="{sid('group')}"
{local.rstrip()}>
      <crs:CorrectionMasks>
       <rdf:Seq>
{masks}       </rdf:Seq>
      </crs:CorrectionMasks>
      </rdf:Description>
     </rdf:li>
    </rdf:Seq>
   </crs:MaskGroupBasedCorrections>
'''

# Cinema HDR TIFF（2026-12-31、画面・SNS 用。レタッチ済みの TIFF 向け）。土台は Cinema Portrait（120）と同じ値。
# TIFF には白より明るい情報がないので、明るい所（輝度 78〜96% でなめらかに始まる）をマスクで +2 段持ち上げる。人物は除く（肌と明るい髪を光らせない）。
CINEMA_HDR_TIFF = dict(CINEMA_PORTRAIT, HDREditMode='1', HDRMaxValue='+2.3')

def lights_mask_xml(name, ev, lum_range):
    sid = lambda k: uuid.uuid5(uuid.NAMESPACE_URL, f'marumie/mask/{name}/{k}').hex.upper()
    values = {'Exposure2012': '%.6f' % (ev / 4)}      # LocalExposure2012 は 1 段 = 0.25
    local = ''.join(f'       crs:Local{k}="{values.get(k, "0")}"\n' for k in LOCAL_XMP)
    return f'''     <rdf:li>
      <rdf:Description
       crs:What="Correction"
       crs:CorrectionAmount="1"
       crs:CorrectionActive="true"
       crs:CorrectionName="光（HDR）"
       crs:CorrectionSyncID="{sid('lights')}"
{local.rstrip()}>
      <crs:CorrectionMasks>
       <rdf:Seq>
        <rdf:li>
         <rdf:Description
          crs:What="Mask/RangeMask"
          crs:MaskActive="true"
          crs:MaskName="明るい所"
          crs:MaskBlendMode="0"
          crs:MaskInverted="false"
          crs:MaskSyncID="{sid('range')}"
          crs:MaskValue="1">
         <crs:CorrectionRangeMask
          crs:Version="+3"
          crs:Type="2"
          crs:Invert="False"
          crs:SampleType="0"
          crs:LumRange="{lum_range}"
          crs:LuminanceDepthSampleInfo="0.000000 0.500000 0.500000"/>
         </rdf:Description>
        </rdf:li>
        <rdf:li
         crs:What="Mask/Image"
         crs:MaskActive="true"
         crs:MaskName="被写体を除く"
         crs:MaskBlendMode="1"
         crs:MaskInverted="false"
         crs:MaskSyncID="{sid('subject')}"
         crs:MaskValue="0"
         crs:MaskVersion="1"
         crs:MaskSubType="1"
         crs:ReferencePoint="0.500000 0.500000"
         crs:ErrorReason="0"/>
       </rdf:Seq>
      </crs:CorrectionMasks>
      </rdf:Description>
     </rdf:li>
'''

def curves_xml(curve):
    """トーンカーブ（点）。curve が None なら書かない。RGB 別のカーブはいつも直線"""
    if curve is None:
        return ''
    seq = lambda tag, pts: (f'   <crs:{tag}>\n    <rdf:Seq>\n' + ''.join(f'     <rdf:li>{x}, {y}</rdf:li>\n' for x, y in pts)
                            + f'    </rdf:Seq>\n   </crs:{tag}>\n')
    return (seq('ToneCurvePV2012', curve) + seq('ToneCurvePV2012Red', LINEAR)
            + seq('ToneCurvePV2012Green', LINEAR) + seq('ToneCurvePV2012Blue', LINEAR))

def preset(name, values, look, copyright, uid_name=None, group='MARUMIE', curve=None, extra=''):
    uid = uuid.uuid5(uuid.NAMESPACE_URL, 'marumie/preset/' + (uid_name or name)).hex.upper()
    alt = lambda tag, v: f'   <crs:{tag}>\n    <rdf:Alt>\n     <rdf:li xml:lang="x-default">{v}</rdf:li>\n    </rdf:Alt>\n   </crs:{tag}>\n'
    attrs = ''.join(f'   crs:{k}="{v}"\n' for k, v in values.items())
    return ('<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 7.0">\n'
            ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n'
            '  <rdf:Description rdf:about=""\n'
            '    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"\n'
            '   crs:PresetType="Normal"\n'
            '   crs:Cluster=""\n'
            f'   crs:UUID="{uid}"\n'
            '   crs:SupportsAmount2="True"\n'
            '   crs:SupportsAmount="True"\n'
            '   crs:SupportsColor="True"\n'
            '   crs:SupportsMonochrome="True"\n'
            '   crs:SupportsHighDynamicRange="True"\n'
            '   crs:SupportsNormalDynamicRange="True"\n'
            '   crs:SupportsSceneReferred="True"\n'
            '   crs:SupportsOutputReferred="True"\n'
            '   crs:RequiresRGBTables="False"\n'
            '   crs:ShowInPresets="True"\n'
            '   crs:ShowInQuickActions="False"\n'
            '   crs:CameraModelRestriction=""\n'
            f'   crs:Copyright="{copyright}"\n'
            '   crs:ContactInfo=""\n'
            '   crs:Version="19.0"\n'
            '   crs:ProcessVersion="15.4"\n'
            + attrs +
            '   crs:HasSettings="True">\n'
            + alt('Name', name) + alt('ShortName', '') + alt('SortName', '') + alt('Group', group) + alt('Description', '')
            + look + curves_xml(curve) + extra +
            '  </rdf:Description>\n'
            ' </rdf:RDF>\n'
            '</x:xmpmeta>\n')

# 仕上げの粒子（2026-12-18、ユーザーの希望「ノイズのプリセットを作りたい」）。グループ「MARUMIE Grain」。
# 粒子の 3 項目だけを書く（ほかの設定は変えない）ので、Cinema・Nijimi などのあとに重ねて押す（粒子は置きかわる）。
# 数値は量 / サイズ / 粗さ。Photoshop の Grain アクションも同じ数値（make_lr_presets.py と MARUMIE Grain *.jsx をそろえる）。
GRAIN = [
    ('MARUMIE Grain 0 Off', '0', '25', '50'),        # 粒子を取る
    ('MARUMIE Grain 1 Fine', '15', '15', '35'),      # 細かく控えめ（肌のアップ向き）
    ('MARUMIE Grain 2 Film 400', '25', '25', '50'),  # ふつうのフィルムの粒
    ('MARUMIE Grain 3 Film 800', '40', '35', '60'),  # はっきり見える粒（夜・室内）
    ('MARUMIE Grain 4 16mm', '60', '55', '70'),      # 粗くて強い粒
]


# ---- マスクの効果プリセット（2026-12-18、ユーザーの希望「目にキャッチライトが入っていないときに足す機能」）----
# Lightroom Classic の「マスク」で、円形グラデーションかブラシを瞳に小さく描いて、「効果」で選ぶ。
# Local Adjustment Presets フォルダの .lrtemplate（Lua）。値は -1〜1（露光量は ±4 EV を ±1 で表す）。
# 暗い瞳に白い点を作るため、露光量と白レベルを上げ、かすみの除去をマイナスにして黒を持ち上げ、彩度を落とす。
LOCAL_KEYS = ('blacks2012', 'clarity2012', 'contrast2012', 'defringe', 'dehaze', 'exposure', 'exposure2012', 'highlights2012',
              'luminanceNoise', 'moire', 'saturation', 'shadows2012', 'sharpness', 'temperature', 'texture', 'tint',
              'toningHue', 'toningLuminance', 'toningSaturation', 'whites2012')
CATCHLIGHT = [
    ('MARUMIE Catchlight', {'exposure2012': 0.5, 'whites2012': 0.8, 'highlights2012': 0.5, 'shadows2012': 0.6,
                            'blacks2012': 0.6, 'dehaze': -0.7, 'saturation': -0.8}),
    ('MARUMIE Catchlight（控えめ）', {'exposure2012': 0.3, 'whites2012': 0.5, 'highlights2012': 0.3, 'shadows2012': 0.4,
                                   'blacks2012': 0.4, 'dehaze': -0.4, 'saturation': -0.6}),
]

def local_preset(name, values):
    uid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'marumie/local/' + name)).upper()
    v = {k: 0 for k in LOCAL_KEYS}
    v.update(values)
    body = ''.join(f'\t\t{k} = {v[k]},\n' for k in sorted(v))
    return (f's = {{\n\tid = "{uid}",\n\tinternalName = "{name}",\n\ttitle = "{name}",\n'
            f'\ttype = "LocalizedAdjustmentPreset",\n\tvalue = {{\n{body}\t}},\n\tversion = 0,\n}}\n')

if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else '.'
    # ID は最初の名前（MARUMIE Hidamari）のまま
    open(f'{d}/MARUMIE Cinema Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema', HIDAMARI, hidamari_look('0.5'), 'MARUMIE', uid_name='MARUMIE Hidamari', curve=LINEAR))
    open(f'{d}/MARUMIE Cinema Portrait Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema Portrait', CINEMA_PORTRAIT, hidamari_look('1.2'), 'MARUMIE', curve=LINEAR,
               extra=point_color_xml(CINEMA_PORTRAIT_POINT) + skin_mask_xml('MARUMIE Cinema Portrait', CINEMA_PORTRAIT_SKIN)))
    open(f'{d}/MARUMIE Cinema Portrait Strong Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema Portrait Strong', CINEMA_PORTRAIT_STRONG, hidamari_look('2'), 'MARUMIE', curve=LINEAR,
               extra=point_color_xml(CINEMA_PORTRAIT_POINT) + skin_mask_xml('MARUMIE Cinema Portrait Strong', CINEMA_PORTRAIT_STRONG_SKIN)))
    open(f'{d}/MARUMIE Cinema HDR Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema HDR', CINEMA_HDR, hidamari_look('0.8'), 'MARUMIE', curve=LINEAR,
               extra=skin_mask_xml('MARUMIE Cinema HDR', CINEMA_HDR_SKIN)))
    skin = skin_mask_xml('MARUMIE Cinema HDR TIFF', CINEMA_PORTRAIT_SKIN)
    end = '    </rdf:Seq>\n   </crs:MaskGroupBasedCorrections>'
    assert skin.count(end) == 1
    skin = skin.replace(end, lights_mask_xml('MARUMIE Cinema HDR TIFF', 2, '0.780000 0.960000 1.000000 1.000000') + end)
    open(f'{d}/MARUMIE Cinema HDR TIFF Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema HDR TIFF', CINEMA_HDR_TIFF, hidamari_look('1.2'), 'MARUMIE', curve=LINEAR,
               extra=point_color_xml(CINEMA_PORTRAIT_POINT) + skin))
    open(f'{d}/MARUMIE Nijimi Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Nijimi', NIJIMI, ADOBE_COLOR, 'Nijimi by stilllife / MARUMIE', curve=LINEAR))
    open(f'{d}/MARUMIE Nijimi Pro Neg Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Nijimi（Pro Neg）', dict(half(NIJIMI), CameraProfile='Camera Pro Neg Std'), '', 'Nijimi by stilllife / MARUMIE',
               uid_name='MARUMIE Nijimi Pro Neg', curve=LINEAR))
    open(f'{d}/MARUMIE Astia Portrait Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Astia Portrait', dict(ASTIA, CameraProfile='Camera ASTIA/Soft'), '', 'MARUMIE', curve=LINEAR))
    mf = profile_xmp('MARUMIE Medium Format', grade=medium_format_grade, uid_name='MARUMIE Medium Format')
    open(f'{d}/MARUMIE Medium Format.xmp', 'w', encoding='utf-8').write(mf[0])
    open(f'{d}/MARUMIE Medium Format Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Medium Format', MEDIUM_FORMAT, lut_look('MARUMIE Medium Format', '1', *mf), 'MARUMIE', curve=LINEAR))
    mfp = profile_xmp('MARUMIE Medium Format Portrait', grade=grade_portrait, uid_name='MARUMIE Medium Format Portrait')
    open(f'{d}/MARUMIE Medium Format Portrait.xmp', 'w', encoding='utf-8').write(mfp[0])
    open(f'{d}/MARUMIE Medium Format Portrait Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Medium Format Portrait', MEDIUM_FORMAT_PORTRAIT, lut_look('MARUMIE Medium Format Portrait', '1', *mfp), 'MARUMIE', curve=LINEAR))
    for name, a, s, f in GRAIN:
        open(f'{d}/{name} Preset.xmp', 'w', encoding='utf-8').write(
            preset(name, {'GrainAmount': a, 'GrainSize': s, 'GrainFrequency': f}, '', 'MARUMIE', group='MARUMIE Grain'))
    for name, values, curve in PHOTOBOOK:
        open(f'{d}/{name} Preset.xmp', 'w', encoding='utf-8').write(
            preset(name, values, '', 'MARUMIE', group='MARUMIE Photobook', curve=curve))
    for name, values in CATCHLIGHT:
        open(f'{d}/{name}.lrtemplate', 'w', encoding='utf-8').write(local_preset(name, values))
