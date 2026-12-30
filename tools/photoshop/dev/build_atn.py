#!/usr/bin/env python3
"""MARUMIE.atn を作り直して Photoshop に読み込み直す（Mac で実行）。

  python3 tools/photoshop/dev/build_atn.py

やること：
  1. Photoshop に、各 .jsx を呼び出す手順（AdobeScriptAutomation Scripts）の記述子を作らせ、バイナリで書き出させる
  2. それを並べて MARUMIE.atn（アクションセット "MARUMIE"）を組み立てる
  3. Photoshop の "MARUMIE" セットを消して、新しい .atn を読み込む

アクションを増やすときは ACTIONS に (パネルに出る名前, .jsx のファイル名) を足す。
.jsx は INSTALL_DIR に置いておくこと（.atn にはこのフォルダの絶対パスが記録される）。
"""
import os, struct, subprocess, sys, tempfile

INSTALL_DIR = os.path.expanduser('~/Documents/MARUMIE_Photoshop')
ACTIONS = [
    ('ソフトライト', 'MARUMIE Soft Light.jsx'),
    ('光のフレア（60%）', 'MARUMIE Soft Light 60 (Light Flare).jsx'),
    ('昼の色調', 'MARUMIE Day.jsx'),
    ('夜の色調', 'MARUMIE Night.jsx'),
    ('セルライトをならす（弱）', 'MARUMIE Cellulite Smooth Light.jsx'),
    ('セルライトをならす（中）', 'MARUMIE Cellulite Smooth Medium.jsx'),
    ('セルライトをならす（強）', 'MARUMIE Cellulite Smooth Strong.jsx'),
    ('輪郭を整える（ゆがみ）', 'MARUMIE Contour (Liquify).jsx'),
    ('脚を細く（ゆがみ）', 'MARUMIE Leg Slim (Liquify).jsx'),
    ('腕を細く（ゆがみ）', 'MARUMIE Arm Slim (Liquify).jsx'),
    ('人物だけゆがみ', 'MARUMIE Subject Liquify.jsx'),
    ('全レイヤーをゆがみ', 'MARUMIE Liquify All Layers.jsx'),
    ('体の肌をなめらかに', 'MARUMIE Body Smooth.jsx'),
    ('顔の肌をなめらかに', 'MARUMIE Face Smooth.jsx'),
    ('肌の影を明るく', 'MARUMIE Shadow Lift.jsx'),
    ('赤みを抑える', 'MARUMIE Redness Fix.jsx'),
    ('黒ずみを消す', 'MARUMIE Dark Patch Fix.jsx'),
    ('テカリを抑える', 'MARUMIE Shine Fix.jsx'),
    ('顔と体の肌色を合わせる', 'MARUMIE Skin Tone Match.jsx'),
    ('立体感をつける', 'MARUMIE Dodge & Burn.jsx'),
    ('服のシワをならす', 'MARUMIE Fabric Smooth.jsx'),
    ('服のシワをならす（強）', 'MARUMIE Fabric Smooth Strong.jsx'),
    ('目と唇をくっきり', 'MARUMIE Eye & Detail.jsx'),
    ('歯と白目をきれいに', 'MARUMIE Teeth & Eyes.jsx'),
    ('キャッチライト（丸）', 'MARUMIE Catchlight Round.jsx'),
    ('キャッチライト（四角）', 'MARUMIE Catchlight Softbox.jsx'),
    ('キャッチライト（リング）', 'MARUMIE Catchlight Ring.jsx'),
    ('後れ毛を整える', 'MARUMIE Stray Hair.jsx'),
    ('スタンプで消す', 'MARUMIE Clone Layer.jsx'),
    ('全レイヤーから消す', 'MARUMIE Remove All Layers.jsx'),
    ('背景をぼかす（弱）', 'MARUMIE Background Blur Light.jsx'),
    ('背景をぼかす（中）', 'MARUMIE Background Blur Medium.jsx'),
    ('背景をぼかす（強）', 'MARUMIE Background Blur Strong.jsx'),
    ('色かぶりを直す（背景）', 'MARUMIE Color Cast Background.jsx'),
    ('色かぶりを直す（人物）', 'MARUMIE Color Cast Subject.jsx'),
    ('色かぶりを直す（写真全体）', 'MARUMIE Color Cast Photo.jsx'),
    ('仕上げ：にじみ', 'MARUMIE Nijimi Finish.jsx'),
    ('仕上げ：ひだまり', 'MARUMIE Hidamari Finish.jsx'),
    ('仕上げ：中判の空気感', 'MARUMIE Medium Format.jsx'),
    ('仕上げ：中判の空気感（人物）', 'MARUMIE Medium Format Portrait.jsx'),
    ('粒子：細かい', 'MARUMIE Grain Fine.jsx'),
    ('粒子：フィルム 400', 'MARUMIE Grain Film 400.jsx'),
    ('粒子：フィルム 800', 'MARUMIE Grain Film 800.jsx'),
    ('粒子：16mm', 'MARUMIE Grain 16mm.jsx'),
    ('パレット：東京の真夜中', 'MARUMIE Palette Tokyo Midnight.jsx'),
    ('パレット：カリフォルニアの夕もや', 'MARUMIE Palette California Haze.jsx'),
    ('パレット：香港 1962', 'MARUMIE Palette Hong Kong 1962.jsx'),
    ('パレット：パリの夜明け', 'MARUMIE Palette Parisian Dawn.jsx'),
    ('パレット：砂漠の金色', 'MARUMIE Palette Desert Gold.jsx'),
    ('パレット：ソウルの残光', 'MARUMIE Palette Seoul Afterglow.jsx'),
    ('パレット：北欧の冬', 'MARUMIE Palette Nordic Winter.jsx'),
    ('パレット：ローマの午後', 'MARUMIE Palette Roman Afternoon.jsx'),
    ('パレット：月夜の海', 'MARUMIE Palette Ocean Solitude.jsx'),
    ('パレット：銀塩モノクロ', 'MARUMIE Palette Silver Gelatin.jsx'),
    ('SNS 用に書き出す', 'MARUMIE SNS Export.jsx'),
    ('フォルダをまとめて処理', 'MARUMIE Batch.jsx'),
]


