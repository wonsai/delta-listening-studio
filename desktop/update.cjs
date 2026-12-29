// 업데이트 확인. GitHub 릴리스의 latest.json을 읽어 새 버전이 있으면 설치 파일을 받아 검증합니다.
// 설치 파일 주소는 응답에 적힌 주소를 쓰지 않고, 정해진 저장소 주소에 버전과 파일 이름을 넣어 만듭니다.
const REPO = 'wonsai/delta-listening-studio';
const HOSTS = [/^github\.com$/, /\.githubusercontent\.com$/];
const MANIFEST_URL = `https://github.com/${REPO}/releases/latest/download/latest.json`;

const parse = (v) => {
  const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v));
  return m ? m.slice(1).map(Number) : null;
};

function isNewer(candidate, current) {
  const a = parse(candidate);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** 형식이 조금이라도 다르면 받아들이지 않습니다. */
function validateManifest(m) {
  if (!m || typeof m !== 'object') throw new Error('업데이트 정보 형식이 올바르지 않습니다.');
  const version = String(m.version || '');
  if (!parse(version)) throw new Error('업데이트 정보의 버전이 올바르지 않습니다.');
  const file = `DELTA-Studio-Offline-Setup-${version}.exe`;
  if (m.file !== file) throw new Error('업데이트 파일 이름이 올바르지 않습니다.');
  if (!Number.isSafeInteger(m.bytes) || m.bytes < 50e6 || m.bytes > 2e9) throw new Error('업데이트 파일 크기가 올바르지 않습니다.');
  if (!/^[0-9a-f]{64}$/.test(String(m.sha256 || ''))) throw new Error('업데이트 파일의 검증값이 올바르지 않습니다.');
  return {
    version,
    file,
    bytes: m.bytes,
    sha256: m.sha256,
    notes: String(m.notes || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 600),
    url: `https://github.com/${REPO}/releases/download/offline-v${version}/${file}`,
  };
}

module.exports = { REPO, HOSTS, MANIFEST_URL, isNewer, validateManifest };
