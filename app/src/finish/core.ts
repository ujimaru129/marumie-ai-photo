// シグネチャー仕上げの中身（端末内）。Skia を引数で受け取るので、アプリでも Node（headless の検証）でも同じコードが動く。
// 検証で決めた処理（eval/finish.py・booth_frame.py・cover.py）と同じことをする:
//   1. LUT（MARUMIE の Day / Night、33³）を強さを決めてかける＋グレイン
//   2. セルフ写真館: 枠の下の余白を枠の色で塗り、「MARUMIE PHOTO」を置く
//   3. 雑誌の表紙: 人物の大きさをそろえて切り出し、題字を人物の後ろに置く
import type { SkCanvas, SkImage, SkTypeface, Skia as SkiaApi } from '@shopify/react-native-skia';

type S = typeof SkiaApi;

// Skia の列挙値（react-native-skia の型定義と同じ数値。Node でも読み込めるように数値で持つ）
const TILE_CLAMP = 0;
const FILTER_NEAREST = 0;
const FILTER_LINEAR = 1;
const MIPMAP_NONE = 0;
const COLOR_RGBA8888 = 4;
const ALPHA_UNPREMUL = 3;
const BLEND_DST_IN = 6;
const BLEND_SCREEN = 14;
export const FORMAT_JPEG = 3;

export const LUT_SIZE = 33;

const LOOK_SKSL = `
uniform shader image;
uniform shader lut;
uniform float lutSize;
uniform float lutBlend;
uniform float grain;
uniform float cell;
uniform float mirror;
uniform float width;

half3 sampleLUT(float ri, float gi, float bi) {
  return lut.eval(float2(bi * lutSize + ri + 0.5, gi + 0.5)).rgb;
}
half3 applyLUT(half3 c0) {
  float3 c = clamp(float3(c0), 0.0, 1.0);
  float3 pos = c * (lutSize - 1.0);
  float3 i0 = floor(pos);
  float3 i1 = min(i0 + 1.0, lutSize - 1.0);
  float3 f = pos - i0;
  half3 a00 = mix(sampleLUT(i0.x, i0.y, i0.z), sampleLUT(i1.x, i0.y, i0.z), f.x);
  half3 a10 = mix(sampleLUT(i0.x, i1.y, i0.z), sampleLUT(i1.x, i1.y, i0.z), f.x);
  half3 a01 = mix(sampleLUT(i0.x, i0.y, i1.z), sampleLUT(i1.x, i0.y, i1.z), f.x);
  half3 a11 = mix(sampleLUT(i0.x, i1.y, i1.z), sampleLUT(i1.x, i1.y, i1.z), f.x);
  return mix(mix(a00, a10, f.y), mix(a01, a11, f.y), f.z);
}
float hash(float2 p) {
  p = fract(p * float2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}
half4 main(float2 xy) {
  float2 src = mirror > 0.5 ? float2(width - xy.x, xy.y) : xy;
  half3 c = image.eval(src).rgb;
  if (lutBlend > 0.0) c = mix(c, applyLUT(c), half(lutBlend));
  if (grain > 0.0) {
    // 細かい白黒のノイズ。暗い所ほど目立つ（フィルムやセンサーのノイズと同じ傾向）。正規分布に近い値を3つの乱数の和で作る
    float2 q = floor(xy / cell);
    float n = (hash(q) + hash(q + 17.31) + hash(q + 41.77) - 1.5) * 2.0;
    float lum = dot(float3(c), float3(0.2126, 0.7152, 0.0722));
    c += half3(n * 0.045 * grain * (1.0 - 0.6 * lum));
  }
  return half4(clamp(c, 0.0, 1.0), 1.0);
}`;

export type Look = { lut: SkImage | null; strength: number; grain: number };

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

/** 1. LUT とグレインをかける（mirror なら左右反転もここで戻す） */
export function applyLook(Sk: S, img: SkImage, look: Look, mirror = false): SkImage {
  const w = img.width();
  const h = img.height();
  const effect = Sk.RuntimeEffect.Make(LOOK_SKSL);
  if (!effect) throw new Error('shader');
  const lutImg = look.lut ?? img; // LUT なしのときは使わない（lutBlend = 0）
  const shader = effect.makeShaderWithChildren(
    [LUT_SIZE, look.lut ? look.strength : 0, look.grain, Math.max(1, Math.round(Math.max(w, h) / 1400)), mirror ? 1 : 0, w],
    [
      img.makeShaderOptions(TILE_CLAMP, TILE_CLAMP, FILTER_NEAREST, MIPMAP_NONE),
      lutImg.makeShaderOptions(TILE_CLAMP, TILE_CLAMP, FILTER_NEAREST, MIPMAP_NONE),
    ],
  );
  const s = surface(Sk, w, h);
  const paint = Sk.Paint();
  paint.setShader(shader);
  s.getCanvas().drawRect(Sk.XYWHRect(0, 0, w, h), paint);
  return snapshot(s);
}

/**
 * シャープさを少し取る（AI の写真のカリカリした細部をやわらげる。マット仕上げ用）。amount 0〜1
 * Photoshop アクション「MARUMIE Matte」の Matte Soften と同じ：ガウスぼかし 半径 = 長辺 × 0.0008
 */
export const SOFTEN_RADIUS = 0.0008;
export function soften(Sk: S, img: SkImage, amount: number): SkImage {
  if (amount <= 0) return img;
  const w = img.width();
  const h = img.height();
  const sigma = Math.max(w, h) * SOFTEN_RADIUS * amount;
  const s = surface(Sk, w, h);
  const p = Sk.Paint();
  p.setImageFilter(Sk.ImageFilter.MakeBlur(sigma, sigma, TILE_CLAMP, null));
  s.getCanvas().drawImage(img, 0, 0, p);
  return snapshot(s);
}

/**
 * やわらかい光の仕上げ（ミスト・フィルター＋ぼけたフレア）。AI の写真のカリカリした描写をやわらげる。amount 0〜1
 * 1. ぼかした写真を薄く重ねて、輪郭の硬さを落とす
 * 2. 明るいところだけをぼかして重ね（スクリーン）、光をにじませる（ミスト・フィルターのハレーション）
 * 3. 上の隅から、大きくぼけた光のかすみを重ねる（逆光のフレア）
 */
export function softLight(Sk: S, img: SkImage, amount: number): SkImage {
  if (amount <= 0) return img;
  const w = img.width();
  const h = img.height();
  const r = Math.max(w, h);
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  cv.drawImage(img, 0, 0);
  const full = Sk.XYWHRect(0, 0, w, h);
  // 1. 明るいところだけのにじみ（全体はぼかさない。暗いところ・中間は黒にしてから、大きくぼかしてスクリーンで重ねる）
  //    細部（顔・髪・服）はそのまま残し、光の周りだけミスト・フィルターのようにふわっとさせる
  const glow = Sk.Paint();
  glow.setImageFilter(Sk.ImageFilter.MakeBlur(r * 0.025, r * 0.025, TILE_CLAMP, null));
  const k = 3, off = -2;
  glow.setColorFilter(Sk.ColorFilter.MakeMatrix([k, 0, 0, 0, off, 0, k, 0, 0, off, 0, 0, k, 0, off, 0, 0, 0, 1, 0]));
  glow.setBlendMode(BLEND_SCREEN);
  glow.setAlphaf(0.5 * amount);
  cv.drawImageRectOptions(img, full, full, FILTER_LINEAR, MIPMAP_NONE, glow);
  // 2. 上の隅からのぼけた光（暖かい白と、少しの青のにじみ）
  const flare = (cx: number, cy: number, rad: number, inner: string) => {
    const p = Sk.Paint();
    p.setShader(Sk.Shader.MakeRadialGradient({ x: cx, y: cy }, rad, [Sk.Color(inner), Sk.Color('rgba(255,255,255,0)')], null, TILE_CLAMP));
    p.setBlendMode(BLEND_SCREEN);
    p.setAlphaf(amount);
    cv.drawRect(full, p);
  };
  flare(w * 0.78, -h * 0.05, r * 0.75, 'rgba(255,246,232,0.4)');
  flare(w * 0.15, h * 0.18, r * 0.35, 'rgba(190,220,255,0.18)');
  return snapshot(s);
}

function pixels(img: SkImage): Uint8Array {
  const p = img.readPixels(0, 0, { width: img.width(), height: img.height(), colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL });
  if (!p) throw new Error('readPixels');
  return p as Uint8Array;
}