def ps(js_path, timeout=170):
    r = subprocess.run(['osascript', '-e', 'with timeout of %d seconds' % timeout,
                        '-e', 'tell application id "com.adobe.Photoshop" to do javascript (read POSIX file "%s" as «class utf8»)' % js_path,
                        '-e', 'end timeout'], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)
    return r.stdout.strip()


def ustr(s):
    return struct.pack('>I', len(s) + 1) + (s + '\0').encode('utf-16-be')


def astr(s):
    b = s.encode('ascii')
    return struct.pack('>I', len(b)) + b


def main():
    for _, f in ACTIONS:
        if not os.path.exists(os.path.join(INSTALL_DIR, f)):
            sys.exit('見つからない: ' + os.path.join(INSTALL_DIR, f))
    tmp = tempfile.mkdtemp(prefix='marumie-atn-')
    # 1. 記述子を書き出させる
    js = ['var c = function (s) { return app.charIDToTypeID(s); };']
    for i, (_, f) in enumerate(ACTIONS):
        js.append('(function () { var d = new ActionDescriptor();'
                  ' d.putPath(c("jsCt"), new File(%r));'
                  ' d.putString(c("jsMs"), "undefined");'
                  ' var f = new File(%r); f.encoding = "BINARY"; f.open("w"); f.write(d.toStream()); f.close(); })();'
                  % (os.path.join(INSTALL_DIR, f), os.path.join(tmp, 'd%d.bin' % i)))
    js.append('"ok";')
    open(os.path.join(tmp, 'desc.jsx'), 'w', encoding='utf-8').write('\n'.join(js))
    ps(os.path.join(tmp, 'desc.jsx'))
    # 2. .atn を組み立てる（バージョン16、セット名、展開フラグ、アクション数 → 各アクション）
    out = struct.pack('>I', 16) + ustr('MARUMIE') + b'\x01' + struct.pack('>I', len(ACTIONS))
    for i, (name, _) in enumerate(ACTIONS):
        desc = open(os.path.join(tmp, 'd%d.bin' % i), 'rb').read()
        assert desc[:4] == b'\0\0\0\x10'           # 記述子の先頭4バイト（バージョン）は .atn には入れない
        item = (b'\x01\x01\x00\x00' + b'TEXT' + astr('AdobeScriptAutomation Scripts') + astr('Scripts')
                + struct.pack('>i', -1) + desc[4:])
        out += (struct.pack('>H', 0) + b'\0\0' + struct.pack('>H', 0) + ustr(name) + b'\x00'
                + struct.pack('>I', 1) + item)
    atn = os.path.join(INSTALL_DIR, 'MARUMIE.atn')
    open(atn, 'wb').write(out)
    # 3. 読み込み直す
    load = os.path.join(tmp, 'load.jsx')
    open(load, 'w', encoding='utf-8').write(r'''
var c = function (s) { return app.charIDToTypeID(s); };
try { var dd = new ActionDescriptor(), rr = new ActionReference(); rr.putName(c('ASet'), 'MARUMIE'); dd.putReference(c('null'), rr); executeAction(c('Dlt '), dd, DialogModes.NO); } catch (e) {}
app.load(new File(%r));
var res = [], i = 1;
while (true) {
  var r = new ActionReference(); r.putIndex(c('ASet'), i);
  try { var d = executeActionGet(r); } catch (e) { break; }
  if (d.getString(c('Nm  ')) == 'MARUMIE') {
    var n = d.hasKey(c('NmbC')) ? d.getInteger(c('NmbC')) : 0;
    for (var j = 1; j <= n; j++) { var r2 = new ActionReference(); r2.putIndex(c('Actn'), j); r2.putIndex(c('ASet'), i); res.push(executeActionGet(r2).getString(c('Nm  '))); }
  }
  i++;
}
res.length + ': ' + res.join(', ');
''' % atn)
    print(len(out), 'bytes →', atn)
    print(ps(load))


if __name__ == '__main__':
    main()
