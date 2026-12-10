// 動く写真（2.5D）の中身。写真を「背景」と「人物」の2枚に分け、動かし方を決める（端末内、画像 AI は使わない）。
// Skia を引数で受け取るので、アプリでも Node（headless の検証: scripts/check-parallax.ts）でも同じコードが動く。
// 検証（eval/parallax/layers.py・docs/2.5D動画_検証_2026-12-10.md）で決めたことを、手前の物なし（案A）で移したもの:
//   1. 人物の確からしさ（selfie_multiclass を縦長なら上下2枚の正方形で推論）を、元の写真の輪郭に寄せる（guided filter）
//   2. 人物の内側は不透明にする（柔らかいのは外側の輪郭だけ。半透明だと動いたときに後ろが透ける）
//   3. 背景は人物の所を周りの色で埋める（縮小した画像で push-pull。動いたときに見えるのは人物のまわりの細い帯だけ）
import type { SkImage, Skia as SkiaApi } from '@shopify/react-native-skia';

type S = typeof SkiaApi;

// Skia の列挙値（finish/core.ts と同じく数値で持つ）
const COLOR_RGBA8888 = 4;
const ALPHA_UNPREMUL = 3;
const FILTER_LINEAR = 1;
const MIPMAP_NONE = 0;
const BLEND_DST_IN = 6;
const BLEND_DST_OUT = 8;

/** 人物の確からしさ（0〜1）。写真全体を覆い、縦横比は写真と同じ */
export type ProbMap = { data: Float32Array; width: number; height: number };

/** 推論する正方形の範囲（縦長なら上と下、横長なら左と右。正方形なら1つ） */
export function tilesFor(w: number, h: number): { x: number; y: number; side: number }[] {
  const side = Math.min(w, h);
  const far = Math.max(w, h) - side;
  const offs = far > 0 ? [0, far] : [0];
  return offs.map((o) => (h >= w ? { x: 0, y: o, side } : { x: o, y: 0, side }));
}

/** 正方形ごとの結果（size×size の人物の確からしさ）を、写真全体の ProbMap にまとめる（重なりは平均） */
export function mergeTiles(w: number, h: number, size: number, results: Float32Array[]): ProbMap {
  const tiles = tilesFor(w, h);
  const sc = size / tiles[0].side;
  const mw = Math.round(w * sc);
  const mh = Math.round(h * sc);
  const acc = new Float32Array(mw * mh);
  const cnt = new Float32Array(mw * mh);
  tiles.forEach((t, k) => {
    const ox = Math.round(t.x * sc);
    const oy = Math.round(t.y * sc);
    const r = results[k];
    for (let v = 0; v < size; v++) {
      const yy = oy + v;
      if (yy >= mh) break;
      for (let u = 0; u < size; u++) {
        const xx = ox + u;
        if (xx >= mw) break;
        acc[yy * mw + xx] += r[v * size + u];
        cnt[yy * mw + xx] += 1;
      }
    }
  });
  for (let i = 0; i < acc.length; i++) acc[i] = cnt[i] > 0 ? acc[i] / cnt[i] : 0;
  return { data: acc, width: mw, height: mh };
}

// ---- 小さな画像処理（Float32Array、幅 w・高さ h） ----

function resizeBilinear(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / dh - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / dw - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx;
      const b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[y * dw + x] = a * (1 - ty) + b * ty;
    }
  }
  return out;
}

/** 箱の平均（半径 r）。積分画像で O(画素数) */
function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += src[y * w + x];
      ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
      out[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** guided filter（He et al.）。src の輪郭を、灰色の手がかり画像 guide の輪郭に寄せる */
function guidedFilter(guide: Float32Array, src: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const mI = boxMean(guide, w, h, r);
  const mp = boxMean(src, w, h, r);
  const Ip = new Float32Array(n);
  const II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = guide[i] * src[i]; II[i] = guide[i] * guide[i]; }
  const mIp = boxMean(Ip, w, h, r);
  const mII = boxMean(II, w, h, r);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const cov = mIp[i] - mI[i] * mp[i];
    const v = mII[i] - mI[i] * mI[i];
    a[i] = cov / (v + eps);
    b[i] = mp[i] - a[i] * mI[i];
  }
  const ma = boxMean(a, w, h, r);
  const mb = boxMean(b, w, h, r);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, ma[i] * guide[i] + mb[i]));
  return out;
}

