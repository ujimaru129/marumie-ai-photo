#target photoshop
#include "MARUMIE_lib.jsxinc"
// MARUMIE Batch：フォルダの中の写真全部に、MARUMIE の色調・仕上げをまとめてかけて JPEG で書き出す。
// 実行すると設定の画面が出る：
//   ・写真のフォルダ（jpg / png / tif / psd / heic）
//   ・色調：なし / Day / Night
//   ・仕上げ：なし / Soft Light / Light Flare (60%)
//   ・SNS 用も書き出す（Instagram 4:5 と X 用。MARUMIE SNS Export と同じ）
// 書き出し先：写真のフォルダの中の「MARUMIE_out」フォルダ（元の写真は変えない）。

var MARUMIE_NO_RUN = true;   // SNS Export を部品として読み込むため
var MARUMIE_DIR = File($.fileName).parent.fsName;

function marumieBatch(inFolder, look, finish, sns) {
  var files = inFolder.getFiles(function (f) { return f instanceof File && /\.(jpe?g|png|tiff?|psd|heic)$/i.test(f.name); });
  var out = new Folder(inFolder.fsName + '/MARUMIE_out');
  if (!out.exists) out.create();
  var steps = [];
  if (look) steps.push(MARUMIE_DIR + '/MARUMIE ' + look + '.jsx');
  if (finish == 'Soft Light') steps.push(MARUMIE_DIR + '/MARUMIE Soft Light.jsx');
  if (finish == 'Light Flare') steps.push(MARUMIE_DIR + '/MARUMIE Soft Light 60 (Light Flare).jsx');
  if (sns) $.evalFile(new File(MARUMIE_DIR + '/MARUMIE SNS Export.jsx'));
  var oldDialogs = app.displayDialogs;
  app.displayDialogs = DialogModes.NO;
  var done = 0, errors = [];
  try {
    for (var i = 0; i < files.length; i++) {
      var doc = null;
      try {
        doc = app.open(files[i]);
        if (doc.mode != DocumentMode.RGB) doc.changeMode(ChangeMode.RGB);
        for (var k = 0; k < steps.length; k++) $.evalFile(new File(steps[k]));
        var name = doc.name.replace(/\.[^.]+$/, '');
        var o = new JPEGSaveOptions(); o.quality = 11; o.embedColorProfile = true;
        doc.saveAs(new File(out.fsName + '/' + name + '_MARUMIE.jpg'), o, true, Extension.LOWERCASE);
        if (sns) marumieSnsExport(doc, true);
        done++;
      } catch (e) {
        errors.push(files[i].name + '：' + e);
      } finally {
        if (doc) try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
      }
    }
  } finally {
    app.displayDialogs = oldDialogs;
  }
  return { total: files.length, done: done, errors: errors, out: out };
}

function marumieBatchDialog() {
  var w = new Window('dialog', 'MARUMIE Batch');
  w.alignChildren = 'fill';
  var p1 = w.add('panel', undefined, '写真のフォルダ');
  p1.orientation = 'row';
  var path = p1.add('edittext', undefined, ''); path.characters = 36;
  var pick = p1.add('button', undefined, '選ぶ...');
  pick.onClick = function () { var f = Folder.selectDialog('写真のフォルダを選んでください'); if (f) path.text = f.fsName; };
  var p2 = w.add('panel', undefined, '色調');
  p2.orientation = 'row';
  var l0 = p2.add('radiobutton', undefined, 'なし'), l1 = p2.add('radiobutton', undefined, 'Day'), l2 = p2.add('radiobutton', undefined, 'Night');
  l0.value = true;
  var p3 = w.add('panel', undefined, '仕上げ');
  p3.orientation = 'row';
  var f0 = p3.add('radiobutton', undefined, 'なし'), f1 = p3.add('radiobutton', undefined, 'Soft Light'), f2 = p3.add('radiobutton', undefined, 'Light Flare (60%)');
  f0.value = true;
  var sn = w.add('checkbox', undefined, 'SNS 用（Instagram 4:5 と X 用）も書き出す');
  var bt = w.add('group'); bt.alignment = 'right';
  bt.add('button', undefined, 'キャンセル', { name: 'cancel' });
  bt.add('button', undefined, '実行', { name: 'ok' });
  if (w.show() != 1) return;
  var folder = new Folder(path.text);
  if (!path.text || !folder.exists) { alert('写真のフォルダを選んでください'); return; }
  var look = l1.value ? 'Day' : (l2.value ? 'Night' : null);
  var finish = f1.value ? 'Soft Light' : (f2.value ? 'Light Flare' : null);
  var r = marumieBatch(folder, look, finish, sn.value);
  alert(r.done + ' / ' + r.total + ' 枚を書き出しました：\n' + r.out.fsName + (r.errors.length ? '\n\nうまくいかなかった写真：\n' + r.errors.join('\n') : ''));
}

if (typeof MARUMIE_BATCH_TEST == 'undefined') marumieBatchDialog();
