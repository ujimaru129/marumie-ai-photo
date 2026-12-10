---
name: parallax-25d
description: >-
  写真1枚から、奥行きのある 2.5D のループ動画（MP4）を作る。人物を元の画素のまま切り抜き（アプリと同じ selfie_multiclass）、
  奥行き推定（Depth Anything V2 Small）で手前の物を分け、背景のすき間を埋めて、カメラを動かして描き出す。画像 AI で描き直さないので顔は変わらない。
  「2.5D にして」「写真を立体的に動かして」「パララックス動画」「この写真を動画に」などで使う。MARUMIE AI PHOTO の動画化の検証にも使う。
---

# 写真 → 2.5D ループ動画

banana3-25d-parallax（MIT、maobao-ai）を Claude Code で動くように作り直したもの。元は Antigravity の画像 AI に
透明背景のレイヤーを1枚ずつ描かせるが、MARUMIE で使う Muse Image は透明を出せず、背景も構図ごと描き直すため、
元の写真の画素を切り分ける方式にした（経緯: `docs/2.5D動画_検証_2026-12-10.md`）。

## 準備（初回だけ）

```bash
python3 -m venv /tmp/p25 && /tmp/p25/bin/pip install -q -r eval/parallax/requirements.txt
mkdir -p eval/models/depth && curl -L -o eval/models/depth/model_fp16.onnx \
  https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx
```

- ffmpeg が必要（`which ffmpeg`）
- 奥行きのモデルは **Small だけ**（Apache 2.0）。Base / Large は CC-BY-NC で商用不可なので使わない

## 作る

```bash
/tmp/p25/bin/python -I eval/parallax/make.py <写真> [--preset sns|wallpaper] [--fx none|motes|rain] [--no-depth] [--amp 26] [--dolly 60] [--fps 30] [--duration 6]
```

- `--preset sns`: 8秒・動き大きめ・光の粒（TikTok・リール向け）
- `--preset wallpaper`: 3秒・動き小さめ・効果なし（ロック画面の壁紙。iPhone の Live Photo の長さ）
- SNS・壁紙に使うなら写真は **9:16** で用意する（Muse Image は `size` に 1080x1920）。壁紙は上の方に時計が重なるので、人物は下寄りの構図がよい

作業フォルダ `eval/out/parallax/<YYYYMMDD_HHMMSS>/`（`.gitignore` 済み。人の写真なのでリポジトリに入れない）:

| ファイル | 中身 |
|---|---|
| `layers/L1_background.png` … | 奥 → 手前の RGBA レイヤー（背景・人物・手前の物） |
| `qa/layers.png` | レイヤーの一覧と、重ね直した結果（元の写真との差つき） |
| `qa/keyframes.png` | 動画の 0 / ¼ / ½ / ¾ の時点 |
| `output/parallax.mp4` | ループ動画 |
| `meta.json` | 人物・手前の割合、重ね直しの差、かかった時間、ループのつなぎ目の差 |

## 確かめること

1. `qa/layers.png`: 人物の切り抜きに背景が混ざっていないか、手前（テーブル・カップなど）が分かれているか。
   **重ね直しの差（diff）が 1 未満**なら元の写真と同じ
2. `qa/keyframes.png`: 手前ほど大きく動いているか、輪郭に筋やにじみが出ていないか
3. `meta.json` の `loop_seam_diff` が、隣り合うコマの差（3〜4 程度）と同じくらいなら、ループのつなぎ目は見えない
4. 動画を渡すときは `output/parallax.mp4` と `qa/*.png` を `SendUserFile` で送る

## うまくいかないとき

| 症状 | 直し方 |
|---|---|
| 手前の物がずれて輪郭に筋が出る | `--amp` / `--dolly` を小さく（例 18 / 40） |
| 手前の物が分かれない（ランタンなど） | 奥行き推定が人物より手前と見ていない。今は2枚（背景＋人物）で作られる |
| 人物以外が主役の写真（風景・料理） | 人物マスクが空になる。今の作りは人物写真向け |
| 手前の物の判定がおかしい | `--no-depth` で背景＋人物の2枚にする |

## 使わないもの

- 画像 AI に透明なレイヤーを描かせる方式（banana3 の元のやり方）: Muse Image は透明を出さず、人物を消した背景は構図が変わる。
  Gemini（Nano Banana 3）は 2026-12-10 時点で前払いのクレジット切れ（HTTP 402）で未確認
