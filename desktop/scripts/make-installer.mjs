// release/win-unpacked → 설치 파일. NSIS(makensis)가 필요합니다. Linux에서도 Wine 없이 동작합니다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const model = JSON.parse(fs.readFileSync(path.join(root, 'models.lock.json'), 'utf8')).llm.file;
const app = path.join(root, 'release/win-unpacked');
const icon = path.join(root, 'release/.icon-ico/icon.ico');
const out = path.join(root, `release/DELTA-Studio-Offline-Setup-${version}.exe`);
const candidates = ['makensis', 'C:\\Program Files (x86)\\NSIS\\makensis.exe'];
const makensis = candidates.find((c) => {
  try {
    execFileSync(c, ['-VERSION'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
});
if (!makensis) throw new Error('makensis(NSIS)를 찾을 수 없습니다.');
const d = process.platform === 'win32' ? '/' : '-';
execFileSync(
  makensis,
  [`${d}V2`, `${d}INPUTCHARSET`, 'UTF8', `${d}DVERSION=${version}`, `${d}DMODEL=${model}`, `${d}DOUT=${out}`, `${d}DAPP=${app}`, `${d}DAPPFILES=${path.join(app, '*.*')}`, `${d}DICON=${icon}`, path.join(root, 'installer.nsi')],
  // makensis는 UTF-8 로캘이 아니면 한글 경로·문자열에서 비정상 종료합니다.
  { stdio: 'inherit', env: { ...process.env, LC_ALL: 'C.UTF-8' } }
);
console.log(out, `${(fs.statSync(out).size / 1e6).toFixed(0)}MB`);
