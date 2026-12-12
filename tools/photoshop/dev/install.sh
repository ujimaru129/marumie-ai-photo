#!/bin/zsh
# リポジトリの tools/photoshop にあるスクリプト類を、書類 > MARUMIE_Photoshop にコピーする（Mac で実行）。
# .atn は build_atn.py で作り直す。
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HOME/Documents/MARUMIE_Photoshop"
mkdir -p "$DST"
cp "$SRC"/*.jsx "$SRC"/MARUMIE_lib.jsxinc "$SRC"/README.md "$SRC"/HANDOFF.md "$DST"/
ls "$DST" | wc -l
