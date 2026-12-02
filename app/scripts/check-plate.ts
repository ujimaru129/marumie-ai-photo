// ロック誌の仕上げ（台紙に人物を切り抜いて置く）を Node で確かめる。分類マップは Python（MediaPipe）で作った 256×256 の uint8（写真全体を縮めたもの）
// 使い方: npx tsx scripts/check-plate.ts <画像> <分類マップ(.cm)> <出力>
import fs from 'node:fs';
import path from 'node:path';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb';
import { getSkiaExports } from '@shopify/react-native-skia/lib/commonjs/headless';

import { FORMAT_JPEG, plateCompose, type ClassMap } from '../src/finish/core';

async function main() {
  await LoadSkiaWeb();
  const { Skia } = getSkiaExports();
  const [imgPath, cmPath, out] = process.argv.slice(2);
  const load = (p: string) => Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(p))))!;
  const cm: ClassMap = { classMap: new Uint8Array(fs.readFileSync(cmPath)), size: 256, fit: 'contain' };
  const res = plateCompose(Skia, load(imgPath), load(path.join(__dirname, '..', 'assets', 'brand', 'rock-plate.jpg')), cm);
  fs.writeFileSync(out, res.encodeToBytes(FORMAT_JPEG, 92));
  console.log(`size ${res.width()}x${res.height()}`);
}
main();
