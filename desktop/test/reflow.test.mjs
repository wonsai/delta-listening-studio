// 붙여 넣은 대본의 줄바꿈 정리: node --test test/reflow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'delta-reflow-')), 'wordUtils.mjs');
await build({
  entryPoints: [path.resolve(import.meta.dirname, '../../src/services/wordUtils.ts')],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const { reflowHardWrappedTranscript: reflow, formatTranscriptBySpeaker, parseScript } = await import(pathToFileURL(out));

const wrapped = `M: Hello, students. I’m the school nutritionist, Mr. Jackson. Over
the past week, we have conducted a survey on the school
website about the meals you ate this semester. I want to
thank those of you who have responded. Unfortunately, less
than 50 percent of students answered the survey. We don’t
have enough data to make your school meals better.
Therefore, we decided to extend the survey period by one
week. The meal survey is now open until next Wednesday.
We hope that giving you another week to participate in the
survey will help improve the quality of your school meals.
Thank you for listening. `;

test('문장 중간에서 끊긴 담화문은 한 문단이 된다', () => {
  const r = reflow(wrapped).trim();
  assert.equal(r.split('\n').length, 1);
  assert.match(r, /^M: Hello, students\./);
  assert.match(r, /Mr\. Jackson\. Over the past week, we have conducted a survey on the school website about/);
  assert.match(r, /meals better\. Therefore, we decided/);
  assert.match(r, /Thank you for listening\.$/);
  assert.equal(r.split(/\s+/).length, wrapped.trim().split(/\s+/).length);
  assert.equal(formatTranscriptBySpeaker(wrapped), r);
  const segs = parseScript(wrapped);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].spk, 'M');
});

test('끊긴 대화문은 화자별로 한 줄씩, 빈 줄과 효과음은 유지', () => {
  const r = reflow(`[Cellphone rings.]
W: Hi, Minho. Are you ready for tomorrow's
club festival?
M: Almost! I just need to print out the
poster for our booth.

W: Let me help you
with that after lunch.`);
  assert.equal(
    r,
    `[Cellphone rings.]
W: Hi, Minho. Are you ready for tomorrow's club festival?
M: Almost! I just need to print out the poster for our booth.

W: Let me help you with that after lunch.`
  );
});

test('문장마다 일부러 줄을 나눈 대본은 그대로 둔다', () => {
  const t = `W: Good morning, everyone.\nWelcome to our school library.\nM: Thanks for having us!`;
  assert.equal(reflow(t), t);
  assert.equal(parseScript(t).length, 3);
});

test('화자 표기만 있는 줄, 안내문 항목, 한국어 해석', () => {
  assert.equal(reflow('M:\nHello, students. I am\nMr. Jackson.'), 'M: Hello, students. I am Mr. Jackson.');
  const notice = 'W: Here is the notice for\nthe trip.\nDate: Next Friday\nPlace: Main hall';
  assert.equal(reflow(notice), 'W: Here is the notice for the trip.\nDate: Next Friday\nPlace: Main hall');
  assert.equal(reflow('남: 안녕하세요, 학생 여러분. 저는\n영양사 잭슨입니다.'), '남: 안녕하세요, 학생 여러분. 저는 영양사 잭슨입니다.');
  assert.equal(reflow('W: Hi.\r\nM: Hello.'), 'W: Hi.\nM: Hello.');
});
