# アプリの書体

| ファイル | 書体 | ライセンス | 入手元 |
|---|---|---|---|
| `Inter-*.ttf` | Inter（英語・数字） | SIL Open Font License 1.1 | `@expo-google-fonts/inter@0.4.2`（Google Fonts） |
| `InterDisplay-900Black.otf` | Inter Display Black（広告の太い見出し） | SIL Open Font License 1.1 | Debian/Ubuntu パッケージ `fonts-inter`（rsms/inter） |
| `NotoSerifJP-700Bold.ttf` | Noto Serif JP（広告のセリフ・明朝。Noto Sans JP と同じ字に絞ってある） | SIL Open Font License 1.1 | `@expo-google-fonts/noto-serif-jp@0.4.4`（Google Fonts） |
| `NotoSansJP-*.ttf` | Noto Sans JP（日本語） | SIL Open Font License 1.1 | `@expo-google-fonts/noto-sans-jp@0.4.4`（Google Fonts） |

Noto Sans JP は、アプリを軽くするため JIS 第1・第2水準の漢字・かな・英数記号（7,045字）に絞ってある（1ウェイト 5.7MB → 2.6MB）。
作り直すときは fonttools の `pyftsubset` で、Shift_JIS で表せる文字（＋「〜」など）を `--unicodes-file` に渡す。
