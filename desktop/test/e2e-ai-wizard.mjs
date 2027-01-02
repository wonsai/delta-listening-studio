// AI 모드 질문 순서 점검: 학년 → 개수 → 대본마다 유형·형식·내용·길이 → 확인 → 대본별로 따로 생성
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
      if (/title/.test(req.gbnf || '')) return { status: 'ok', text: `{"title": "시험 대본 ${n}!"}` };
      if (/여: |남: /.test(req.gbnf || '')) return { status: 'ok', text: '여: 안녕하세요.\n남: 네, 안녕하세요.' };
      // 실제 엔진처럼 문법(gbnf)이 요구하는 화자 표시에 맞춰 답합니다.
      const gbnf = req.gbnf || '';
      const first = (gbnf.match(/a ::= "([WM]): "/) || [])[1];
      if (first) {
        const other = first === 'W' ? 'M' : 'W';
        const said = ['Hello there.', 'Hi. How are you today?', 'I am going to the library now.', 'Can I come with you this afternoon?', 'Sure, let us go together.', 'Great, thank you very much.'];
        // 첫 답은 일부러 짧게 끊어, 한 번 다시 쓰는지 확인합니다.
        globalThis.__dialogs = (globalThis.__dialogs || 0) + 1;
        if (globalThis.__dialogs > 1) said.push(...said.slice(1), ...said.slice(1, 4));
        return { status: 'ok', text: said.map((t, k) => `${k % 2 === 0 ? first : other}: ${t}`).join('\n') };
      }
      const solo = (gbnf.match(/root ::= "([WM]): "/) || [])[1] || 'W';
      return { status: 'ok', text: `${solo}: Hello, students. This is an announcement from the school library. The library will close early today. ${'Please return your books to the front desk before four this afternoon. '.repeat(5)}Thank you.` };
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
  // ③ 1번 대본: 유형 → 말하는 사람 → 담화 종류
  const radio = (name) => page.getByRole('radio', { name });
  const forms = () => page.getByRole('radiogroup', { name: '담화 종류' }).getByRole('radio').allInnerTexts();
  await page.getByRole('heading', { name: '1번 대본은 어떤 문제에 쓸 건가요?' }).waitFor();
  // 1인과 2인의 담화 종류는 겹치지 않아야 합니다.
  await radio('1인 (혼자 말하기)').click();
  const solo = await forms();
  await radio('2인 (주고받기)').click();
  const pair = await forms();
  assert.ok(solo.length >= 5 && pair.length >= 5 && !solo.some((f) => pair.includes(f)), '담화 종류가 화자 수에 따라 다름');
  // 상황 설명은 1인으로 고정됩니다.
  await radio('상황 설명 후 할 말').click();
  assert.equal(await radio('2인 (주고받기)').isDisabled(), true);
  assert.equal(await page.getByRole('radiogroup', { name: '담화 종류' }).count(), 0);
  await radio('할 일 · 부탁한 일').click();
  assert.equal(await radio('2인 (주고받기)').getAttribute('aria-checked'), 'true', '유형에 맞는 화자 수로 맞춤');
  await radio(/전화 통화/).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await shot('a3-script1');
  await page.getByRole('button', { name: '다음' }).click();
  // 아래쪽 [다음]을 눌러도 새 질문은 맨 위부터 보여야 합니다.
  await page.waitForFunction(() => window.scrollY < 5);
  // 내용: 큰 소재 → 세부 소재 → 상황, 길이
  await page.getByRole('heading', { name: '1번 대본은 어떤 내용인가요?' }).waitFor();
  assert.equal(await page.getByRole('radiogroup', { name: '큰 소재' }).getByRole('radio').count(), 10);
  await radio('학교생활').click();
  await page.getByRole('button', { name: '교우 관계' }).click();
  await page.getByLabel('구체적인 상황').fill('도서관에서 만난 두 친구');
  await radio(/^짧게/).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await shot('a3-script1-content');
  await page.getByRole('button', { name: '다음' }).click();
  // ③ 2번 대본: 유형·형식·길이는 이어받고, 내용은 비어 있어야 합니다.
  await page.getByRole('heading', { name: '2번 대본은 어떤 문제에 쓸 건가요?' }).waitFor();
  assert.equal(await radio('할 일 · 부탁한 일').getAttribute('aria-checked'), 'true');
  assert.equal(await radio(/전화 통화/).getAttribute('aria-checked'), 'true');
  await radio('담화의 목적 파악').click();
  await radio(/안내 방송·공지/).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('heading', { name: '2번 대본은 어떤 내용인가요?' }).waitFor();
  assert.equal(await page.getByLabel('구체적인 상황').inputValue(), '');
  assert.equal(await radio('AI가 고르기').getAttribute('aria-checked'), 'true');
  await radio('생태전환').click();
  await page.getByRole('button', { name: '다음' }).click();
  // ④ 확인
  await page.getByRole('heading', { name: '이대로 대본 2개를 만들까요?' }).waitFor();
  const list = await page.getByRole('list', { name: '만들 대본 목록' }).innerText();
  assert.match(list, /할 일 · 부탁한 일 · 2인 전화 통화 · 짧게[\s\S]*학교생활 · 교우 관계 — 도서관에서 만난 두 친구[\s\S]*담화의 목적 파악 · 1인 안내 방송·공지 · 보통[\s\S]*생태전환/);
  await shot('a4-confirm');
  await page.getByRole('button', { name: '대본 2개 만들기' }).click();
  await page.getByText('대본 2개가 준비되었습니다').waitFor({ timeout: 60000 });
  await shot('a5-review');
  assert.match(await page.locator('body').innerText(), /1\. 시험 대본 \d+\n/, '제목 끝의 문장부호를 떼어 냄');
  // 두 번째는 화자가 한 명인 안내 방송이어야 합니다.
  const bodies = await page.locator('ol li').allInnerTexts();
  assert.ok(bodies.some((b) => /announcement from the school library/.test(b)) && bodies.some((b) => /How are you today/.test(b)), '두 대본이 서로 다른 형식으로 만들어짐');

  // 요청 내용: 대본마다 자기 주제로 따로 요청해야 합니다.
  const prompts = await app.evaluate(() => globalThis.__prompts);
  const english = prompts.filter((p) => /^Topic or situation/m.test(p));
  assert.equal(english.length, 3, '짧게 끊긴 1번만 한 번 다시 씀');
  assert.match(english[0], /a phone call[\s\S]*학교생활 - 교우 관계[\s\S]*도서관에서 만난 두 친구[\s\S]*agrees to do ONE specific thing/);
  assert.match(english[2], /a public announcement[\s\S]*생태전환[\s\S]*ONE clear purpose/);
  assert.ok(!english[2].includes('도서관에서 만난'), '2번 대본은 2번 주제로만');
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
