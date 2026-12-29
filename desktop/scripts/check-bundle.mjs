// 오프라인 번들에 외부 통신 주소나 AI 통신 코드가 남아 있으면 빌드를 실패시킵니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app');
const banned =
  /generativelanguage|aistudio\.google|chatgpt\.com|gemini\.google|claude\.ai|esm\.sh|jsdelivr|unpkg\.com|fonts\.g(?:oogleapis|static)|pstatic\.net|huggingface\.co/g;
let bad = 0;
for (const f of fs.readdirSync(app, { recursive: true })) {
  if (!/\.(?:js|mjs|css|html)$/.test(f)) continue;
  const code = fs.readFileSync(path.join(app, f), 'utf8');
  for (const m of code.matchAll(banned)) {
    bad++;
    console.error(`${f}: …${code.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ')}…`);
  }
}
if (bad) {
  console.error(`외부 통신 주소 ${bad}건이 번들에 남아 있습니다.`);
  process.exit(1);
}
console.log('check-bundle: 외부 통신 주소 없음');