/** 枠の色（四隅の中央値）と、下から見て「枠の色だけの行」が続く範囲（下の余白の上端）を返す（booth_frame.py と同じ） */
export function bottomMargin(img: SkImage): { frame: [number, number, number]; top: number } {
  const w = img.width();
  const h = img.height();
  const px = pixels(img);
  const k = Math.max(4, Math.floor(w / 60));
  const ch: number[][] = [[], [], []];
  for (const [x0, y0] of [[0, 0], [w - k, 0], [0, h - k], [w - k, h - k]]) {
    for (let y = y0; y < y0 + k; y++) for (let x = x0; x < x0 + k; x++) for (let c = 0; c < 3; c++) ch[c].push(px[(y * w + x) * 4 + c]);
  }
  const frame = ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1]) as [number, number, number];
  const x0 = Math.floor(w * 0.1);
  const x1 = Math.floor(w * 0.9);
  const plain = (y: number) => {
    let ok = 0;
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (Math.max(Math.abs(px[i] - frame[0]), Math.abs(px[i + 1] - frame[1]), Math.abs(px[i + 2] - frame[2])) < 40) ok++;
    }
    return ok / (x1 - x0) > 0.97;
  };
  let y = h - 1;
  while (y > 0 && plain(y)) y--;
  return { frame, top: y + 1 };
}

const lum = (c: number[]) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

/** 2. セルフ写真館: 下の余白を枠の色で塗り（AI が描いた四角などを消す）、中央に「MARUMIE PHOTO」を置く */
export function boothLogo(Sk: S, img: SkImage, lockups: { ink: SkImage; paper: SkImage }, wordmarkShare: number): SkImage {
  const w = img.width();
  const h = img.height();
  const { frame, top } = bottomMargin(img);
  const margin = h - top;
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  cv.drawImage(img, 0, 0);
  if (margin < h * 0.03) return snapshot(s); // 余白が見つからなければ何もしない
  const fill = Sk.Paint();
  fill.setColor(Sk.Color(`rgb(${frame[0]},${frame[1]},${frame[2]})`));
  cv.drawRect(Sk.XYWHRect(0, top, w, margin), fill);
  const lockup = lum(frame) < 140 ? lockups.paper : lockups.ink;
  // ワードマークの部分を横幅の28%に（余白が狭いときは余白の高さの45%に収める）
  let lw = (w * 0.28) / wordmarkShare;
  let lh = (lw * lockup.height()) / lockup.width();
  if (lh > margin * 0.45) {
    lh = margin * 0.45;
    lw = (lh * lockup.width()) / lockup.height();
  }
  cv.drawImageRectOptions(lockup, Sk.XYWHRect(0, 0, lockup.width(), lockup.height()), Sk.XYWHRect((w - lw) / 2, top + (margin - lh) / 2, lw, lh), FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s);
}

// ---- 3. 雑誌の表紙 ----

/** 人物の部位の分類（selfie_multiclass、256×256）。写真を cover で 256×256 に縮めたときの座標 */
// fit: 'cover' = 写真の中央を正方形に切って入れた（既定）/ 'contain' = 写真全体を縮めて入れた（縦長の写真でも頭が切れない）
export type ClassMap = { classMap: Uint8Array; size: number; fit?: 'cover' | 'contain' };

/** ClassMap の座標 → 写真の座標への変換（cover で縮めた逆） */
function mapper(cm: ClassMap, w: number, h: number) {
  const scale = cm.fit === 'contain' ? Math.min(cm.size / w, cm.size / h) : Math.max(cm.size / w, cm.size / h);
  const dx = (cm.size - w * scale) / 2;
  const dy = (cm.size - h * scale) / 2;
  return { scale, dx, dy, x: (u: number) => (u + 0.5 - dx) / scale, y: (v: number) => (v + 0.5 - dy) / scale };
}

/** 人物の大きさと位置をそろえる切り出し範囲（cover.py の frame と同じ: 顔の高さ22%、頭の上8%、拡大は1.5倍まで、3:4） */
export function coverCrop(cm: ClassMap, w: number, h: number, out = { w: 1344, h: 1792 }) {
  const m = mapper(cm, w, h);
  let fy0 = Infinity, fy1 = -Infinity, fxSum = 0, fn = 0, hy0 = Infinity;
  for (let v = 0; v < cm.size; v++) {
    for (let u = 0; u < cm.size; u++) {
      const c = cm.classMap[v * cm.size + u];
      if (c === 3) {
        fy0 = Math.min(fy0, v); fy1 = Math.max(fy1, v); fxSum += u; fn++;
      }
      if (c === 1 || c === 3) hy0 = Math.min(hy0, v);
    }
  }
  const base = Math.min(w / out.w, h / out.h);
  let zoom = 1;
  let top: number | null = null;
  let cx = w / 2;
  let tooBig = false;
  if (fn > 0) {
    const faceH = (m.y(fy1) - m.y(fy0)) / (out.h * base);
    zoom = Math.min(Math.max(0.22 / faceH, 1), 1.5);
    tooBig = faceH > 0.22 * 1.2;
    top = m.y(hy0);
    cx = m.x(fxSum / fn);
  }
  const cw = (out.w * base) / zoom;
  const chh = (out.h * base) / zoom;
  const x0 = Math.min(Math.max(cx - cw / 2, 0), w - cw);
  const y0 = top === null ? 0 : Math.min(Math.max(top - 0.08 * chh, 0), h - chh);
  return { x: x0, y: y0, w: cw, h: chh, zoom, tooBig };
}

export function crop(Sk: S, img: SkImage, r: { x: number; y: number; w: number; h: number }, out = { w: 1344, h: 1792 }): SkImage {
  const s = surface(Sk, out.w, out.h);
  s.getCanvas().drawImageRectOptions(img, Sk.XYWHRect(r.x, r.y, r.w, r.h), Sk.XYWHRect(0, 0, out.w, out.h), FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s);
}

/** 題字の色: 上の帯（12%）の平均の明るさで、Ink（黒）か Paper（白）かを決める（cover.py と同じ考え方） */
export function coverVariant(img: SkImage): 'ink' | 'paper' {
  const w = img.width();
  const px = pixels(img);
  const rows = Math.floor(img.height() * 0.12);
  const sum = [0, 0, 0];
  for (let i = 0; i < w * rows; i += 7) for (let c = 0; c < 3; c++) sum[c] += px[i * 4 + c];
  const n = Math.ceil((w * rows) / 7);
  const top = sum.map((v) => v / n);
  const color = lum(top) > 140 ? top.map((c) => c * 0.55) : top.map((c) => c + (255 - c) * 0.7);
  return lum(color) < 128 ? 'ink' : 'paper';
}

/** 背景 → 題字 → 人物 の順に重ねる（人物の頭が題字の一部を隠す）。cm がなければ題字を上にのせるだけ */
export function coverCompose(Sk: S, img: SkImage, wordmark: SkImage, cm: ClassMap | null): SkImage {
  return behindPerson(Sk, img, wordmark, { width: 0.94, top: img.height() * 0.025 }, cm);
}

/**
 * 人物の頭のてっぺんの、写真での高さ。見つからなければ null。
 * 顔（顔の肌）の一番上から上へ、顔の幅の範囲に髪か顔が続いている行をたどる（離れた所の小さな誤検出を拾わない）
 */
export function headTop(cm: ClassMap, w: number, h: number): number | null {
  const m = mapper(cm, w, h);
  const S = cm.size;
  let fy0 = Infinity, fx0 = Infinity, fx1 = -Infinity;
  for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
    if (cm.classMap[v * S + u] === 3) { fy0 = Math.min(fy0, v); fx0 = Math.min(fx0, u); fx1 = Math.max(fx1, u); }
  }
  if (fy0 === Infinity) return null;
  const pad = (fx1 - fx0) * 0.5;
  const u0 = Math.max(0, Math.floor(fx0 - pad)), u1 = Math.min(S - 1, Math.ceil(fx1 + pad));
  let top = fy0;
  for (let v = fy0 - 1; v >= 0; v--) {
    let n = 0;
    for (let u = u0; u <= u1; u++) { const c = cm.classMap[v * S + u]; if (c === 1 || c === 3) n++; }
    if (n < 2) break;
    top = v;
  }
  return m.y(top);
}

/** モード誌の型（いつも同じ並び）: 出来上がりの大きさ、頭のてっぺんの高さ、題字の幅 */
export const MODE = { w: 1344, h: 1792, head: 0.16, mastheadWidth: 0.92, overlap: 0.2 } as const;

