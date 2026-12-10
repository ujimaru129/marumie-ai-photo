"""1枚の写真を 2.5D 用のレイヤー（奥 → 手前）に分ける。画像 AI で描き直さない。

banana3-25d-parallax（MIT、maobao-ai）は画像 AI に「透明背景のレイヤー」を1枚ずつ描かせるが、
Muse Image は透明を出せず（白背景の RGB WEBP が返る）、人物を消した背景も構図ごと描き直してしまう（2026-12-10 の検証）。
そこで、元の写真の画素をそのまま切り分ける:

  L1 背景   : 人物と手前の物を取り除き、そのすき間を周りの色で埋めた写真（動いたときに見える所だけ埋まっていればよい）
  L2 人物   : 人物マスク（アプリと同じ selfie_multiclass）で切り抜く。顔は1画素も描き直さない
  L3 手前   : 奥行き推定（Depth Anything V2 Small）で人物より手前にある物（テーブル・カップ・花など）

各レイヤーは、手前のレイヤーに隠れていた所のうち、カメラが動いたときに見えうる幅（band）だけ周りの色で埋めておく。
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

import depth as depth_mod
import segment


@dataclass
class Layer:
    name: str
    rgba: np.ndarray  # H×W×4 float32（0〜1、色は乗算前）
    z: float  # 奥行き（大きいほど遠く、動きが小さい）


def _largest_components(mask: np.ndarray, min_share: float = 0.15) -> np.ndarray:
    """いちばん大きい塊と、それの min_share 以上の大きさの塊だけを残す（ラテの泡を肌と間違える、などを消す）"""
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
    if n <= 1:
        return mask
    areas = stats[1:, cv2.CC_STAT_AREA]
    keep = [i + 1 for i, a in enumerate(areas) if a >= areas.max() * min_share]
    return np.isin(lab, keep)


def _fill(rgb: np.ndarray, hole: np.ndarray, scale: float = 0.33) -> np.ndarray:
    """hole の所を周りの色で埋める（縮小して Telea で埋め、少しぼかしてから元の大きさに戻す）"""
    if not hole.any():
        return rgb.copy()
    H, W = hole.shape
    w, h = max(8, round(W * scale)), max(8, round(H * scale))
    small = cv2.resize(rgb, (w, h), interpolation=cv2.INTER_AREA)
    hs = cv2.resize(hole.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST)
    hs = cv2.dilate(hs, np.ones((3, 3), np.uint8))
    filled = cv2.inpaint(small, hs, 5, cv2.INPAINT_TELEA)
    filled = cv2.GaussianBlur(filled, (0, 0), 2.0)
    big = cv2.resize(filled, (W, H), interpolation=cv2.INTER_CUBIC)
    out = rgb.copy()
    out[hole] = big[hole]
    return out


def _mirror_fill(rgb: np.ndarray, hole: np.ndarray, src: np.ndarray, skip: int = 0) -> tuple[np.ndarray, np.ndarray]:
    """hole の所を、すぐ上にある src（人物）の画素を上下に折り返して埋める。
    テーブル・カウンター・手すりのような横長の手前の物に隠れた体の続きを、服の質感のまま延ばす。
    skip: 境目のすぐ上の skip 行は使わない（手前の物のぼけが服に掛かっていて、花びらなどを写してしまうため）
    戻り値: (埋めた画像, 埋められた所)"""
    out = rgb.copy()
    done = np.zeros(hole.shape, bool)
    H = hole.shape[0]
    for x in np.where(hole.any(axis=0))[0]:
        col_h, col_s = hole[:, x], src[:, x]
        ys = np.where(col_h)[0]
        # 穴の連続した区間ごとに、その上が人物なら折り返す
        starts = ys[np.r_[True, np.diff(ys) > 1]]
        ends = ys[np.r_[np.diff(ys) > 1, True]]
        for y0, y1 in zip(starts, ends):
            if y0 == 0 or not col_s[max(0, y0 - 1 - skip)]:
                continue
            yy = np.arange(y0, y1 + 1)
            sy = 2 * y0 - 1 - skip - yy
            ok = (sy >= 0) & col_s[np.clip(sy, 0, H - 1)]
            out[yy[ok], x] = rgb[sy[ok], x]
            done[yy[ok], x] = True
    return out, done


def _decontaminate(rgb: np.ndarray, alpha: np.ndarray, core: float = 0.9) -> np.ndarray:
    """柔らかい輪郭（半透明の所）の色を、そのレイヤーの中身の色で置き換える。
    元の写真の輪郭の画素には後ろの色（服・背景）が混ざっていて、レイヤーが動くと「後ろの色の薄い縁」が一緒に動いて見えるため"""
    inner = alpha >= core
    if not inner.any():
        return rgb
    filled = _fill(rgb, ~inner, scale=0.33)
    out = rgb.copy()
    edge = (alpha > 0.002) & ~inner
    out[edge] = filled[edge]
    return out


def _fill_holes(mask: np.ndarray) -> np.ndarray:
    """マスクの中の穴（外とつながっていない所）を埋める"""
    inv = (~mask).astype(np.uint8)
    n, lab = cv2.connectedComponents(inv, connectivity=4)
    border = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    holes = (lab > 0) & ~np.isin(lab, list(border))
    return mask | holes


def _soft(mask: np.ndarray, rgb: np.ndarray, r: int) -> np.ndarray:
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    return np.clip(segment.guided_filter(gray, mask.astype(np.float32), r, 1e-3), 0, 1)


def build_layers(rgb: np.ndarray, use_depth: bool = True, band_frac: float = 0.06, fg_gap: float = 0.2, jump_min: float = 0.1) -> tuple[list[Layer], dict]:
    """rgb: H×W×3 uint8。戻り値: 奥 → 手前のレイヤーと、判断に使った値"""
    H, W = rgb.shape[:2]
    r = max(4, round(min(H, W) / 160))
    band = max(8, round(max(H, W) * band_frac))  # 動いたときに見えうる幅（長い辺の6%）

    person_a = segment.person_alpha(rgb)
    person = _largest_components(person_a > 0.5)
    person_a = person_a * cv2.dilate(person.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8))

    info: dict = {"person_share": round(float(person.mean()), 3)}
    fg = np.zeros((H, W), bool)
    if use_depth:
        near = depth_mod.nearness(rgb)
        # 人物の近さは中央値で測る（人物マスクに手前の花などが混ざっても引っぱられない）
        person_near = float(np.median(near[person])) if person.any() else 0.5
        info["person_nearness_median"] = round(person_near, 3)
        thr = person_near + fg_gap
        # 人物マスクより奥行きを優先する: 人物の前にある花・テーブルは、人物マスクに入っていても手前に回す
        fg = near > thr
        fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
        fg = _largest_components(fg, 0.05) if fg.any() else fg
        # 小さすぎる手前の塊は分けない（ちらつくだけ）
        if fg.mean() < 0.01:
            fg[:] = False
        if fg.any():
            # 人物マスクと重なった手前の塊は、境目で奥行きが急に変わるときだけ手前に回す
            # （人物の前の花 = 段差あり → 手前 ／ テーブルに置いた腕 = 体からなだらかに近づく → 人物のまま）
            n, lab = cv2.connectedComponents((fg & person).astype(np.uint8), connectivity=8)
            k = np.ones((2 * r + 1, 2 * r + 1), np.uint8)
            jumps = []
            for i in range(1, n):
                comp = lab == i
                if comp.sum() < 50:
                    continue
                inner = comp & ~cv2.erode(comp.astype(np.uint8), k).astype(bool)
                outer = cv2.dilate(comp.astype(np.uint8), k).astype(bool) & ~comp & person & ~fg
                if not outer.any():
                    continue
                jump = float(np.median(near[inner]) - np.median(near[outer]))
                jumps.append(round(jump, 3))
                if jump < jump_min:
                    fg &= ~comp  # 人物の一部として残す
            info["overlap_jumps"] = jumps
            if fg.mean() < 0.01:
                fg[:] = False
            person = _largest_components(person & ~fg)
            person_a = person_a * cv2.dilate(person.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8))
        info["fg_threshold"] = round(float(thr), 3)
        info["fg_share"] = round(float(fg.mean()), 3)

    rgbf = rgb.astype(np.float32) / 255.0
    layers: list[Layer] = []

    # L1 背景: 人物と手前を全部取り除いて埋める（穴が残らないように全部埋める）
    hole_bg = cv2.dilate((person_a > 0.02).astype(np.uint8) | fg.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)).astype(bool)
    bg = _fill(rgb, hole_bg)
    layers.append(Layer("background", np.dstack([bg.astype(np.float32) / 255.0, np.ones((H, W), np.float32)]), z=2400.0))

    # L2 人物: 手前の物に隠れていた所のうち、人物から band 以内だけを人物の色で埋めて延ばす
    if person.any():
        p_rgb = rgb.copy()
        # 人物の内側は不透明にする（手前の花が重なった所などで、人物マスクの確かさが下がって半透明になり、
        # 動いたときに後ろが透けて「縁」が見えるため）。柔らかいのは外側の輪郭だけ
        solid = _fill_holes(person)
        alpha = np.maximum(person_a, cv2.erode(solid.astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)).astype(np.float32))
        if fg.any():
            dist = cv2.distanceTransform((~person).astype(np.uint8), cv2.DIST_L2, 5)
            ext = fg & (dist < band)
            if ext.any():
                # 延ばした所は、止まっているときは手前の物に隠れている。見えるのは動いたときの細い帯だけ
                clean = person & (person_a > 0.95)
                p_rgb, done = _mirror_fill(rgb, ext, clean, skip=3 * r)
                rest = ext & ~done
                if rest.any():
                    p_rgb = _fill(p_rgb, rest, scale=0.5)
                alpha = np.maximum(alpha, ext.astype(np.float32))
        p_rgb = _decontaminate(p_rgb, alpha)
        layers.append(Layer("person", np.dstack([p_rgb.astype(np.float32) / 255.0, alpha]), z=1000.0))

    # L3 手前
    if fg.any():
        # 奥行きの輪郭は粗い（518px で推定）ので、少しぼかしてから元の写真の輪郭に寄せる
        fa = cv2.GaussianBlur(fg.astype(np.float32), (0, 0), r * 0.75)
        fa = _soft(fa, rgb, r * 2)
        fa = np.clip((fa - 0.15) / 0.7, 0, 1)
        f_rgb = _decontaminate(rgb, fa)
        layers.append(Layer("foreground", np.dstack([f_rgb.astype(np.float32) / 255.0, fa.astype(np.float32)]), z=640.0))

    info["layers"] = [l.name for l in layers]
    info["band_px"] = band
    return layers, info
