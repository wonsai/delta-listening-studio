const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isNewer, validateManifest } = require('../update.cjs');
const net = require('../net.cjs');

const ok = { version: '1.3.0', file: 'DELTA-Studio-Offline-Setup-1.3.0.exe', bytes: 650000000, sha256: 'a'.repeat(64), notes: '개선' };

test('버전 비교: 더 높은 버전만 업데이트로 본다(낮추기 방지)', () => {
  assert.equal(isNewer('1.2.1', '1.2.0'), true);
  assert.equal(isNewer('1.10.0', '1.9.9'), true);
  assert.equal(isNewer('1.2.0', '1.2.0'), false);
  assert.equal(isNewer('1.1.9', '1.2.0'), false);
  assert.equal(isNewer('2.0', '1.2.0'), false);
  assert.equal(isNewer('1.2.0-beta', '1.1.0'), false);
});

test('업데이트 정보 검증', () => {
  const m = validateManifest(ok);
  assert.equal(m.url, 'https://github.com/wonsai/delta-listening-studio/releases/download/offline-v1.3.0/DELTA-Studio-Offline-Setup-1.3.0.exe');
  // 응답이 다른 주소나 파일을 가리켜도 무시되거나 거부된다
  assert.equal(validateManifest({ ...ok, url: 'https://evil.example/x.exe' }).url, m.url);
  for (const bad of [
    { ...ok, file: 'evil.exe' },
    { ...ok, file: '../DELTA-Studio-Offline-Setup-1.3.0.exe' },
    { ...ok, version: '1.3' },
    { ...ok, sha256: 'xyz' },
    { ...ok, bytes: 10 },
    { ...ok, bytes: 3e9 },
    null,
    'text',
  ]) {
    assert.throws(() => validateManifest(bad));
  }
});

test('허용 목록 밖의 주소와 http는 접속하지 않는다', async () => {
  const hosts = [/^github\.com$/];
  await assert.rejects(net.getJson('https://example.com/latest.json', { hosts }), { code: 'EHOST' });
  await assert.rejects(net.getJson('http://github.com/latest.json', { hosts }), { code: 'EHOST' });
  await assert.rejects(net.getJson('https://github.com.evil.test/latest.json', { hosts }), { code: 'EHOST' });
});

// 실제 내려받기(리다이렉트, 이어받기, 검증). 인터넷이 필요하므로 DELTA_NET_TEST=1일 때만 실행합니다.
test('내려받기: 이어받기와 SHA-256 검증', { skip: !process.env.DELTA_NET_TEST }, async () => {
  const lock = require('../models.lock.json').models.find((m) => m.files.some((f) => f.path.includes('voices/')));
  const f = lock.files.find((x) => x.path.includes('voices/'));
  const url = `https://huggingface.co/${lock.repo}/resolve/${lock.revision}/${f.path}`;
  const hosts = [/^huggingface\.co$/, /\.hf\.co$/];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'delta-net-'));
  const dest = path.join(dir, 'voice.bin');
  const bytes = fs.statSync(path.join(__dirname, '..', 'models', lock.dir, f.path)).size;
  await net.download({ url, hosts, dest, bytes, sha256: f.sha256 });
  assert.equal(fs.statSync(dest).size, bytes);
  // 앞부분만 받은 상태에서 이어받기
  fs.writeFileSync(`${dest}2.part`, fs.readFileSync(dest).subarray(0, 1000));
  await net.download({ url, hosts, dest: `${dest}2`, bytes, sha256: f.sha256 });
  assert.equal(await net.sha256File(`${dest}2`), f.sha256);
  // 검증값이 다르면 파일을 남기지 않는다
  await assert.rejects(net.download({ url, hosts, dest: `${dest}3`, bytes, sha256: '0'.repeat(64) }), { code: 'EHASH' });
  assert.equal(fs.existsSync(`${dest}3`), false);
  assert.equal(fs.existsSync(`${dest}3.part`), false);
});
