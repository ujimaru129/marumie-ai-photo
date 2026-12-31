# MARUMIE Photoshop アクション 引き継ぎ資料

最終更新：2026-12-14（Hidamari Finish を追加。その前に Photoshop 2027 へ移行、Nijimi Finish を Camera Raw のグローに切り替え）

使い方そのもの（ユーザー向け）は `README.md`。この資料は「次に作業する人（Claude）」向けで、
どこに何があるか、どう作り直し・テストするか、ハマりどころ、ユーザーの好みとルールをまとめたもの。

---

## 1. 場所

| もの | 場所 |
|---|---|
| ソース（正） | リポジトリ `ujimaru129/marumie-ai-photo` の `tools/photoshop/`（ブランチ `main`） |
| Mac 上のリポジトリ | `/Users/tadashi/marumie-ai-photo`（`git pull -q origin main` で更新） |
| インストール先 | `/Users/tadashi/Documents/MARUMIE_Photoshop/`（書類 > MARUMIE_Photoshop） |
| アクションセット | 上のフォルダの `MARUMIE.atn`。Photoshop のアクションパネルの「MARUMIE」セット |
| 開発用ツール | `tools/photoshop/dev/`（`install.sh`, `build_atn.py`, `test_harness.jsx`） |

- `.atn` は各 .jsx の **絶対パス** を記録している。.jsx はインストール先に置いたままにすること（移動すると動かなくなる）。
- 共通ライブラリ `MARUMIE_lib.jsxinc` は各 .jsx から `#include` で相対読み込み。アクション経由でも読めることを確認済み。
- Day / Night は `File($.fileName).parent` にある ICC（cube2icc.py で 3D LUT → ICC deviceLink に変換したもの）を使う。

## 2. Mac で動かす方法（Claude Code のクラウドセッションから）

- Mac は `request_computer_folder` で接続（フォルダ marumie-movie-plugins、computer macbook-pro-2）。Bash/Read/Write に `_host: "macbook-pro-2"`。
  **よく切れる**ので、切れたら list_computer_folders → request_computer_folder で付け直す。
- Photoshop の操作：
  ```
  osascript -e 'with timeout of 300 seconds' \
    -e 'tell application id "com.adobe.Photoshop" to do javascript (read POSIX file "/path/to/x.jsx" as «class utf8»)' \
    -e 'end timeout'
  ```
  1 コマンドは最長 10 分（Mac 側の制限）。
- git：コンテナで commit → `git push -q origin main`（コンテナから通る）→ Mac で `git pull -q origin main`。

## 3. 更新手順（スクリプトを直した・増やしたとき）

1. `tools/photoshop/` の .jsx を編集（新規なら `dev/build_atn.py` の `ACTIONS` にも追加、README にも説明を追加）
2. commit & push、Mac で pull
3. Mac で `zsh tools/photoshop/dev/install.sh`（インストール先にコピー）
4. 新しいアクションを足した／並びを変えたときだけ `python3 tools/photoshop/dev/build_atn.py`
   （.atn を作り直し、Photoshop の MARUMIE セットを削除→再読み込み。最後に読み込まれたアクション名一覧を表示）
   .jsx の中身だけ直したときは不要（アクションは毎回ファイルを読むので、コピーするだけで反映）。
5. Photoshop の再起動は不要。

### .atn の形式（build_atn.py に実装済み）
- ヘッダ：`I(16)` + ustr('MARUMIE') + `0x01`（展開）+ `I(アクション数)`
- 各アクション：`H(0)` + `00 00` + `H(0)` + ustr(名前) + `0x00` + `I(1)`（項目数）+ 項目
- 項目：`01 01 00 00` + 'TEXT' + astr('AdobeScriptAutomation Scripts') + astr('Scripts') + `i(-1)` + 記述子[4:]
- 記述子：Photoshop 上で `ActionDescriptor` に `jsCt`（パス）と `jsMs`（"undefined"）を入れて `toStream()`、先頭 4 バイト（バージョン）を除く
- ustr = `I(文字数+1)` + UTF-16BE + `\0\0`、astr = `I(長さ)` + ASCII

## 4. アクション一覧（セット内の順）

**2026-12-27：パネルに出る名前を 51 個すべて日本語にした**（ユーザーの希望。2026-12-28 に背景をぼかす 3 個を足して 54 個）。日本語名と .jsx の対応と、いまの並びは `dev/build_atn.py` の `ACTIONS` が正。.jsx のファイル名・レイヤーのグループ名・この資料の中の名前は英語のまま。`app.doAction` は日本語名で呼ぶ（例：`app.doAction('赤みを抑える','MARUMIE')`）。下の表の番号は当時の並び。

