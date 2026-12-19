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
    ('Soft Light', 'MARUMIE Soft Light.jsx'),
    ('Light Flare (60%)', 'MARUMIE Soft Light 60 (Light Flare).jsx'),
    ('Day', 'MARUMIE Day.jsx'),
    ('Night', 'MARUMIE Night.jsx'),
    ('Cellulite Smooth (Light)', 'MARUMIE Cellulite Smooth Light.jsx'),
    ('Cellulite Smooth (Medium)', 'MARUMIE Cellulite Smooth Medium.jsx'),
    ('Cellulite Smooth (Strong)', 'MARUMIE Cellulite Smooth Strong.jsx'),
    ('Contour (Liquify)', 'MARUMIE Contour (Liquify).jsx'),
    ('Leg Slim (Liquify)', 'MARUMIE Leg Slim (Liquify).jsx'),
    ('Arm Slim (Liquify)', 'MARUMIE Arm Slim (Liquify).jsx'),
    ('Subject Liquify', 'MARUMIE Subject Liquify.jsx'),
    ('Liquify All Layers', 'MARUMIE Liquify All Layers.jsx'),
    ('Body Smooth', 'MARUMIE Body Smooth.jsx'),
    ('Face Smooth', 'MARUMIE Face Smooth.jsx'),
    ('Shadow Lift', 'MARUMIE Shadow Lift.jsx'),
    ('Redness Fix', 'MARUMIE Redness Fix.jsx'),
    ('Dark Patch Fix', 'MARUMIE Dark Patch Fix.jsx'),
    ('Skin Tone Match', 'MARUMIE Skin Tone Match.jsx'),
    ('Dodge & Burn', 'MARUMIE Dodge & Burn.jsx'),
    ('Fabric Smooth', 'MARUMIE Fabric Smooth.jsx'),
    ('Fabric Smooth (Strong)', 'MARUMIE Fabric Smooth Strong.jsx'),
    ('Eye & Detail', 'MARUMIE Eye & Detail.jsx'),
    ('Catchlight (Round)', 'MARUMIE Catchlight Round.jsx'),
    ('Catchlight (Softbox)', 'MARUMIE Catchlight Softbox.jsx'),
    ('Catchlight (Ring)', 'MARUMIE Catchlight Ring.jsx'),
    ('Clone Layer', 'MARUMIE Clone Layer.jsx'),
    ('Remove All Layers', 'MARUMIE Remove All Layers.jsx'),
    ('Nijimi Finish', 'MARUMIE Nijimi Finish.jsx'),
    ('Hidamari Finish', 'MARUMIE Hidamari Finish.jsx'),
    ('Grain: Fine', 'MARUMIE Grain Fine.jsx'),
    ('Grain: Film 400', 'MARUMIE Grain Film 400.jsx'),
    ('Grain: Film 800', 'MARUMIE Grain Film 800.jsx'),
    ('Grain: 16mm', 'MARUMIE Grain 16mm.jsx'),
    ('Palette: Tokyo Midnight', 'MARUMIE Palette Tokyo Midnight.jsx'),
    ('Palette: California Haze', 'MARUMIE Palette California Haze.jsx'),
    ('Palette: Hong Kong 1962', 'MARUMIE Palette Hong Kong 1962.jsx'),
    ('Palette: Parisian Dawn', 'MARUMIE Palette Parisian Dawn.jsx'),
    ('Palette: Desert Gold', 'MARUMIE Palette Desert Gold.jsx'),
    ('Palette: Seoul Afterglow', 'MARUMIE Palette Seoul Afterglow.jsx'),
    ('Palette: Nordic Winter', 'MARUMIE Palette Nordic Winter.jsx'),
    ('Palette: Roman Afternoon', 'MARUMIE Palette Roman Afternoon.jsx'),
    ('Palette: Ocean Solitude', 'MARUMIE Palette Ocean Solitude.jsx'),
    ('Palette: Silver Gelatin', 'MARUMIE Palette Silver Gelatin.jsx'),
    ('SNS Export', 'MARUMIE SNS Export.jsx'),
    ('Batch', 'MARUMIE Batch.jsx'),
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
