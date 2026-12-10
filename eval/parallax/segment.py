"""人物のマスク（アルファ）を作る。アプリと同じ MediaPipe selfie_multiclass_256x256.tflite（Apache 2.0）を使う。

アプリ（app/src/finish/segment.ts）は 'cover' で真ん中の正方形だけを見るので、縦長の写真では上下が切れる。
ここでは縦長なら上下2枚・横長なら左右2枚の正方形に分けて推論し、つなぎ合わせる（端末でも推論2回で済む）。
256px の結果は粗いので、元の写真を手がかりにした guided filter で髪や輪郭に沿わせる。

必要なもの: numpy, Pillow, opencv-python-headless, ai-edge-litert
"""
from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

MODEL = Path(__file__).resolve().parents[2] / "app/assets/models/selfie_multiclass_256x256.tflite"
_interp = None


def _model():
    global _interp
    if _interp is None:
        from ai_edge_litert.interpreter import Interpreter
        _interp = Interpreter(model_path=str(MODEL))
        _interp.allocate_tensors()
    return _interp


def _person_prob(square_rgb: np.ndarray) -> np.ndarray:
    """正方形の RGB（uint8）→ 256×256 の「人物である確率」"""
    it = _model()
    inp = cv2.resize(square_rgb, (256, 256), interpolation=cv2.INTER_AREA).astype(np.float32)[None] / 255.0
    it.set_tensor(it.get_input_details()[0]["index"], inp)
    it.invoke()
    logits = it.get_tensor(it.get_output_details()[0]["index"])[0]
    e = np.exp(logits - logits.max(-1, keepdims=True))
    return 1.0 - e[..., 0] / e.sum(-1)  # クラス0 = 背景


def guided_filter(guide: np.ndarray, src: np.ndarray, r: int, eps: float) -> np.ndarray:
    """He et al. の guided filter（灰色の手がかり画像）。src の輪郭を guide の輪郭に寄せる"""
    k = (2 * r + 1, 2 * r + 1)
    mean = lambda x: cv2.boxFilter(x, -1, k, borderType=cv2.BORDER_REFLECT)
    mI, mp = mean(guide), mean(src)
    cov = mean(guide * src) - mI * mp
    var = mean(guide * guide) - mI * mI
    a = cov / (var + eps)
    b = mp - a * mI
    return mean(a) * guide + mean(b)


def person_alpha(rgb: np.ndarray) -> np.ndarray:
    """元の大きさの人物アルファ（0〜1 の float32）"""
    H, W = rgb.shape[:2]
    acc = np.zeros((H, W), np.float32)
    cnt = np.zeros((H, W), np.float32)
    side = min(W, H)
    offs = [0, max(W, H) - side]
    for o in dict.fromkeys(offs):
        y0, x0 = (o, 0) if H >= W else (0, o)
        sq = rgb[y0:y0 + side, x0:x0 + side]
        prob = cv2.resize(_person_prob(sq), (side, side), interpolation=cv2.INTER_LINEAR)
        acc[y0:y0 + side, x0:x0 + side] += prob
        cnt[y0:y0 + side, x0:x0 + side] += 1
    prob = acc / np.maximum(cnt, 1)
    # 窓ガラスなどの弱い反応を落とし、はっきりさせる
    hard = np.clip((prob - 0.35) / 0.3, 0, 1)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    r = max(4, round(side / 160))
    alpha = guided_filter(gray, hard.astype(np.float32), r, 1e-3)
    return np.clip(alpha, 0, 1).astype(np.float32)


def main() -> None:
    ap = argparse.ArgumentParser(description="人物マスク（PNG、白=人物）を作る")
    ap.add_argument("image")
    ap.add_argument("out")
    a = ap.parse_args()
    rgb = np.asarray(Image.open(a.image).convert("RGB"))
    alpha = person_alpha(rgb)
    Image.fromarray((alpha * 255).astype(np.uint8)).save(a.out)
    print(f"{a.out}: 人物 {(alpha > 0.5).mean() * 100:.1f}%")


if __name__ == "__main__":
    main()
