"""レイヤーを奥行きのある平面として並べ、カメラを動かして 2.5D のループ動画（MP4）にする。

banana3-25d-parallax（MIT License, Copyright (c) maobao-ai）の render_25d_parallax.py の考え方
（平面ごとの透視変換・カメラの1周のループ・粒子）をもとに書き直したもの。直した点:
  - 色を透明度で乗算してから変形・合成する（透明な所の色が輪郭ににじまない）
  - 粒子の移動量を1ループで画面の整数倍にする（ループのつなぎ目で粒子が飛ばない）
  - 端に接しているレイヤー（人物の体・テーブル）は端の画素を延ばして変形する（画面の端で切れ目が見えない）
  - 小さい動き（自撮り・人物写真向け）を既定にする

必要なもの: numpy, opencv-python-headless, Pillow, ffmpeg
"""
from __future__ import annotations

import math
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw


@dataclass
class Camera:
    amp_x: float = 26.0  # 左右に動く量（ワールド座標）
    amp_y: float = 8.0
    dolly_z: float = 60.0  # 前後に寄る量
    yaw_deg: float = 0.0
    pitch_deg: float = 0.0


@dataclass
class Motion:
    bob_x: float = 0.0
    bob_y: float = 0.0
    rot_deg: float = 0.0
    rot_pivot: tuple[float, float] = (0.5, 1.0)  # 割合（人物なら足元・腰を軸に）
    breathe: float = 0.0  # 拡大縮小の量（0.004 で ±0.4%。人物の呼吸のような動き）
    freq: int = 1  # 1ループで何往復するか（整数にしないとつなぎ目でずれる）
    phase: float = 0.0


@dataclass
class Scene:
    width: int
    height: int
    fps: int = 30
    duration: float = 6.0
    focal: float = 1400.0
    base_zoom: float = 1.08
    vignette: float = 0.0
    camera: Camera = field(default_factory=Camera)
    fx: str = "none"  # none / motes / rain
    fx_count: int = 40
    seed: int = 7


def _homography(w, h, f, z, cam, yaw, pitch, zoom, off=(0.0, 0.0), rot=0.0, pivot=None, scale=1.0):
    cx, cy = w * 0.5, h * 0.5
    px, py = pivot if pivot is not None else (cx, cy)
    src = np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)
    ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    s = z / f
    pts = []
    for u, v in src:
        du, dv = (u - px) * scale, (v - py) * scale
        ru, rv = px + du * ca - dv * sa + off[0], py + du * sa + dv * ca + off[1]
        pts.append([(ru - cx) * s, (rv - cy) * s, z])
    cyw, syw = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cyw, 0, syw], [0, 1, 0], [-syw, 0, cyw]])
    pc = (np.array(pts) - np.array(cam)) @ R
    fe = f * zoom
    dst = [[cx + fe * X / max(Z, 10.0), cy + fe * Y / max(Z, 10.0)] for X, Y, Z in pc]
    return cv2.getPerspectiveTransform(src, np.array(dst, np.float32))


def _particles(kind, w, h, n, seed):
    rng = np.random.default_rng(seed)
    ps = []
    for _ in range(n if kind != "none" else 0):
        ps.append({
            "x": rng.uniform(0, w), "y": rng.uniform(0, h), "depth": rng.uniform(0.5, 1.5),
            # 1ループで画面の高さの整数倍だけ動く（つなぎ目で飛ばない）
            "cycles": int(rng.integers(3, 7)) if kind == "rain" else int(rng.integers(1, 3)),
            "r": rng.uniform(1.6, 4.2), "b": rng.uniform(0.35, 0.9), "ph": rng.uniform(0, 2 * math.pi),
            "tw": int(rng.integers(1, 4)), "len": rng.uniform(20, 50),
        })
    return ps


def _fx(frame, kind, ps, t, cam_x, cam_y):
    if kind == "none" or not ps:
        return frame
    h, w = frame.shape[:2]
    layer = np.zeros_like(frame)
    th = 2 * math.pi * t
    for p in ps:
        if kind == "rain":
            y = (p["y"] + p["cycles"] * h * t - cam_y * p["depth"]) % h
            x = (p["x"] - 0.14 * y - cam_x * p["depth"]) % w
            v = p["b"] * 0.5
            cv2.line(layer, (int(x), int(y)), (int(x - 0.14 * p["len"]), int(y + p["len"])), (0.75 * v, 0.85 * v, 0.95 * v), 1, cv2.LINE_AA)
        else:
            y = (p["y"] - p["cycles"] * h * t - cam_y * p["depth"]) % h
            x = (p["x"] + 18 * math.sin(th + p["ph"]) - cam_x * p["depth"]) % w
            v = p["b"] * (0.45 + 0.55 * math.sin(p["tw"] * th + p["ph"])) * min(1.0, y / 120, (h - y) / 120)
            cv2.circle(layer, (int(x), int(y)), max(1, int(p["r"])), (1.0 * v, 0.92 * v, 0.7 * v), -1, cv2.LINE_AA)
    glow = cv2.GaussianBlur(layer, (0, 0), 4.0)
    return np.clip(frame + layer * 0.45 + glow * 0.8, 0, 1)


