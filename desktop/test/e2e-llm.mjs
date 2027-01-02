// 내장 AI 대본 생성 + 붙여넣기 줄바꿈 정리 점검
// DELTA_LLM_MODEL=<gguf 경로> node test/e2e-llm.mjs [결과 폴더]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'delta-llm-'));
assert.ok(process.env.DELTA_LLM_MODEL, 'DELTA_LLM_MODEL 필요');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-profile-'));
// 패키징된 프로그램은 개발용 환경 변수를 읽지 않으므로, 사용자가 모델을 고른 상태(설정 파일)를 만들어 둡니다.
// 설치본 점검: 프로그램이 내려받은 위치(사용자 폴더의 llm)에 모델을 둡니다.
if (process.env.DELTA_APP_EXE) {
  fs.mkdirSync(path.join(profile, 'llm'), { recursive: true });
  fs.copyFileSync(process.env.DELTA_LLM_MODEL, path.join(profile, 'llm', path.basename(process.env.DELTA_LLM_MODEL)));
}
const app = await _electron.launch({
  executablePath: process.env.DELTA_APP_EXE || require('electron'),
  args: [...(process.env.DELTA_APP_EXE ? [] : [path.resolve(import.meta.dirname, '..')]), '--no-sandbox', `--user-data-dir=${profile}`],
});
const page = await app.firstWindow();
page.setDefaultTimeout(8000);
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let failed = null;
try {
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /음원 스튜디오 접속하기/ }).click();
  await page.getByRole('button', { name: /음원 생성 모드/ }).click();
  // 이 점검은 모든 기능이 한 화면에 있는 고급 화면에서 진행합니다.
  await page.getByRole('button', { name: /고급 화면/ }).click();

  // 1) 문장 중간에서 끊긴 대본 붙여넣기
  const wrapped = 'M: Hello, students. I’m the school nutritionist, Mr. Jackson. Over\nthe past week, we have conducted a survey on the school\nwebsite about the meals you ate this semester.\nThank you for listening. ';
  const box = page.locator('textarea').first();
  await box.click();
  await box.evaluate((el, text) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, wrapped);
  await page.waitForTimeout(300);
  const pasted = await box.inputValue();
  assert.equal(pasted, wrapped.replace(/\n/g, ' ').trim(), '붙여넣기 문단 정리');
  await box.fill('');

  // 2) 내장 AI 대본 생성
  await page.getByRole('button', { name: /AI로 대본만 생성하기/ }).click();
  await page.getByText(/내장 AI 모델: /).waitFor();
  assert.equal(/Gemini|API 키|ChatGPT/.test(await page.locator('body').innerText()), false, 'Gemini/API 문구');
  await page.getByRole('button', { name: '1개', exact: true }).click();
  await page.screenshot({ path: path.join(out, 'ai-tab.png'), fullPage: true });
  const t0 = Date.now();
  await page.getByRole('button', { name: /AI 영어 대본 1개 생성하기/ }).click();
  await page.getByText(/영어 대본 1개가 생성되었습니다/).waitFor({ timeout: Number(process.env.GEN_TIMEOUT || 280000) });
  const seconds = Math.round((Date.now() - t0) / 1000);
  const transcript = await page.locator('textarea').first().inputValue();
  const lines = transcript.split('\n');
  assert.ok(lines.length >= 4, '대화 줄 수');
  assert.ok(lines.every((l) => /^[WM]: \S/.test(l)), '모든 줄이 W:/M:로 시작');
  const words = transcript.replace(/^[WM]:\s*/gm, '').split(/\s+/).length;
  assert.ok(words > 60 && words < 220, `단어 수 ${words}`);
  await page.screenshot({ path: path.join(out, 'ai-result.png'), fullPage: true });
  const body = await page.locator('body').innerText();
  assert.match(body, /여: |남: /, '우리말 해석');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ seconds, words, lines: lines.length }));
  console.log(transcript);
  console.log('LLM E2E OK');
} catch (e) {
  failed = e;
  console.error(e, errors);
  await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {});
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
process.exit(failed ? 1 : 0);
