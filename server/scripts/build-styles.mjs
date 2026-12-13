// eval/catalog.json と eval/styles/*.txt と eval/signature.json から、サーバーに入れるスタイルの一覧を作る。
// 指示文（プロンプト）はサーバーの中だけに置き、アプリには名前・仕上げの設定だけを返す。
// 出力: src/styles.generated.ts（git には入れない。dev / deploy / test の前に毎回作り直す）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const evalDir = path.join(here, "..", "..", "eval");
const catalog = JSON.parse(fs.readFileSync(path.join(evalDir, "catalog.json"), "utf8"));
const signature = JSON.parse(fs.readFileSync(path.join(evalDir, "signature.json"), "utf8"));

const prompts = {};
function load(name) {
  const text = fs.readFileSync(path.join(evalDir, "styles", `${name}.txt`), "utf8").trim();
  // 先頭の [ ] の中の size=WxH は Muse Image の縦横比の設定（検証の run.py と同じ扱い。指示文はそのまま送る）
  const tag = text.startsWith("[") ? text.slice(1, text.indexOf("]")) : "";
  const size = tag.split(/\s+/).find((t) => t.startsWith("size="))?.slice(5) ?? null;
  prompts[name] = { text, size };
}

function finish(promptName) {
  let v = signature.styles[promptName];
  if (v === undefined || v === null) return null;
  if (typeof v === "string") v = { lut: v };
  const base = v.lut ? signature[v.lut] : null;
  return {
    lut: base ? base.lut : null,
    strength: v.strength ?? (base ? base.strength : 0),
    grain: v.grain ?? 0,
    soft: v.soft ?? 0,
    ...(v.soften ? { soften: v.soften } : {}),
  };
}

const styles = catalog.styles.map((s) => {
  const out = { id: s.id, kind: s.kind, name: s.name, desc: s.desc ?? null, post: s.post ?? null, mirror: !!s.mirror, season: s.season ?? null };
  if (s.options) {
    // 選択肢の書き方は2通り: prompt（選んだ選択肢の指示文をそのまま使う）か、text（スタイルの prompt の {キー} に差し込む）
    if (s.prompt) { load(s.prompt); out.prompt = s.prompt; out.finish = finish(s.prompt); }
    out.options = {};
    for (const [key, opt] of Object.entries(s.options)) {
      out.options[key] = { label: opt.label, default: opt.default, choices: {} };
      for (const [cid, c] of Object.entries(opt.choices)) {
        if (c.text !== undefined) {
          out.options[key].choices[cid] = { label: c.label, text: c.text, finish: out.finish ?? null };
        } else {
          load(c.prompt);
          out.options[key].choices[cid] = { label: c.label, prompt: c.prompt, finish: finish(c.prompt) };
        }
      }
    }
  } else {
    load(s.prompt);
    out.prompt = s.prompt;
    out.finish = finish(s.prompt);
  }
  return out;
});

// 確かめ: どのスタイルも、選べる選択肢の組み合わせで指示文の {キー} が全部埋まること（{DATE} はサーバーが入れる）
for (const s of styles) {
  const names = s.prompt ? [s.prompt] : [];
  for (const o of Object.values(s.options ?? {})) for (const c of Object.values(o.choices)) if (c.prompt) names.push(c.prompt);
  const keys = Object.entries(s.options ?? {}).filter(([, o]) => Object.values(o.choices).some((c) => c.text !== undefined)).map(([k]) => k);
  for (const n of names) {
    const left = [...prompts[n].text.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]).filter((k) => k !== "DATE" && !keys.includes(k));
    if (left.length) throw new Error(`${s.id}: 指示文 ${n} の {${left.join("}, {")}} を埋める選択肢がない`);
  }
}

const body = `// 自動生成（scripts/build-styles.mjs）。手で直さない
export const STYLES = ${JSON.stringify(styles, null, 2)} as const;
export const PROMPTS: Record<string, { text: string; size: string | null }> = ${JSON.stringify(prompts, null, 2)};
`;
fs.writeFileSync(path.join(here, "..", "src", "styles.generated.ts"), body);
console.log(`styles: ${styles.length}, prompts: ${Object.keys(prompts).length}`);