def _vignette(w, h, k):
    if k <= 0:
        return None
    y = np.linspace(-1, 1, h, dtype=np.float32)[:, None]
    x = np.linspace(-1, 1, w, dtype=np.float32)[None, :]
    return (1 - k * np.clip((x * x * 0.85 + y * y - 0.38) / 1.12, 0, 1) ** 1.5)[..., None]


def render(layers, scene: Scene, out_mp4: Path, motions: list[Motion] | None = None, qa_png: Path | None = None) -> dict:
    """layers: 奥 → 手前の (rgba H×W×4 float32、z) のリスト"""
    W, H = scene.width, scene.height
    motions = motions or [Motion() for _ in layers]
    prem = []
    for rgba, z in layers:
        a = cv2.resize(rgba, (W, H), interpolation=cv2.INTER_AREA) if rgba.shape[:2] != (H, W) else rgba
        p = a.copy()
        p[..., :3] *= p[..., 3:4]  # 色を透明度で乗算しておく
        prem.append((p, float(z)))
    vig = _vignette(W, H, scene.vignette)
    ps = _particles(scene.fx, W, H, scene.fx_count, scene.seed)
    n = int(round(scene.fps * scene.duration))
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(scene.fps), "-i", "-",
         "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_mp4)],
        stdin=subprocess.PIPE)
    c = scene.camera
    keys = {0: 0.0, n // 4: 0.25, n // 2: 0.5, 3 * n // 4: 0.75}
    shots = {}
    first = last = None
    for i in range(n):
        t = i / n
        th = 2 * math.pi * t
        cam = (c.amp_x * math.sin(th), c.amp_y * math.sin(2 * th), c.dolly_z * (1 - math.cos(th)) * 0.5)
        yaw, pitch = math.radians(c.yaw_deg * math.sin(th)), math.radians(c.pitch_deg * math.sin(2 * th))
        frame = np.zeros((H, W, 3), np.float32)
        for (p, z), m in zip(prem, motions):
            ang = m.freq * th + m.phase
            Hm = _homography(W, H, scene.focal, z, cam, yaw, pitch, scene.base_zoom,
                             off=(m.bob_x * math.sin(ang), m.bob_y * math.sin(ang)), rot=m.rot_deg * math.sin(ang),
                             pivot=(W * m.rot_pivot[0], H * m.rot_pivot[1]), scale=1 + m.breathe * math.sin(ang))
            wp = cv2.warpPerspective(p, Hm, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            frame = wp[..., :3] + frame * (1 - np.clip(wp[..., 3:4], 0, 1))
        frame = _fx(frame, scene.fx, ps, t, cam[0], cam[1])
        if vig is not None:
            frame = frame * vig
        u8 = (np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8)
        proc.stdin.write(u8.tobytes())
        if i in keys:
            shots[keys[i]] = u8
        if i == 0:
            first = u8
        last = u8
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg failed")
    # ループのつなぎ目: 最後のコマ → 最初のコマの差が、隣り合うコマの差と同じくらいなら滑らか
    seam = float(np.abs(first.astype(np.int16) - last.astype(np.int16)).mean())
    if qa_png:
        _sheet(shots, W, H, qa_png)
    return {"mp4": str(out_mp4), "frames": n, "size_mb": round(out_mp4.stat().st_size / 1e6, 2), "loop_seam_diff": round(seam, 2)}


def _sheet(shots, W, H, path):
    ch = 560
    cw = round(ch * W / H)
    pad = 14
    sheet = Image.new("RGB", (pad + len(shots) * (cw + pad), ch + 2 * pad + 24), (14, 16, 24))
    d = ImageDraw.Draw(sheet)
    for i, (t, u8) in enumerate(sorted(shots.items())):
        x = pad + i * (cw + pad)
        sheet.paste(Image.fromarray(u8).resize((cw, ch), Image.LANCZOS), (x, pad + 24))
        d.text((x, pad + 4), f"t = {t:.2f}", fill=(230, 235, 245))
    sheet.save(path)