| # | アクション | ファイル | 中身（要点） |
|---|---|---|---|
| 1 | Soft Light | MARUMIE Soft Light.jsx | 既存。ソフトライト系の仕上げ |
| 2 | Light Flare (60%) | MARUMIE Soft Light 60 (Light Flare).jsx | 既存。上の 60% 版＋光 |
| 3 | Day | MARUMIE Day.jsx | 既存。ICC deviceLink で LUT 適用 |
| 4 | Night | MARUMIE Night.jsx | 同上 |
| 5–7 | Cellulite Smooth (Light/Medium/Strong) | MARUMIE Cellulite Smooth *.jsx | `M.smoothCut` 人物切り抜き方式。tex 0.0012、big 0.006 / 0.010 / 0.016、Grain 100。グループ内に「Subject（人物だけに効く）」「Shape（形と陰影）」「Texture（質感）」。外側グループは全隠しマスク → 白ブラシで塗った所だけ効く |
| 8 | Contour (Liquify) | MARUMIE Contour (Liquify).jsx | スタンプして「MARUMIE Contour（ゆがみ）」を最上位に作り、ゆがみを DialogModes.ALL で開く。キャンセル時はレイヤー削除 |
| 9 | Leg Slim (Liquify) | MARUMIE Leg Slim (Liquify).jsx | なげなわ選択が必須。選択を一時チャンネルに保存 → スタンプ → 最上位へ → 選択を戻してぼかし（長辺×0.002）→ ゆがみ。選択外は動かない想定（足を組んでいる・くっついている時用） |
| 10 | Arm Slim (Liquify) | MARUMIE Arm Slim (Liquify).jsx | 同上の腕版 |
| 11 | Body Smooth（旧 Elbow Smooth） | MARUMIE Body Smooth.jsx | lib の `M.skinSmooth`（2026-12-19 に単独版から lib へ移した。中身は同じ）。人物切り抜き、tex=長辺×0.00025、big=長辺×0.003、Grain 60%。グループ内に「Shadow Lift（影だけ明るく）」カーブ（輝度）をオンで同梱 |
| 11b | Face Smooth | MARUMIE Face Smooth.jsx | `M.skinSmooth` で tex=長辺×0.0006、big=長辺×0.0025、Grain 100%、Shadow Lift は最初オフ（毛穴を残してムラだけ取る） |
| 12 | Shadow Lift | MARUMIE Shadow Lift.jsx | 色域指定「肌色」（許容量 40、顔検出オフ）→ ぼかし → そのマスクでカーブ [[0,0],[48,60],[110,116],[180,180],[255,255]]、描画モード輝度。黒い服・背景は変わらない。肌が取れないときはメッセージを出して全体にかける |
| 13 | Redness Fix | MARUMIE Redness Fix.jsx | 色相・彩度（レッド系、範囲 315/345/15/45）H+6、彩度−25、明度+4。グループは全隠しマスク |
| 14 | Skin Tone Match | MARUMIE Skin Tone Match.jsx | 選択範囲（顔など見本の肌）が必須。範囲内の平均 RGB を取り、べた塗り「Face Tone（顔の肌色 R.. G.. B..）」をカラーモード 50% で。グループは全隠しマスク → 合わせたい所を塗る |
| 15 | Dodge & Burn | MARUMIE Dodge & Burn.jsx | 「Burn（暗く）」128→106、「Dodge（明るく）」128→150 のカーブ（輝度）、マスクは黒 |
| 16 | Fabric Smooth | MARUMIE Fabric Smooth.jsx | 選択範囲が必須。`smoothCut` area 'selection'、tex 0.0004、big 0.004、Grain 70（服のシワ） |
| 17 | Fabric Smooth (Strong) | MARUMIE Fabric Smooth Strong.jsx | 同上、名前「MARUMIE Fabric Smooth（強）」、tex 0.0006、big 0.012、Grain 80 |
| 18 | Eye & Detail | MARUMIE Eye & Detail.jsx | スタンプ → 彩度を下げる → ハイパス（長辺×0.0008）→ オーバーレイ 70% ＋ カーブ 128→138 輝度 60%。グループは全隠しマスク |
| 19 | Nijimi Finish | MARUMIE Nijimi Finish.jsx | 最後にかける全体の仕上げ。stilllife さんの Lightroom プリセット「Nijimi」（CineStill 800T 風、Nijimi.xmp）が元。スタンプ → スマートオブジェクト → Camera Raw フィルターに、プリセットの数値を XMP の形で `XMPp`（XMP Parameters）に渡す（Contrast2012 +25, Highlights2012 −15, Blacks2012 −5, Vibrance −5, カラーグレーディング 228/26・183/9・50/8・バランス −15・ブレンド 50, HSL, 粒子 22/30/45, Glow 80・Range 55・Warmth 0・Spread 30・Style 2）。結果は元の Nijimi.xmp をそのまま渡したときと画素まで同じ。Camera Raw が 18.6 未満（Info.plist の版で判定）のときだけ、項目ごとのキー（Cr12 など）で渡し、グローの代わりに「Nijimi Glow（光のにじみ）」グループ（彩度を下げる → レベル 215–250 → ぼかし 長辺×0.008 → レベル 0–110 → ぼかし 長辺×0.006、べた塗り (255,82,40) 乗算、スクリーン 70%）を足す。マスクなし（全体） |
| 20 | Hidamari Finish | MARUMIE Hidamari Finish.jsx | 最後にかける全体の仕上げ（昼の室内・夕方向け）。ユーザーの参考写真（窓の光の部屋の人物、リポジトリには入れない）の色を測って作った LUT `assets/luts/MARUMIE_Hidamari_{33,65}.cube`（式は `dev/make_hidamari_lut.py`：彩度を色相ごとに調整・緑を青緑へ 14° 回す → 明るさのカーブ 黒 0.115・白 0.895 → スプリットトーン 影 (−.024,+.006,+.022)・中間 (+.010,+.002,−.030)・ハイライト (−.018,+.004,+.010)・赤 −.006）。`install.sh` が 65 の .cube から `MARUMIE_Hidamari.icc` を作る。グループ「MARUMIE Hidamari（仕上げ）」に カラールックアップ 100% と「Hidamari Grain（粒子）」（50% グレー → ノイズ 6% ガウス 白黒 → ぼかし 長辺×0.00012 → オーバーレイ 55%）。マスクなし（全体） |
| 21 | SNS Export | MARUMIE SNS Export.jsx | 統合した複製を 8bit・sRGB に。X：長辺 2048、USM(40,0.5,0)。Instagram：4:5 で人物の頭上 6% を残して切り抜き → 1080×1350、USM(50,0.5,0)。JPEG 品質 11、`元ファイルのフォルダ/MARUMIE_SNS/`（未保存ならデスクトップ） |
| 22 | Batch | MARUMIE Batch.jsx | フォルダ内の jpg/png/tif/psd/heic に Look（Soft Light/Day/Night など）を順にかけ、`MARUMIE_out/名前_MARUMIE.jpg` に保存。オプションで SNS Export も |
| – | Shine Fix（テカリを抑える） | MARUMIE Shine Fix.jsx | `M.shineFix` → `M.skinPatch`（Dark Patch Fix と共通、shine: true）。なげなわが必須。まわりの肌の明るさから白までの 6〜20% を超えた所を抜いて、まわりの肌色で埋め、「比較（暗）」で重ねる。グループ 90%、描画モード通常 |
| – | Teeth & Eyes（歯と白目をきれいに） | MARUMIE Teeth & Eyes.jsx | `M.whiten`。なげなわが必須。赤み（R−G）がまわりの肌の 58〜84% より低く、明るい所だけをマスクにし、細い血管のすき間は広げて縮めて埋める。彩度 −65 ＋ 明るさのカーブ（輝度）、グループ 80% |
| – | Stray Hair（後れ毛を整える） | MARUMIE Stray Hair.jsx | `M.strayHair`。人物を抜いた背景に「ダスト＆スクラッチ」（長辺×0.004、しきい値 5）。内側のマスク＝背景だけ、外側は全隠しで白ブラシ |
| – | Background Blur Light / Medium / Strong（背景をぼかす 弱・中・強） | MARUMIE Background Blur *.jsx | `M.backgroundBlur(size, label)`、size＝0.004 / 0.008 / 0.015（長辺比）。人物を抜いてまわりの色で埋めた背景に「ぼかし（レンズ）」。人物の下端が画面の下端に届いていないとき（足もとが写っている）は、レイヤーマスクを奥行きとして使い、床から上へ強める。グループのマスク＝背景だけ。スマートオブジェクトには「ぼかし（レンズ）」をかけられない（エラーになる）ので 3 種に分けた |
| – | Color Cast: Background / Subject / Photo（色かぶりを直す） | MARUMIE Color Cast *.jsx | `M.colorCast('bg'/'subj'/'all')`。長辺 80px の一時複製を BMP で書き出して画素を読み（`M.withPixels`）、`M.castGain` で R・G・B の倍率を出してカーブ（カラー、グループ 85%）に。範囲を選んでおくとそこが基準 |

