// 간편 화면(단계별 대본 준비)의 각 단계를 캡처합니다: node test/shot-wizard.mjs <결과 폴더>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-profile-'));
const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`], timeout: 90000 });
const page = await app.firstWindow();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) });
try {
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /접속하기/ }).click();
  await page.getByRole('button', { name: /음원 생성 시작하기/ }).click();
  await page.getByRole('button', { name: /대본이 있어요/ }).click();
  await page.getByRole('button', { name: '예시로 연습해 보기' }).click();
  await shot('w1-paste');
  await page.getByRole('button', { name: '이전' }).click();
  await page.getByRole('button', { name: /AI에게 써 달라고/ }).click();
  await shot('w2-ai1');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '학교 축제 부스 준비' }).click();
  await shot('w3-ai2');
  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForTimeout(600);
  await shot('w4-ai3');
  // AI 모델이 없으면 [대본 만들기]는 눌리지 않아야 합니다.
  const ready = (await page.evaluate(() => window.deltaDesktop.llmStatus())).model;
  assert.equal(await page.getByRole('button', { name: '대본 만들기' }).isDisabled(), !ready);
  // 고급 화면으로 갔다가 돌아올 수 있어야 합니다.
  await page.getByRole('button', { name: /고급 화면/ }).click();
  await page.getByRole('button', { name: '간편 화면으로' }).click();
  await page.getByText('영어 대본을 어떻게 준비할까요?').waitFor();
  // 도움말 메뉴에서 안내를 다시 열 수 있어야 합니다.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('app:showTutorial'));
  await page.getByRole('dialog', { name: '사용법 안내' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('WIZARD OK');
} catch (e) {
  await shot('failure');
  console.error(e);
  process.exitCode = 1;
} finally {
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
}
