// 스튜디오 도우미(하이라이트 안내)와 음파 표시 점검
// 실행: LC_ALL=C.UTF-8 xvfb-run -a node test/e2e-coach.mjs [스크린샷 폴더]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-coach-'));
const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`], timeout: 90000 });
let failed = null;
let page;
const shot = (n) => (out ? page.screenshot({ path: path.join(out, `${n}.png`) }) : null);
try {
  page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /접속하기/ }).click();
  await page.getByRole('button', { name: /음원 생성 모드/ }).click();
  await page.getByLabel('영어 대본').fill('W: Hi, Tom. Are you free on Saturday?\nM: Yes, I am. Let us meet at ten.');
  await page.getByRole('button', { name: '이 대본 저장' }).click();
  await page.getByRole('button', { name: '대본 직접 추가' }).click();
  await page.getByLabel('영어 대본').fill('M: Excuse me. Where is the library?\nW: It is next to the gym.');
  await page.getByRole('button', { name: '이 대본 저장' }).click();
  await page.getByText('대본 2개가 준비되었습니다').waitFor();
  await page.getByRole('button', { name: /다음: 음성 만들기/ }).click();

  // 음성 설정은 접혀 있어야 합니다.
  await page.getByRole('button', { name: /음성 합성 엔진/ }).waitFor();
  assert.equal(await page.getByText('여성 화자 (W:) 성우').isVisible(), false, '음성 설정은 처음에 접혀 있음');

  // 도우미 권유 → 시작
  const offer = page.getByRole('dialog', { name: '도우미 안내' });
  await offer.waitFor();
  await shot('c0-offer');
  await offer.getByRole('button', { name: '도우미 시작' }).click();
  const coach = page.getByRole('dialog', { name: '스튜디오 도우미' });
  const spot = page.getByTestId('coach-spotlight');

  // 1) 음성 만들기
  await coach.getByText('먼저 대본을 음성으로 바꿉니다').waitFor();
  await spot.waitFor();
  await shot('c1-voice');
  await coach.getByRole('button', { name: '음성 만들기' }).click();
  await coach.getByRole('button', { name: /음성이 준비되었습니다/ }).click({ timeout: 180000 });

  // 2) 시작 안내: 기본 문장
  await coach.getByRole('heading', { name: '시작 안내' }).waitFor();
  assert.equal(await coach.getByLabel('시작 안내 문장').inputValue(), '지금부터 2027학년도 1학기 영어듣기 평가를 시작합니다.');
  await shot('c2-intro');
  await coach.getByRole('button', { name: '시작 안내 넣기' }).click();

  // 3) 1번 지문: 발문 → 두 번(남은 지문에도) → 15초
  await coach.getByRole('heading', { name: '1번 지문 · 발문 안내' }).waitFor({ timeout: 120000 });
  await coach.getByLabel('발문 안내 문장').fill('대화를 듣고, 두 사람이 만날 시각을 고르시오.');
  await shot('c3-prompt');
  await coach.getByRole('button', { name: '발문 안내 넣기' }).click();
  await coach.getByRole('heading', { name: '1번 지문 · 몇 번 들려줄까요?' }).waitFor({ timeout: 120000 });
  // 밝게 비춘 곳이 1번 지문 클립과 겹쳐야 합니다.
  const box = async (loc) => loc.boundingBox();
  await page.waitForTimeout(600);
  const clip1 = page.locator('[data-coach-kind="item"]').first();
  const [a, b] = [await box(spot), await box(clip1)];
  assert.ok(a && b && Math.abs(a.x + 8 - b.x) < 3 && Math.abs(a.y + 8 - b.y) < 3 && Math.abs(a.width - 16 - b.width) < 3, `하이라이트가 1번 지문을 감쌈: ${JSON.stringify([a, b])}`);
  await shot('c4-repeat');
  await coach.getByLabel('남은 지문에도 똑같이 적용').check();
  await coach.getByRole('button', { name: '두 번' }).click();
  await coach.getByRole('heading', { name: '1번 지문 · 문제 풀 시간' }).waitFor();
  await coach.getByRole('button', { name: '15초', exact: true }).click();
  await shot('c5-pause');
  await coach.getByRole('button', { name: '15초로 정하기' }).click();

  // 4) 2번 지문: 발문 없이 → (횟수는 건너뜀) → 20초
  await coach.getByRole('heading', { name: '2번 지문 · 발문 안내' }).waitFor();
  await coach.getByRole('button', { name: '넣지 않고 다음' }).click();
  await coach.getByRole('heading', { name: '2번 지문 · 문제 풀 시간' }).waitFor();
  await coach.getByRole('button', { name: '20초', exact: true }).click();
  await coach.getByRole('button', { name: '20초로 정하기' }).click();

  // 5) 종료 안내 → 완료
  await coach.getByRole('heading', { name: '종료 안내' }).waitFor();
  assert.equal(await coach.getByLabel('종료 안내 문장').inputValue(), '이상으로 2027학년도 1학기 영어듣기 평가를 모두 마치겠습니다. 수고하셨습니다.');
  await coach.getByRole('button', { name: '종료 안내 넣기' }).click();
  await coach.getByRole('heading', { name: '다 되었습니다' }).waitFor({ timeout: 120000 });
  await shot('c6-done');
  await coach.getByRole('button', { name: '도우미 닫기' }).last().click();
  await page.waitForTimeout(800);

  // 결과: 시작 안내 · 1번 발문 · 1번(×2) · 2번(×2) · 종료 안내
  const kinds = await page.locator('[data-coach-clip]').evaluateAll((els) => els.map((e) => e.dataset.coachKind));
  assert.deepEqual(kinds, ['intro', 'intro_part', 'item', 'item', 'outro']);
  assert.equal(await page.locator('[data-coach-kind="item"]').filter({ hasText: '×2' }).count(), 2, '두 지문 모두 두 번');
  const gaps = await page.locator('[data-coach-gap]').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  assert.ok(gaps.some((g) => /15/.test(g)) && gaps.some((g) => /20/.test(g)), `문제 풀 시간 반영: ${gaps.join(' | ')}`);

  // 음파: 모든 음성 클립에서 막대가 보일 만큼 넓어야 합니다. (1번 지문 포함)
  const bars = await page.locator('[data-coach-clip]').evaluateAll((els) =>
    els.map((e) => {
      const list = [...e.querySelectorAll('.h-12 > div')];
      return { kind: e.dataset.coachKind, count: list.length, minWidth: Math.min(...list.map((d) => d.getBoundingClientRect().width)) };
    })
  );
  for (const bar of bars) assert.ok(bar.count >= 8 && bar.minWidth >= 1.5, `음파 막대가 보임: ${JSON.stringify(bar)}`);
  await shot('c7-result');
  assert.deepEqual(errors, []);
  console.log('COACH E2E OK', JSON.stringify(bars));
} catch (e) {
  failed = e;
  if (out && page) await page.screenshot({ path: path.join(out, 'coach-failure.png') }).catch(() => {});
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
fs.rmSync(profile, { recursive: true, force: true });
if (failed) {
  console.error(failed);
  process.exit(1);
}