/**
 * モード誌の表紙を組む（AI には背景と人物だけの写真を作らせ、ここで毎回同じ型に並べる）:
 * 1. 写真を枠に収まる大きさにし、頭のてっぺんがいつも上から 11.5% に来るよう上下にずらす（足りない上は写真の上の端を伸ばして埋める）
 * 2. 題字 MARUMIE を、文字の下 2 割にだけ頭が入る高さに置く（重なりを小さくして、切り抜きの縁を目立たせない）
 * 3. 人物だけをもう一度上に重ねる（題字は必ず人物の後ろ）
 * 4. 枠（トンボ・赤い線・号数・バーコード）をいちばん上にのせる
 * cm は写真全体を見た分類マップ（segment(img, 'contain')）。無ければ題字を上にのせるだけ
 */
export function mastheadCompose(Sk: S, img: SkImage, masthead: SkImage, frame: SkImage, cm: ClassMap | null, shot: 'thigh' | 'bust' = 'thigh'): SkImage {
  const { w: W, h: H } = MODE;
  const iw = img.width();
  const ih = img.height();
  // 人物の見分け方: モード誌の背景は無地の明るい色なので、背景の色との違いで人物（髪・顔・手）を見る。
  // 部位の分類（cm）は白黒の写真で顔を見落とすことがあるため、位置合わせと切り抜きには使わない（人物の左右の中心だけに使う）
  const key = backdropKey(img, cm);
  const head = key.top ?? (cm ? headTop(cm, iw, ih) : null);
  // 膝上・アップとも、AI が決まった範囲（頭〜膝の少し上 / 頭〜腰）を作る。頭のてっぺんを 16% に置き、写真の下の端が枠の下の端に来る大きさにする
  // （下を切らないので、膝上の太ももが残る。拡大はほとんどしないので顔がぼやけない）。足りない左右は写真の端を伸ばして埋める
  void shot;
  const sc = head !== null && ih - head > ih * 0.5 ? Math.min(((1 - MODE.head) * H) / (ih - head), Math.max(W / iw, H / ih)) : Math.min(W / iw, H / ih);
  const dx = (W - iw * sc) / 2;
  const dy = head === null ? 0 : MODE.head * H - head * sc;
  const s = surface(Sk, W, H);
  const cv = s.getCanvas();
  // 写真を下にずらして上が空くときは、写真のいちばん上の行を上へ引き伸ばして埋める（背景と同じ色・明るさのまま）
  if (dy > 0) cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, iw, 2), Sk.XYWHRect(0, 0, W, dy + 2), FILTER_LINEAR, MIPMAP_NONE, null);
  // 上にずらして下が空くときは、いちばん下の行を下へ伸ばす
  const end = dy + ih * sc;
  // 左右の余白の下も含めて、横いっぱいに埋める（隅に黒いすき間を残さない）
  if (end < H) cv.drawImageRectOptions(img, Sk.XYWHRect(0, ih - 2, iw, 2), Sk.XYWHRect(Math.min(dx, 0), end - 2, Math.max(W, iw * sc), H - end + 2), FILTER_LINEAR, MIPMAP_NONE, null);
  if (dx > 0) {
    cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, 2, ih), Sk.XYWHRect(0, dy, dx + 2, ih * sc), FILTER_LINEAR, MIPMAP_NONE, null);
    cv.drawImageRectOptions(img, Sk.XYWHRect(iw - 2, 0, 2, ih), Sk.XYWHRect(W - dx - 2, dy, dx + 2, ih * sc), FILTER_LINEAR, MIPMAP_NONE, null);
  }
  const place = (cvs: typeof cv) => { cvs.translate(dx, dy); cvs.scale(sc, sc); };
  cv.save(); place(cv); cv.drawImage(img, 0, 0); cv.restore();
  // 題字: 高さは MARUMIE の題字と同じ。自分で入れた題字（title）は、その字の幅のまま横の真ん中に置く
  const mh = (W * MODE.mastheadWidth * 390) / 1600;
  const mw = (masthead.width() * mh) / masthead.height();
  const top = Math.max(MODE.head * H - mh * (1 - MODE.overlap), H * 0.02);
  cv.drawImageRectOptions(masthead, Sk.XYWHRect(0, 0, masthead.width(), masthead.height()), Sk.XYWHRect((W - mw) / 2, top, mw, mh), FILTER_LINEAR, MIPMAP_NONE, null);
  // 題字が重なる帯の中だけ、人物を切り抜いてもう一度上に重ねる（題字は必ず人物の後ろ）
  const y0 = Math.max(0, Math.floor((top - dy) / sc) - 2);
  const y1 = Math.min(ih, Math.ceil((top + mh - dy) / sc) + 2);
  const band = y1 > y0 ? key.cut(Sk, y0, y1) : null;
  if (band) {
    cv.save(); place(cv); cv.drawImage(band, 0, y0); cv.restore();
  }
  cv.drawImageRectOptions(frame, Sk.XYWHRect(0, 0, frame.width(), frame.height()), Sk.XYWHRect(0, 0, W, H), FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s);
}

/**
 * 無地の背景の写真で、背景の色との違いから人物を見分ける。
 * top: 人物（髪）のいちばん上の行。cut(y0, y1): その行の範囲で、行ごとに人物の左端〜右端を塗りつぶした切り抜き（背景は透明）
 */
