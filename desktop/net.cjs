// 프로그램이 인터넷에 접속하는 유일한 통로입니다. (업데이트 확인·내려받기에만 씁니다)
// - 화면(렌더러)은 여전히 모든 통신이 차단되어 있고, 이 모듈은 메인 프로세스에서만 씁니다.
// - HTTPS만, 미리 정한 호스트로만 접속하며 요청에는 사용자의 대본·파일 내용을 싣지 않습니다.
// - 받은 파일은 호출한 쪽에서 SHA-256으로 검증합니다.
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

// 학교·기관의 보안 장비가 쓰는 인증서(Windows 인증서 저장소)도 신뢰합니다.
let caCache;
function trustedCa() {
  if (caCache === undefined) {
    try {
      caCache = [...tls.rootCertificates, ...tls.getCACertificates('system'), ...tls.getCACertificates('extra')];
    } catch {
      caCache = null;
    }
  }
  return caCache || undefined;
}

function proxyFor() {
  const p = process.env.HTTPS_PROXY || process.env.https_proxy;
  try {
    return p ? new URL(p) : null;
  } catch {
    return null;
  }
}

function connectViaProxy(proxy, host) {
  return new Promise((resolve, reject) => {
    const headers = { Host: `${host}:443` };
    if (proxy.username) {
      headers['Proxy-Authorization'] =
        'Basic ' + Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64');
    }
    const req = http.request({ host: proxy.hostname, port: proxy.port || 80, method: 'CONNECT', path: `${host}:443`, headers });
    req.setTimeout(30000, () => req.destroy(new Error('프록시 응답 없음')));
    req.on('error', reject);
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        return reject(Object.assign(new Error(`프록시가 접속을 거부했습니다 (${res.statusCode})`), { code: 'EPROXY' }));
      }
      resolve(socket);
    });
    req.end();
  });
}

/** 허용된 호스트로만 GET 요청을 보내고, 리다이렉트도 허용 목록 안에서만 따라갑니다. */
async function get(url, { hosts, headers = {}, signal, redirects = 5 }) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !hosts.some((re) => re.test(u.hostname))) {
    throw Object.assign(new Error(`허용되지 않은 주소입니다: ${u.hostname}`), { code: 'EHOST' });
  }
  const proxy = proxyFor();
  const socket = proxy ? await connectViaProxy(proxy, u.hostname) : undefined;
  const res = await new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: u.hostname,
        servername: u.hostname,
        path: u.pathname + u.search,
        method: 'GET',
        headers: { 'User-Agent': 'delta-studio-offline', Accept: '*/*', ...headers },
        ca: trustedCa(),
        socket,
        agent: false,
        signal,
      },
      resolve
    );
    req.setTimeout(45000, () => req.destroy(Object.assign(new Error('서버 응답이 없습니다'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });
  if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
    res.resume();
    if (redirects <= 0) throw new Error('리다이렉트가 너무 많습니다');
    // 다른 호스트로 넘어갈 때 Range 외의 부가 헤더는 넘기지 않습니다.
    const next = new URL(res.headers.location, u);
    return get(next.href, { hosts, headers: headers.Range ? { Range: headers.Range } : {}, signal, redirects: redirects - 1 });
  }
  return res;
}

async function getJson(url, { hosts, signal, maxBytes = 64 * 1024 }) {
  const res = await get(url, { hosts, signal });
  if (res.statusCode !== 200) {
    res.resume();
    throw Object.assign(new Error(`HTTP ${res.statusCode}`), { status: res.statusCode });
  }
  const chunks = [];
  let n = 0;
  for await (const c of res) {
    n += c.length;
    if (n > maxBytes) throw new Error('응답이 너무 큽니다');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const sha256File = (file, signal) =>
  new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file, { highWaterMark: 4 << 20, signal })
      .on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });

/**
 * 파일을 내려받아 크기와 SHA-256이 맞을 때만 dest로 옮깁니다.
 * 중단된 내려받기는 `${dest}.part`에서 이어받습니다.
 */
async function download({ url, hosts, dest, bytes, sha256, onProgress, signal }) {
  const part = `${dest}.part`;
  let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
  if (have > bytes) {
    fs.rmSync(part);
    have = 0;
  }
  for (let attempt = 0; have < bytes; attempt++) {
    const res = await get(url, { hosts, signal, headers: have ? { Range: `bytes=${have}-` } : {} });
    if (res.statusCode === 200 && have) {
      have = 0; // 서버가 이어받기를 지원하지 않으면 처음부터
    } else if (res.statusCode !== (have ? 206 : 200)) {
      res.resume();
      throw Object.assign(new Error(`내려받기 실패 (HTTP ${res.statusCode})`), { status: res.statusCode });
    }
    const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
    let last = 0;
    try {
      for await (const chunk of res) {
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        have += chunk.length;
        if (Date.now() - last > 250) {
          last = Date.now();
          onProgress?.({ phase: 'download', done: have, total: bytes });
        }
      }
    } catch (e) {
      // 도중에 끊기면 몇 번까지 이어받습니다.
      if (signal?.aborted || attempt >= 4) throw e;
    } finally {
      await new Promise((r) => out.end(r));
    }
    if (have > bytes) break;
  }
  if (have !== bytes) {
    fs.rmSync(part, { force: true });
    throw Object.assign(new Error('받은 파일의 크기가 다릅니다. 다시 시도해 주세요.'), { code: 'ESIZE' });
  }
  onProgress?.({ phase: 'verify', done: bytes, total: bytes });
  if ((await sha256File(part, signal)) !== sha256) {
    fs.rmSync(part, { force: true });
    throw Object.assign(new Error('받은 파일이 원본과 다릅니다(검증 실패). 다시 시도해 주세요.'), { code: 'EHASH' });
  }
  fs.renameSync(part, dest);
}

/** 사용자에게 보여 줄 한국어 오류 문구 */
function explain(e) {
  if (e?.name === 'AbortError' || e?.code === 'ABORT_ERR') return '취소했습니다.';
  const code = e?.code || '';
  if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH'].includes(code)) {
    return '인터넷에 연결할 수 없습니다. 연결 상태를 확인해 주세요.';
  }
  if (['ETIMEDOUT', 'ECONNRESET', 'EPIPE', 'EPROXY'].includes(code)) return '연결이 끊겼습니다. 잠시 뒤 다시 시도해 주세요.';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) {
    return '보안 연결(인증서)을 확인할 수 없습니다. 학교·기관 망에서 차단했을 수 있습니다.';
  }
  if (code === 'ENOSPC') return '디스크 공간이 부족합니다.';
  return e?.message || String(e);
}

module.exports = { download, getJson, sha256File, explain };
