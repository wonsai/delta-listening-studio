const test = require('node:test');
const assert = require('node:assert/strict');
const vault = require('../vault.cjs');

const wrap = {
  encrypt: (s) => Buffer.from(`w:${s}`),
  decrypt: (b) => {
    if (!b.toString().startsWith('w:')) throw new Error('다른 계정');
    return b.toString().slice(2);
  },
};
const text = JSON.stringify({ items: [{ transcript: 'W: Secret exam line. 비밀 대본' }] });

for (const mode of ['password', 'windows']) {
  test(`${mode}: 왕복, 평문 미노출, 변조 감지`, async () => {
    const opts = { mode, password: '올바른-비밀번호', wrap };
    const buf = await vault.seal(text, opts);
    assert.equal(vault.modeOf(buf), mode);
    assert.ok(!buf.includes('Secret') && !buf.includes('대본'));
    assert.equal(await vault.open(buf, opts), text);
    for (const at of [40, buf.length - 1]) {
      const bad = Buffer.from(buf);
      bad[at] ^= 1;
      await assert.rejects(vault.open(bad, opts));
    }
  });
}
test('틀린 비밀번호와 짧은 비밀번호 거부', async () => {
  const buf = await vault.seal(text, { mode: 'password', password: 'correct horse' });
  await assert.rejects(vault.open(buf, { password: 'wrong horse' }), vault.VaultError);
  await assert.rejects(vault.seal(text, { mode: 'password', password: 'short' }), vault.VaultError);
});
test('다른 Windows 계정에서는 열리지 않음', async () => {
  const buf = await vault.seal(text, { mode: 'windows', wrap });
  const other = { decrypt: () => { throw new Error('DPAPI'); } };
  await assert.rejects(vault.open(buf, { wrap: other }), /Windows 계정/);
});
test('잘린 파일', async () => {
  const buf = await vault.seal(text, { mode: 'windows', wrap });
  assert.throws(() => vault.modeOf(buf.subarray(0, 30)), vault.VaultError);
  assert.equal(vault.isVault(Buffer.from('{"items":[]}')), false);
});
