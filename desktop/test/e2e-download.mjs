// AI 모델 내려받기 점검(실제로 약 2.5GB를 받습니다): node test/e2e-download.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const lock = require('../models.lock.json').llm;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-dl-'));
// 개발 폴더에 모델이 있으면 "없는 상태"를 볼 수 없으므로 잠시 치워 둡니다.
const local = path.join(here, 'llm', lock.file);
const hidden = `${local}.hidden`;
if (fs.existsSync(local)) fs.renameSync(local, hidden);
const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`] });
let failed = null;
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  page.on('dialog', (d) => d.accept());
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /음원 스튜디오 접속하기/ }).click();
  // 시작 화면의 [AI 모드] → 엔진 내려받기 → 끝나면 AI 대본 질문 화면으로 자동 이동
  await page.getByRole('button', { name: /AI 모드/ }).click();
  await page.getByRole('region', { name: 'AI 엔진 내려받기' }).waitFor();
  const t0 = Date.now();
  await page.getByRole('button', { name: 'AI 엔진 내려받기', exact: true }).click();
  await page.getByText(/AI 엔진 받는 중/).waitFor();
  await page.getByText('AI 대본 · 질문 1 / 3').waitFor({ timeout: Number(process.env.DL_TIMEOUT || 540000) });
  const file = path.join(profile, 'llm', lock.file);
  assert.equal(fs.statSync(file).size, lock.bytes, '받은 파일 크기');
  assert.equal(fs.existsSync(`${file}.part`), false, '임시 파일이 남지 않음');
  console.log('DOWNLOAD E2E OK', Math.round((Date.now() - t0) / 1000) + 's');
} catch (e) {
  failed = e;
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
if (fs.existsSync(hidden)) fs.renameSync(hidden, local);
fs.rmSync(profile, { recursive: true, force: true });
if (failed) {
  console.error(failed);
  process.exit(1);
}
