// 지원단 모드(문항 작성 → HWPX/ZIP) 점검: node test/e2e-exam.mjs [결과 폴더]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const JSZip = require('jszip');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'delta-exam-'));
const app = await _electron.launch({
  executablePath: require('electron'),
  args: [path.resolve(import.meta.dirname, '..'), '--no-sandbox', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'delta-profile-'))}`],
});
const page = await app.firstWindow();
page.setDefaultTimeout(8000);
let failed = null;
try {
  await app.evaluate(({ session }, dir) => {
    let n = 0;
    session.fromPartition('delta-memory-only').on('will-download', (_e, item) => item.setSavePath(`${dir}/${n++}_${item.getFilename()}`));
  }, out);
  const noAi = async (where) => {
    const m = (await page.locator('body').innerText()).match(/.{0,30}(Gemini|API 키|ChatGPT|AI ).{0,30}/);
    assert.equal(m, null, `${where}: ${m?.[0]}`);
  };
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /지원단 모드/ }).click();
  await page.getByPlaceholder('지원단 비밀번호 입력').fill('delta');
  await page.getByRole('button', { name: /지원단 모드 켜기/ }).click();
  await page.getByRole('button', { name: /접속하기/ }).click();
  // 시작 화면에는 내장 'AI 모드'가 있으므로, 외부 AI 서비스 문구만 없으면 됩니다.
  assert.doesNotMatch(await page.locator('body').innerText(), /Gemini|API 키|ChatGPT/, '작업 선택');
  await page.getByRole('button', { name: /문항 출제 모드/ }).click();
  await noAi('1단계');
  await page.screenshot({ path: path.join(out, 's1.png') });
  await page.getByRole('button', { name: /다음/ }).last().click();
  await page.getByRole('button', { name: '문항 직접 작성하기' }).waitFor();
  await noAi('2단계');
  await page.screenshot({ path: path.join(out, 's2.png'), fullPage: true });
  await page.getByRole('button', { name: '문항 직접 작성하기' }).click();
  await page.locator('textarea').first().fill('W: Where is the library?\nM: It is on the second floor.');
  await noAi('3단계');
  await page.screenshot({ path: path.join(out, 's3.png'), fullPage: true });
  await page.getByRole('button', { name: /HWPX/ }).last().click();
  await page.getByRole('button', { name: /ZIP/i }).first().waitFor();
  await noAi('4단계');
  await page.screenshot({ path: path.join(out, 's4.png'), fullPage: true });
  await page.getByRole('button', { name: /ZIP/i }).first().click();
  let zip;
  for (let i = 0; i < 30 && !zip; i++) {
    await page.waitForTimeout(300);
    zip = fs.readdirSync(out).find((f) => f.endsWith('.zip'));
  }
  assert.ok(zip, 'ZIP 저장');
  await page.waitForTimeout(500);
  const names = Object.keys((await JSZip.loadAsync(fs.readFileSync(path.join(out, zip)))).files);
  assert.equal(names.filter((n) => n.endsWith('.hwpx')).length, 3);
  assert.ok(!names.some((n) => n.endsWith('.json')), '평문 프로젝트가 ZIP에 없어야 함');
  console.log('EXAM E2E OK', names);
} catch (e) {
  failed = e;
  console.error(e);
  await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
process.exit(failed ? 1 : 0);
