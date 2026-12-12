// 肌の自動補正（retouch）を Node で動かして確かめる。
// 使い方: npx tsx scripts/check-retouch.ts <入力画像> <分類マップ .cm（256×256、contain）> <出力フォルダ>
import fs from 'node:fs';
import path from 'node:path';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb';
import { getSkiaExports } from '@shopify/react-native-skia/lib/commonjs/headless';

import { FORMAT_JPEG, RETOUCH, retouch, type ClassMap } from '../src/finish/core';

async function main() {
  await LoadSkiaWeb();
  const { Skia } = getSkiaExports();
  const [input, cmPath, outDir] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(input))))!;
  const cm: ClassMap = { classMap: new Uint8Array(fs.readFileSync(cmPath)), size: 256, fit: 'contain' };
  const save = (i: typeof img, name: string) => fs.writeFileSync(path.join(outDir, name), i.encodeToBytes(FORMAT_JPEG, 95));
  const t0 = Date.now();
  save(retouch(Skia, img, cm), 'all.jpg');
  console.log('all', Date.now() - t0, 'ms');
  save(retouch(Skia, img, cm, { ...RETOUCH, redness: 0, shadow: 0 }), 'smooth.jpg');
  save(retouch(Skia, img, cm, { ...RETOUCH, smooth: 0, shadow: 0 }), 'redness.jpg');
  save(retouch(Skia, img, cm, { ...RETOUCH, smooth: 0, redness: 0 }), 'shadow.jpg');
  console.log('ok');
}
main();
