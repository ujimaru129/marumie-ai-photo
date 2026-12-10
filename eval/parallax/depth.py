"""奥行き（相対的な近さ）を推定する。Depth Anything V2 Small（Apache 2.0、ONNX fp16 約50MB）。

Base / Large は CC-BY-NC（商用不可）なので Small だけを使う。
モデルは eval/models/depth/model_fp16.onnx に置く（.gitignore 済み）:
  curl -L -o eval/models/depth/model_fp16.onnx \
    https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).resolve().parents[1] / "models/depth/model_fp16.onnx"
_sess = None


def nearness(rgb: np.ndarray, long_side: int = 518) -> np.ndarray:
    """元の大きさの「近さ」（0=いちばん遠い〜1=いちばん近い）"""
    global _sess
    if _sess is None:
        import onnxruntime as ort
        _sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    H, W = rgb.shape[:2]
    s = long_side / max(H, W)
    h, w = max(14, round(H * s / 14) * 14), max(14, round(W * s / 14) * 14)
    x = cv2.resize(rgb, (w, h), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255.0
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    out = _sess.run(None, {"pixel_values": x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    out = cv2.resize(out, (W, H), interpolation=cv2.INTER_CUBIC)
    lo, hi = np.percentile(out, 1), np.percentile(out, 99)
    return np.clip((out - lo) / (hi - lo + 1e-6), 0, 1).astype(np.float32)
