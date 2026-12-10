"""写真1枚 → 2.5D のループ動画（検証用のコマンド）。

  python3 make.py <写真> [--preset sns|wallpaper] [--out ../out/parallax] [--fps 30] [--duration 6] [--no-depth] [--fx none|motes|rain]

作るもの（<out>/<YYYYMMDD_HHMMSS>/）:
  layers/L1_background.png …  奥 → 手前の RGBA レイヤー
  qa/layers.png               レイヤーと重ね直した結果、元の写真との差
  qa/keyframes.png            動画の 0 / 1/4 / 1/2 / 3/4 の時点
  output/parallax.mp4         ループ動画
  meta.json                   判断に使った値・時間・差
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from layers import build_layers  # noqa: E402
from render import Camera, Motion, Scene, render  # noqa: E402


def _checker(w, h, cell=16):
    y, x = np.indices((h, w))
    b = ((x // cell + y // cell) % 2)[..., None]
    return np.where(b == 0, 0.24, 0.32).astype(np.float32) * np.ones(3, np.float32)


def qa_layers(rgb: np.ndarray, layers, path: Path) -> float:
    """レイヤーの一覧と、重ね直した結果。戻り値: 元の写真との平均の差（0〜255）"""
    comp = np.zeros(rgb.shape, np.float32)
    for l in layers:
        a = l.rgba[..., 3:4]
        comp = l.rgba[..., :3] * a + comp * (1 - a)
    diff = float(np.abs(comp * 255 - rgb.astype(np.float32)).mean())
    H, W = rgb.shape[:2]
    ch = 520
    cw = round(ch * W / H)
    pad = 14
    panels = [("original", rgb.astype(np.float32) / 255)]
    for l in layers:
        chk = _checker(W, H)
        a = l.rgba[..., 3:4]
        panels.append((f"{l.name} (z={l.z:.0f})", l.rgba[..., :3] * a + chk * (1 - a)))
    panels.append((f"re-composited (diff {diff:.2f})", comp))
    sheet = Image.new("RGB", (pad + len(panels) * (cw + pad), ch + 2 * pad + 24), (14, 16, 24))
    d = ImageDraw.Draw(sheet)
    for i, (name, img) in enumerate(panels):
        x = pad + i * (cw + pad)
        sheet.paste(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((cw, ch), Image.LANCZOS), (x, pad + 24))
        d.text((x, pad + 4), name, fill=(230, 235, 245))
    sheet.save(path)
    return diff


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "out/parallax"))
    ap.add_argument("--name", default=None, help="作業フォルダの名前（既定は YYYYMMDD_HHMMSS）")
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--duration", type=float, default=6.0)
    ap.add_argument("--no-depth", action="store_true", help="奥行き推定を使わず、背景＋人物の2枚にする")
    ap.add_argument("--fx", default="none", choices=["none", "motes", "rain"])
    ap.add_argument("--amp", type=float, default=26.0, help="カメラの左右の動き")
    ap.add_argument("--dolly", type=float, default=60.0, help="カメラの前後の動き")
    ap.add_argument("--preset", choices=["sns", "wallpaper"], default=None,
                    help="sns: 8秒・動き大きめ・光の粒 ／ wallpaper: 3秒・動き小さめ・効果なし（iPhone の Live Photo の長さ）")
    a = ap.parse_args()
    if a.preset == "sns":
        a.duration, a.amp, a.dolly, a.fx = 8.0, 32.0, 80.0, "motes"
    elif a.preset == "wallpaper":
        a.duration, a.amp, a.dolly, a.fx = 3.0, 14.0, 30.0, "none"

    task = Path(a.out) / (a.name or datetime.now().strftime("%Y%m%d_%H%M%S"))
    for sub in ("layers", "qa", "output"):
        (task / sub).mkdir(parents=True, exist_ok=True)
    rgb = np.asarray(Image.open(a.image).convert("RGB"))
    Image.fromarray(rgb).save(task / "original.png")

    t0 = time.time()
    layers, info = build_layers(rgb, use_depth=not a.no_depth)
    t_layers = time.time() - t0
    for i, l in enumerate(layers, 1):
        Image.fromarray((np.clip(l.rgba, 0, 1) * 255).astype(np.uint8), "RGBA").save(task / "layers" / f"L{i}_{l.name}.png")
    diff = qa_layers(rgb, layers, task / "qa/layers.png")

    H0, W0 = rgb.shape[:2]
    W = a.width
    H = round(W * H0 / W0 / 2) * 2
    motions = []
    for l in layers:
        if l.name == "person":
            motions.append(Motion(breathe=0.004, rot_deg=0.25, rot_pivot=(0.5, 1.0), freq=1, phase=0.6))
        else:
            motions.append(Motion())
    scene = Scene(width=W, height=H, fps=a.fps, duration=a.duration, fx=a.fx, camera=Camera(amp_x=a.amp, amp_y=a.amp * 0.3, dolly_z=a.dolly))
    t1 = time.time()
    res = render([(l.rgba, l.z) for l in layers], scene, task / "output/parallax.mp4", motions, task / "qa/keyframes.png")
    t_render = time.time() - t1
    meta = {"image": str(a.image), "size": [W0, H0], **info, "recomposite_diff": round(diff, 3),
            "sec_layers": round(t_layers, 1), "sec_render": round(t_render, 1), **res}
    (task / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"task": str(task), **meta}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
