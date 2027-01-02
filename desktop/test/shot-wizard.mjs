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
  // 시작 화면: 두 가지 모드와 정보 처리 안내
  await page.getByRole('region', { name: '정보 처리 안내' }).waitFor();
  assert.match(await page.getByRole('region', { name: '정보 처리 안내' }).innerText(), /외부로 전송하지 않습니다/);
  await shot('w0-start');
  const ready = Boolean((await page.evaluate(() => window.deltaDesktop.llmStatus())).model);
  // 음원 생성 모드: 바로 붙여넣기 화면
  await page.getByRole('button', { name: /음원 생성 모드/ }).click();
  await page.getByRole('button', { name: '예시로 연습해 보기' }).click();
  await shot('w1-paste');
  await page.getByRole('button', { name: '이전' }).click();
  // AI 모드: 엔진이 없으면 내려받기 안내가 먼저 나오고, 다른 모델 파일을 고르는 기능은 없어야 합니다.
  await page.getByRole('button', { name: /AI 모드/ }).click();
  if (!ready) {
    await page.getByRole('region', { name: 'AI 엔진 내려받기' }).waitFor();
    await shot('w2-ai-download');
    assert.equal(await page.getByRole('button', { name: /파일 선택|모델 변경/ }).count(), 0);
    assert.equal(await page.evaluate(() => 'llmChooseModel' in window.deltaDesktop), false);
    await page.getByRole('button', { name: '나중에' }).click();
  } else {
    await shot('w2-ai1');
    await page.getByRole('button', { name: '다음' }).click();
    await page.getByRole('button', { name: '학교 축제 부스 준비' }).click();
    await shot('w3-ai2');
    await page.getByRole('button', { name: '다음' }).click();
    await page.waitForTimeout(600);
    await shot('w4-ai3');
    assert.equal(await page.getByRole('button', { name: '대본 만들기' }).isEnabled(), true);
    await page.getByRole('button', { name: '첫 화면', exact: false }).first().click().catch(() => {});
  }
  // 고급 화면으로 갔다가 돌아올 수 있어야 합니다.
  await page.getByRole('button', { name: /음원 생성 모드/ }).click().catch(() => {});
  await page.getByRole('button', { name: /고급 화면/ }).click();
  await page.getByRole('button', { name: '간편 화면으로' }).click();
  await page.getByText('영어 대본을 붙여 넣어 주세요').waitFor();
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
