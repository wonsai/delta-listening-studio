// 고품질 음성 모델을 지정한 폴더에 내려받고 SHA-256을 검증합니다. (점검·USB 배포용)
// 사용: node scripts/fetch-hq.mjs <받을 폴더>   예) node scripts/fetch-hq.mjs voice-hq-model
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hq = JSON.parse(fs.readFileSync(path.join(root, 'models.lock.json'), 'utf8')).hqVoice;
const dir = path.resolve(process.argv[2] || path.join(root, 'voice-hq-model'));
const sha256 = (file) =>
  new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });

for (const f of hq.files) {
  const dest = path.join(dir, f.path);
  if (fs.existsSync(dest) && (await sha256(dest)) === f.sha256) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  console.log('download', f.path);
  const url = `https://huggingface.co/${hq.repo}/resolve/${hq.revision}/${f.path}`;
  const r = spawnSync('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '-o', `${dest}.part`, url], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`다운로드 실패: ${url}`);
  if ((await sha256(`${dest}.part`)) !== f.sha256) throw new Error(`무결성 검증 실패: ${f.path}`);
  fs.renameSync(`${dest}.part`, dest);
}
console.log('hq voice OK', dir);