export function backdropKey(img: SkImage, cm: ClassMap | null) {
  const w = img.width();
  const h = img.height();
  const px = pixels(img);
  // 背景の色は行ごとに、その行の左右の端（各 5%）の平均から取り、間はなめらかにつなぐ（背景にむらや周辺の暗さがあっても見分けられる）
  const edge = Math.max(8, Math.floor(w * 0.05));
  const rowBg: Float32Array[] = [];
  const bgOf = (y: number) => {
    let r = rowBg[y];
    if (!r) {
      const L = [0, 0, 0], R = [0, 0, 0];
      for (let x = 0; x < edge; x++) {
        const a = (y * w + x) * 4, b = (y * w + (w - 1 - x)) * 4;
        for (let c = 0; c < 3; c++) { L[c] += px[a + c]; R[c] += px[b + c]; }
      }
      r = new Float32Array([L[0] / edge, L[1] / edge, L[2] / edge, R[0] / edge, R[1] / edge, R[2] / edge]);
      rowBg[y] = r;
    }
    return r;
  };
  const T = 26;
  const isPerson = (x: number, y: number) => {
    const b = bgOf(y);
    const k = x / (w - 1);
    const i = (y * w + x) * 4;
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(px[i + c] - (b[c] * (1 - k) + b[c + 3] * k)));
    return d > T;
  };
  // 分類で人物と分かったところ（髪・顔・体・服）: 色で見分けにくいところの保険
  const m = cm ? mapper(cm, w, h) : null;
  const inCm = (x: number, y: number) => {
    if (!cm || !m) return false;
    const u = Math.floor(x * m.scale + m.dx), v = Math.floor(y * m.scale + m.dy);
    return u >= 0 && v >= 0 && u < cm.size && v < cm.size && cm.classMap[v * cm.size + u] > 0;
  };
  // 分類で人物と分かったところを 2 マス内側に縮めた範囲（ここは必ず人物として不透明にする。縁は色の違いで決めるので、粗い分類の段差は出ない）
  let core: Uint8Array | null = null;
  if (cm) {
    const S = cm.size;
    core = new Uint8Array(S * S);
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
      let all = true;
      for (let dv = -2; dv <= 2 && all; dv++) for (let du = -2; du <= 2; du++) {
        const uu = u + du, vv = v + dv;
        if (uu < 0 || vv < 0 || uu >= S || vv >= S || cm.classMap[vv * S + uu] === 0) { all = false; break; }
      }
      core[v * S + u] = all ? 1 : 0;
    }
  }
  const inCore = (x: number, y: number) => {
    if (!core || !cm || !m) return false;
    const u = Math.floor(x * m.scale + m.dx), v = Math.floor(y * m.scale + m.dy);
    return u >= 0 && v >= 0 && u < cm.size && v < cm.size && core[v * cm.size + u] === 1;
  };
  // 人物の左右の中心: 分類があればその重心、なければ写真の真ん中。そこから左右 32% の範囲だけを見る（端の影などを拾わない）
  let cx = w / 2;
  if (cm && m) {
    let sum = 0, cnt = 0;
    for (let v = 0; v < cm.size; v++) for (let u = 0; u < cm.size; u++) if (cm.classMap[v * cm.size + u] > 0) { sum += u; cnt++; }
    if (cnt > 50) cx = m.x(sum / cnt);
  }
  const xa = Math.max(edge, Math.floor(cx - w * 0.32));
  const xb = Math.min(w - 1 - edge, Math.ceil(cx + w * 0.32));
  let top: number | null = null;
  for (let y = 0; y < h * 0.6 && top === null; y++) {
    let c = 0;
    for (let x = xa; x <= xb; x += 2) if (isPerson(x, y)) c++;
    if (c >= 6) top = y;
  }
  // 足先（人物のいちばん下の行）。床の影を拾わないよう、背景との違いが大きい画素だけを数える
  let bottom: number | null = null;
  for (let y = h - 1; y > h * 0.4 && bottom === null; y--) {
    let c = 0;
    for (let x = xa; x <= xb; x += 2) {
      const b = bgOf(y), k = x / (w - 1), i = (y * w + x) * 4;
      let d = 0;
      for (let ch = 0; ch < 3; ch++) d = Math.max(d, Math.abs(px[i + ch] - (b[ch] * (1 - k) + b[ch + 3] * k)));
      if (d > 60) c++;
    }
    if (c >= 4) bottom = y;
  }
  const diff = (x: number, y: number) => {
    const b = bgOf(y);
    const k = x / (w - 1);
    const i = (y * w + x) * 4;
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(px[i + c] - (b[c] * (1 - k) + b[c + 3] * k)));
    return d;
  };
  /**
   * 切り抜き: 画素ごとに「背景の色との違い」で透け具合を決める（髪の毛先までなめらか。行ごとに塗りつぶさないので、髪と頭の間のすき間は背景のまま）。
   * 背景とほとんど同じ色の肌（光の当たったおでこなど）で開く小さな穴は、周りが人物なら埋める
   */
  const cut = (Sk: S, y0: number, y1: number): SkImage | null => {
    const bh = y1 - y0;
    const a = new Float32Array(w * bh);
    for (let k = 0; k < bh; k++) {
      const y = y0 + k;
      let on = 0;
      for (let x = 0; x < w; x++) {
        const v = Math.min(Math.max((diff(x, y) - 4) / 12, 0), 1);
        a[k * w + x] = v;
        if (x >= xa && x <= xb && v > 0.5) on++;
      }
      // 行のほとんどが人物に見える（背景が無地でなく見分けに失敗した）行は、分類で人物と分かったところだけを使う
      if (on > (xb - xa) * 0.8) for (let x = 0; x < w; x++) a[k * w + x] = inCm(x, y) ? 1 : 0;
    }
    // 4 分の 1 の大きさで「人物」を2値にし、小さなすき間を閉じてから、外とつながっていない穴を埋める
    const q = 4;
    const qw = Math.ceil(w / q), qh = Math.ceil(bh / q);
    let B = new Uint8Array(qw * qh);
    for (let k = 0; k < bh; k++) for (let x = 0; x < w; x++) if (a[k * w + x] > 0.5) B[Math.floor(k / q) * qw + Math.floor(x / q)] = 1;
    const morph = (src: Uint8Array, grow: boolean) => {
      const o = new Uint8Array(qw * qh);
      for (let v = 0; v < qh; v++) for (let u = 0; u < qw; u++) {
        let hit = !grow;
        for (let dv = -2; dv <= 2 && hit !== grow; dv++) for (let du = -2; du <= 2; du++) {
          const uu = u + du, vv = v + dv;
          const s = uu >= 0 && vv >= 0 && uu < qw && vv < qh ? src[vv * qw + uu] : 0;
          if (grow ? s : !s) { hit = grow; break; }
        }
        o[v * qw + u] = hit ? 1 : 0;
      }
      return o;
    };
    B = morph(morph(B, true), false);
    // 縁から背景をたどり、たどり着けなかった背景（＝人物に囲まれた穴）を人物にする
    const seen = new Uint8Array(qw * qh);
    const stack: number[] = [];
    const push = (u: number, v: number) => { const i = v * qw + u; if (!B[i] && !seen[i]) { seen[i] = 1; stack.push(i); } };
    for (let u = 0; u < qw; u++) { push(u, 0); push(u, qh - 1); }
    for (let v = 0; v < qh; v++) { push(0, v); push(qw - 1, v); }
    while (stack.length) {
      const i = stack.pop()!;
      const u = i % qw, v = (i - u) / qw;
      if (u > 0) push(u - 1, v);
      if (u < qw - 1) push(u + 1, v);
      if (v > 0) push(u, v - 1);
      if (v < qh - 1) push(u, v + 1);
    }
    // 透け具合を決める（穴と分類の内側は不透明）
    const A = new Float32Array(w * bh);
    for (let k = 0; k < bh; k++) {
      const y = y0 + k;
      for (let x = 0; x < w; x++) {
        const qi = Math.floor(k / q) * qw + Math.floor(x / q);
        A[k * w + x] = (!B[qi] && !seen[qi]) || inCore(x, y) ? 1 : a[k * w + x];
      }
    }
    // 縁をやわらかく: 1 画素内側に縮めてから、半径 3 画素でぼかす（背景の色が残った縁を内側に入れ、輪郭線を出さない）
    const er = new Float32Array(w * bh);
    for (let k = 0; k < bh; k++) for (let x = 0; x < w; x++) {
      let mn = A[k * w + x];
      if (x > 0) mn = Math.min(mn, A[k * w + x - 1]);
      if (x < w - 1) mn = Math.min(mn, A[k * w + x + 1]);
      if (k > 0) mn = Math.min(mn, A[(k - 1) * w + x]);
      if (k < bh - 1) mn = Math.min(mn, A[(k + 1) * w + x]);
      er[k * w + x] = mn;
    }
    const R = 3;
    const tmp = new Float32Array(w * bh);
    for (let k = 0; k < bh; k++) {
      let s = 0;
      for (let x = -R; x <= R; x++) s += er[k * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[k * w + x] = s / (2 * R + 1);
        s += er[k * w + Math.min(w - 1, x + R + 1)] - er[k * w + Math.max(0, x - R)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -R; k <= R; k++) s += tmp[Math.min(bh - 1, Math.max(0, k)) * w + x];
      for (let k = 0; k < bh; k++) {
        A[k * w + x] = s / (2 * R + 1);
        s += tmp[Math.min(bh - 1, k + R + 1) * w + x] - tmp[Math.max(0, k - R) * w + x];
      }
    }
    const out = new Uint8Array(w * bh * 4);
    for (let k = 0; k < bh; k++) {
      const y = y0 + k;
      for (let x = 0; x < w; x++) {
        const qi = Math.floor(k / q) * qw + Math.floor(x / q);
        // 人物に囲まれた穴だけを不透明に。それ以外は画素ごとの透け具合のまま（縁がなめらか）
        void qi;
        const v = A[k * w + x];
        if (v <= 0.004) continue;
        const i = (y * w + x) * 4;
        const o = (k * w + x) * 4;
        if (v >= 1) {
          out[o] = px[i]; out[o + 1] = px[i + 1]; out[o + 2] = px[i + 2];
        } else {
          // 半透明の縁は、混ざっている背景の色を取り除いた「人物だけの色」にする（題字の上で白い縁取りが出ないように）
          const b = bgOf(y);
          const kx = x / (w - 1);
          for (let c = 0; c < 3; c++) {
            const bgc = b[c] * (1 - kx) + b[c + 3] * kx;
            out[o + c] = Math.min(255, Math.max(0, Math.round((px[i + c] - (1 - v) * bgc) / v)));
          }
        }
        out[o + 3] = Math.round(v * 255);
      }
    }
    return Sk.Image.MakeImage({ width: w, height: bh, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(out), w * 4);
  };
  return { top, bottom, cut };
}

// ---- 自分で入れる題字 ----

/** 題字に使える文字（英大文字・数字・いくつかの記号）。それ以外は取り除く。最大 10 文字 */
export const TITLE_MAX = 10;
export function cleanTitle(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9 &'.!?\-]/g, '').replace(/\s+/g, ' ').slice(0, TITLE_MAX);
}

/**
 * 文字から題字の画像を作る（字の形にぴったりの大きさ、背景は透明）。
 * capH: 字の高さ / stretchY: 縦に伸ばす割合（モード誌の細長い字）/ maxW: これより広いときは横だけ縮めて収める
 */
export function titleImage(Sk: S, text: string, typeface: SkTypeface, o: { capH: number; maxW: number; stretchY: number; color: string; tracking?: number }): SkImage | null {
  const size = 300;
  const font = Sk.Font(typeface, size);
  const tr = o.tracking ?? 0;
  const pw = Math.ceil(text.length * size * (1.3 + tr) + 80);
  const ph = Math.ceil(size * 1.8);
  const s0 = surface(Sk, pw, ph);
  const paint = Sk.Paint();
  paint.setColor(Sk.Color(o.color));
  paint.setAntiAlias(true);
  if (tr) {
    // 字の間を空ける（tracking は字の大きさに対する割合）: 1 字ずつ置く
    let x = 40;
    for (const ch of Array.from(text)) {
      s0.getCanvas().drawText(ch, x, size * 1.3, paint, font);
      x += font.getTextWidth(ch) + (ch === ' ' ? 0 : size * tr);
    }
  } else s0.getCanvas().drawText(text, 40, size * 1.3, paint, font);
  const raw = snapshot(s0);
  // 字のあるところだけを切り出す
  const px = pixels(raw);
  let x0 = pw, y0 = ph, x1 = -1, y1 = -1;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (px[(y * pw + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const sy = o.capH / bh;
  const sx = Math.min(sy / o.stretchY, o.maxW / bw);
  const ow = Math.max(1, Math.round(bw * sx)), oh = Math.max(1, Math.round(o.capH));
  const s1 = surface(Sk, ow, oh);
  s1.getCanvas().drawImageRectOptions(raw, Sk.XYWHRect(x0, y0, bw, bh), Sk.XYWHRect(0, 0, ow, oh), FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s1);
}

/** モード誌の題字（黒、細長い字）。高さと最大幅は MARUMIE の題字と同じ */
export function modeTitle(Sk: S, text: string, typeface: SkTypeface): SkImage | null {
  const mw = MODE.w * MODE.mastheadWidth;
  return titleImage(Sk, text, typeface, { capH: (mw * 390) / 1600, maxW: mw, stretchY: 1.6, color: '#111111' });
}

/** Y2K 誌の題字（白、影つき）を、表紙と同じ大きさの透明な画像に置く。位置と高さは MARUMIE の題字と同じ（横の真ん中、上から 25px、高さ 203px） */
export function y2kTitleLayer(Sk: S, text: string, typeface: SkTypeface): SkImage | null {
  const { w: W, h: H } = Y2K;
  const img = titleImage(Sk, text, typeface, { capH: 203, maxW: W - 76, stretchY: 1.05, color: '#ffffff' });
  if (!img) return null;
  const s = surface(Sk, W, H);
  const cv = s.getCanvas();
  const r = Sk.XYWHRect((W - img.width()) / 2, 25, img.width(), img.height());
  const shadow = Sk.Paint();
  shadow.setImageFilter(Sk.ImageFilter.MakeBlur(10, 10, TILE_CLAMP, null));
  shadow.setColorFilter(Sk.ColorFilter.MakeMatrix([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0]));
  // 影はレイヤーごとぼかす（画像を描くときに直接ぼかすと、影の位置がずれるため）
  cv.saveLayer(shadow);
  cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, img.width(), img.height()), r, FILTER_LINEAR, MIPMAP_NONE, null);
  cv.restore();
  cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, img.width(), img.height()), r, FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s);
}

