// 화면 확인용: node test/shot.mjs <결과.png>  (글꼴·배율이 적용됐는지도 점검)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { _electron } = require('playwright-core');
const here = path.resolve(import.meta.dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-shot-'));
const app = await _electron.launch({ executablePath: require('electron'), args: [here, '--no-sandbox', `--user-data-dir=${profile}`] });
const page = await app.firstWindow();
await page.waitForLoadState('load');
await page.waitForTimeout(1500);
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  return {
    family: getComputedStyle(document.body).fontFamily.split(',')[0],
    loaded: document.fonts.check("16px 'Pretendard Variable'"),
    dpr: window.devicePixelRatio,
    inner: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
    smallest: Math.min(...[...document.querySelectorAll('body *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))),
  };
});
const zoom = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());
console.log(JSON.stringify({ ...info, zoom }));
assert.ok(info.loaded && /Pretendard/.test(info.family), '내장 글꼴이 적용되지 않았습니다.');
assert.ok(Math.abs(zoom - 1.15) < 0.01, `기본 배율: ${zoom}`);
assert.ok(info.smallest >= 11, `가장 작은 글자: ${info.smallest}px`);
assert.ok(info.scroll <= info.inner, `가로로 넘침: ${info.scroll} > ${info.inner}`);
if (process.argv[2]) fs.writeFileSync(process.argv[2], (await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'))), 'base64');
await app.evaluate(({ app: a }) => a.exit(0));
