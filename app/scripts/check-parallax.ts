// 動く写真（src/parallax/core.ts）を Node で確かめる。人物の確からしさは Python（eval/parallax/app_tiles.py、同じ tflite）で作ったものを使う。
// 背景・人物の2枚と、自動の動き・傾けたときの動きのコマを書き出す（画面の ParallaxPhoto と同じ layerTransform を使う）。
// 使い方: npx tsx scripts/check-parallax.ts <写真> <tiles.bin> <出力フォルダ> [表示の幅=540]
import fs from 'node:fs';
import path from 'node:path';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb';
import { getSkiaExports } from '@shopify/react-native-skia/lib/commonjs/headless';

import { FORMAT_JPEG } from '../src/finish/core';
import { BASE_ZOOM, buildLayers, DEPTH, layerTransform, mergeTiles, tilesFor, usable } from '../src/parallax/core';

async function main() {
  await LoadSkiaWeb();
  const { Skia } = getSkiaExports();
  const [imgPath, tilesPath, outDir, viewW = '540'] = process.argv.slice(2);
  fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(imgPath))))!;
  const W = img.width(), H = img.height();
  const buf = fs.readFileSync(tilesPath);
  const all = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const n = tilesFor(W, H).length;
  const results = Array.from({ length: n }, (_, k) => all.slice(k * 256 * 256, (k + 1) * 256 * 256));

  const t0 = Date.now();
  const prob = mergeTiles(W, H, 256, results);
  const layers = buildLayers(Skia, img, prob);
  const ms = Date.now() - t0;
  fs.writeFileSync(path.join(outDir, 'background.jpg'), layers.background.encodeToBytes(FORMAT_JPEG, 92));
  fs.writeFileSync(path.join(outDir, 'person.png'), layers.person.encodeToBytes());

  // 画面と同じ描き方: 表示の大きさのキャンバスに、変形をかけて2枚を描く
  const w = Number(viewW), h = Math.round((w * H) / W);
  const draw = (t: number, tx: number, ty: number) => {
    const s = Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h)!;
    const c = s!.getCanvas();
    for (const [im, d] of [[layers.background, DEPTH.background], [layers.person, DEPTH.person]] as const) {
      c.save();
      for (const op of layerTransform(t, tx, ty, d, w, h)) {
        if ('translateX' in op) c.translate(op.translateX, 0);
        else if ('translateY' in op) c.translate(0, op.translateY);
        else c.scale(op.scale, op.scale);
      }
      c.drawImageRectOptions(im, Skia.XYWHRect(0, 0, W, H), Skia.XYWHRect(0, 0, w, h), 1, 0, null);
      c.restore();
    }
    s!.flush();
    return s!.makeImageSnapshot();
  };
  // 自動の動き（8秒 × 30コマ）、続けて傾け（左 → 右 → 上 → 下、各1秒）
  let k = 0;
  const put = (im: ReturnType<typeof draw>) => fs.writeFileSync(path.join(outDir, 'frames', `${String(k++).padStart(4, '0')}.jpg`), im.encodeToBytes(FORMAT_JPEG, 90));
  for (let i = 0; i < 240; i++) put(draw(i / 240, 0, 0));
  const tiltPath: [number, number][] = [];
  for (let i = 0; i < 30; i++) tiltPath.push([-Math.sin((Math.PI * i) / 30), 0]);
  for (let i = 0; i < 30; i++) tiltPath.push([Math.sin((Math.PI * i) / 30), 0]);
  for (let i = 0; i < 30; i++) tiltPath.push([0, -Math.sin((Math.PI * i) / 30)]);
  for (let i = 0; i < 30; i++) tiltPath.push([0, Math.sin((Math.PI * i) / 30)]);
  // 傾けている間も自動の動きは続く（画面と同じ）
  tiltPath.forEach(([tx, ty], i) => put(draw((i % 240) / 240, tx, ty)));
  // 止まった姿（t=0・傾きなし）は元の写真と同じになるはず
  const still = draw(0, 0, 0);
  const ref = Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h)!;
  ref!.getCanvas().save();
  ref!.getCanvas().translate(w / 2, h / 2);
  ref!.getCanvas().scale(BASE_ZOOM, BASE_ZOOM);
  ref!.getCanvas().translate(-w / 2, -h / 2);
  ref!.getCanvas().drawImageRectOptions(img, Skia.XYWHRect(0, 0, W, H), Skia.XYWHRect(0, 0, w, h), 1, 0, null);
  ref!.getCanvas().restore();
  ref!.flush();
  const a = still.readPixels(0, 0, { width: w, height: h, colorType: 4, alphaType: 3 }) as Uint8Array;
  const b = ref!.makeImageSnapshot().readPixels(0, 0, { width: w, height: h, colorType: 4, alphaType: 3 }) as Uint8Array;
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  console.log(JSON.stringify({ size: [W, H], probMap: [prob.width, prob.height], personShare: +layers.personShare.toFixed(3), usable: usable(layers), buildMs: ms, stillDiff: +(diff / (w * h * 3)).toFixed(2), frames: k }));
}
main();