/** Y2K 誌の型: 拡大率（枠いっぱいに対して）・顔の上端・顔の中心の横位置（出来上がりに対する割合） */
export const Y2K = { w: 1344, h: 1792, zoom: 1.02, faceTop: 0.18, faceX: 0.4 } as const;

/**
 * Y2K 誌の表紙を組む: 写真を枠いっぱいに置き、顔が決めた位置に近づくようずらして、表紙の文字をいちばん上にのせる。
 * 下地（ぼかした写真）と縁のぼかしは、写真が枠より小さくなる場合の保険。
 * 顔が見つからなければ、写真を枠いっぱいにして文字をのせる
 */
export function closeupCompose(Sk: S, img: SkImage, overlay: SkImage, cm: ClassMap | null, masthead?: SkImage): SkImage {
  const { w: W, h: H } = Y2K;
  const iw = img.width();
  const ih = img.height();
  const cover = Math.max(W / iw, H / ih);
  // 写真は枠いっぱい（少し拡大）にして、顔が決めた位置に近づくよう写真の端の範囲でずらす（縮めて余白は作らない）
  const sc = cover * Y2K.zoom;
  let dx = (W - iw * sc) / 2;
  const dy = 0;
  if (cm) {
    const S = cm.size;
    let v0 = Infinity, uSum = 0, n = 0;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
      if (cm.classMap[v * S + u] === 3) { v0 = Math.min(v0, v); uSum += u; n++; }
    }
    if (n > 30) {
      const m = mapper(cm, iw, ih);
      dx = Math.min(0, Math.max(W - iw * sc, Y2K.faceX * W - m.x(uSum / n) * sc));
      // 上下はずらさない（上の端をそろえる）。AI が頭の上に題字のための余白を空けて作るので、ずらすと髪が題字にかかる
      void v0;
    }
  }
  const s = surface(Sk, W, H);
  const cv = s.getCanvas();
  const rw = iw * sc, rh = ih * sc;
  // 写真が枠を全部おおうとき（ふつうはこちら）は、そのまま置く。縁をぼかすと、枠の端に下地が透けて灰色の帯に見えるため
  const covers = dx <= 0.5 && dy <= 0.5 && dx + rw >= W - 0.5 && dy + rh >= H - 0.5;
  if (covers) {
    cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, iw, ih), Sk.XYWHRect(dx, dy, rw, rh), FILTER_LINEAR, MIPMAP_NONE, null);
  } else {
    // 下地: 同じ写真を枠いっぱいに広げ、強くぼかして暗くする
    const under = Sk.Paint();
    under.setImageFilter(Sk.ImageFilter.MakeBlur(40, 40, TILE_CLAMP, null));
    under.setColorFilter(Sk.ColorFilter.MakeMatrix([0.55, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 1, 0]));
    cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, iw, ih), Sk.XYWHRect((W - iw * cover) / 2, (H - ih * cover) / 2, iw * cover, ih * cover), FILTER_LINEAR, MIPMAP_NONE, under);
    // 写真: 縁を 12% ぼかして重ねる
    const f = Math.min(rw, rh) * 0.12;
    cv.saveLayer();
    cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, iw, ih), Sk.XYWHRect(dx, dy, rw, rh), FILTER_LINEAR, MIPMAP_NONE, null);
    const clear = Sk.Color('rgba(0,0,0,0)'), full = Sk.Color('rgba(0,0,0,1)');
    for (const [x0, y0, x1, y1] of [[dx, 0, dx + rw, 0], [0, dy, 0, dy + rh]]) {
      const p = Sk.Paint();
      p.setBlendMode(BLEND_DST_IN);
      p.setShader(Sk.Shader.MakeLinearGradient({ x: x0, y: y0 }, { x: x1, y: y1 }, [clear, full, full, clear], [0, f / (x1 - x0 + y1 - y0), 1 - f / (x1 - x0 + y1 - y0), 1], TILE_CLAMP));
      // 写真の外まで広がらないよう、写真の範囲だけに塗る（外はもともと透明）
      cv.drawRect(Sk.XYWHRect(dx, dy, rw, rh), p);
    }
    cv.restore();
  }
  // 題字（MARUMIE）は人物の後ろに敷く: 題字を描いてから、人物だけを同じ位置にもう一度重ねる
  if (masthead) {
    cv.drawImageRectOptions(masthead, Sk.XYWHRect(0, 0, masthead.width(), masthead.height()), Sk.XYWHRect(0, 0, W, H), FILTER_LINEAR, MIPMAP_NONE, null);
    const mask = cm ? maskImage(Sk, cm) : null;
    if (cm && mask) {
      const m = mapper(cm, iw, ih);
      cv.saveLayer();
      cv.drawImageRectOptions(img, Sk.XYWHRect(0, 0, iw, ih), Sk.XYWHRect(dx, dy, rw, rh), FILTER_LINEAR, MIPMAP_NONE, null);
      const p = Sk.Paint();
      p.setBlendMode(BLEND_DST_IN);
      p.setImageFilter(Sk.ImageFilter.MakeBlur(1.5, 1.5, TILE_CLAMP, null));
      cv.save(); cv.translate(dx, dy); cv.scale(sc, sc);
      cv.drawImageRectOptions(mask, Sk.XYWHRect(0, 0, cm.size, cm.size), Sk.XYWHRect(-m.dx / m.scale, -m.dy / m.scale, cm.size / m.scale, cm.size / m.scale), FILTER_LINEAR, MIPMAP_NONE, p);
      cv.restore();
      cv.restore();
    }
  }
  cv.drawImageRectOptions(overlay, Sk.XYWHRect(0, 0, overlay.width(), overlay.height()), Sk.XYWHRect(0, 0, W, H), FILTER_LINEAR, MIPMAP_NONE, null);
  return snapshot(s);
}

/** ロック誌の型: 頭のてっぺんと足元の高さ（台紙の高さに対する割合） */
export const ROCK = { head: 0.105, foot: 0.965 } as const;

/**
 * ロック誌の表紙を組む: 決まった台紙（STYLE / ICON の文字とコラージュ）の上に、人物だけを切り抜いて置く。
 * AI には白い背景の全身写真だけを作らせる。人物は頭のてっぺん〜足元が台紙の決まった高さに来るよう大きさをそろえ、左右の真ん中に置く。
 * 人物が見つからなければ、写真をそのまま返す
 */
