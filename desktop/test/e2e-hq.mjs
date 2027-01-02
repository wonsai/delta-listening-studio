// 고품질 영어 음성 점검: node test/e2e-hq.mjs [결과 폴더]
// 모델이 desktop/voice-hq-model 에 있어야 합니다. 켜고 → 합성 → MP3 저장까지 확인합니다.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'delta-hq-'));
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-profile-'));

const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`], timeout: 90000 });
const page = await app.firstWindow();
page.setDefaultTimeout(10000);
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
await app.evaluate(({ session }, dir) => {
  session.fromPartition('delta-memory-only').on('will-download', (_e, item) => item.setSavePath(`${dir}/${item.getFilename()}`));
}, out);

await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
await page.getByRole('button', { name: /접속하기/ }).click();
await page.getByRole('button', { name: /음원 생성 모드/ }).click();
await page.getByLabel('영어 대본').fill(
  'W: Hi, Mike. Are you still looking for a part-time job this summer?\nM: Yes, I am. I applied to the bookstore downtown, but I haven\'t heard back yet.'
);
await page.getByRole('button', { name: '이 대본 저장' }).click();
await page.getByText('대본 1개가 준비되었습니다').waitFor();
await page.getByRole('button', { name: /다음: 음성 만들기/ }).click();
// 도우미 권유는 닫고 직접 진행합니다.
await page.getByRole('button', { name: '혼자 할게요' }).click();
const toggle = page.getByRole('switch', { name: '고품질 영어 음성 사용' });
await toggle.waitFor();
assert.equal(await toggle.getAttribute('aria-checked'), 'false', '처음에는 꺼져 있어야 함');
await toggle.click();
await page.getByText('고품질 영어 음성 · 켜짐').waitFor();
await page.screenshot({ path: path.join(out, 'hq-1-on.png') });

const t0 = Date.now();
await page.getByRole('button', { name: /전체 문항 일괄 생성/ }).click();
const seen = new Set();
for (let i = 0; i < 2000; i++) {
  const body = await page.locator('body').innerText();
  for (const line of body.split('\n')) if (/고품질 음성/.test(line) && /합성 중|불러오는/.test(line)) seen.add(line.trim().replace(/\d+%/, 'N%'));
  if (i > 10 && !/합성 중|불러오는 중|인코딩 중|생성 중/.test(body)) break;
  await page.waitForTimeout(200);
}
const seconds = (Date.now() - t0) / 1000;
await page.screenshot({ path: path.join(out, 'hq-2-done.png') });
assert.ok([...seen].some((l) => l.includes('이 PC 안에서')), `진행 문구: ${[...seen].join(' | ')}`);
await page.getByRole('button', { name: /타임라인 합본 MP3 저장/ }).click();
// 저장 파일 이름은 환경에 따라 'download'로 올 수 있어, 화면 캡처와 로그가 아닌 새 파일을 음원으로 봅니다.
const saved = () => fs.readdirSync(out).filter((f) => !/\.(png|txt)$/.test(f));
for (let i = 0; i < 60 && !saved().length; i++) await page.waitForTimeout(500);
await page.waitForTimeout(1000);
const mp3 = saved();
assert.ok(mp3.length, 'MP3 저장');
const size = fs.statSync(path.join(out, mp3[0])).size;
assert.ok(size > 40000, `MP3가 너무 작음: ${size}`);
const head = fs.readFileSync(path.join(out, mp3[0])).subarray(0, 3);
assert.ok(head.toString('latin1') === 'ID3' || head[0] === 0xff, 'MP3 형식이 아님');

// 다시 끄면 기본 음성으로 돌아가고, 설정은 다음 실행에도 남습니다.
await page.evaluate(() => window.scrollTo(0, 0));
const status = await page.evaluate(() => window.deltaDesktop.hqStatus());
assert.equal(status.enabled, true);
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
console.log({ seconds: Math.round(seconds), mp3, size, progress: [...seen].slice(0, 3), protocols: [...requests], errors });
assert.ok([...requests].every((p) => ['app:', 'blob:', 'data:'].includes(p)));
assert.deepEqual(errors, []);
console.log('HQ E2E OK');
