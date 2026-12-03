// モード誌の題字（人物の後ろに MARUMIE）を Node で確かめる。分類マップは Python（MediaPipe）で作った 256×256 の uint8
// 使い方: npx tsx scripts/check-masthead.ts <画像> <分類マップ(.cm)> <出力>
import fs from 'node:fs';
import path from 'node:path';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/commonjs/web/LoadSkiaWeb';
import { getSkiaExports } from '@shopify/react-native-skia/lib/commonjs/headless';

import { FORMAT_JPEG, headTop, mastheadCompose, type ClassMap } from '../src/finish/core';

async function main() {
  await LoadSkiaWeb();
  const { Skia } = getSkiaExports();
  const [imgPath, cmPath, out, shot] = process.argv.slice(2);
  const load = (p: string) => Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(fs.readFileSync(p))))!;
  const img = load(imgPath);
  const cm: ClassMap = { classMap: new Uint8Array(fs.readFileSync(cmPath)), size: 256, fit: 'contain' };
  const brand = (n: string) => load(path.join(__dirname, '..', 'assets', 'brand', n));
  const res = mastheadCompose(Skia, img, brand('masthead-ink.png'), brand('mode-frame.png'), cm, shot === 'bust' ? 'bust' : 'thigh');
  fs.writeFileSync(out, res.encodeToBytes(FORMAT_JPEG, 92));
  const top = headTop(cm, img.width(), img.height());
  console.log(`head top ${top === null ? '-' : ((top / img.height()) * 100).toFixed(1) + '%'} size ${res.width()}x${res.height()}`);
}
main();