/** いちばん大きい塊だけを残す（ラテの泡を肌と間違える、などを消す）。4近傍 */
function largestComponent(mask: Uint8Array, w: number, h: number): Uint8Array {
  const lab = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  let best = 0, bestSize = 0, cur = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i]) continue;
    cur++;
    let sp = 0, size = 0;
    stack[sp++] = i;
    lab[i] = cur;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w, y = (p - x) / w;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = cur; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = cur; stack[sp++] = p + w; }
    }
    if (size > bestSize) { bestSize = size; best = cur; }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = lab[i] === best && best > 0 ? 1 : 0;
  return out;
}

/** 外とつながっていない穴を埋める */
function fillHoles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const outside = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  const push = (p: number) => { if (!mask[p] && !outside[p]) { outside[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp) {
    const p = stack[--sp];
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = outside[i] ? 0 : 1;
  return out;
}

/** 広げる（on=1）/ 縮める（on=0）。正方形の半径 r。行と列に分けて O(画素数×r) */
function morph(mask: Uint8Array, w: number, h: number, r: number, grow: boolean): Uint8Array {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  const hit = grow ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 1 - hit;
    for (let k = -r; k <= r; k++) { const xx = Math.min(w - 1, Math.max(0, x + k)); if (mask[y * w + xx] === hit) { v = hit; break; } }
    tmp[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 1 - hit;
    for (let k = -r; k <= r; k++) { const yy = Math.min(h - 1, Math.max(0, y + k)); if (tmp[yy * w + x] === hit) { v = hit; break; } }
    out[y * w + x] = v;
  }
  return out;
}

/**
 * 穴（known=0）を周りの色で埋める（push-pull）。rgb は 0〜1 の3チャンネル、known は 0〜1。
 * 縮めながら「分かっている色の平均」を作り、細かい方へ戻しながら分からない所だけを粗い方の色で埋める
 */
function pushPull(rgb: Float32Array, known: Float32Array, w: number, h: number): Float32Array {
  type Lv = { w: number; h: number; p: Float32Array; k: Float32Array };
  const p0 = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) p0[i * 3 + c] = rgb[i * 3 + c] * known[i];
  const lv: Lv[] = [{ w, h, p: p0, k: known.slice() }];
  while (lv[lv.length - 1].w > 1 || lv[lv.length - 1].h > 1) {
    const f = lv[lv.length - 1];
    const cw = Math.max(1, Math.ceil(f.w / 2)), ch = Math.max(1, Math.ceil(f.h / 2));
    const p = new Float32Array(cw * ch * 3), k = new Float32Array(cw * ch);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const i = y * f.w + x, j = (y >> 1) * cw + (x >> 1);
      k[j] += f.k[i];
      for (let c = 0; c < 3; c++) p[j * 3 + c] += f.p[i * 3 + c];
    }
    for (let j = 0; j < cw * ch; j++) {
      // 平均にしてから、重みは 1 で頭打ち（1つでも分かっている画素があればその色を強く使う）
      const kk = k[j];
      if (kk > 0) for (let c = 0; c < 3; c++) p[j * 3 + c] /= kk;
      k[j] = Math.min(1, kk);
      for (let c = 0; c < 3; c++) p[j * 3 + c] *= k[j];
    }
    lv.push({ w: cw, h: ch, p, k });
  }
  // 粗い方から戻す: 色 = 分かっている分 + (1 − 重み) × 粗い方の色
  let color = new Float32Array(3);
  { const top = lv[lv.length - 1]; for (let c = 0; c < 3; c++) color[c] = top.k[0] > 0 ? top.p[c] / top.k[0] : 0; }
  for (let l = lv.length - 2; l >= 0; l--) {
    const f = lv[l], cw = lv[l + 1].w, chh = lv[l + 1].h;
    const next = new Float32Array(f.w * f.h * 3);
    for (let y = 0; y < f.h; y++) {
      // 粗い方の色は双線形で読む（そのまま広げると、粗い画素の四角が見えるため）
      const fy = Math.min(chh - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const y0 = Math.floor(fy), y1 = Math.min(chh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < f.w; x++) {
        const fx = Math.min(cw - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const x0 = Math.floor(fx), x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0;
        const i = y * f.w + x;
        for (let c = 0; c < 3; c++) {
          const top = color[(y0 * cw + x0) * 3 + c] * (1 - tx) + color[(y0 * cw + x1) * 3 + c] * tx;
          const bot = color[(y1 * cw + x0) * 3 + c] * (1 - tx) + color[(y1 * cw + x1) * 3 + c] * tx;
          next[i * 3 + c] = f.p[i * 3 + c] + (1 - f.k[i]) * (top * (1 - ty) + bot * ty);
        }
      }
    }
    color = next;
  }
  return color;
}

// ---- Skia まわり ----

function surface(Sk: S, w: number, h: number) {
  const s = Sk.Surface.MakeOffscreen(w, h) ?? Sk.Surface.Make(w, h);
  if (!s) throw new Error('surface');
  return s;
}

function snapshot(s: ReturnType<S['Surface']['Make']>): SkImage {
  s!.flush();
  const img = s!.makeImageSnapshot().makeNonTextureImage();
  if (!img) throw new Error('snapshot');
  return img;
}

/** 写真を w×h に縮めて、画素（RGBA、0〜255）を読む */
function shrinkPixels(Sk: S, img: SkImage, w: number, h: number): Uint8Array {
  const s = surface(Sk, w, h);
  s.getCanvas().drawImageRectOptions(img, Sk.XYWHRect(0, 0, img.width(), img.height()), Sk.XYWHRect(0, 0, w, h), FILTER_LINEAR, MIPMAP_NONE, null);
  const px = snapshot(s).readPixels(0, 0, { width: w, height: h, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL });
  if (!px) throw new Error('readPixels');
  return px as Uint8Array;
}

/** 0〜1 の値を、アルファだけの画像（RGBA の A）にする */
function alphaImage(Sk: S, a: Float32Array, w: number, h: number): SkImage {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, a[i])) * 255);
  }
  const img = Sk.Image.MakeImage({ width: w, height: h, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(rgba), w * 4);
  if (!img) throw new Error('alphaImage');
  return img;
}

