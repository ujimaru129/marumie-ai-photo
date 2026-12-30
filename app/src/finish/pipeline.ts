// 生成した写真に MARUMIE の仕上げをかけて、JPEG のファイルにする（端末内）
import { Skia, type SkImage, type SkTypeface } from '@shopify/react-native-skia';
import { Asset } from 'expo-asset';

import type { Style } from '@/lib/api';
import { storeResult } from '@/lib/files';

import { AD_DEFAULT, adBurstCompose, adColor, adFont, adCapsuleCompose, cleanAdTitle, needsJpFont, applyLook, RETOUCH, retouch, boothLogo, cleanTitle, coverCompose, coverCrop, coverVariant, crop, FORMAT_JPEG, closeupCompose, mastheadCompose, modeTitle, plateCompose, soften, softLight, y2kTitleLayer } from './core';
import { finishOf } from './settings';
import { segment } from './segment';

const ASSETS = {
  day: require('@/assets/luts/MARUMIE_Day.png'),
  night: require('@/assets/luts/MARUMIE_Night.png'),
  matte: require('@/assets/luts/MARUMIE_Matte.png'),
  cinema: require('@/assets/luts/MARUMIE_Cinema.png'),
  astia: require('@/assets/luts/MARUMIE_Astia_Portrait.png'),
  lockupInk: require('@/assets/brand/booth-lockup-ink.png'),
  lockupPaper: require('@/assets/brand/booth-lockup-paper.png'),
  wordmarkInk: require('@/assets/brand/wordmark-ink.png'),
  masthead: require('@/assets/brand/masthead-ink.png'),
  modeFrame: require('@/assets/brand/mode-frame.png'),
  rockPlate: require('@/assets/brand/rock-plate.jpg'),
  y2kCover: require('@/assets/brand/y2k-cover.png'),
  y2kMasthead: require('@/assets/brand/y2k-masthead.png'),
  wordmarkPaper: require('@/assets/brand/wordmark-paper.png'),
};
const LOCKUP_WORDMARK_SHARE = 1200 / 1722; // ロゴ画像の中でワードマークが占める横幅の割合

const cache = new Map<number, Promise<SkImage>>();

async function loadUri(uri: string): Promise<SkImage> {
  const data = await Skia.Data.fromURI(uri);
  const img = Skia.Image.MakeImageFromEncoded(data);
  if (!img) throw new Error('decode');
  return img;
}

// 自分で入れる題字に使う字体（モード誌 = Bodoni Moda、Y2K 誌 = Inter ExtraBold）
const FONT_FILES = {
  mode: require('@/assets/fonts/BodoniModa-700Bold.ttf'),
  y2k: require('@/assets/fonts/Inter-800ExtraBold.ttf'),
  inter700: require('@/assets/fonts/Inter-700Bold.ttf'),
  jp800: require('@/assets/fonts/NotoSansJP-800ExtraBold.ttf'),
  black: require('@/assets/fonts/InterDisplay-900Black.otf'),
  jp900: require('@/assets/fonts/NotoSansJP-900Black.ttf'),
  serif: require('@/assets/fonts/NotoSerifJP-700Bold.ttf'),
};
const faces = new Map<number, Promise<SkTypeface>>();
function typeface(mod: number): Promise<SkTypeface> {
  if (!faces.has(mod)) {
    faces.set(
      mod,
      (async () => {
        const a = Asset.fromModule(mod);
        await a.downloadAsync();
        const face = Skia.Typeface.MakeFreeTypeFaceFromData(await Skia.Data.fromURI(a.localUri ?? a.uri));
        if (!face) throw new Error('font');
        return face;
      })(),
    );
  }
  return faces.get(mod)!;
}

function asset(mod: number): Promise<SkImage> {
  if (!cache.has(mod)) {
    cache.set(
      mod,
      (async () => {
        const a = Asset.fromModule(mod);
        await a.downloadAsync();
        return loadUri(a.localUri ?? a.uri);
      })(),
    );
  }
  return cache.get(mod)!;
}

/** 自分で入れた題字（空・MARUMIE のときは null = いつもの題字の画像を使う） */
function customTitle(options: Record<string, string>): string | null {
  const t = cleanTitle(options.title ?? '').trim();
  return t && t !== 'MARUMIE' ? t : null;
}

