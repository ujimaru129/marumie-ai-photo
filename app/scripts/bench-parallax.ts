// buildLayers の JS 部分（画像処理のループ）だけの時間を測る。Skia は何もしない代わりの物に差し替える（wasm なしで動く）。
// 端末の JS（Hermes）は JIT が無いので、Node の --jitless で近い条件にする:
//   NODE_OPTIONS=--jitless npx tsx scripts/bench-parallax.ts <幅> <高さ> <tiles.bin>
import fs from 'node:fs';

import { buildLayers, mergeTiles, tilesFor } from '../src/parallax/core';

const [W, H] = process.argv.slice(2, 4).map(Number);
const buf = fs.readFileSync(process.argv[4]);
const all = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const n = tilesFor(W, H).length;
const results = Array.from({ length: n }, (_, k) => all.slice(k * 65536, (k + 1) * 65536));
const pix = (w: number, h: number) => { const a = new Uint8Array(w * h * 4); for (let i = 0; i < a.length; i++) a[i] = (i * 2654435761) >>> 24; return a; };
const image = (w = 1, h = 1) => ({ width: () => w, height: () => h, readPixels: (_x: number, _y: number, i: { width: number; height: number }) => pix(i.width, i.height), makeNonTextureImage() { return this; } });
let lastSize = { w: 1, h: 1 };
const Sk: any = {
  XYWHRect: () => ({}),
  Paint: () => ({ setBlendMode() {}, setImageFilter() {} }),
  ImageFilter: { MakeBlur: () => ({}) },
  Data: { fromBytes: () => ({}) },
  Image: { MakeImage: () => image() },
  Surface: {
    MakeOffscreen: (w: number, h: number) => { lastSize = { w, h }; const sz = lastSize; return { getCanvas: () => ({ drawImageRectOptions() {}, saveLayer() {}, drawImage() {}, restore() {} }), flush() {}, makeImageSnapshot: () => image(sz.w, sz.h) }; },
  },
};
for (let k = 0; k < 2; k++) {
  const t0 = Date.now();
  buildLayers(Sk, image(W, H) as any, mergeTiles(W, H, 256, results));
  console.log(`buildLayers (JS) ${Date.now() - t0} ms`);
}