※ 数値の「長辺×0.00xx」はピクセル半径 = 画像の長辺 × 係数。

## 5. 中核の仕組み：smoothCut（人物／選択範囲で切り抜く周波数分離）

`MARUMIE_lib.jsxinc` の `M.smoothCut(doc, opts)`：

1. スタンプ（表示を統合した一時レイヤー）
2. 人物を選択（`autoCutout`＝被写体を選択）または現在の選択範囲 → チャンネルに保存し、レベル補正 100–156 で境界を硬くする（`M.harden`）
3. スタンプを切り抜いて透明レイヤーにし、それにガウスぼかし。**透明部分は平均に入らない**ので背景の色が人物ににじまない
4. 複製→結合を 4 回して不透明に（`M.blurSolid`）＝「Shape（形と陰影）」
5. 質感 = 元 − 少しぼかしたもの（画像操作の「減算」スケール 2、オフセット 128。16bit は反転＋加算）→ 描画モード リニアライト ＝「Texture（質感）」
6. 内側グループのマスク = 選択範囲、外側グループのマスク = 全部隠す → ユーザーが白ブラシで塗った所だけ効く

### 設計の経緯（同じ失敗を繰り返さないため）
1. ぼかし（表面）方式 → チャンネルごとに効くので **赤い点々ノイズ**（ユーザー指摘「Medium と hard が赤いノイズ」）
2. 輝度だけフェード → 影の端（腕の影の端っこ）で平らにした陰影の赤みが残る
3. 3 バンド分離＋エッジ保護 → 赤は消えたが、ひじはエッジ保護がシワのある輪郭をマスクしてしまい「変わらない」
4. **人物切り抜き方式（現行）** → 赤くならない・輪郭ギリギリまで効く・背景がにじまない。ユーザー確認「赤くならなくなった」
5. ひじは Grain でシワが戻ったので tex を 0.00025、Grain 60 に下げた

「輪郭はボケるか？」への答え：切り抜いてからぼかすので、輪郭の外の色は混ざらない。Strong でも輪郭は保たれる（ただし大きくかけると立体感は減るので Shape の不透明度で調整）。

## 6. テスト方法

- **ユーザーが開いている写真は閉じない・保存しない・変更しない。** テストは `src.duplicate('mtest', true)` で縮小複製を作り、保存せずに閉じる。
  自分が作った一時ドキュメント（mtest, celltest, armtest, elbowcheck_tmp, sl_tmp, snstest, playtest など）だけ閉じてよい。
  （「全部保存せずに閉じる」は自動チェックで拒否された）
- **alert が出るとダイアログで Photoshop が止まる**（osascript がタイムアウト、ユーザーが閉じるまで止まる）。
  外側で alert を上書きしても `$.evalFile` の中には効かない → `alert(` を `$.global.ALERTS.push(` に置換したコピーを `/tmp/marumie-ps-test/q/` に作って使う。手順は `dev/test_harness.jsx` の冒頭コメント。
- `dev/test_harness.jsx`：開いている写真の縮小複製に各スクリプトをかけ、レイヤー構成・時間・メッセージを文字で返す。
- アクションとしての再生確認：`app.doAction('Redness Fix','MARUMIE')` か `Ply` 記述子。osascript の戻り値は空になるが正常。
- テストで書き出した写真由来のファイルは確認後に削除する。`/tmp/marumie-ps-test/` には合成画像などの作業ファイルが残っている（写真由来のものは削除済み）。

### テスト済み
- Cellulite Medium（縮小複製で 4〜5.6 秒）、Elbow（実写真の複製でシワが輪郭まで消え、背景のにじみなし）
- Shadow Lift：ランプで 20→26, 48→60, 110→116, 180→180, 255→255。黒い水着・帽子・背景がマスク外
- Redness / Dodge & Burn / Eye & Detail / Skin Tone Match（範囲あり・なし）/ Fabric 2 種（範囲あり・なし）
- SNS Export：Instagram 1080×1350 sRGB（切り抜き良好）、X 1365×2048
- Batch：合成 JPG 2 枚で Day + Soft Light + SNS → 2/2 成功
- アクション経由の `#include` 読み込み（Redness Fix を再生）

