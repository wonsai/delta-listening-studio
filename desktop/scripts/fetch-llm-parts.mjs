// AI 모델(약 2.5GB)을 내려받아 검증하고, 설치 파일 옆에 둘 두 조각(.part1, .part2)으로 나눕니다.
// 설치 파일과 GitHub 릴리스 첨부가 모두 파일 하나에 2GB까지라서 나눕니다. 설치 프로그램이 두 조각을 이어 붙여 설치합니다.
// 사용: node scripts/fetch-llm-parts.mjs <폴더>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const llm = JSON.parse(fs.readFileSync(path.join(root, 'models.lock.json'), 'utf8')).llm;
const dir = path.resolve(process.argv[2] || path.join(root, 'release'));
const whole = path.join(dir, llm.file);
const PART1_BYTES = 1_300_000_000;
const parts = [`${whole}.part1`, `${whole}.part2`];

fs.mkdirSync(dir, { recursive: true });
if (parts.every((p) => fs.existsSync(p)) && fs.statSync(parts[0]).size + fs.statSync(parts[1]).size === llm.bytes) {
  console.log('llm parts: 이미 있음');
} else {
  const url = `https://huggingface.co/${llm.repo}/resolve/${llm.revision}/${llm.file}`;
  console.log('download', llm.file);
  const r = spawnSync('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '-o', whole, url], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`다운로드 실패: ${url}`);
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(whole)) hash.update(chunk);
  if (hash.digest('hex') !== llm.sha256) throw new Error('AI 모델 무결성 검증 실패');
  await pipeline(fs.createReadStream(whole, { end: PART1_BYTES - 1 }), fs.createWriteStream(parts[0]));
  await pipeline(fs.createReadStream(whole, { start: PART1_BYTES }), fs.createWriteStream(parts[1]));
  fs.rmSync(whole);
}
for (const p of parts) console.log(path.basename(p), fs.statSync(p).size);
