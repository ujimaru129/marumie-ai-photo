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

/** 双線形で読むときの、片方の向きの表（読む2つの位置と重み）。何度も使うので先に作る */
function bilinearTable(sn: number, dn: number) {
  const i0 = new Int32Array(dn), i1 = new Int32Array(dn), t = new Float32Array(dn);
  for (let k = 0; k < dn; k++) {
    const f = Math.min(sn - 1, Math.max(0, ((k + 0.5) * sn) / dn - 0.5));
    i0[k] = Math.floor(f);
    i1[k] = Math.min(sn - 1, i0[k] + 1);
    t[k] = f - i0[k];
  }
  return { i0, i1, t };
}

function resizeBilinear(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh);
  const X = bilinearTable(sw, dw), Y = bilinearTable(sh, dh);
  for (let y = 0; y < dh; y++) {
    const r0 = Y.i0[y] * sw, r1 = Y.i1[y] * sw, ty = Y.t[y];
    for (let x = 0; x < dw; x++) {
      const x0 = X.i0[x], x1 = X.i1[x], tx = X.t[x];
      const a = src[r0 + x0] + (src[r0 + x1] - src[r0 + x0]) * tx;
      const b = src[r1 + x0] + (src[r1 + x1] - src[r1 + x0]) * tx;
      out[y * dw + x] = a + (b - a) * ty;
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

/**
 * guided filter（He et al.）の係数。src の輪郭を、灰色の手がかり画像 guide の輪郭に寄せる。
 * 結果は a × guide + b。a・b はなめらかなので、小さく作って大きく広げてから掛けてよい（fast guided filter）
 */
function guidedCoef(guide: Float32Array, src: Float32Array, w: number, h: number, r: number, eps: number) {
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
  return { a: boxMean(a, w, h, r), b: boxMean(b, w, h, r) };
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

/** 広げる（grow）/ 縮める。正方形の半径 r。行と列に分け、窓の中の数を数えるので O(画素数)（r によらない）。端の外は端の画素が続くとみなす */
function morph(mask: Uint8Array, w: number, h: number, r: number, grow: boolean): Uint8Array {
  const hit = grow ? 1 : 0;
  const miss = 1 - hit;
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let c = 0;
    for (let k = -r; k <= r; k++) if (mask[o + Math.min(w - 1, Math.max(0, k))] === hit) c++;
    for (let x = 0; x < w; x++) {
      tmp[o + x] = c > 0 ? hit : miss;
      if (mask[o + Math.min(w - 1, x + r + 1)] === hit) c++;
      if (mask[o + Math.max(0, x - r)] === hit) c--;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let c = 0;
    for (let k = -r; k <= r; k++) if (tmp[Math.min(h - 1, Math.max(0, k)) * w + x] === hit) c++;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = c > 0 ? hit : miss;
      if (tmp[Math.min(h - 1, y + r + 1) * w + x] === hit) c++;
      if (tmp[Math.max(0, y - r) * w + x] === hit) c--;
    }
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

/**
 * 人物の手前にある物（足元の花・テーブル・カップなど）。上に人物があり、そこから写真の下の端まで人物が無い所。
 * 2枚に分けると、ここは人物の穴になり、後ろの埋めた背景が透けて見える。人物と一緒に動かすために探す。
 * 人物の下の端から写真の下の端までが maxRun より長い列（脚の間の背景など）は背景のまま
 */
function frontOf(mask: Uint8Array, w: number, h: number, maxRun: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let y = h - 1;
    while (y >= 0 && !mask[y * w + x]) y--;
    if (y < 0 || h - 1 - y > maxRun) continue;
    for (let yy = y + 1; yy < h; yy++) out[yy * w + x] = 1;
  }
  return out;
}

/**
 * 穴（unknown=1）を、縁から内へ1周ずつ、すでに分かっている隣（3×3）の平均で埋める（玉ねぎの皮むき）。
 * 縁の模様（窓枠の線・木の色など）が少しずつ伸びるので、人物のすぐまわりは周りと続いて見える。
 * 深い所は筋っぽくなるので、maxDepth 周で止め、呼び出し側で別の下地と混ぜる。戻り値は各画素の「縁からの周の数」（届かなかった所は負）
 */
function onionFill(rgba: Uint8Array, unknown: Uint8Array, w: number, h: number, maxDepth: number): Int32Array {
  const depth = new Int32Array(w * h).fill(-1);
  let front: number[] = [];
  for (let i = 0; i < w * h; i++) if (!unknown[i]) depth[i] = 0;
  for (let i = 0; i < w * h; i++) {
    if (depth[i] >= 0) continue;
    const x = i % w, y = (i - x) / w;
    if ((x > 0 && depth[i - 1] === 0) || (x < w - 1 && depth[i + 1] === 0) || (y > 0 && depth[i - w] === 0) || (y < h - 1 && depth[i + w] === 0)) { depth[i] = -2; front.push(i); }
  }
  let d = 1;
  while (front.length && d <= maxDepth) {
    for (const i of front) depth[i] = d; // この周は、前の周までの画素だけから決める
    for (const i of front) {
      const x = i % w, y = (i - x) / w;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (depth[j] < 0 || depth[j] >= d) continue; // まだ決まっていない（-1・-2）か、この周の画素
        r += rgba[j * 4]; g += rgba[j * 4 + 1]; b += rgba[j * 4 + 2]; n++;
      }
      if (n) { rgba[i * 4] = r / n; rgba[i * 4 + 1] = g / n; rgba[i * 4 + 2] = b / n; }
    }
    const next: number[] = [];
    for (const i of front) {
      const x = i % w, y = (i - x) / w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const j of nb) if (j >= 0 && depth[j] === -1) { depth[j] = -2; next.push(j); }
    }
    front = next; // -2 の印で、同じ画素は1度しか入らない
    d++;
  }
  return depth;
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
  // 粗い大きさ（長い辺 512px）で人物の形を決め、細かい大きさ（長い辺 1024px）で輪郭と背景の穴を作る
  const sc = 512 / Math.max(W, H);
  const w = Math.max(8, Math.round(W * sc));
  const h = Math.max(8, Math.round(H * sc));
  const r = Math.max(2, Math.round(Math.min(w, h) / 120));
  const n = w * h;

  const px = shrinkPixels(Sk, img, w, h);
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;

  // 1. 人物の確からしさ → はっきりさせる → いちばん大きい塊
  const p = resizeBilinear(prob.data, prob.width, prob.height, w, h);
  const ramp = new Float32Array(n);
  const hard = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    ramp[i] = Math.min(1, Math.max(0, (p[i] - 0.35) / 0.3));
    hard[i] = ramp[i] > 0.5 ? 1 : 0;
  }
  const person = largestComponent(hard, w, h);
  let size = 0;
  for (let i = 0; i < n; i++) size += person[i];
  const share = size / n;
  // 足元の手前の物（花・テーブルなど）は人物と一緒に動かす（背景に残すと、人物の穴から埋めた背景が見える）
  const front = frontOf(person, w, h, Math.round(h * 0.2));
  const body = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    body[i] = person[i] | front[i];
    if (front[i]) ramp[i] = 1;
  }
  const near = morph(body, w, h, r, true);
  for (let i = 0; i < n; i++) if (!near[i]) ramp[i] = 0;
  // 2. 輪郭を写真に寄せる係数（粗い大きさで作り、細かい大きさで掛ける）
  const coef = guidedCoef(gray, ramp, w, h, r, 1e-3);
  const solid = morph(fillHoles(body, w, h), w, h, r, false);

  const hs = Math.min(1, 1024 / Math.max(W, H));
  const hw = Math.max(8, Math.round(W * hs));
  const hh = Math.max(8, Math.round(H * hs));
  const hn = hw * hh;
  const hpx = shrinkPixels(Sk, img, hw, hh);
  const ca = resizeBilinear(coef.a, w, h, hw, hh);
  const cb = resizeBilinear(coef.b, w, h, hw, hh);
  const alpha = new Float32Array(hn);
  const cover = new Uint8Array(hn);
  for (let y = 0; y < hh; y++) {
    const sy = Math.min(h - 1, Math.floor(((y + 0.5) * h) / hh)) * w;
    for (let x = 0; x < hw; x++) {
      const i = y * hw + x;
      const g = (0.299 * hpx[i * 4] + 0.587 * hpx[i * 4 + 1] + 0.114 * hpx[i * 4 + 2]) / 255;
      // 内側は不透明に（柔らかいのは外側の輪郭だけ。半透明だと動いたときに後ろが透ける）
      const v = solid[sy + Math.min(w - 1, Math.floor(((x + 0.5) * w) / hw))] ? 1 : Math.min(1, Math.max(0, ca[i] * g + cb[i]));
      alpha[i] = v;
      cover[i] = v > 0.02 ? 1 : 0;
    }
  }

  // 3. 背景の穴（人物を少しだけ広げた所）。広げすぎると、まわりの本物の背景まで消える
  const hr = Math.max(2, Math.round((r * hw) / w));
  const hole = morph(cover, hw, hh, hr, true);
  // 穴を周りの色で埋める（push-pull、細かい大きさの半分で）。穴のすぐ外は人物の色（髪の毛先など）が混ざっていることが
  // あるので、そこも「分からない所」として扱い、少し離れた本物の背景の色から埋める
  const fs = 2;
  const fw = Math.ceil(hw / fs), fh = Math.ceil(hh / fs);
  const fpx = shrinkPixels(Sk, img, fw, fh);
  const ring = morph(hole, hw, hh, hr, true);
  const frgb = new Float32Array(fw * fh * 3);
  const known = new Float32Array(fw * fh);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    let any = 0;
    for (let dy = 0; dy < fs; dy++) for (let dx = 0; dx < fs; dx++) {
      const yy = Math.min(hh - 1, y * fs + dy), xx = Math.min(hw - 1, x * fs + dx);
      any |= ring[yy * hw + xx];
    }
    const i = y * fw + x;
    known[i] = any ? 0 : 1;
    for (let c = 0; c < 3; c++) frgb[i * 3 + c] = fpx[i * 4 + c] / 255;
  }
  const filled = pushPull(frgb, known, fw, fh);
  // 人物のすぐまわり（動いたときに見える帯）は玉ねぎの皮むきで縁の模様を伸ばし、深い所は push-pull の色へ移す
  const fillRGBA = hpx.slice();
  const band = Math.max(4, Math.round(0.04 * Math.min(hw, hh)));
  const depthMap = onionFill(fillRGBA, ring, hw, hh, 2 * band);
  const soft = [0, 1, 2].map((c) => {
    const ch = new Float32Array(fw * fh);
    for (let i = 0; i < fw * fh; i++) ch[i] = filled[i * 3 + c];
    return boxMean(ch, fw, fh, 1);
  });
  const X = bilinearTable(fw, hw), Y = bilinearTable(fh, hh);
  for (let y = 0; y < hh; y++) {
    const r0 = Y.i0[y] * fw, r1 = Y.i1[y] * fw, ty = Y.t[y];
    for (let x = 0; x < hw; x++) {
      const i = y * hw + x;
      fillRGBA[i * 4 + 3] = 255;
      if (!ring[i]) continue;
      const t = depthMap[i] < 0 ? 1 : Math.min(1, Math.max(0, depthMap[i] / band - 1)); // 帯の幅までは皮むき、その倍で push-pull
      if (t === 0) continue;
      const x0 = X.i0[x], x1 = X.i1[x], tx = X.t[x];
      for (let c = 0; c < 3; c++) {
        const f = soft[c];
        const a = f[r0 + x0] + (f[r0 + x1] - f[r0 + x0]) * tx;
        const b = f[r1 + x0] + (f[r1 + x1] - f[r1 + x0]) * tx;
        const v = Math.min(1, Math.max(0, a + (b - a) * ty)) * 255;
        fillRGBA[i * 4 + c] = Math.round((1 - t) * fillRGBA[i * 4 + c] + t * v);
      }
    }
  }
  const fillImg = Sk.Image.MakeImage({ width: hw, height: hh, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(fillRGBA), hw * 4);
  if (!fillImg) throw new Error('fill');
  const holeF = new Float32Array(hn);
  for (let i = 0; i < hn; i++) holeF[i] = hole[i];
  const holeImg = alphaImage(Sk, holeF, hw, hh); // 元の大きさへ広げるときの線形補間で、境目は少しなめらかになる
  const alphaImg = alphaImage(Sk, alpha, hw, hh);

  const full = Sk.XYWHRect(0, 0, W, H);
  const hiRect = Sk.XYWHRect(0, 0, hw, hh);
  // 背景: 埋めた画像の上に、穴の外だけ元の写真を重ねる
  const bs = surface(Sk, W, H);
  const bc = bs.getCanvas();
  bc.drawImageRectOptions(fillImg, hiRect, full, FILTER_LINEAR, MIPMAP_NONE, null);
  bc.saveLayer();
  bc.drawImage(img, 0, 0);
  const out = Sk.Paint();
  out.setBlendMode(BLEND_DST_OUT);
  bc.drawImageRectOptions(holeImg, hiRect, full, FILTER_LINEAR, MIPMAP_NONE, out);
  bc.restore();
  const background = snapshot(bs);

  // 人物: 元の写真を、人物のアルファで切り抜く（顔は1画素も描き直さない）
  const ps = surface(Sk, W, H);
  const pc = ps.getCanvas();
  pc.saveLayer();
  pc.drawImage(img, 0, 0);
  const inP = Sk.Paint();
  inP.setBlendMode(BLEND_DST_IN);
  pc.drawImageRectOptions(alphaImg, hiRect, full, FILTER_LINEAR, MIPMAP_NONE, inP);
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
