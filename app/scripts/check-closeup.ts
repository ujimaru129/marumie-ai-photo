// Y2K 誌の仕上げ（顔の位置をそろえて切り出し、文字をのせる）を Node で確かめる。分類マップは Python（MediaPipe）で作った 256×256 の uint8（写真全体を縮めたもの）
// 使い方: npx tsx scripts/check-closeup.ts <画像> <分類マップ(.cm)> <出力>
import fs from 'node:fs';
import path from 'node:path';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb';
import { getSkiaExports } from '@shopify/react-native-skia/lib/commonjs/headless';

import { FORMAT_JPEG, closeupCompose, type ClassMap } from '../src/finish/core';

async function main() {
  await LoadSkiaWeb();
  const { Skia } = getSkiaExports();
  const [imgPath, cmPath, out] = process.argv.slice(2);
  const load = (p: string) => Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(p))))!;
  const cm: ClassMap = { classMap: new Uint8Array(fs.readFileSync(cmPath)), size: 256, fit: 'contain' };
  const brand = (n: string) => load(path.join(__dirname, '..', 'assets', 'brand', n));
  const res = closeupCompose(Skia, load(imgPath), brand('y2k-cover.png'), cm, brand('y2k-masthead.png'));
  fs.writeFileSync(out, res.encodeToBytes(FORMAT_JPEG, 92));
  console.log(`size ${res.width()}x${res.height()}`);
}
main();
