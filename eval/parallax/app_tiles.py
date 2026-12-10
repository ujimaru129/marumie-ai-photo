"""アプリの動く写真（app/src/parallax/core.ts）を Node で確かめるための入力を作る。
アプリと同じ並べ方（縦長なら上下、横長なら左右の正方形）で selfie_multiclass を動かし、
正方形ごとの「人物の確からしさ」（256×256 の float32）を1つのファイルに続けて書く。

  python3 app_tiles.py <写真> <出力.bin>
  → app で: npx tsx scripts/check-parallax.ts <写真> <出力.bin> <出力フォルダ>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import segment  # noqa: E402

img = np.asarray(Image.open(sys.argv[1]).convert("RGB"))
H, W = img.shape[:2]
side = min(W, H)
offs = [0, max(W, H) - side] if max(W, H) > side else [0]
out = []
for o in offs:
    y0, x0 = (o, 0) if H >= W else (0, o)
    out.append(segment._person_prob(img[y0:y0 + side, x0:x0 + side]).astype(np.float32))
np.concatenate([p.ravel() for p in out]).astype("<f4").tofile(sys.argv[2])
print(f"{len(out)} tiles → {sys.argv[2]}")
