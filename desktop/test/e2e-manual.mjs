// 사용 설명서 창과 [버그 신고 · 개선 요청] 점검
// 실행: xvfb-run -a node test/e2e-manual.mjs [스크린샷 폴더]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const out = process.argv[2];
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-manual-'));
const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`], timeout: 90000 });
let failed = null;
try {
  const page = await app.firstWindow();
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /접속하기/ }).click();

  // 시작 화면의 [사용 설명서 보기] → 별도 창
  const [manual] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: '사용 설명서 보기' }).click()]);
  await manual.waitForLoadState('load');
  assert.match(manual.url(), /^app:\/\/delta\/manual\/manual\.html/);
  const errors = [];
  manual.on('pageerror', (e) => errors.push(String(e)));
  manual.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await manual.getByRole('heading', { name: '사용 설명서', exact: true }).waitFor();
  // 그림이 모두 보여야 합니다.
  const broken = await manual.evaluate(() => [...document.images].filter((i) => i.getAttribute('src') && !(i.complete && i.naturalWidth > 0)).map((i) => i.src));
  assert.deepEqual(broken, []);
  // 단계 누르기 → 완료 표시
  const steps = manual.locator('#s-install ol.steps li');
  for (let i = 0; i < (await steps.count()); i++) await steps.nth(i).click();
  assert.match(await manual.locator('#s-install .progress span').innerText(), /3 \/ 3/);
  assert.equal(await manual.locator('nav a[href="#s-install"] .tick').innerText(), '완료');
  // 연습 칸
  await manual.getByLabel('연습용 대본').fill('M: Hello.\nW: Hi.\nN: Listen.');
  assert.deepEqual(await manual.locator('#tryOut .tag').allInnerTexts(), ['남자 목소리', '여자 목소리', '안내 목소리']);
  // 저장 방식 탭
  await manual.getByRole('button', { name: '비밀번호', exact: true }).click();
  assert.equal(await manual.locator('#t-win').isVisible(), false);
  assert.equal(await manual.locator('#t-pw').isVisible(), true);
  // 길잡이
  await manual.getByRole('button', { name: /문제가 생겼어요/ }).click();
  if (out) await manual.screenshot({ path: path.join(out, 'm1-manual.png') });
  // 검색
  await manual.getByLabel('설명서에서 찾기').fill('비밀번호');
  assert.match(await manual.locator('#searchInfo').innerText(), /곳에서 찾았습니다/);
  assert.equal(await manual.locator('#s-install').isVisible(), false);
  assert.ok((await manual.locator('mark').count()) > 0);
  if (out) await manual.screenshot({ path: path.join(out, 'm2-search.png') });
  await manual.getByLabel('설명서에서 찾기').fill('');
  assert.equal(await manual.locator('#s-install').isVisible(), true);
  assert.equal(await manual.locator('mark').count(), 0);
  assert.match(await manual.locator('#s-install .progress span').innerText(), /3 \/ 3/, '검색 뒤에도 완료 표시 유지');
  await manual.locator('#s-install ol.steps li').first().click();
  assert.match(await manual.locator('#s-install .progress span').innerText(), /2 \/ 3/, '검색 뒤에도 단계 누르기 동작');
  // 그림 크게 보기
  await manual.locator('#s-first figure img').click();
  assert.equal(await manual.locator('#zoom').isVisible(), true);
  await manual.keyboard.press('Escape');
  assert.equal(await manual.locator('#zoom').isVisible(), false);
  // 설명서 창은 프로그램 기능(대본 등)에 접근할 수 없어야 합니다.
  assert.equal(await manual.evaluate(() => 'deltaDesktop' in window), false);
  assert.deepEqual(errors, []);
  if (out) {
    await manual.evaluate(() => window.scrollTo(0, 0));
    await manual.screenshot({ path: path.join(out, 'm0-top.png') });
    await page.screenshot({ path: path.join(out, 'm3-start.png'), fullPage: true });
  }

  // 버그 신고: [주소 복사]
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1 });
  });
  await page.getByRole('button', { name: '버그 신고 · 개선 요청' }).click();
  await page.getByText('받는 주소를 복사했습니다').waitFor();
  assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), 'wonsanggo@gmail.com');
  // 버그 신고: [메일 쓰기] → 메일 주소와 버전만 들어가고 대본은 없어야 합니다.
  await app.evaluate(({ dialog, shell }) => {
    dialog.showMessageBox = async () => ({ response: 0 });
    shell.openExternal = async (u) => {
      globalThis.__mailto = u;
    };
  });
  await page.getByRole('button', { name: '버그 신고 · 개선 요청' }).click();
  await page.waitForTimeout(500);
  const mailto = decodeURIComponent(await app.evaluate(() => globalThis.__mailto));
  assert.match(mailto, /^mailto:wonsanggo@gmail\.com\?subject=\[DELTA 출제스튜디오 오프라인 \d+\.\d+\.\d+\]/);
  assert.match(mailto, /프로그램 버전: \d/);
  console.log('MANUAL E2E OK');
} catch (e) {
  failed = e;
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
fs.rmSync(profile, { recursive: true, force: true });
if (failed) {
  console.error(failed);
  process.exit(1);
}