/** 仕上げをかけて保存し、そのファイルの場所を返す */
export async function finishPhoto(uri: string, style: Style, options: Record<string, string>, name: string): Promise<string> {
  let img = await loadUri(uri);
  const f = finishOf(style, options);
  const lut = f?.lut
    ? await asset(/Astia/i.test(f.lut) ? ASSETS.astia : /Cinema/i.test(f.lut) ? ASSETS.cinema : /Matte/i.test(f.lut) ? ASSETS.matte : /Night/i.test(f.lut) ? ASSETS.night : ASSETS.day)
    : null;
  // 肌の自動補正（なめらかに・赤みを抑える・影を少し明るく）。色の仕上げより前、AI が作ったままの写真にかける
  const rk = f?.retouch ?? 1;
  if (rk > 0) {
    const cm = await segment(img, 'contain').catch(() => null);
    img = retouch(Skia, img, cm, { smooth: RETOUCH.smooth * rk, redness: RETOUCH.redness * rk, shadow: RETOUCH.shadow * rk });
  }
  // マット仕上げのときは、色をかける前に細部を少しやわらげる
  if (f?.soften) img = soften(Skia, img, f.soften);
  // やわらかい光（ミスト・フィルターとフレア）は、粒子をのせる前にかける
  if (f?.soft) img = softLight(Skia, img, f.soft);
  img = applyLook(Skia, img, { lut, strength: f?.strength ?? 0, grain: f?.grain ?? 0 }, style.mirror);

  if (style.post === 'booth') {
    img = boothLogo(Skia, img, { ink: await asset(ASSETS.lockupInk), paper: await asset(ASSETS.lockupPaper) }, LOCKUP_WORDMARK_SHARE);
  } else if (style.post === 'cover') {
    // 人物の大きさをそろえて切り出し、切り出した写真でもう一度人物を見つけて、題字を後ろに置く
    const cm = await segment(img).catch(() => null);
    if (cm) img = crop(Skia, img, coverCrop(cm, img.width(), img.height()));
    const cm2 = cm ? await segment(img).catch(() => null) : null;
    const v = coverVariant(img);
    img = coverCompose(Skia, img, await asset(v === 'ink' ? ASSETS.wordmarkInk : ASSETS.wordmarkPaper), cm2);
  } else if (style.post === 'masthead') {
    // モード誌: 題字はいつも人物の後ろ（AI には題字なしで作らせ、ここで置く）
    const cm = await segment(img, 'contain').catch(() => null);
    const title = customTitle(options);
    const mast = title ? modeTitle(Skia, title, await typeface(FONT_FILES.mode)) : null;
    img = mastheadCompose(Skia, img, mast ?? (await asset(ASSETS.masthead)), await asset(ASSETS.modeFrame), cm, options.shot === 'bust' ? 'bust' : 'thigh');
  } else if (style.post === 'plate') {
    // ロック誌: 決まった台紙に人物だけを切り抜いて置く（いつも同じ型）
    const cm = await segment(img, 'contain').catch(() => null);
    img = plateCompose(Skia, img, await asset(ASSETS.rockPlate), cm);
  } else if (style.post === 'closeup') {
    // Y2K 誌: 顔の大きさと位置をそろえて切り出し、表紙の文字をのせる
    const cm = await segment(img, 'contain').catch(() => null);
    const title = customTitle(options);
    const mast = title ? y2kTitleLayer(Skia, title, await typeface(FONT_FILES.y2k)) : null;
    img = closeupCompose(Skia, img, await asset(ASSETS.y2kCover), cm, mast ?? (await asset(ASSETS.y2kMasthead)));
  } else if (style.post === 'adBurst' || style.post === 'adCapsule') {
    // 広告ビジュアル: 自分で入れたコピー（空欄なら決まったコピー）を置く。日本語を含むときは日本語の字体
    const title = cleanAdTitle(options.title ?? '') || AD_DEFAULT[style.post];
    // 字体: ゴシック（スプラッシュは Black、キューブは ExtraBold）/ セリフ（明朝）/ モード（Bodoni、日本語を含むときはセリフ）
    const jp = needsJpFont(title);
    const font = adFont(style.post, options.adFont);
    const file =
      font === 'serif' || (font === 'mode' && jp) ? FONT_FILES.serif
      : font === 'mode' ? FONT_FILES.mode
      : style.post === 'adBurst' ? (jp ? FONT_FILES.jp900 : FONT_FILES.black)
      : jp ? FONT_FILES.jp800 : FONT_FILES.y2k;
    const face = await typeface(file);
    const color = adColor(style.post, options.adColor);
    const credit = await typeface(FONT_FILES.inter700);
    if (style.post === 'adBurst') {
      const cm = await segment(img, 'contain').catch(() => null);
      img = adBurstCompose(Skia, img, title, face, credit, cm, color);
    } else {
      img = adCapsuleCompose(Skia, img, title, face, credit, color);
    }
  }
  return storeResult(img.encodeToBytes(FORMAT_JPEG, 95), `${name}.jpg`);
}
