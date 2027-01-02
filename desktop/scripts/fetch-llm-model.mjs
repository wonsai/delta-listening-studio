// AI 엔진 모델(약 2.5GB)을 지정한 폴더에 내려받고 SHA-256을 검증합니다. (자동 점검·인터넷 없는 PC 배포용)
// 설치 파일과 같은 폴더에 두면 설치 프로그램이 함께 설치합니다.
// 사용: node scripts/fetch-llm-model.mjs <폴더>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const llm = JSON.parse(fs.readFileSync(path.join(root, 'models.lock.json'), 'utf8')).llm;
const dir = path.resolve(process.argv[2] || path.join(root, 'release'));
const dest = path.join(dir, llm.file);
fs.mkdirSync(dir, { recursive: true });
if (!(fs.existsSync(dest) && fs.statSync(dest).size === llm.bytes)) {
  const url = `https://huggingface.co/${llm.repo}/resolve/${llm.revision}/${llm.file}`;
  console.log('download', llm.file);
  const r = spawnSync('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '-o', dest, url], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`다운로드 실패: ${url}`);
}
const hash = crypto.createHash('sha256');
for await (const chunk of fs.createReadStream(dest)) hash.update(chunk);
if (hash.digest('hex') !== llm.sha256) throw new Error('AI 모델 무결성 검증 실패');
console.log('llm model OK', dest);