- Nijimi Finish：合成の夜景（暗い背景・肌・白い光の点・緑と青）で、影が青く・緑がティール寄り・粒子あり、光のまわりだけ赤橙ににじみ、肌は光らない。Photoshop 2027（28.0.1）・Camera Raw 19.0.1 で、元の Nijimi.xmp を渡したときと画素の差 0。古い Camera Raw 用の分かれ道も（強制して）動作確認。`app.doAction('Nijimi Finish','MARUMIE')` で再生も確認
- Hidamari Finish（2026-12-14、Photoshop 2027）：人物写真 2 枚の縮小複製（1400px）に `app.doAction('Hidamari Finish','MARUMIE')`。レイヤー構成どおり。粒子を隠した結果と、Python で .cube をかけた結果の差は平均 0.7 レベル（99% 点で 3）。ProPhoto RGB の書類では sRGB より色が強めに出る（LUT は書類の数値に直接かかるため）。ユーザー判断「このままでいい」
- Subject Liquify（2026-12-15）：ユーザーの希望「被写体マスク → 背景透過レイヤー → 透過部分をゆがみでマスク」。背景の人物の所をコンテンツに応じた塗りつぶしで消すレイヤーも作る（ユーザーが選択）。人物写真 2 枚の縮小複製（1500px）で、ゆがみを開かずに実行（`$.global.MARUMIE_NO_DIALOG=true`）して 2.4〜4.6 秒、重ねた結果と元の差は平均 0.2 レベル。白い壁の写真は人物が画面の大半なので塗りつぶしの中はにじむが、輪郭のまわり（細くしたときに見える所）は背景になる。ゆがみの画面での操作はユーザーが確認する
- Liquify All Layers（2026-12-16）：ユーザーの希望「調整レイヤー（Shadow Lift）とグループ（Elbow Smooth）を作った状態から、ゆがみを全レイヤーに対応させたい」。全レイヤーを選んでスマートオブジェクトにまとめ（`newPlacedLayer`）、ゆがみをスマートフィルターとしてかける（中のレイヤーもゆがみもあとから直せる）。背景は `slct` に `addToSelection` で 1 枚ずつ足すと選べる。テスト用の新規書類（背景・マスク付きグループ・マスク付きトーンカーブ）で、ゆがみを開かずに実行して、まとめる前後の差 0、レイヤーは 1 枚、ゆがみ（ダイアログなし）でスマートフィルターが 1 つ付くことを確認。キャンセル時はヒストリーを実行前に戻す。ゆがみの画面での操作はユーザーが確認する
- Grain（2026-12-18）：ユーザーの希望「ノイズのプリセットを作りたい。Lightroom で仕上げに使えるプリセットか、Photoshop のアクションで」。両方作った。Lightroom は `make_lr_presets.py` の GRAIN（グループ「MARUMIE Grain」、粒子の 3 項目だけ。Off 0/25/50・Fine 15/15/35・Film 400 25/25/50・Film 800 40/35/60・16mm 60/55/70）。Photoshop は `M.grain`：50% グレー（`Fl ` の Gry）→ スマートオブジェクト → Camera Raw フィルター（粒子だけの XMPp）→ リニアライト 50%。わかったこと：Camera Raw の粒子は明るさによらず同じ強さで足される（ガンマの値で、白と黒の近く以外は標準偏差が一定）・白黒（RGB で同じ）・グレーにかけても写真にかけても粒の模様は同じ（相関 0.98）・粒の大きさは画像の大きさに比例する（大きい画像ほど 1 画素あたりの粒が大きく弱い）。だからリニアライト 50% で写真に直接かけたのとほぼ同じ（差は平均 Fine 0.17・400 0.20・800 0.63・16mm 2.2 レベル。大きい粒は直接かけると写真が少しぼけるが、レイヤーではぼけない）。プリセットの .xmp を Camera Raw フィルターにそのまま渡すと、粒子だけを渡したときと差 0。納品 JPG の複製（2000×3000）で `app.doAction` 4 種を確認、グループの中のレイヤーを選んでいても一番上に作られる。Lightroom Classic は開き直すとプリセットが出る（未確認）
- Photobook（2026-12-18）：ユーザーの希望「写真集を作っている。絵変わりするプリセットと綺麗に見せるプリセット」。選んだのは 雑誌のようなモデルポートレート・モノクロ・暗くしっとり・色あせたフィルム、綺麗に見せるのは「肌重視・透明感」、見せ方は画面と印刷の両方、見本は FocusTether の最新の撮影（20261214_thefirst）。その撮影のカタログ（撮影フォルダの中の .lrcat、Lightroom が開いている）をコピーして読むと、フラグ付き 15 枚は全部レタッチ済みの TIF（-Edit-Edit.tif）で、プロファイルは Embedded → 富士フイルムのプロファイルは効かないので、Photobook はプロファイルを書かない。露出と WB も書かない。`make_lr_presets.py` の PHOTOBOOK（6 種、グループ「MARUMIE Photobook」）。新しく使う項目（全 HSL・ConvertToGrayscale・GrayMixer・周辺光量・かすみ・カラーグレーディングの輝度と全体・トーンカーブ（点））は FULL_NEUTRAL として Cinema・Nijimi・Astia にも初期値で書いた（Camera Raw で前後の差 0 を確認）。プリセットにトーンカーブ（点）を書くため `preset()` に curve を足した（RGB 別は直線）。見本：TIF 4 枚（0067・0100・0159・0177）の縮小コピーに、カタログの露出・WB ＋ プリセットを Camera Raw フィルターでかけて比べた。最初は Moody が「いまの設定」と見分けにくかったので強めた（ハイライト −45・白 −22・赤の彩度 −28・影の色 205°/24 など）
- Catchlight（2026-12-18）：ユーザーの希望「目にキャッチライトが入っていないときに追加できる機能を Photoshop と Lightroom に」。Photoshop は `M.catchlight`（Round / Softbox / Ring の 3 アクション）、瞳を楕円選択で囲んでから実行。**注意（失敗の記録）**：最初は選択範囲を作業用パスにして楕円ごとに読んだが、`app.doAction` から動かすと DOM の `subPathItems` が片目分しか返さず、チャンネルの参照も「該当する要素はありません」になった（`$.evalFile` で直接動かすと正しい）。Action Manager で `Dplc`（選択をチャンネルに複製）→ パスを作る → `executeActionGet` で `pathContents` を読む形に変えたところ、**Photoshop が落ちた**（ユーザーが開いていた 0204-Edit.psd は自動保存から「復元」で戻り、ユーザーが保存した）。今の形はパスを使わない：DOM で選択をチャンネルに保存し、外枠を瞳の高さの 1/4 の幅の縦の帯（横に並ばないときは横の帯）で区切って、保存した選択と重なる帯の続きを 1 つの瞳とする。チャンネルは毎回 `getByName` で取り直す。テストはユーザーの写真を開いたまま行わないか、先に保存してもらう。納品 JPG の複製（2000×3000）から元のキャッチライトを OpenCV の inpaint で消したものに、`app.doAction` で 3 種とも両目に入ることを確認（1 回 0.35 秒、一時チャンネルは残らない、グループを動かしてもマスクは瞳に残る）。Lightroom はマスクの効果プリセット（`~/Library/Application Support/Adobe/Lightroom/Local Adjustment Presets/*.lrtemplate`、Lua、値は −1〜1・露光量は ±4 EV を ±1）を `make_lr_presets.py` の CATCHLIGHT で作る。同じ数値を Camera Raw フィルターの円形グラデーション（`crs:CircularGradientBasedCorrections`、**`crs:Flipped="true"` で内側に効く**。false だと外側全体が白く飛んだ）に入れて、瞳の中の明るさが 53 → 255（ふつう）・204（控えめ）になることを確認。.lrtemplate と XMP の数値の単位が同じかは未確認（Lightroom での見た目はユーザーが確認する）
- Clone Layer（2026-12-18）：ユーザーの希望「スマートオブジェクトをラスタライズせずにスタンプツールでいらないものを削除するときのアクション」。`M.cloneLayer`：選んでいるレイヤーのすぐ上に空のレイヤー「MARUMIE スタンプ（元の名前）」を作り、クリッピングとリンク。**`doc.artLayers.add()` はアクションから動かすといちばん上にできることがあったので、必ず `move(src, PLACEBEFORE)` してから `grouped = true`**。`M.cloneTool`：コピースタンプツールを選び、`currentToolOptions` を読んで書き戻す（`setd`、参照は `cloneStampTool` のクラス）。サンプルのキーは charID だけで、**`StmS`＋`StmB` の両方オンで「現在のレイヤー以下」**（StmS だけ＝すべてのレイヤー、両方オフ＝現在のレイヤー。StmB だけでは画面の表示は「現在のレイヤー」のまま）。`StmA` は「調整あり」、`StmI` は調整レイヤーを無視。オプションバーの表示を画面で見て確かめた。テストは新しく作った書類（スマートオブジェクト＋上にレイヤー）で、`app.doAction` から 2 回実行（2 回目はレイヤーを増やさない）
- Remove All Layers（2026-12-20）：ユーザーの希望「ゆがみではなく削除ツールを全てのレイヤーに対応させたい」。Body Smooth のグループは作ったときの写真を中に持つので、下だけ消しても上に残って見える。`M.removeLayer`：いちばん上に空のレイヤー「MARUMIE 削除（全レイヤー）」を作り、`app.currentTool = 'removeTool'`。いちばん上がもうそのレイヤーなら増やさず、途中に埋もれていれば新しく作る。**削除ツールの `currentToolOptions` は中身が空（count 0）で返るので、「全レイヤーを対象」はスクリプトから読むことも変えることもできない**（画面で確かめてもらう）。テストは新規書類で `app.doAction` から（グループの中を選んだ状態・2 回目・埋もれた状態）。実際になぞって消すところはユーザーが確認する。`app.doAction` を含むスクリプトは osascript に戻り値が返らないので、結果はファイルに書き出す
- Body / Face Smooth（2026-12-19）：ユーザーの質問「エルボーで作ったのを顔用とか体用とか部分で分けた方がいい？」に、消える大きさは写真の長辺で決まり部分は関係ないので体は分けず、毛穴を残したい顔用だけ足すと答え、「作って」。途中で「Elbow を Body に変更しておいて」。Elbow Smooth.jsx を `git mv` で Body Smooth.jsx にし、中身を lib の `M.skinSmooth(o)`（o.title / big / tex / grain / lift）へ移した（big は `max(tex×3, 長辺×big)`。元は tex×4 だったが Body の値では結果は同じ）。インストール先の古い「MARUMIE Elbow Smooth.jsx」は消した。撮影写真 0067 の TIF の複製（4760×7140・16bit、顔のアップ）に `app.doAction` で両方かけ、グループのマスクを全部白にして比べた：頬の 0.5〜2px 帯（毛穴）の残り Body 48%・Face 100%、3〜12px 帯（ムラ）Body 23%・Face 51%。所要 Body 8.0 秒・Face 6.7 秒
- Dark Patch Fix（2026-12-20）：ユーザーの相談「肌の黒い部分が浮かび上がってくるのはボディスムースもセルライトも一緒。どうにかならないか、新しいアクションでもいい」（水着のふち沿いの黒ずみ）。`M.darkPatch`：なげなわの囲みを抜いた肌だけを、長辺×0.048 → 0.024 → 0.012 → 0.006 → 0.003 のぼかしで重ねて埋め（透明は平均に混ざらない）、質感（tex=長辺×0.0006）をリニアライトで戻す。グループ不透明度 90%、マスク＝囲み（ぼかし 長辺×0.003）∩ 肌。肌の判定は、囲みのすぐ外側の赤チャンネルの上位 60% の中央値 med に対して 35〜55% のレベル補正。ProPhoto では水着の明るい縁取りの赤も高く、白い点が出たので、(赤＋反転した青)÷2 のチャンネルをレベル 119〜126 にして、青が赤より明るい所を外した。`app.doAction` で確認：0238 の保存済みコピー（16bit ProPhoto、4217×6325）5.5 秒、濃い黒ずみを足した 8bit 版 5.8 秒。黒ずみ RGB 163,133,127 → 216,192,181（近くの肌 235,215,205）、囲みの外の差 0、水着の差は平均 0.00、一時チャンネルは残らない
- 背景をぼかす 3 種（2026-12-28）：ユーザーの希望「背景ぼかすも入れて」。実写 1 枚（736×1104 の全身と、その上半身の切り抜き）と、それを 4800×7200・16bit・ProPhoto に拡大したものだけで確認。人物の中の差 0、約 2.5 秒、大きい写真は約 30 秒。「ぼかし（レンズ）」の光の強調は白い所に虹色の縁、ノイズは暗い所にざらつきが出たので 0 にした
- 肌・髪・色かぶり・歯の 6 個（2026-12-27）：ユーザーの希望「テカリ・後れ毛・背景／人物／全体の色かぶり・歯と白目」。正解の分かる合成の人物画（1800×2400）と、実写 1 枚（736×1104、屋外）で確認。**本物の顔のアップでは未確認**（テカリ・歯と白目は合成だけ）
  - テカリ：光っている所だけを差し替えると、ふちに薄い輪が残った → 囲み全体を「比較（暗）」で重ねる形にした。共通化した Dark Patch Fix は、直す前の版と画素の差 0
  - 後れ毛：毛の所の差 124.9 → 2.0、人物の中の差 0
  - 色かぶり：背景 171,146,111 → 151,149,144（人物の差 0）。色かぶりのない屋外の写真で雲を「白」とみなして空が桃色に寄った → もともと白・グレーに写っている所が十分あれば、そちらを優先する（`settle.score`）
  - ExtendScript の計算は 1 画素 0.5 ミリ秒ほどかかり、長辺 160px では 12〜46 秒 → 80px で写真全体は約 2 秒、背景・人物は「被写体を選択」を入れて約 10〜15 秒
  - 埋め込みだけのプロファイル（例：「sRGB」という名前のもの）には、名前では戻せずエラーになる → 割合だけを使う