export type Layers = {
  background: SkImage; // 人物を取り除いて埋めた写真（不透明）
  person: SkImage; // 人物だけ（まわりは透明）
  personShare: number; // 写真に占める人物の割合（小さすぎる・大きすぎるときは動かさない判断に使う）
};

/** 写真と人物の確からしさから、背景と人物の2枚を作る */
export function buildLayers(Sk: S, img: SkImage, prob: ProbMap): Layers {
  const W = img.width();
  const H = img.height();
  // 作業する大きさ（長い辺 512px）。人物の輪郭はここで決め、描くときに元の大きさへ広げる
  const sc = 512 / Math.max(W, H);
  const w = Math.max(8, Math.round(W * sc));
  const h = Math.max(8, Math.round(H * sc));
  const r = Math.max(2, Math.round(Math.min(w, h) / 120));
  const n = w * h;

  const px = shrinkPixels(Sk, img, w, h);
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;

  // 1. 人物の確からしさ → はっきりさせる → いちばん大きい塊 → 輪郭を写真に寄せる
  const p = resizeBilinear(prob.data, prob.width, prob.height, w, h);
  const ramp = new Float32Array(n);
  const hard = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    ramp[i] = Math.min(1, Math.max(0, (p[i] - 0.35) / 0.3));
    hard[i] = ramp[i] > 0.5 ? 1 : 0;
  }
  const person = largestComponent(hard, w, h);
  let share = 0;
  for (let i = 0; i < n; i++) share += person[i];
  share /= n;
  const near = morph(person, w, h, r, true);
  for (let i = 0; i < n; i++) if (!near[i]) ramp[i] = 0;
  const alpha = guidedFilter(gray, ramp, w, h, r, 1e-3);
  // 2. 内側は不透明に
  const solid = morph(fillHoles(person, w, h), w, h, r, false);
  for (let i = 0; i < n; i++) if (solid[i]) alpha[i] = 1;

  // 3. 背景の穴（人物を少し広げた所）を、さらに縮めた画像で埋める
  const hole = morph(Uint8Array.from(alpha, (a) => (a > 0.02 ? 1 : 0)), w, h, r * 2, true);
  const fs = 4; // 埋める画像は作業の大きさの 1/4（長い辺 128px）
  const fw = Math.ceil(w / fs), fh = Math.ceil(h / fs);
  const fpx = shrinkPixels(Sk, img, fw, fh);
  const frgb = new Float32Array(fw * fh * 3);
  const known = new Float32Array(fw * fh);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    let any = 0;
    for (let dy = 0; dy < fs; dy++) for (let dx = 0; dx < fs; dx++) {
      const yy = Math.min(h - 1, y * fs + dy), xx = Math.min(w - 1, x * fs + dx);
      any |= hole[yy * w + xx];
    }
    const i = y * fw + x;
    known[i] = any ? 0 : 1;
    for (let c = 0; c < 3; c++) frgb[i * 3 + c] = fpx[i * 4 + c] / 255;
  }
  const filled = pushPull(frgb, known, fw, fh);
  // 埋めた色を作業の大きさに広げて、なめらかにぼかす（Skia のぼかしは、縮小画像を広げて描くときに効かない環境があるため JS で）
  const fillRGBA = new Uint8Array(n * 4);
  for (let c = 0; c < 3; c++) {
    const ch = new Float32Array(fw * fh);
    for (let i = 0; i < fw * fh; i++) ch[i] = filled[i * 3 + c];
    let up = resizeBilinear(ch, fw, fh, w, h);
    up = boxMean(boxMean(up, w, h, fs * 2), w, h, fs * 2);
    for (let i = 0; i < n; i++) fillRGBA[i * 4 + c] = Math.round(Math.min(1, Math.max(0, up[i])) * 255);
  }
  for (let i = 0; i < n; i++) fillRGBA[i * 4 + 3] = 255;
  const fillImg = Sk.Image.MakeImage({ width: w, height: h, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(fillRGBA), w * 4);
  if (!fillImg) throw new Error('fill');
  const holeImg = alphaImage(Sk, boxMean(Float32Array.from(hole), w, h, r), w, h);
  const alphaImg = alphaImage(Sk, alpha, w, h);

  const full = Sk.XYWHRect(0, 0, W, H);
  // 背景: 埋めた色（ぼかして広げる）の上に、穴の外だけ元の写真を重ねる
  const bs = surface(Sk, W, H);
  const bc = bs.getCanvas();
  bc.drawImageRectOptions(fillImg, Sk.XYWHRect(0, 0, w, h), full, FILTER_LINEAR, MIPMAP_NONE, null);
  bc.saveLayer();
  bc.drawImage(img, 0, 0);
  const out = Sk.Paint();
  out.setBlendMode(BLEND_DST_OUT);
  bc.drawImageRectOptions(holeImg, Sk.XYWHRect(0, 0, w, h), full, FILTER_LINEAR, MIPMAP_NONE, out);
  bc.restore();
  const background = snapshot(bs);

  // 人物: 元の写真を、人物のアルファで切り抜く（顔は1画素も描き直さない）
  const ps = surface(Sk, W, H);
  const pc = ps.getCanvas();
  pc.saveLayer();
  pc.drawImage(img, 0, 0);
  const inP = Sk.Paint();
  inP.setBlendMode(BLEND_DST_IN);
  pc.drawImageRectOptions(alphaImg, Sk.XYWHRect(0, 0, w, h), full, FILTER_LINEAR, MIPMAP_NONE, inP);
  pc.restore();
  const personImg = snapshot(ps);

  return { background, person: personImg, personShare: share };
}

