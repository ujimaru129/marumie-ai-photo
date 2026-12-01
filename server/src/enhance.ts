// 高画質化（ピント補正・アップスケール）: SeedVR2（ByteDance、Apache 2.0）を fal 経由で呼ぶ。
// 写真を描き直さず、元の写真に忠実なまま、ボケ・ノイズ・圧縮の粗さを直して大きくする。

export interface EnhanceEnv {
  FAL_API_KEY: string;
  FAL_BASE_URL: string;
}

/** JPEG の幅と高さ（SOF の見出しから読む） */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    // SOF0〜SOF15（DHT=C4・JPG=C8・DAC=CC を除く）
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + len;
  }
  return null;
}

/** 拡大率: 長い辺が 2048px 未満なら 4K（長い辺 4096px）まで大きくする（最大4倍）。それ以上なら大きさはそのまま、ピントと質感だけ直す */
export function enhanceFactor(width: number, height: number): number {
  const long = Math.max(width, height);
  if (long >= 2048) return 1;
  return Math.min(4, Math.round((4096 / long) * 10) / 10);
}

export type EnhanceResult = { ok: true; bytes: ArrayBuffer; type: string; width: number; height: number } | { ok: false; detail: string };

export async function enhance(env: EnhanceEnv, jpeg: ArrayBuffer, factor: number): Promise<EnhanceResult> {
  const u = new Uint8Array(jpeg);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  try {
    const r = await fetch(`${env.FAL_BASE_URL}/fal-ai/seedvr/upscale/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${cleanKey(env.FAL_API_KEY)}` },
      body: JSON.stringify({ image_url: `data:image/jpeg;base64,${btoa(s)}`, upscale_mode: "factor", upscale_factor: factor, output_format: "jpg" }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!r.ok) return { ok: false, detail: `HTTP ${r.status}: ${(await r.text()).slice(0, 200)}` };
    const j: any = await r.json();
    const img = j?.image;
    if (!img?.url) return { ok: false, detail: JSON.stringify(j).slice(0, 200) };
    const d = await fetch(img.url, { signal: AbortSignal.timeout(60_000) });
    if (!d.ok) return { ok: false, detail: `download HTTP ${d.status}` };
    return { ok: true, bytes: await d.arrayBuffer(), type: img.content_type ?? "image/jpeg", width: img.width, height: img.height };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}

/** 管理画面で貼り付けたキーに混ざりがちな改行・空白・先頭の「Key 」「Bearer 」を取り除く */
export function cleanKey(k: string | undefined): string {
  return (k ?? "").replace(/\s+/g, " ").trim().replace(/^(Key|Bearer)\s+/i, "").replace(/\s/g, "");
}