- Palette 10 種（2026-12-15）：ユーザーが見せた 4 色パレットの画像 10 枚（35MM · CINEMA の「FILM STILL」）から。使い方はユーザー選択で「写真の色をパレットに寄せる」。名前は画像の題に合わせたが、Arrakis Gold は映画の固有名なので Desert Gold にした。`app.doAction` で 3 種を実行して、.cube を Python でかけた結果との差は平均 0.23〜0.29 レベル（99% 点で 1）
- Hidamari のプロファイル（2026-12-14）：`dev/make_hidamari_profile.py` で Adobe の LUT プロファイルと同じ形（crs:RGBTable）の .xmp を作り、`~/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE Hidamari.xmp` に置いた。Camera Raw フィルターの `XMPp` に `<crs:Look>`＋`<crs:Parameters>`（表を埋め込んだ形）で渡すと、.cube の計算との差は平均 0.25 レベル（合成チャート・人物写真の縮小とも）。UUID だけの参照（Stubbed）では、Photoshop を起動したままだと効かなかった（プロファイル一覧は起動時に読むため、と思われる）。Lightroom Classic を開き直すと一覧に出ることを、ユーザーが確認した（2026-12-14）
- Lightroom の現像プリセット 2 つ（2026-12-14、`dev/make_lr_presets.py`）：MARUMIE Hidamari（プロファイル 適用量 50 ＝ `crs:Amount="0.5"`、表も埋め込み ＋ 粒子 15/25/50）と MARUMIE Nijimi（Nijimi.xmp と同じ数値＋プロファイル Adobe カラー）。切り替えで設定が残らないよう、両方に同じ項目の組を書く。Camera Raw フィルターで、Nijimi プリセットは元の Nijimi.xmp と画素の差 0、Hidamari は元とプロファイル 100% のちょうど中間を確認。置き場所は `~/Library/Application Support/Adobe/CameraRaw/Settings/MARUMIE {Hidamari,Nijimi} Preset.xmp`。Lightroom Classic 16.0.1 で 2 つとも出ることをユーザーが確認した
  - Hidamari にトーンカーブの範囲を追加（ユーザーが Lightroom で決めた値。カタログの Adobe_imageDevelopSettings をコピーして読み取った）：ハイライト −5・ライト 0・ダーク −18・シャドウ +5、区切り 20/60/76。Nijimi 側は初期値（0、25/50/75）に戻す。Camera Raw で、Nijimi プリセットは元と差 0 のまま。Lightroom Classic で入ったことをユーザーが確認
  - 2026-12-14：Lightroom 側の名前を「MARUMIE Cinema」に変更（ユーザーの希望。Photoshop のアクションは Hidamari Finish のまま）、プリセットの適用量を 30（`crs:Amount="0.3"`）に → 同日ユーザーの希望で 50（`0.5`）に戻した。プロファイルとプリセットの UUID は最初の名前（MARUMIE Hidamari）から作ったまま変えない（かけ済みの写真のため）。古い `MARUMIE Hidamari.xmp` / `MARUMIE Hidamari Preset.xmp` は Settings フォルダからゴミ箱へ。リポジトリは `assets/luts/MARUMIE_Cinema_{Profile,Preset}.xmp`。Nijimi のプロファイルは Adobe カラーでユーザー了承済み
  - 2026-12-14：「MARUMIE Nijimi（Pro Neg）」を追加（ユーザーの希望。カメラは FUJIFILM X-T5、ふだん「カメラ Pro Neg Std」で撮る）。`crs:CameraProfile="Camera Pro Neg Std"` だけで Look なし（ユーザーが Lightroom で保存した FT Classic Chrome.xmp と同じ書き方）。名前はカタログの記録から。富士の Pro Neg Std は .dcp ファイルとしては見当たらないが、Raw の複製にサイドカーで指定して Photoshop で開くと効く（存在しない名前は Adobe Standard と差 0、Pro Neg Std は差 1.8）。Cinema のあとにこのプリセットを押すとプロファイルが Pro Neg Std に切り替わることを、Lightroom でユーザーが確認
  - 2026-12-14：ユーザーの希望で Nijimi（Pro Neg）の強さを 50% に（`make_lr_presets.py` の `half()`：量の項目だけ 0 に向けて半分、0 から遠い側に丸める。Contrast +13・Highlights −8・Blacks −3・Vibrance −3・影/中間/ハイライトの彩度 13/5/4・バランス −8・HSL も半分・粒子 11・Glow 40。色相・ブレンド・粒子のサイズと粗さ・グローの範囲などはそのまま）。Adobe カラー版の Nijimi は元の強さのまま。プリセットの「適用量」スライダーは押すたびに 100 から始まり、プリセットでは決められないので、数値そのものを変えた
  - 2026-12-14：「MARUMIE Astia Portrait」を追加。参考はユーザーが見せた GFX100S・アスティアの窓明かりの人物写真（リポジトリには入れない。黒はしっかり沈む・窓は白飛び・全体に少し暖色・肌は彩度低めのピーチ）。希望は「もう少し肌が白く、綺麗に見えるポートレート」。プロファイルは `Camera ASTIA/Soft`（X-T5 の Raw の複製で効くことを確認。`Camera ASTIA` は存在せず差 0）。最初の案（ハイライト −30、オレンジ輝度 +15）は肌が暗くなったので、ハイライト −12・オレンジ輝度 +25 に直した。人物写真 2 枚の縮小複製（レンダリング済み画像なのでプロファイルは効かない）で、白背景の写真の肌は明るさ 0.82→0.84・彩度 0.27→0.21。
  - 同日、ユーザーの希望「もう少し赤み・黄色みを抑えめで、肌をもう少し白く」で 2 版目：オレンジ 輝度 +33・彩度 −24・色相 0、レッド 輝度 +12・彩度 −12、イエロー 輝度 +10・彩度 −18、カラーグレーディングのシャドウ彩度 8→5・中間 3→0。白背景の写真の肌は彩度 0.27→0.17（明るさ 0.84）。茶色い髪も少し明るく淡くなる。ユーザー判断「このままでいい」
  - 同時に、全プリセットの項目の組をそろえた（Astia で使う項目をほかのプリセットでは 0 に戻す）。Cinema と Nijimi（Adobe カラー）には `CameraProfile="Adobe Standard"` を足した（Astia / Pro Neg から切り替えたとき、富士の土台が残らないように）
  - 同日、「MARUMIE Cinema を MARUMIE AI PHOTO に組み込みたい」。`dev/bake_preset_lut.py` で、プリセット（粒子は 0 にする）を Camera Raw フィルターに 65³ の全色の画像（3×3 のかたまり、16bit、sRGB を割り当て）を通して焼き込み、`MARUMIE_Cinema_33/65.cube` とアプリ用の帯 PNG を作った。人物写真 2 枚の縮小複製で Camera Raw との差は平均 0.25〜0.29 レベル（33・65・PNG とも）。かたまりの中の色はぴったりそろう（位置で変わる処理なし）。アプリは `pipeline.ts` に `cinema` を足し、`signature.json` に `"cinema": {lut: MARUMIE_Cinema, strength: 1}` を足した。ユーザー判断で「カフェ」（cafe_window）に割り当て：`{"lut": "cinema", "grain": 0.15}`（Lightroom の粒子 15 の代わり）。アプリの仕上げコード（Skia）を Node で動かし、.cube を Python でかけた結果との差は平均 0.15 レベル。注意：古いアプリは知らない LUT 名を昼（Day）として扱うので、サーバーを先に出すと古いアプリのカフェには Day が強さ 1 でかかる。アプリの更新が行き渡ってからサーバーを出す
  - 2026-12-15、「Astia Portrait もアプリの LUT に」。`bake_preset_lut.py` を直し、粒子・テクスチャ・明瞭度・かすみ・周辺光量・グローを 0 にしてから焼くようにした（Cinema は作り直してもバイト単位で同じ）。ハイライト・シャドウ・白・黒（PV2012）は周りの明るさで効き方が変わるので、かたまりの中に最大 2.1 レベルの差が出る（4 レベルまで許すようにした）。人物写真 2 枚の縮小複製で Camera Raw との差は平均 2.3〜2.8 レベル、ほぼ全部が LUT のほうが一様に約 1% 明るいという差で、色のずれではない。並べると見分けがつかない。アプリは `pipeline.ts` に `astia`、`signature.json` に `"astia"` を足した（どのスタイルにも割り当てていない）
