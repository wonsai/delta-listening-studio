// 실제 Electron 창을 조작하는 점검: node test/e2e.mjs [결과 폴더]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'delta-e2e-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-profile-'));
const SECRET = 'Zanzibar';

const app = await _electron.launch({
  executablePath: require('electron'),
  args: [here, '--no-sandbox', `--user-data-dir=${profile}`],
});
const page = await app.firstWindow();
page.setDefaultTimeout(8000);
process.on('uncaughtException', async (e) => {
  console.error(e);
  await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
  await app.evaluate(({ app: a }) => a.exit(1)).catch(() => {});
  process.exit(1);
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const requests = new Set();
page.on('request', (r) => requests.add(new URL(r.url()).protocol));
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) });
const vaultFile = path.join(out, 'project.delta');
await app.evaluate(({ dialog, session }, { file, dir }) => {
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  session.fromPartition('delta-memory-only').on('will-download', (_e, item) => {
    item.setSavePath(`${dir}/${item.getFilename()}`);
  });
}, { file: vaultFile, dir: out });

// 처음 실행: 사용법 안내가 뜨고, 끝까지 넘기면 닫힙니다.
const tutorial = page.getByRole('dialog', { name: '사용법 안내' });
await tutorial.waitFor();
await shot('0-tutorial');
for (let i = 0; i < 4; i++) await tutorial.getByRole('button', { name: '다음' }).click();
await shot('0-tutorial-last');
await tutorial.getByRole('button', { name: '시작하기' }).click();
await tutorial.waitFor({ state: 'hidden' });
assert.equal(await page.evaluate(() => window.deltaDesktop.tutorialSeen()), true);
await shot('1-intro');
const text = await page.locator('body').innerText();
assert.doesNotMatch(text, /Gemini|API 키|AI로/);
await page.getByRole('button', { name: /접속하기/ }).click();
await page.getByRole('button', { name: /음원 생성 모드/ }).click();
await shot('2-script');
assert.doesNotMatch(await page.locator('body').innerText(), /Gemini|API 키/);
await shot('2b-paste');
await page.getByLabel('영어 대본').fill(
  `W: Hi, Tom. Are you going to the ${SECRET} exhibition on Saturday?\nM: Yes, I am. It starts at ten thirty in the morning.`
);
await page.getByRole('button', { name: '이 대본 저장' }).click();
await page.getByText('대본 1개가 준비되었습니다').waitFor();
await shot('2c-review');
await page.getByRole('button', { name: /다음: 음성 만들기/ }).click();
// 도우미 권유는 닫고 직접 진행합니다.
await page.getByRole('button', { name: '혼자 할게요' }).click();
await page.waitForTimeout(500);
await shot('3-studio');
const voice = page.getByRole('button', { name: /음성 합성 엔진/ });
if (!(await page.getByText('여성 화자 (W:) 성우').isVisible())) await voice.click();
await page.locator('select').filter({ has: page.locator('option[value="st3_M1"]') }).nth(1).selectOption('st3_M1');
assert.doesNotMatch(await page.locator('body').innerText(), /Gemini|API 키/);
await shot('4-voices');
await page.getByRole('button', { name: /전체 문항 일괄 생성/ }).click();
await page.getByRole('button', { name: /타임라인 합본 MP3 저장/ }).waitFor();
// 진행 문구: "무료" 대신 이 PC 안에서 처리됨을 알리는 표현이어야 합니다.
const progressSeen = new Set();
for (let i = 0; i < 40 && progressSeen.size < 2; i++) {
  for (const line of (await page.locator('body').innerText()).split('\n')) if (/합성 중|생성 중/.test(line)) progressSeen.add(line.trim());
  await page.waitForTimeout(150);
}
assert.ok([...progressSeen].some((l) => l.includes('이 PC 안에서')), `진행 문구: ${[...progressSeen].join(' | ')}`);
assert.ok(![...progressSeen].some((l) => l.includes('무료')), `진행 문구에 "무료": ${[...progressSeen].join(' | ')}`);
console.log('progress:', [...progressSeen][0]);
await page.waitForFunction(() => !/합성 중|불러오는 중|인코딩 중|생성 중/.test(document.body.innerText), null, { timeout: 90000 });
await page.waitForTimeout(500);
await shot('5-generated');
await page.getByRole('button', { name: /타임라인 합본 MP3 저장/ }).click();
for (let i = 0; i < 60 && !fs.readdirSync(out).some((f) => f.endsWith('.mp3')); i++) await page.waitForTimeout(500);
const mp3 = fs.readdirSync(out).filter((f) => f.endsWith('.mp3'));
assert.ok(mp3.length, 'MP3 저장');

await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('button', { name: '암호화 저장' }).click();
await page.getByRole('radio').nth(1).check();
await page.getByLabel('비밀번호', { exact: true }).fill('test-password');
await page.getByLabel('비밀번호 확인').fill('test-password');
await shot('6-vault');
await page.getByRole('button', { name: '저장 위치 선택' }).click();
await page.getByText('암호화하여 저장했습니다').waitFor();
assert.ok(!fs.readFileSync(vaultFile).includes(SECRET), '암호문에 대본이 보이면 안 됨');

await page.getByRole('button', { name: '불러오기' }).click();
await page.getByRole('button', { name: /확인 · 파일 선택/ }).click();
await page.getByLabel('비밀번호', { exact: true }).fill('wrong-password');
await page.getByRole('button', { name: '열기', exact: true }).click();
await page.getByText('비밀번호가 맞지 않거나').waitFor();
await page.getByLabel('비밀번호', { exact: true }).fill('test-password');
await page.getByRole('button', { name: '열기', exact: true }).click();
// 불러온 뒤에는 대본 확인 화면이나 스튜디오에 대본이 다시 보여야 합니다.
await page.waitForFunction((s) => document.body.innerText.includes(s) || [...document.querySelectorAll('textarea')].some((t) => t.value.includes(s)), SECRET);
await shot('7-restored');

// 디스크 잔류 점검: 종료 뒤 프로필 폴더 어디에도 대본이 없어야 합니다.
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
await new Promise((r) => setTimeout(r, 1000));
const leaks = fs.readdirSync(profile, { recursive: true }).filter((f) => {
  const p = path.join(profile, f);
  if (!fs.lstatSync(p).isFile()) return false;
  const b = fs.readFileSync(p);
  return b.includes(SECRET) || b.includes(Buffer.from(SECRET, 'utf16le'));
});
console.log({ mp3, protocols: [...requests], errors, leaks });
assert.deepEqual(leaks, []);
assert.ok([...requests].every((p) => ['app:', 'blob:', 'data:'].includes(p)));
assert.deepEqual(errors, []);
console.log('E2E OK');