export function plateCompose(Sk: S, img: SkImage, plate: SkImage, cm: ClassMap | null): SkImage {
  if (!cm) return img;
  const S = cm.size;
  let v0 = Infinity, v1 = -Infinity, uSum = 0, n = 0;
  for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
    if (cm.classMap[v * S + u] > 0) { v0 = Math.min(v0, v); v1 = Math.max(v1, v); uSum += u; n++; }
  }
  if (n < 50) return img;
  const m = mapper(cm, img.width(), img.height());
  const top = headTop(cm, img.width(), img.height()) ?? m.y(v0);
  const bottom = m.y(v1);
  const cx = m.x(uSum / n);
  const W = plate.width();
  const H = plate.height();
  const sc = ((ROCK.foot - ROCK.head) * H) / Math.max(bottom - top, 1);
  const dx = W / 2 - cx * sc;
  const dy = ROCK.head * H - top * sc;
  const s = surface(Sk, W, H);
  const cv = s.getCanvas();
  cv.drawImage(plate, 0, 0);
  const cut = cutout(Sk, img, cm);
  if (cut) {
    cv.save(); cv.translate(dx, dy); cv.scale(sc, sc);
    cv.drawImage(cut, 0, 0);
    cv.restore();
  }
  return snapshot(s);
}

/**
 * 白い背景の写真から人物を切り抜く（写真と同じ大きさの、背景が透明な画像）。
 * 分類マップ（粗い）で人物の場所を決め、輪郭のまわりだけは画素ごとに「背景の白からどれだけ離れた色か」で透け具合を決める（髪の毛先もなめらかに）
 */
export function cutout(Sk: S, img: SkImage, cm: ClassMap): SkImage | null {
  const w = img.width();
  const h = img.height();
  const px = pixels(img);
  const S = cm.size;
  // 人物（1）を少し広げた範囲と、少し縮めた範囲（分類マップの上で 2 マス）
  const grow = (src: Uint8Array, on: boolean) => {
    let cur = src;
    for (let k = 0; k < 2; k++) {
      const nx = new Uint8Array(S * S);
      for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
        let hit = !on;
        for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) {
          const uu = u + du, vv = v + dv;
          const val = uu >= 0 && vv >= 0 && uu < S && vv < S ? cur[vv * S + uu] : 0;
          if (on ? val : !val) hit = on;
        }
        nx[v * S + u] = hit ? 1 : 0;
      }
      cur = nx;
    }
    return cur;
  };
  const person = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) person[i] = cm.classMap[i] > 0 ? 1 : 0;
  const outer = grow(person, true);
  const inner = grow(person, false);
  // 背景の色: 四隅の平均
  const bg = [0, 0, 0];
  let n = 0;
  for (const [x0, y0] of [[0, 0], [w - 24, 0], [0, h - 24], [w - 24, h - 24]]) {
    for (let y = y0; y < y0 + 24; y++) for (let x = x0; x < x0 + 24; x++) { const i = (y * w + x) * 4; bg[0] += px[i]; bg[1] += px[i + 1]; bg[2] += px[i + 2]; n++; }
  }
  for (let c = 0; c < 3; c++) bg[c] /= n;
  const m = mapper(cm, w, h);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = Math.min(S - 1, Math.max(0, Math.floor(y * m.scale + m.dy)));
    for (let x = 0; x < w; x++) {
      const u = Math.min(S - 1, Math.max(0, Math.floor(x * m.scale + m.dx)));
      const i = (y * w + x) * 4;
      const k = v * S + u;
      let a = 0;
      if (inner[k]) a = 255;
      else if (outer[k]) {
        const d = Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));
        a = Math.round(Math.min(Math.max((d - 10) / 50, 0), 1) * 255);
      }
      out[i] = px[i]; out[i + 1] = px[i + 1]; out[i + 2] = px[i + 2]; out[i + 3] = a;
    }
  }
  return Sk.Image.MakeImage({ width: w, height: h, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(out), w * 4);
}

/** 分類マップから、人物のところだけ不透明なマスク画像（256×256）を作る */
function maskImage(Sk: S, cm: ClassMap): SkImage | null {
  const n = cm.size * cm.size;
  const rgba = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) rgba[i * 4 + 3] = cm.classMap[i] > 0 ? 255 : 0;
  return Sk.Image.MakeImage({ width: cm.size, height: cm.size, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(rgba), cm.size * 4);
}

/** 写真の上に絵（題字）を置き、人物だけをもう一度上に重ねる */
function behindPerson(Sk: S, img: SkImage, art: SkImage, at: { width: number; top: number }, cm: ClassMap | null): SkImage {
  const w = img.width();
  const h = img.height();
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  cv.drawImage(img, 0, 0);
  const ww = w * at.width;
  const wh = (ww * art.height()) / art.width();
  cv.drawImageRectOptions(art, Sk.XYWHRect(0, 0, art.width(), art.height()), Sk.XYWHRect((w - ww) / 2, at.top, ww, wh), FILTER_LINEAR, MIPMAP_NONE, null);
  if (cm) {
    // 人物のマスク（256×256 のアルファ画像）を写真の大きさに広げ、人物だけをもう一度上に重ねる
    const n = cm.size * cm.size;
    const rgba = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) rgba[i * 4 + 3] = cm.classMap[i] > 0 ? 255 : 0;
    const mask = Sk.Image.MakeImage(
      { width: cm.size, height: cm.size, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL },
      Sk.Data.fromBytes(rgba),
      cm.size * 4,
    );
    if (mask) {
      const m = mapper(cm, w, h);
      cv.saveLayer();
      cv.drawImage(img, 0, 0);
      const p = Sk.Paint();
      p.setBlendMode(BLEND_DST_IN);
      p.setImageFilter(Sk.ImageFilter.MakeBlur(1.5, 1.5, TILE_CLAMP, null));
      cv.drawImageRectOptions(mask, Sk.XYWHRect(0, 0, cm.size, cm.size), Sk.XYWHRect(-m.dx / m.scale, -m.dy / m.scale, cm.size / m.scale, cm.size / m.scale), FILTER_LINEAR, MIPMAP_NONE, p);
      cv.restore();
    }
  }
  return snapshot(s);
}

// ───────────────────────────────────────────────────────────────────────────
// 肌の自動補正（Photoshop の MARUMIE アクションと同じ考え方を、肌の分類で自動にしたもの）
//   肌 = 分類の 2（体の肌）と 3（顔の肌）。髪・服・背景には効かない（黒い服はそのまま）
//   1. なめらかに（Cellulite Smooth と同じ「切り抜いてからぼかす」周波数分離）:
//      肌だけを残した（ほかは透明な）画像をぼかし、透け具合で割り戻す → 服や背景の色が肌ににじまない。
//      大きくぼかした形と陰影 + 元の細かい質感（少しぼかしたものとの差）= 中くらいの凹凸だけが消える
//   2. 赤みを抑える（Redness Fix）: 肌より赤い（ピンク寄りの）所だけ、彩度を少し下げて色相を黄色側へ。濃い赤（口紅など）は対象外
//   3. 影を少し明るく（Shadow Lift）: 明るさだけのカーブ（色は変えない）
// ───────────────────────────────────────────────────────────────────────────

export type Retouch = { smooth: number; redness: number; shadow: number };
/** 既定の強さ（0〜1）。Photoshop の Light 相当を自然に見える範囲で */
export const RETOUCH: Retouch = { smooth: 0.75, redness: 0.8, shadow: 0.8 };
/** ぼかしの大きさ（長辺に対する割合。Cellulite Smooth Light と同じ: 形 0.006、質感 0.0012） */
export const RETOUCH_RADIUS = { big: 0.006, tex: 0.0012 } as const;
/** Shadow Lift のカーブ（入力 → 出力、0〜255） */
export const SHADOW_CURVE: [number, number][] = [[0, 0], [48, 60], [110, 116], [180, 180], [255, 255]];

/** 点を通るなめらかなカーブ（単調な3次補間）を 256 段の表にする */
export function curveTable(pts: [number, number][]): number[] {
  const n = pts.length;
  const d = pts.slice(0, -1).map(([x0, y0], i) => (pts[i + 1][1] - y0) / (pts[i + 1][0] - x0));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], t = a * a + b * b;
    if (t > 9) { const k = 3 / Math.sqrt(t); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  const out: number[] = [];
  for (let x = 0; x < 256; x++) {
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], hh = x1 - x0, t = (x - x0) / hh;
    const t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * hh * m[i] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * hh * m[i + 1];
    out.push(Math.min(255, Math.max(0, y)));
  }
  return out;
}