- Nijimi Finish を実際の人物写真 2 枚の複製で（2026-12-13、原寸で 1.3 秒）。ユーザー判断「このままでいい」（グローは 80 のまま）
  - 白背景の昼の写真：背景全体が桃色寄りの暖色に（グローが広い明るい所に反応）、白い刺繍に赤橙のにじみ。肌の色はほぼ変わらず
  - 夜の街の写真：影・服が青緑寄りに沈む。ピントの外れた街灯・看板はふちが柔らかく、にじみはごく弱い
  - 粒子は原寸にかけると細かい。縮小してからかけると粗く目立つ → 原寸にかけてから SNS Export で縮小する

- Photoshop 2027（28.0.1）・Camera Raw 19.0.1 での全体確認（2026-12-13、人物写真の縮小複製）
  - スクリプト 20 個を直接実行：すべてエラーなし、レイヤー構成は 2026 のときと同じ。範囲なしのときのメッセージ（Skin Tone Match / Fabric Smooth / Leg Slim）も出る
  - ゆがみの 3 つ（Contour / Leg Slim / Arm Slim）は、ゆがみ画面を出さない形でレイヤー作成まで確認
  - SNS Export：Instagram 1080×1350 と X を書き出し（テスト先は一時フォルダ、確認後に削除）
  - Batch：合成 JPG 2 枚で Day + Soft Light + SNS → 2/2 成功（画面は出さずに関数を直接）
  - アクションとして再生（`app.doAction`）：画面の出ない 16 個すべて成功

