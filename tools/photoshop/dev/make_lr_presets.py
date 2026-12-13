# Lightroom Classic / Camera Raw の現像プリセットを 2 つ作る（グループ「MARUMIE」）。
#   MARUMIE Cinema … プロファイル MARUMIE Cinema（= Photoshop の Hidamari の LUT、適用量 50）＋ 粒子 15/25/50 ＋ トーンカーブ（範囲）
#   MARUMIE Nijimi   … stilllife さんの Nijimi と同じ数値（Photoshop の Nijimi Finish と同じ）。プロファイルは Adobe カラー
#   MARUMIE Nijimi（Pro Neg） … 強さを半分にした数値（half()）で、プロファイルは富士フイルムの「Camera Pro Neg Std」（富士フイルムの Raw 用）。
#     書き方は Lightroom が保存した FT Classic Chrome.xmp と同じ（crs:CameraProfile だけ、Look なし）
# どちらのプリセットも同じ項目の組を必ず書く（相手のプリセットの数値を 0 に戻す）。
# こうしておくと、Hidamari ⇄ Nijimi を切り替えても前の設定が残らない。
# 使い方: python3 make_lr_presets.py <出力フォルダ>
import re, sys, uuid
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from make_hidamari_profile import profile_xmp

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
HIDAMARI = dict(NEUTRAL, GrainAmount='15', GrainSize='25', GrainFrequency='50', **CURVE_HIDAMARI)
NIJIMI = dict(NIJIMI, **CURVE_NEUTRAL)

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
    xmp, uid, h = profile_xmp()
    table = re.search(r'crs:Table_%s="([^"]+)"' % h, xmp).group(1)
    return f'''   <crs:Look>
    <rdf:Description
     crs:Name="MARUMIE Cinema"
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

def preset(name, values, look, copyright, uid_name=None):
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
            + alt('Name', name) + alt('ShortName', '') + alt('SortName', '') + alt('Group', 'MARUMIE') + alt('Description', '')
            + look +
            '  </rdf:Description>\n'
            ' </rdf:RDF>\n'
            '</x:xmpmeta>\n')

if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else '.'
    # ID は最初の名前（MARUMIE Hidamari）のまま
    open(f'{d}/MARUMIE Cinema Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Cinema', HIDAMARI, hidamari_look('0.5'), 'MARUMIE', uid_name='MARUMIE Hidamari'))
    open(f'{d}/MARUMIE Nijimi Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Nijimi', NIJIMI, ADOBE_COLOR, 'Nijimi by stilllife / MARUMIE'))
    open(f'{d}/MARUMIE Nijimi Pro Neg Preset.xmp', 'w', encoding='utf-8').write(
        preset('MARUMIE Nijimi（Pro Neg）', dict(half(NIJIMI), CameraProfile='Camera Pro Neg Std'), '', 'Nijimi by stilllife / MARUMIE',
               uid_name='MARUMIE Nijimi Pro Neg'))
