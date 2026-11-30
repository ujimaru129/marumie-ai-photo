// 写真の下ごしらえ（端末内）
import { FlipType, ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** 送る写真: 長辺1024pxの JPEG（位置情報などの EXIF は付かない）。mirror のスタイルは左右反転して送る */
export async function prepareUpload(uri: string, width: number, height: number, mirror: boolean): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const long = Math.max(width, height);
  if (long > 1024) ctx.resize(width >= height ? { width: 1024, height: null } : { width: null, height: 1024 });
  if (mirror) ctx.flip(FlipType.Horizontal);
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return out.uri;
}

/** 高画質化に送る写真: 縮めずに送る（長い辺が 4096px を超えるときだけ 4096px に）。EXIF は付かない */
export async function prepareEnhance(uri: string, width: number, height: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const long = Math.max(width, height);
  if (long > 4096) ctx.resize(width >= height ? { width: 4096, height: null } : { width: null, height: 4096 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return out.uri;
}