- Medium Format（2026-12-30）：ユーザーの希望「この人（GFX50S II ＋ GF55mm F1.7）の写真を分析して、APS-C でも中判らしい空気感と色味を再建したい」。写真 4 枚を Lab で測って LUT にした（参考写真はリポジトリに入れない）。Photoshop 2027 で公開テスト画像 2 枚（川と森・人物）に実行して確認。**グローのスタイル 2 は明るいふちがピンクににじむので 0 にした。** 肌が緑に寄ったので、暖色には影の緑をかけない。ユーザーが Lightroom で TIFF にかけて「結構いい感じ」。
- Medium Format Portrait（2026-12-30、Lightroom のプリセットと Photoshop のアクション。アクションの本体は標準の版と共通の `M.mediumFormat`）：ユーザーの希望「ポートレート用を作って」「肌白すぎだよね？」。送られた画面を測ると、肌は飛んでおらず（185 前後）**色みがほぼ 0** だった。元の LUT が明るい所ほど色を抜くため。`grade_portrait` は暖色だけ色を残す。

- Lightroom プリセットの書式の修正（2026-12-30）：`make_lr_presets.py` の `curves_xml` が閉じタグを `</crs:{tag}>` のまま書いていた（f 文字列の付け忘れ）。トーンカーブを書くプリセット 10 個（Cinema・Nijimi 2 種・Astia・Photobook 6 種）を作り直した。数値は変えていない。

- Cinema Portrait（2026-12-30、Lightroom のみ）：ユーザーの希望「この設定をプリセットにして」。値はカタログの Adobe_imageDevelopSettings から読んだ（カタログは写しを読むだけ）。元のマスクは「人物 1」（MaskSubCategoryID 20036、組み合わせの意味は未確認）で、プリセットでは Adobe の Adaptive と同じ書き方で顔の肌（2）と体の肌（4）にした。ユーザーが 2 枚に適用し、マスクが写真ごとに検出されていることをカタログで確認済み。強め（Cinema Portrait Strong、Cinema 200）も追加。強めの補正値（黒 0、コントラスト 0、色かぶり +11）の見え方は未確認。

- Cinema HDR（2026-12-31、Lightroom のみ）：合成した RAW（DNG）の色見本を Photoshop の Camera Raw で HDR 現像して数値を決めた。Cinema の LUT は HDR でも 1.0 で切れず、適用量を上げるほど光が圧縮される（元の 4.6 倍 → 100% で 2.4 倍、80% で 2.6 倍前後）。肌の AI マスクは色見本では試せないので、全面のマスクで代用した。実写・SDR 表示・Instagram での見え方は未確認。

