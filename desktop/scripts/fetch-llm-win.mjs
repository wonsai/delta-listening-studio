// Windows가 아닌 곳에서 Windows용 설치 파일을 만들 때, 내장 AI의 Windows 실행 파일을 npm에서 받아 둡니다.
// (Windows에서는 npm ci가 자동으로 설치하므로 필요 없습니다)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/node-llama-cpp/package.json'), 'utf8')).version;
const dest = path.join(root, 'node_modules/@node-llama-cpp/win-x64');
if (fs.existsSync(path.join(dest, 'bins/win-x64/llama-addon.node'))) {
  console.log('fetch-llm-win: 이미 있음');
} else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-win-'));
  // npm이 레지스트리의 무결성 해시를 확인합니다.
  execFileSync('npm', ['pack', `@node-llama-cpp/win-x64@${version}`, '--silent'], { cwd: tmp, stdio: 'inherit', shell: process.platform === 'win32' });
  const tgz = path.join(tmp, fs.readdirSync(tmp).find((f) => f.endsWith('.tgz')));
  fs.mkdirSync(dest, { recursive: true });
  execFileSync('tar', ['xzf', tgz, '-C', dest, '--strip-components=1']);
  console.log(`fetch-llm-win: @node-llama-cpp/win-x64@${version}`);
}
