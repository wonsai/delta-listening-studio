// 업데이트 확인용 latest.json을 만듭니다. GitHub 릴리스에 설치 파일과 함께 올립니다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const file = `DELTA-Studio-Offline-Setup-${version}.exe`;
const full = path.join(root, 'release', file);
const hash = crypto.createHash('sha256');
for await (const chunk of fs.createReadStream(full)) hash.update(chunk);
const manifest = { version, file, bytes: fs.statSync(full).size, sha256: hash.digest('hex'), notes: process.env.RELEASE_NOTES || '' };
fs.writeFileSync(path.join(root, 'release/latest.json'), JSON.stringify(manifest, null, 2));
console.log(manifest);