const RETOUCH_SKSL = `
uniform shader image;
uniform shader skinBig;   // 肌だけをぼかしたもの（透け具合つき = 乗算済み）
uniform shader skinTex;   // 肌だけを少しぼかしたもの
uniform shader mask;      // 肌のマスク（ふちをぼかしたもの、アルファ）
uniform shader curve;     // 影のカーブ（256×1、赤に値）
uniform float smooth;
uniform float redness;
uniform float shadow;

half3 depremul(half4 c) { return c.a > 0.004 ? c.rgb / c.a : half3(0.0); }
half3 rgb2hsv(half3 c) {
  half4 K = half4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  half4 p = mix(half4(c.bg, K.wz), half4(c.gb, K.xy), step(c.b, c.g));
  half4 q = mix(half4(p.xyw, c.r), half4(c.r, p.yzx), step(p.x, c.r));
  half d = q.x - min(q.w, q.y);
  return half3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-4)), d / (q.x + 1e-4), q.x);
}
half3 hsv2rgb(half3 c) {
  half3 p = abs(fract(c.xxx + half3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(half3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
half4 main(float2 xy) {
  half3 c = image.eval(xy).rgb;
  half m = mask.eval(xy).a;
  if (m <= 0.0) return half4(c, 1.0);
  half4 big = skinBig.eval(xy);
  half4 tex = skinTex.eval(xy);
  half3 lowB = big.a > 0.02 ? depremul(big) : c;
  half3 lowT = tex.a > 0.02 ? depremul(tex) : c;
  // 1. なめらかに: 形と陰影（大きくぼかしたもの）+ 細かい質感（元 − 少しぼかしたもの）
  //    目・眉・唇・髪の毛先のように、まわりとの差が大きい所は「凹凸」ではないので残す（差が小さい所だけ効かせる）
  if (smooth > 0.0) {
    half mid = abs(dot(lowT - lowB, half3(0.299, 0.587, 0.114)));
    half keep = 1.0 - smoothstep(0.025, 0.07, mid);
    half3 s = lowB + (c - lowT);
    c = mix(c, clamp(s, 0.0, 1.0), half(smooth) * m * keep);
  }
  // 2. 赤みを抑える: 色相が赤〜ピンク（肌の橙より赤い）で、彩度が中くらいの所だけ
  if (redness > 0.0) {
    half3 hsv = rgb2hsv(c);
    half hue = hsv.x * 360.0;
    half dh = hue > 180.0 ? hue - 360.0 : hue;            // −180〜180（0 = 赤）
    half w = (1.0 - smoothstep(8.0, 20.0, dh)) * smoothstep(-35.0, -12.0, dh);
    w *= smoothstep(0.08, 0.18, hsv.y) * (1.0 - smoothstep(0.5, 0.7, hsv.y));
    w *= half(redness) * m;
    hsv.x = fract(hsv.x + w * 6.0 / 360.0);
    hsv.y *= 1.0 - 0.25 * w;
    c = hsv2rgb(hsv);
    c = mix(c, half3(1.0), 0.04 * w);
  }
  // 3. 影を少し明るく（明るさだけ）。カーブは大きくぼかした陰影の明るさで決める → 目や眉など細かい暗い所は浮かない
  if (shadow > 0.0) {
    half l = dot(lowB, half3(0.299, 0.587, 0.114));
    half l2 = curve.eval(float2(clamp(l, 0.0, 1.0) * 255.0 + 0.5, 0.5)).r;
    c += (l2 - l) * half(shadow) * m;
  }
  return half4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** 肌のマスク（写真と同じ大きさ）。hard = ぼかし用（肌は全部 255）、そうでなければ効かせる強さ（顔は弱め・ふちをぼかす） */
const FACE_WEIGHT = 150; // 顔は体より弱く（0〜255）。顔立ちを変えないため
function skinMask(Sk: S, cm: ClassMap, w: number, h: number, feather: number, hard = false): SkImage | null {
  const n = cm.size * cm.size;
  const rgba = new Uint8Array(n * 4);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const c = cm.classMap[i];
    if (c === 2 || c === 3) { rgba[i * 4 + 3] = c === 3 && !hard ? FACE_WEIGHT : 255; count++; }
  }
  if (count < 20) return null; // 肌がほとんど写っていない
  const small = Sk.Image.MakeImage({ width: cm.size, height: cm.size, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(rgba), cm.size * 4);
  if (!small) return null;
  const m = mapper(cm, w, h);
  const s = surface(Sk, w, h);
  const p = Sk.Paint();
  if (feather > 0) p.setImageFilter(Sk.ImageFilter.MakeBlur(feather, feather, TILE_CLAMP, null));
  s.getCanvas().drawImageRectOptions(small, Sk.XYWHRect(0, 0, cm.size, cm.size), Sk.XYWHRect(-m.dx / m.scale, -m.dy / m.scale, cm.size / m.scale, cm.size / m.scale), FILTER_LINEAR, MIPMAP_NONE, p);
  return snapshot(s);
}

/** 肌だけを残して（ほかは透明）ぼかした画像。透明な所は平均に入らないので、ほかの色がにじまない */
function blurInside(Sk: S, img: SkImage, mask: SkImage, sigma: number): SkImage {
  const w = img.width();
  const h = img.height();
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  const p = Sk.Paint();
  p.setImageFilter(Sk.ImageFilter.MakeBlur(sigma, sigma, TILE_CLAMP, null));
  cv.saveLayer(p);
  cv.drawImage(img, 0, 0);
  const dst = Sk.Paint();
  dst.setBlendMode(BLEND_DST_IN);
  cv.drawImage(mask, 0, 0, dst);
  cv.restore();
  return snapshot(s);
}

/** 肌の自動補正（なめらかに・赤みを抑える・影を少し明るく）。cm が無い・肌が無いときはそのまま返す */
export function retouch(Sk: S, img: SkImage, cm: ClassMap | null, o: Retouch = RETOUCH): SkImage {
  if (!cm || (o.smooth <= 0 && o.redness <= 0 && o.shadow <= 0)) return img;
  const w = img.width();
  const h = img.height();
  const r = Math.max(w, h);
  const hard = skinMask(Sk, cm, w, h, 0, true);
  const soft = skinMask(Sk, cm, w, h, r * 0.004);
  if (!hard || !soft) return img;
  const big = blurInside(Sk, img, hard, Math.max(1, r * RETOUCH_RADIUS.big));
  const tex = blurInside(Sk, img, hard, Math.max(0.5, r * RETOUCH_RADIUS.tex));
  const table = curveTable(SHADOW_CURVE);
  const cbytes = new Uint8Array(256 * 4);
  table.forEach((v, i) => { cbytes[i * 4] = Math.round(v); cbytes[i * 4 + 3] = 255; });
  const curve = Sk.Image.MakeImage({ width: 256, height: 1, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(cbytes), 256 * 4);
  const effect = Sk.RuntimeEffect.Make(RETOUCH_SKSL);
  if (!effect || !curve) throw new Error('shader');
  const sh = (i: SkImage, f = FILTER_NEAREST) => i.makeShaderOptions(TILE_CLAMP, TILE_CLAMP, f, MIPMAP_NONE);
  const shader = effect.makeShaderWithChildren([o.smooth, o.redness, o.shadow], [sh(img), sh(big), sh(tex), sh(soft), sh(curve, FILTER_LINEAR)]);
  const s = surface(Sk, w, h);
  const paint = Sk.Paint();
  paint.setShader(shader);
  s.getCanvas().drawRect(Sk.XYWHRect(0, 0, w, h), paint);
  return snapshot(s);
}

// ───────────────────────────────────────────────────────────────────────────
// 広告ビジュアル（自分で入れるコピー）
//   adBurst  : カラースプラッシュ。巨大な文字を人物と絵の具の「後ろ」に置く（背景の無地の色との違いで、絵の具も前に出す）
//   adCapsule: 雨の街の花のキューブ。白い文字を上の空いたところに置く
//   AI には文字を書かせず、ここで置く。日本語も使える（字体は呼び出し側で選ぶ）

export const AD_TITLE_MAX = 24;
export const AD_DEFAULT = { adBurst: 'COLOR BURST', adCapsule: 'Soft Shelter' } as const;
export const AD_CREDIT = 'MARUMIE AI PHOTO';

/** コピーの字体: ゴシック / セリフ（明朝。Times のような字）/ モード（Bodoni。英数字のみ、日本語はセリフで書く） */
export const AD_FONTS = ['gothic', 'serif', 'mode'] as const;
export type AdFont = (typeof AD_FONTS)[number];
export const AD_FONT_DEFAULT = { adBurst: 'gothic', adCapsule: 'serif' } as const;
/** コピーの色。はじめの色が標準 */
export const AD_COLORS = {
  adBurst: { magenta: '#C400A0', black: '#111111', white: '#FFFFFF', red: '#E0201B', blue: '#1F3FD0', yellow: '#F5C400' },
  adCapsule: { white: '#FFFFFF', pink: '#F7C6D4', black: '#111111' },
} as const;
export function adColor(post: 'adBurst' | 'adCapsule', key: string | undefined): string {
  const c = AD_COLORS[post] as Record<string, string>;
  return (key && c[key]) || Object.values(c)[0];
}
export function adFont(post: 'adBurst' | 'adCapsule', key: string | undefined): AdFont {
  return (AD_FONTS as readonly string[]).includes(key ?? '') ? (key as AdFont) : AD_FONT_DEFAULT[post];
}

/** 広告のコピー: 改行などは空白に、空白は 1 つに、最大 24 文字（大文字・小文字は打ったまま） */
export function cleanAdTitle(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, AD_TITLE_MAX);
}

/** 日本語など、英数字の字体にない文字を含むか */
export function needsJpFont(s: string): boolean {
  return /[^\u0020-\u007e]/.test(s);
}

/** 文字を、字の形にぴったりの画像にする（縦横比はそのまま） */
function glyphs(Sk: S, text: string, typeface: SkTypeface, color: string): SkImage | null {
  return titleImage(Sk, text, typeface, { capH: 300, maxW: 1e6, stretchY: 1, color });
}

/** カラースプラッシュの行分け: 空白で区切って最大 3 行。空白のない長い日本語は 2 行に分ける */
export function burstLines(title: string): string[] {
  let words = title.split(' ').filter(Boolean);
  if (words.length === 1 && needsJpFont(words[0]) && words[0].length > 5) {
    const t = words[0];
    const k = Math.ceil(t.length / 2);
    words = [t.slice(0, k), t.slice(k)];
  }
  if (words.length > 3) words = [words[0], words[1], words.slice(2).join(' ')];
  return words;
}

/** 無地の背景（四隅の色）との違いから、前にあるもの（人物・絵の具）の不透明度を作る。人物の分類があれば足す */
function foregroundMask(Sk: S, img: SkImage, cm: ClassMap | null): SkImage | null {
  const w = img.width();
  const h = img.height();
  const px = pixels(img);
  // 背景の色: 四隅（各 4%）の平均を出し、その中央値（隅に絵の具が飛んでいても外れにくい）
  const p = Math.max(6, Math.floor(Math.min(w, h) * 0.04));
  const corners: number[][] = [];
  for (const [cx, cy] of [[0, 0], [w - p, 0], [0, h - p], [w - p, h - p]]) {
    const sum = [0, 0, 0];
    for (let y = cy; y < cy + p; y++) for (let x = cx; x < cx + p; x++) {
      const i = (y * w + x) * 4;
      sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2];
    }
    corners.push(sum.map((v) => v / (p * p)));
  }
  const bg = [0, 1, 2].map((c) => {
    const v = corners.map((k) => k[c]).sort((a, b) => a - b);
    return (v[1] + v[2]) / 2;
  });
  const m = cm ? mapper(cm, w, h) : null;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = m ? Math.floor(y * m.scale + m.dy) : -1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const d = Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));
      let a = Math.min(Math.max((d - 22) / 30, 0), 1);
      if (cm && m && a < 1) {
        const u = Math.floor(x * m.scale + m.dx);
        if (u >= 0 && v >= 0 && u < cm.size && v < cm.size && cm.classMap[v * cm.size + u] > 0) a = 1;
      }
      out[i + 3] = Math.round(a * 255);
    }
  }
  return Sk.Image.MakeImage({ width: w, height: h, colorType: COLOR_RGBA8888, alphaType: ALPHA_UNPREMUL }, Sk.Data.fromBytes(out), w * 4);
}

/** 右下ではなく左下に、小さくクレジットを置く */
function drawCredit(Sk: S, cv: SkCanvas, w: number, h: number, typeface: SkTypeface, color: string, small = false) {
  const c = titleImage(Sk, AD_CREDIT, typeface, small ? { capH: h * 0.009, maxW: w * 0.5, stretchY: 1, color, tracking: 0.25 } : { capH: h * 0.014, maxW: w * 0.5, stretchY: 1, color });
  if (c) cv.drawImageRectOptions(c, Sk.XYWHRect(0, 0, c.width(), c.height()), Sk.XYWHRect(w * 0.045, h * 0.955 - c.height(), c.width(), c.height()), FILTER_LINEAR, MIPMAP_NONE, null);
}

/**
 * カラースプラッシュ: 行ごとに横幅いっぱい（94%）の巨大な文字を上から積み、人物と絵の具をその前に重ねる。
 * 文字の合計の高さは写真の 62% まで（はみ出すときは全行を同じ割合で縮める）
 */
export function adBurstCompose(Sk: S, img: SkImage, title: string, typeface: SkTypeface, creditFace: SkTypeface, cm: ClassMap | null, color = AD_COLORS.adBurst.magenta as string): SkImage {
  const w = img.width();
  const h = img.height();
  const lines = burstLines(title).map((t) => glyphs(Sk, t, typeface, color)).filter((g): g is SkImage => !!g);
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  cv.drawImage(img, 0, 0);
  const maxW = w * 0.94;
  const gap = 0.07;
  let sizes = lines.map((g) => ({ g, lh: Math.min((maxW * g.height()) / g.width(), h * 0.2) }));
  const total = sizes.reduce((a, b) => a + b.lh, 0) * (1 + gap) - (sizes.length ? sizes[sizes.length - 1].lh * gap : 0);
  const k = total > h * 0.62 ? (h * 0.62) / total : 1;
  sizes = sizes.map((z) => ({ g: z.g, lh: z.lh * k }));
  let y = h * 0.03;
  for (const { g, lh } of sizes) {
    const lw = (lh * g.width()) / g.height();
    cv.drawImageRectOptions(g, Sk.XYWHRect(0, 0, g.width(), g.height()), Sk.XYWHRect((w - lw) / 2, y, lw, lh), FILTER_LINEAR, MIPMAP_NONE, null);
    y += lh * (1 + gap);
  }
  const fg = foregroundMask(Sk, img, cm);
  if (fg) {
    cv.saveLayer();
    cv.drawImage(img, 0, 0);
    const p = Sk.Paint();
    p.setBlendMode(BLEND_DST_IN);
    p.setImageFilter(Sk.ImageFilter.MakeBlur(1, 1, TILE_CLAMP, null));
    cv.drawImage(fg, 0, 0, p);
    cv.restore();
  }
  drawCredit(Sk, cv, w, h, creditFace, color);
  return snapshot(s);
}

/** 花のキューブ: 字の間を広く空けた小さめの文字を 1 行で、上の空いたところ（上から 9%）に置く。うすい影をつけて背景から浮かせる */
export function adCapsuleCompose(Sk: S, img: SkImage, title: string, typeface: SkTypeface, creditFace: SkTypeface, color = '#FFFFFF'): SkImage {
  const w = img.width();
  const h = img.height();
  const s = surface(Sk, w, h);
  const cv = s.getCanvas();
  cv.drawImage(img, 0, 0);
  const g = titleImage(Sk, title, typeface, { capH: 300, maxW: 1e6, stretchY: 1, color, tracking: needsJpFont(title) ? 0.35 : 0.3 });
  if (g) {
    // 字の高さは写真の 2.6% まで（長いコピーは横幅 80% に収まるよう小さくする）
    const lh = Math.min((w * 0.8 * g.height()) / g.width(), h * 0.026);
    const lw = (lh * g.width()) / g.height();
    const r = Sk.XYWHRect((w - lw) / 2, h * 0.09, lw, lh);
    const shadow = Sk.Paint();
    shadow.setImageFilter(Sk.ImageFilter.MakeBlur(lh * 0.12, lh * 0.12, TILE_CLAMP, null));
    shadow.setColorFilter(Sk.ColorFilter.MakeMatrix([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.35, 0]));
    cv.saveLayer(shadow);
    cv.drawImageRectOptions(g, Sk.XYWHRect(0, 0, g.width(), g.height()), r, FILTER_LINEAR, MIPMAP_NONE, null);
    cv.restore();
    const p = Sk.Paint();
    p.setAlphaf(0.95);
    cv.drawImageRectOptions(g, Sk.XYWHRect(0, 0, g.width(), g.height()), r, FILTER_LINEAR, MIPMAP_NONE, p);
  }
  drawCredit(Sk, cv, w, h, creditFace, color === '#111111' ? '#ffffff' : color, true);
  return snapshot(s);
}
