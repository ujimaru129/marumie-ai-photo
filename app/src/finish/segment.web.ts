// Web 版（開発時の画面確認用）: 人物の切り抜きはしない（題字は人物の上にのせる）
import type { SkImage } from '@shopify/react-native-skia';

import type { ProbMap } from '@/parallax/core';

import type { ClassMap } from './core';

export async function segment(_img: SkImage, _fit: 'cover' | 'contain' = 'cover'): Promise<ClassMap | null> {
  return null;
}

/** Web 版では人物の確からしさは出せない（動く写真は端末のアプリだけ） */
export async function personProbability(_img: SkImage): Promise<ProbMap | null> {
  return null;
}
