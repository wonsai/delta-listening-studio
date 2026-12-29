// 음성 모델을 고정된 리비전에서 내려받고 SHA-256을 검증합니다. (빌드할 때만 인터넷 사용)
// 새 리비전으로 바꿀 때: models.lock.json을 고치고 `node scripts/fetch-models.mjs --update-lock`
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockPath = path.join(root, 'models.lock.json');
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const updateLock = process.argv.includes('--update-lock');

function sha256(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(1 << 20);
  for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0; ) h.update(buf.subarray(0, n));
  fs.closeSync(fd);
  return h.digest('hex');
}

for (const model of lock.models) {
  for (const file of model.files) {
    const dest = path.join(root, 'models', model.dir, file.path);
    if (fs.existsSync(dest) && file.sha256 && sha256(dest) === file.sha256) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const url = `https://huggingface.co/${model.repo}/resolve/${model.revision}/${file.path}`;
    console.log('download', model.repo, file.path);
    const tmp = `${dest}.part`;
    const r = spawnSync('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '-o', tmp, url], {
      stdio: 'inherit',
    });
    if (r.status !== 0) throw new Error(`다운로드 실패: ${url}`);
    const actual = sha256(tmp);
    if (file.sha256 && file.sha256 !== actual) {
      fs.rmSync(tmp);
      throw new Error(`무결성 검증 실패: ${file.path}\n  expected ${file.sha256}\n  actual   ${actual}`);
    }
    if (!file.sha256) {
      if (!updateLock) throw new Error(`models.lock.json에 해시가 없습니다: ${file.path}`);
      file.sha256 = actual;
    }
    fs.renameSync(tmp, dest);
  }
}
if (updateLock) fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
console.log('models OK');
