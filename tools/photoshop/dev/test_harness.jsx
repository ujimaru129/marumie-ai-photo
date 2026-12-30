// 動作確認用（開発用）。Photoshop で開いている写真の「縮小した一時的な複製」に各スクリプトをかけ、
// できたレイヤーの構成と、出たメッセージ（alert）を文字で返す。複製は保存せずに閉じる。元の写真には触らない。
//
// 準備：alert が出るとダイアログで止まる（osascript がタイムアウトし、ユーザーが閉じるまで進まない）ので、
//   alert を $.global.ALERTS.push に置き換えたコピーを作ってから、そのフォルダ（Q_DIR）を使う：
//   mkdir -p /tmp/marumie-ps-test/q && cd ~/Documents/MARUMIE_Photoshop && \
//   for f in *.jsx MARUMIE_lib.jsxinc; do sed 's/alert(/$.global.ALERTS.push(/g' "$f" > "/tmp/marumie-ps-test/q/$f"; done; cp *.icc /tmp/marumie-ps-test/q/
// 実行：osascript -e 'tell application id "com.adobe.Photoshop" to do javascript (read POSIX file "このファイル" as «class utf8»)'
// （外側で alert を差し替えても、$.evalFile した先には効かない。必ずコピーを使う）

app.preferences.rulerUnits = Units.PIXELS;
var Q_DIR = '/tmp/marumie-ps-test/q/';
var src = app.activeDocument;
var out = ['src=' + src.name];
function walk(L, p, a) { for (var i = 0; i < L.layers.length; i++) { var x = L.layers[i]; a.push(p + x.name + ' [' + String(x.blendMode).replace('BlendMode.', '') + ' ' + Math.round(x.opacity) + (x.visible ? '' : ' off') + ']'); if (x.typename == 'LayerSet') walk(x, p + '  ', a); } return a; }
function fresh() {
  var d = src.duplicate('mtest', true);
  var W = d.width.as('px'), H = d.height.as('px'), s = 1500 / Math.max(W, H);
  d.resizeImage(UnitValue(Math.round(W * s), 'px'), UnitValue(Math.round(H * s), 'px'), 72, ResampleMethod.BICUBIC);
  return d;
}
function run(file, prep) {
  var d = fresh(); $.global.ALERTS = [];
  if (prep) prep(d);
  var t0 = new Date().getTime(), err = '';
  try { $.evalFile(new File(Q_DIR + file)); } catch (e) { err = ' EVALERR ' + e + ' line ' + e.line; }
  out.push('== ' + file + ' (' + (new Date().getTime() - t0) / 1000 + 's)' + err + ($.global.ALERTS.length ? ' ALERT: ' + $.global.ALERTS.join(' / ') : ''));
  out.push(walk(d, '  ', []).join('\n'));
  out.push('  channels=' + d.channels.length);
  d.close(SaveOptions.DONOTSAVECHANGES); app.activeDocument = src;
}
function rect(d) { d.selection.select([[200, 900], [600, 900], [600, 1300], [200, 1300]]); }

run('MARUMIE Cellulite Smooth Medium.jsx');
run('MARUMIE Body Smooth.jsx');
run('MARUMIE Face Smooth.jsx');
run('MARUMIE Shadow Lift.jsx');
run('MARUMIE Redness Fix.jsx');
run('MARUMIE Dodge & Burn.jsx');
run('MARUMIE Eye & Detail.jsx');
run('MARUMIE Skin Tone Match.jsx', rect);
run('MARUMIE Skin Tone Match.jsx');            // 範囲なし → メッセージが出るはず
run('MARUMIE Dark Patch Fix.jsx', rect);
run('MARUMIE Shine Fix.jsx', rect);
run('MARUMIE Teeth & Eyes.jsx', rect);
run('MARUMIE Stray Hair.jsx');
run('MARUMIE Background Blur Light.jsx');
run('MARUMIE Background Blur Medium.jsx');
run('MARUMIE Background Blur Strong.jsx');
run('MARUMIE Color Cast Background.jsx');
run('MARUMIE Color Cast Subject.jsx');
run('MARUMIE Color Cast Photo.jsx');
run('MARUMIE Medium Format.jsx');
run('MARUMIE Medium Format Portrait.jsx');
run('MARUMIE Fabric Smooth.jsx', rect);
run('MARUMIE Fabric Smooth Strong.jsx', rect);
run('MARUMIE Fabric Smooth.jsx');              // 範囲なし → メッセージが出るはず
out.join('\n');