- Cinema HDR TIFF（2026-12-31、Lightroom のみ）：TIFF の色見本を Photoshop の Camera Raw で現像して確認（明るい無彩色は 2〜3 倍、中間は不変。「除く」を全面にすると持ち上げは 0）。スクリプトで開くと AI マスクは計算されないため、「被写体を除く」の自動検出は未確認。

### 未テスト
- Batch の ScriptUI ダイアログの操作そのもの
- Photoshop 2027 で、ゆがみの画面が実際に開くか（Contour / Leg Slim / Arm Slim をアクションから）
- Leg/Arm Slim のゆがみ内で、選択外が本当に動かないか（ユーザーは「いい感じでした」とは言っている）
- （確認済み）`dev/build_atn.py` で .atn を作り直し、21 個すべて読み込めることを 2026-12-13（2026-12-14 に Hidamari Finish を足して 22 個） に Photoshop 2027（28.0.1）で確認

## 7. Photoshop スクリプトのハマりどころ

| 症状 | 原因・対処 |
|---|---|
| `Gdnt`（グラデーションツール）が使えない | グラデーション塗りつぶしレイヤーで代用 |
| `LUT3DFileData` を渡しても 3D LUT が効かない | cube2icc.py で ICC deviceLink に変換して「プロファイル変換」 |
| 選択範囲をチャンネルに保存した後、コピー等が失敗 | 新チャンネルがアクティブのまま。`doc.activeChannels = doc.componentChannels` で戻す |
| alert で止まる／alert の上書きが効かない | 上記テスト方法を参照 |
| アルファチャンネルへのレベル補正で「パラメータが無効」 | `presetKind` を Custom にし、対象を `Chnl Ordn Trgt` で指定 |
| べた塗りレイヤー作成後、一時レイヤーの `remove()` が「キャンセル」で落ちる | 一時レイヤーが既に消えている。try で囲み、塗りレイヤーは `LayerKind.SOLIDFILL` で探す |
| `doc.histogram` が失敗 | グループがアクティブだと不可。スタンプしたレイヤーで `doc.channels[i].histogram` |
| 新規レイヤーが既存グループの中に入る | 親が LayerSet なら `doc.layers[0]` の前へ移動 |
| アクション再生の osascript 結果が空 | 正常。結果は別の方法（レイヤー名など）で確認 |
| Camera Raw フィルターをスクリプトでかけたい | `executeAction(stringIDToTypeID('Adobe Camera Raw Filter'), desc)`。キーは Camera Raw.plugin の `Camera Raw.rsrc` の `$$$/CRaw/AETE/名前=表示名` の後ろの 4 文字（例 Contrast2012=Cr12, SplitToneShadowHue=STSH, ColorGradingMidtoneHue=CgMH, GrainAmount=GRNA, GrainRoughness=GRNF（XMP の GrainFrequency））。渡さなかった項目は初期値。**XMP の文字列をまるごと `XMPp`（XMPParameters, TEXT）に渡せる**（プリセットの .xmp をそのまま渡しても効く）。個別キーが無い項目（Glow など）はこちらで |
| 新しい Lightroom プリセットの項目（Glow など）が効かない | Camera Raw の版を見る（`defaults read ".../Camera Raw.plugin/Contents/Info" CFBundleShortVersionString`）。Glow は 18.6 から。2026-12-13 に Mac は Photoshop 2027（28.0.1）・Camera Raw 19.0.1 になった。古い版には Glow がない → Photoshop 側で作る（Nijimi Finish は自動でそうする） |
| Lightroom・Camera Raw のプロファイル（LUT 入り）を自分で作りたい | Adobe の Profiles/*.xmp と同じ形にする：`crs:PresetType="Look"`、`crs:RGBTable="<MD5>"`、`crs:Table_<MD5>="<文字列>"`。表は uint32 LE で 1,1,3,N → (R 外側・B 内側) の格子点ごとに uint16 値 − 何もしないときの値 を int16 → 原色・ガンマ（sRGB は 0,1／Adobe RGB は 1,3）・色域 0・量の下限と上限（double）。先頭に元の長さ（uint32 LE）を付けて zlib → 85 文字の表で 4 バイト → 5 文字（下の桁から）。名前は表の中身の MD5。`dev/make_hidamari_profile.py` が実装 |
| Lightroom のプリセット・プロファイルを入れ替えたのに古いまま | Lightroom Classic は起動時にしか読まない。カタログを開き直しただけではアプリは動き続けている（`ps -o lstart -p <pid>` で起動時刻を確認）。⌘Q で完全に終了してから起動し直してもらう |
| プリセットで富士フイルムのフィルムシミュレーション（Pro Neg Std など）を指定したい | `crs:CameraProfile="Camera Pro Neg Std"`（Lightroom の表示は「カメラ Pro Neg Std」）。名前はカタログ（Adobe_imageDevelopSettings の CameraProfile）で確かめる。名前が違うと何も言わずに Adobe Standard になる |
| 被写体を選択が失敗する画像 | `M.subject` は null を返す → 呼び出し側でメッセージ |

## 8. ユーザーについて・ルール

- **返事は日本語で。** 専門用語は少なめに、何が変わるかを具体的に。スクリーンショットで結果を送ってくれることが多い。
- 18+ の AI 写真アプリ「MARUMIE AI PHOTO」の仕上げ用。被写体は大人の人物写真。
- 写真の扱い：
  - ユーザーが送るテスト写真・協力者のサンプル写真は確認用のみ。**リポジトリにコミットしない**、外部サービスに送らない。
  - テストの書き出しは確認後に削除。
- Mac 上のユーザーのファイルは頼まれない限り消さない。Photoshop の開いている書類には触らない（上記）。
- キーや秘密をチャットに貼らせない。外部へのリクエストに個人情報を入れない。
- コミットの末尾：
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_0129jGFadDPPmU9xWgyXyLmw
  ```
  （新しいセッションではそのセッションのシステム指示に従う）

## 9. 次にやるとよさそうなこと（アイデア）

- Leg/Arm Slim の「選択外が動かない」の実写真での確認
- Batch ダイアログの確認、Batch に Cellulite などレタッチ系を入れるか（レタッチは塗る範囲が要るので基本は手作業向き）
- 毛穴・肌のテカリ（Shine）を抑えるアクション、髪の後れ毛、背景の色かぶり補正
- Cellulite の強さを 1 つのアクションで聞く（ScriptUI スライダー）方式に統合するか
- アプリ側（Cloudflare Worker の生成結果）に同じ処理をサーバー側で持たせるかの検討