/** 人物の割合がこの範囲なら動かす（小さすぎると人物が見つかっていない、大きすぎると背景がほとんど無い） */
export function usable(l: Layers): boolean {
  return l.personShare > 0.03 && l.personShare < 0.85;
}

// ---- 動かし方 ----

/** 1ループの長さ（ミリ秒） */
export const LOOP_MS = 8000;
/** 止まっているときの拡大（動いても写真の端が見えないための余白。両方のレイヤーで同じにして、止まった姿を元の写真と同じにする） */
export const BASE_ZOOM = 1.1;
/** 近さ（背景 0.35、人物 1）。近いほど大きく動く */
export const DEPTH = { background: 0.35, person: 1 } as const;

/**
 * 1つのレイヤーの変形（Skia の transform）。t はループの位置（0〜1）、tx・ty は傾き（−1〜1）。
 * カメラが右へ動くと、近い物ほど左へ大きくずれる。ゆっくり寄る（拡大）のも近い物ほど大きい。
 * 端が見えない条件: 人物のずれ（最大で幅の約3.7%）＜ 余白（幅の5%）。検証の壁紙用（--preset wallpaper）と同じくらいの立体感
 */
export function layerTransform(t: number, tx: number, ty: number, depth: number, w: number, h: number, auto = 1) {
  'worklet';
  const th = 2 * Math.PI * t;
  const camX = 0.022 * (0.7 * auto * Math.sin(th) + tx); // 幅に対する割合
  const camY = 0.012 * (0.7 * auto * Math.sin(2 * th) + ty);
  const dolly = 0.03 * auto * (1 - Math.cos(th)) * 0.5;
  const scale = BASE_ZOOM * (1 + dolly * depth);
  return [
    { translateX: w / 2 - camX * depth * w },
    { translateY: h / 2 - camY * depth * h },
    { scale },
    { translateX: -w / 2 },
    { translateY: -h / 2 },
  ];
}
