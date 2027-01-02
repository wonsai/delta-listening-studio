// AI 모드 질문 순서 점검: 학년 → 개수 → 대본마다 형식·내용·길이 → 확인 → 대본별로 따로 생성
// AI 엔진은 대역(정해진 답을 돌려주는 가짜)으로 바꿔, 화면과 요청 내용만 확인합니다.
// 실행: LC_ALL=C.UTF-8 xvfb-run -a node test/e2e-ai-wizard.mjs [스크린샷 폴더]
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-aiw-'));
// 개발 모드에서 "AI 엔진 설치됨"으로 보이게 하는 자리 표시 파일 (실제로 불러오지 않습니다)
const fake = path.join(profile, 'fake.gguf');
fs.writeFileSync(fake, 'GGUF');
const app = await _electron.launch({
  executablePath: require('electron'),
  args: [here, '--no-sandbox', `--user-data-dir=${profile}`],
  env: { ...process.env, DELTA_LLM_MODEL: fake },
  timeout: 90000,
});
let failed = null;
let page;
const shot = (n) => (out ? page.screenshot({ path: path.join(out, `${n}.png`) }) : null);
try {
  await app.evaluate(({ ipcMain }) => {
    globalThis.__prompts = [];
    ipcMain.removeHandler('llm:complete');
    ipcMain.handle('llm:complete', async (_e, req) => {
      globalThis.__prompts.push(req.prompt);
      const n = globalThis.__prompts.length;
      if (/제목/.test(req.gbnf || '')) {
        return { status: 'ok', text: `제목: 시험 대본 ${n}\n안녕하세요.\n네, 안녕하세요.\n오늘 어디에 가나요?\n도서관에 갑니다.\n같이 가요.\n좋아요.` };
      }
      // 실제 엔진처럼 문법(gbnf)이 요구하는 화자 표시에 맞춰 답합니다.
      const gbnf = req.gbnf || '';
      const first = (gbnf.match(/a ::= "([WM]): "/) || [])[1];
      if (first) {
        const other = first === 'W' ? 'M' : 'W';
        const said = ['Hello there.', 'Hi. How are you today?', 'I am going to the library now.', 'Can I come with you this afternoon?', 'Sure, let us go together.', 'Great, thank you very much.'];
        return { status: 'ok', text: said.map((t, k) => `${k % 2 === 0 ? first : other}: ${t}`).join('\n') };
      }
      const solo = (gbnf.match(/root ::= "([WM]): "/) || [])[1] || 'W';
      return { status: 'ok', text: `${solo}: Hello, students. This is an announcement from the school library. The library will close early today. Please return your books before four. Thank you.` };
    });
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.getByRole('dialog', { name: '사용법 안내' }).getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: /접속하기/ }).click();
  await page.getByRole('button', { name: /AI 모드/ }).click();

  // ① 학년
  await page.getByRole('heading', { name: '몇 학년 수준으로 만들까요?' }).waitFor();
  await shot('a1-level');
  await page.getByRole('radio', { name: /중학/ }).first().click();
  await page.getByRole('button', { name: '다음' }).click();
  // ② 개수
  await page.getByRole('heading', { name: '대본을 몇 개 만들까요?' }).waitFor();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await shot('a2-count');
  await page.getByRole('button', { name: '다음' }).click();
  // ③ 1번 대본
  await page.getByRole('heading', { name: '1번 대본은 어떻게 만들까요?' }).waitFor();
  await page.getByRole('radio', { name: '남·여 2인 대화' }).click();
  await page.getByLabel('주제 또는 상황').fill('도서관에서 만난 두 친구');
  await page.getByRole('radio', { name: /짧게/ }).click();
  await shot('a3-script1');
  await page.getByRole('button', { name: '다음' }).click();
  // ③ 2번 대본: 형식·길이는 앞 대본을 이어받고, 내용은 비어 있어야 합니다.
  await page.getByRole('heading', { name: '2번 대본은 어떻게 만들까요?' }).waitFor();
  assert.equal(await page.getByRole('radio', { name: '남·여 2인 대화' }).getAttribute('aria-checked'), 'true');
  assert.equal(await page.getByRole('radio', { name: /짧게/ }).getAttribute('aria-checked'), 'true');
  assert.equal(await page.getByLabel('주제 또는 상황').inputValue(), '');
  await page.getByRole('radio', { name: '안내 방송·공지' }).click();
  await page.getByLabel('주제 또는 상황').fill('도서관 조기 마감 안내');
  await page.getByRole('radio', { name: /길게/ }).click();
  await page.getByRole('button', { name: '다음' }).click();
  // ④ 확인
  await page.getByRole('heading', { name: '이대로 대본 2개를 만들까요?' }).waitFor();
  const list = await page.getByRole('list', { name: '만들 대본 목록' }).innerText();
  assert.match(list, /남·여 2인 대화 · 짧게[\s\S]*도서관에서 만난 두 친구[\s\S]*안내 방송·공지 · 길게[\s\S]*도서관 조기 마감 안내/);
  await shot('a4-confirm');
  await page.getByRole('button', { name: '대본 2개 만들기' }).click();
  await page.getByText('대본 2개가 준비되었습니다').waitFor({ timeout: 60000 });
  await shot('a5-review');
  // 두 번째는 화자가 한 명인 안내 방송이어야 합니다.
  const bodies = await page.locator('ol li').allInnerTexts();
  assert.ok(bodies.some((b) => /announcement from the school library/.test(b)) && bodies.some((b) => /How are you today/.test(b)), '두 대본이 서로 다른 형식으로 만들어짐');

  // 요청 내용: 대본마다 자기 주제로 따로 요청해야 합니다.
  const prompts = await app.evaluate(() => globalThis.__prompts);
  const english = prompts.filter((p) => /도서관에서 만난 두 친구|도서관 조기 마감 안내/.test(p));
  assert.ok(prompts.some((p) => p.includes('도서관에서 만난 두 친구') && !p.includes('도서관 조기 마감 안내')), '1번 대본은 1번 주제로만');
  assert.ok(prompts.some((p) => p.includes('도서관 조기 마감 안내') && !p.includes('도서관에서 만난 두 친구')), '2번 대본은 2번 주제로만');
  assert.ok(!prompts.some((p) => /script \d of \d/.test(p)), '같은 주제를 여러 번 쓰라는 요청이 없어야 함');
  assert.deepEqual(errors, []);
  console.log('AI WIZARD E2E OK', prompts.length, english.length);
} catch (e) {
  failed = e;
  if (out && page) await page.screenshot({ path: path.join(out, 'aiw-failure.png') }).catch(() => {});
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {});
fs.rmSync(profile, { recursive: true, force: true });
if (failed) {
  console.error(failed);
  process.exit(1);
}
