// 프로젝트 파일 암호화 (.delta)
// 구조: MAGIC | 헤더 길이(u32le) | 헤더 JSON | AES-256-GCM 암호문. 헤더는 AAD로 함께 인증합니다.
const crypto = require('node:crypto');
const fs = require('node:fs');

const MAGIC = Buffer.from('DELTAVAULT1\n');
const SCRYPT = { N: 1 << 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

class VaultError extends Error {}

const deriveKey = (password, salt) =>
  new Promise((resolve, reject) =>
    crypto.scrypt(password.normalize('NFKC'), salt, 32, SCRYPT, (e, k) => (e ? reject(e) : resolve(k)))
  );

/** wrap: Windows 계정 보호(DPAPI)로 키를 감싸는 { encrypt(string)->Buffer, decrypt(Buffer)->string } */
async function seal(plaintext, { mode, password, wrap }) {
  const iv = crypto.randomBytes(12);
  let key;
  let header;
  if (mode === 'password') {
    if (!password || password.length < 8) throw new VaultError('비밀번호는 8자 이상이어야 합니다.');
    const salt = crypto.randomBytes(16);
    key = await deriveKey(password, salt);
    header = { mode, iv: iv.toString('base64'), salt: salt.toString('base64') };
  } else if (mode === 'windows') {
    if (!wrap) throw new VaultError('이 PC에서는 Windows 계정 암호화를 쓸 수 없습니다. 비밀번호 방식을 선택해 주세요.');
    key = crypto.randomBytes(32);
    header = { mode, iv: iv.toString('base64'), key: wrap.encrypt(key.toString('base64')).toString('base64') };
  } else {
    throw new VaultError('알 수 없는 저장 방식입니다.');
  }
  const head = Buffer.from(JSON.stringify(header));
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(head);
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  return Buffer.concat([MAGIC, len, head, body]);
}

function parse(buf) {
  const damaged = () => new VaultError('손상되었거나 지원하지 않는 프로젝트 파일입니다.');
  const start = MAGIC.length + 4;
  if (buf.length < start || !buf.subarray(0, MAGIC.length).equals(MAGIC)) throw damaged();
  const end = start + buf.readUInt32LE(MAGIC.length);
  if (end + 16 > buf.length) throw damaged();
  const head = buf.subarray(start, end);
  try {
    return { head, header: JSON.parse(head.toString('utf8')), body: buf.subarray(end) };
  } catch {
    throw damaged();
  }
}

const isVault = (buf) => buf.subarray(0, MAGIC.length).equals(MAGIC);
const modeOf = (buf) => parse(buf).header.mode;

async function open(buf, { password, wrap } = {}) {
  const { head, header, body } = parse(buf);
  let key;
  if (header.mode === 'password') {
    key = await deriveKey(password || '', Buffer.from(header.salt, 'base64'));
  } else {
    try {
      key = Buffer.from(wrap.decrypt(Buffer.from(header.key, 'base64')), 'base64');
    } catch {
      throw new VaultError('이 파일은 저장할 때 사용한 PC의 Windows 계정에서만 열 수 있습니다.');
    }
  }
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(header.iv, 'base64'));
    d.setAAD(head);
    d.setAuthTag(body.subarray(body.length - 16));
    return Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]).toString('utf8');
  } catch {
    throw new VaultError(
      header.mode === 'password' ? '비밀번호가 맞지 않거나 파일이 손상되었습니다.' : '파일이 손상되었거나 변조되었습니다.'
    );
  }
}

/** 저장 중 문제가 생겨도 기존 파일이 깨지지 않도록 임시 파일(암호문)에 쓴 뒤 교체합니다. */
function writeAtomic(file, data) {
  const tmp = `${file}.tmp`;
  try {
    fs.writeFileSync(tmp, data, { flush: true });
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

module.exports = { VaultError, seal, open, isVault, modeOf, writeAtomic };
