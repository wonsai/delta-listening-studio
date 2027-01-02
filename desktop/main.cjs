const { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, protocol, safeStorage, session, shell, utilityProcess } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const vault = require('./vault.cjs');
const net = require('./net.cjs');
const update = require('./update.cjs');
const { spawn } = require('node:child_process');

const ORIGIN = 'app://delta';
const APP_DIR = path.join(__dirname, 'app');
const MODELS_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'models')
  : path.join(__dirname, 'models');
const selfTestArg = process.argv.find((a) => a.startsWith('--self-test='));

// ── 네트워크 차단 1: Chromium 자체 통신과 모든 주소 해석을 끕니다.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// ── 네트워크 차단 2: 페이지가 스스로에게만 접속하도록 제한합니다.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml',
};

function serve(request) {
  const url = new URL(request.url);
  const notFound = () => new Response('Not found', { status: 404 });
  if (url.host !== 'delta') return notFound();
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return notFound();
  }
  const isModel = rel.startsWith('/models/');
  const base = isModel ? MODELS_DIR : APP_DIR;
  const file = path.resolve(base, `.${isModel ? rel.slice('/models'.length) : rel === '/' ? '/index.html' : rel}`);
  if (!file.startsWith(base + path.sep)) return notFound();
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return notFound();
  }
  if (!stat.isFile()) return notFound();
  return new Response(request.method === 'HEAD' ? null : Readable.toWeb(fs.createReadStream(file)), {
    headers: {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'content-length': String(stat.size),
      'content-security-policy': CSP,
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
      'cross-origin-resource-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
    },
  });
}

// ── 네트워크 차단 3: 그래도 나가려는 요청은 전부 취소합니다.
function lockSession(ses) {
  ses.webRequest.onBeforeRequest((details, cb) =>
    cb({ cancel: !/^(?:app:\/\/delta\/|blob:|data:|devtools:)/.test(details.url) })
  );
  ses.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setSpellCheckerEnabled(false); // 맞춤법 사전 다운로드 방지
}

const wrap = {
  encrypt: (s) => safeStorage.encryptString(s),
  decrypt: (b) => safeStorage.decryptString(b),
};
const windowsVault = () => process.platform === 'win32' && safeStorage.isEncryptionAvailable();

let win = null;
let locked = null; // 비밀번호 입력을 기다리는 파일
let allowClose = false;

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, arg) => {
    if (event.senderFrame !== win?.webContents.mainFrame || !event.senderFrame.url.startsWith(`${ORIGIN}/`)) {
      throw new Error('허용되지 않은 호출');
    }
    try {
      return await fn(arg);
    } catch (e) {
      return {
        status: 'error',
        message: e instanceof vault.VaultError ? e.message : `파일 작업에 실패했습니다. (${e.code || e.message})`,
      };
    }
  });
}

handle('vault:capabilities', () => ({ windowsVault: windowsVault() }));

handle('vault:save', async (req) => {
  const data = await vault.seal(String(req.json), {
    mode: req.mode,
    password: req.password,
    wrap: windowsVault() ? wrap : null,
  });
  const name = String(req.suggestedName).replace(/[\\/:*?"<>|]/g, '_');
  const r = await dialog.showSaveDialog(win, {
    title: '암호화하여 프로젝트 저장',
    defaultPath: path.join(app.getPath('documents'), `${name}.delta`),
    filters: [{ name: 'DELTA 암호화 프로젝트', extensions: ['delta'] }],
    properties: ['dontAddToRecent', 'showOverwriteConfirmation'],
  });
  if (r.canceled || !r.filePath) return { status: 'canceled' };
  vault.writeAtomic(r.filePath, data);
  return { status: 'saved', fileName: path.basename(r.filePath) };
});

handle('vault:open', async () => {
  locked = null;
  const r = await dialog.showOpenDialog(win, {
    title: '프로젝트 불러오기',
    filters: [{ name: 'DELTA 프로젝트', extensions: ['delta', 'json'] }],
    properties: ['openFile', 'dontAddToRecent'],
  });
  if (r.canceled || !r.filePaths[0]) return { status: 'canceled' };
  const fileName = path.basename(r.filePaths[0]);
  const buf = fs.readFileSync(r.filePaths[0]);
  if (!vault.isVault(buf)) return { status: 'opened', json: buf.toString('utf8'), fileName };
  if (vault.modeOf(buf) === 'password') {
    locked = { buf, fileName };
    return { status: 'password', fileName };
  }
  return { status: 'opened', json: await vault.open(buf, { wrap }), fileName };
});

handle('vault:unlock', async (password) => {
  if (!locked) return { status: 'canceled' };
  const { buf, fileName } = locked;
  const json = await vault.open(buf, { password: String(password) });
  locked = null;
  return { status: 'opened', json, fileName };
});

// ── 내장 AI(로컬 LLM): 사용자가 고른 모델 파일(.gguf)로 이 PC 안에서만 대본을 작성합니다.
const RECOMMENDED_LLM = require('./models.lock.json').llm;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const readSettings = () => {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
  } catch {
    return {};
  }
};
const llm = { proc: null, ready: null, jobs: new Map(), idle: null };

const writeSettings = (patch) => {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), ...patch }, null, 2));
};
// 설치할 때 함께 들어가는 내장 AI 모델
const BUNDLED_LLM = path.join(app.isPackaged ? process.resourcesPath : __dirname, 'llm', RECOMMENDED_LLM.file);

function llmModel() {
  const dev = !app.isPackaged && process.env.DELTA_LLM_MODEL;
  if (dev && fs.existsSync(dev)) return { file: dev, verified: false, bundled: false };
  // 지정된 AI 엔진(Gemma)만 씁니다. 다른 모델 파일을 고르는 기능은 없습니다.
  // 설치할 때 함께 들어간 모델, 그다음 프로그램에서 내려받은 모델. 둘 다 받을 때 SHA-256을 확인했으므로 크기만 봅니다.
  for (const file of [BUNDLED_LLM, downloadedLlm()]) {
    if (fs.existsSync(file) && fs.statSync(file).size === RECOMMENDED_LLM.bytes) return { file, verified: true, bundled: true };
  }
  return null;
}

// ── AI 모델 내려받기: 사용자가 버튼을 눌렀을 때만, 정해진 주소에서 받아 SHA-256으로 검증합니다.
const downloadedLlm = () => path.join(app.getPath('userData'), 'llm', RECOMMENDED_LLM.file);
const LLM_HOSTS = [/^huggingface\.co$/, /^[a-z0-9.-]+\.hf\.co$/];
const LLM_URL = `https://huggingface.co/${RECOMMENDED_LLM.repo}/resolve/${RECOMMENDED_LLM.revision}/${RECOMMENDED_LLM.file}`;
let llmDownload = null;

handle('llm:download', async () => {
  if (llmDownload) return { status: 'error', message: '이미 내려받는 중입니다.' };
  const dest = downloadedLlm();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const fsStat = await fs.promises.statfs(path.dirname(dest));
  const have = fs.existsSync(`${dest}.part`) ? fs.statSync(`${dest}.part`).size : 0;
  if (fsStat.bavail * fsStat.bsize + have < RECOMMENDED_LLM.bytes * 1.05) {
    return { status: 'error', message: `디스크 여유 공간이 부족합니다. ${(RECOMMENDED_LLM.bytes / 1e9).toFixed(1)}GB 이상 필요합니다.` };
  }
  llmDownload = new AbortController();
  try {
    await net.download({
      url: LLM_URL,
      hosts: LLM_HOSTS,
      dest,
      bytes: RECOMMENDED_LLM.bytes,
      sha256: RECOMMENDED_LLM.sha256,
      signal: llmDownload.signal,
      onProgress: (p) => {
        win?.webContents.send('llm:downloadProgress', p);
        win?.setProgressBar(p.phase === 'download' ? p.done / p.total : 2);
      },
    });
    return llmStatus();
  } catch (e) {
    if (llmDownload.signal.aborted) return { status: 'canceled' };
    return { status: 'error', message: `AI 모델을 받지 못했습니다. ${net.explain(e)} 받던 부분은 남아 있어 다시 누르면 이어서 받습니다.` };
  } finally {
    llmDownload = null;
    win?.setProgressBar(-1);
  }
});
handle('llm:cancelDownload', () => llmDownload?.abort());

// ── 고품질 영어 음성(Chatterbox Turbo): 모델은 사용자가 버튼을 눌렀을 때만 받고, 합성은 이 PC 안에서만 합니다.
const HQ = require('./models.lock.json').hqVoice;
const HQ_BYTES = HQ.files.reduce((n, f) => n + f.bytes, 0);
const HQ_VOICE_DIR = path.join(__dirname, 'voice-hq', 'voices').replace('app.asar', 'app.asar.unpacked');
const HQ_VOICES = new Set(['af_heart', 'af_bella', 'af_sarah', 'bf_emma', 'am_michael', 'am_adam', 'am_fenrir', 'am_puck', 'bm_george']);
const hqDirs = () => [path.join(app.isPackaged ? process.resourcesPath : __dirname, 'voice-hq-model'), path.join(app.getPath('userData'), 'voice-hq-model')];
const hqComplete = (dir) => HQ.files.every((f) => fs.existsSync(path.join(dir, f.path)) && fs.statSync(path.join(dir, f.path)).size === f.bytes);
const hqModelDir = () => hqDirs().find(hqComplete) || null;
const hq = { proc: null, ready: null, jobs: new Map(), idle: null, nextId: 1 };
let hqDownload = null;

function hqStatus() {
  const installed = Boolean(hqModelDir());
  return { status: 'ok', installed, enabled: installed && readSettings().hqVoice === true, bytes: HQ_BYTES };
}

function stopHq() {
  clearTimeout(hq.idle);
  hq.proc?.kill();
  hq.proc = null;
  hq.ready = null;
}

function startHq() {
  if (hq.ready) return hq.ready;
  const proc = utilityProcess.fork(path.join(__dirname, 'hq-worker.cjs'), [], { serviceName: 'DELTA Voice', stdio: 'ignore' });
  hq.proc = proc;
  hq.ready = new Promise((resolve, reject) => {
    proc.on('message', (m) => {
      if (m.type === 'ready') return resolve(proc);
      const job = hq.jobs.get(m.id);
      if (!job) return;
      if (m.type === 'stage' || m.type === 'progress') {
        win?.webContents.send('hq:progress', { ...m, id: job.clientId });
        return;
      }
      hq.jobs.delete(m.id);
      if (m.type === 'done') job.resolve({ status: 'done', pcm: m.pcm, sampleRate: m.sampleRate, complete: m.complete });
      else job.resolve(m.canceled ? { status: 'canceled' } : { status: 'error', message: `고품질 음성 오류: ${m.message}` });
    });
    proc.on('exit', (code) => {
      if (hq.proc === proc) {
        hq.proc = null;
        hq.ready = null;
      }
      const message = `고품질 음성 엔진이 중단되었습니다. 메모리가 부족할 수 있습니다. [코드 ${code}]`;
      reject(new Error(message));
      for (const job of hq.jobs.values()) job.resolve({ status: 'error', message });
      hq.jobs.clear();
    });
  });
  hq.ready.catch(() => {});
  return hq.ready;
}

handle('hq:status', hqStatus);
handle('hq:setEnabled', (on) => {
  writeSettings({ hqVoice: on === true });
  if (on !== true) stopHq();
  return hqStatus();
});

async function hqRun(req) {
  const modelDir = hqModelDir();
  if (!modelDir) return { status: 'error', message: '고품질 음성 모델이 설치되어 있지 않습니다.' };
  const ids = Array.isArray(req?.inputIds) ? req.inputIds : [];
  if (!HQ_VOICES.has(req?.voice) || ids.length === 0 || ids.length > 1000 || !ids.every((n) => Number.isInteger(n) && n >= 0 && n < 60000)) {
    return { status: 'error', message: '합성 요청이 올바르지 않습니다.' };
  }
  const maxSeconds = Math.max(4, Math.min(60, Number(req.maxSeconds) || 30));
  let proc;
  try {
    proc = await startHq();
  } catch (e) {
    return { status: 'error', message: e.message };
  }
  clearTimeout(hq.idle);
  const id = hq.nextId++;
  const result = await new Promise((resolve) => {
    hq.jobs.set(id, { resolve, clientId: String(req.id || '') });
    proc.postMessage({ type: 'synth', id, inputIds: ids, voice: req.voice, maxSeconds, modelDir, voiceDir: HQ_VOICE_DIR });
  });
  // 5분 동안 쓰지 않으면 메모리를 돌려줍니다.
  if (hq.jobs.size === 0) hq.idle = setTimeout(stopHq, 5 * 60 * 1000);
  return result;
}
handle('hq:synthesize', hqRun);
handle('hq:cancel', () => {
  for (const id of hq.jobs.keys()) hq.proc?.postMessage({ type: 'cancel', id });
});

handle('hq:download', async () => {
  if (hqDownload) return { status: 'error', message: '이미 내려받는 중입니다.' };
  const dir = hqDirs()[1];
  const stat = await fs.promises.statfs(app.getPath('userData'));
  if (stat.bavail * stat.bsize < HQ_BYTES * 1.1) {
    return { status: 'error', message: `디스크 여유 공간이 부족합니다. ${(HQ_BYTES / 1e9).toFixed(1)}GB 이상 필요합니다.` };
  }
  hqDownload = new AbortController();
  try {
    let before = 0;
    for (const f of HQ.files) {
      const dest = path.join(dir, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const ok = fs.existsSync(dest) && fs.statSync(dest).size === f.bytes && (await net.sha256File(dest)) === f.sha256;
      if (!ok) {
        fs.rmSync(dest, { force: true });
        await net.download({
          url: `https://huggingface.co/${HQ.repo}/resolve/${HQ.revision}/${f.path}`,
          hosts: LLM_HOSTS,
          dest,
          bytes: f.bytes,
          sha256: f.sha256,
          signal: hqDownload.signal,
          onProgress: (p) => {
            const done = before + p.done;
            win?.webContents.send('hq:downloadProgress', { phase: p.phase, done, total: HQ_BYTES });
            win?.setProgressBar(done / HQ_BYTES);
          },
        });
      }
      before += f.bytes;
    }
    writeSettings({ hqVoice: true });
    return hqStatus();
  } catch (e) {
    if (hqDownload.signal.aborted) return { status: 'canceled' };
    return { status: 'error', message: `고품질 음성을 받지 못했습니다. ${net.explain(e)} 받던 부분은 남아 있어 다시 누르면 이어서 받습니다.` };
  } finally {
    hqDownload = null;
    win?.setProgressBar(-1);
  }
});
handle('hq:cancelDownload', () => hqDownload?.abort());

function llmStatus() {
  const m = llmModel();
  return {
    status: 'ok',
    model: m && { name: path.basename(m.file), bytes: fs.statSync(m.file).size, verified: m.verified, bundled: m.bundled },
    recommended: { name: RECOMMENDED_LLM.file, url: RECOMMENDED_LLM.page, bytes: RECOMMENDED_LLM.bytes },
  };
}

const llmStats = { loadStart: 0, loadSeconds: null, genStart: 0, firstTokenSeconds: null, tokens: 0, tokensPerSecond: null };

/** 느리거나 멈출 때 원인을 가리기 위한 정보. 대본이나 파일 내용은 들어가지 않습니다. */
function diagnostics() {
  const os = require('node:os');
  const cpus = os.cpus();
  const gb = (n) => `${(n / 1024 ** 3).toFixed(1)}GB`;
  const num = (v, unit) => (v == null ? '기록 없음' : `${v.toFixed(1)}${unit}`);
  const model = llmModel();
  let disk = '';
  try {
    const st = fs.statfsSync(app.getPath('userData'));
    disk = gb(st.bavail * st.bsize);
  } catch {}
  let power = '';
  try {
    power = require('electron').powerMonitor.isOnBatteryPower() ? '배터리 사용 중' : '전원 연결됨';
  } catch {}
  return [
    `DELTA 출제스튜디오 오프라인 ${app.getVersion()}`,
    `Windows: ${os.release()} · 프로그램 ${process.arch}${app.runningUnderARM64Translation ? ' (ARM PC에서 변환 실행 중: 매우 느릴 수 있음)' : ''}`,
    `CPU: ${cpus[0]?.model || '?'} · 논리 코어 ${cpus.length}개`,
    `메모리: 전체 ${gb(os.totalmem())} · 지금 남은 양 ${gb(os.freemem())}`,
    `디스크 여유: ${disk || '?'} · 전원: ${power || '?'}`,
    `AI 모델: ${model ? `${path.basename(model.file)} (${model.bundled ? '설치 폴더' : '사용자 폴더'})` : '없음'}`,
    `AI 모델 불러오기: ${num(llmStats.loadSeconds, '초')}`,
    `AI 첫 글자까지: ${num(llmStats.firstTokenSeconds, '초')} · 작성 속도: ${num(llmStats.tokensPerSecond, '토큰/초')} (마지막 작업 ${llmStats.tokens}토큰)`,
    `고품질 음성: ${hqModelDir() ? (readSettings().hqVoice === true ? '켜짐' : '꺼짐') : '설치 안 됨'}`,
  ].join('\n');
}

function stopLlm() {
  clearTimeout(llm.idle);
  llm.proc?.kill();
  llm.proc = null;
  llm.ready = null;
}

function startLlm() {
  if (llm.ready) return llm.ready;
  const proc = utilityProcess.fork(path.join(__dirname, 'llm-worker.mjs'), [], {
    serviceName: 'DELTA AI',
    stdio: process.env.DELTA_DEBUG ? 'inherit' : 'ignore',
    env: { ...process.env, NODE_LLAMA_CPP_SKIP_DOWNLOAD: 'true' },
  });
  llm.proc = proc;
  llm.ready = new Promise((resolve, reject) => {
    proc.on('message', (m) => {
      if (m.type === 'ready') return resolve(proc);
      const job = llm.jobs.get(m.id);
      if (!job) return;
      if (m.type === 'stage' || m.type === 'progress') {
        // 진단용 기록: 모델을 불러오는 데 걸린 시간과 작성 속도(토큰/초)
        const now = Date.now();
        if (m.type === 'stage' && m.stage === 'loading') llmStats.loadStart = now;
        else if (m.type === 'stage') {
          if (llmStats.loadStart) llmStats.loadSeconds = (now - llmStats.loadStart) / 1000;
          llmStats.loadStart = 0;
          llmStats.genStart = now;
          llmStats.firstTokenSeconds = null;
        } else {
          llmStats.firstTokenSeconds ??= (now - llmStats.genStart) / 1000;
          llmStats.tokens = m.tokens;
          llmStats.tokensPerSecond = m.tokens / Math.max(0.1, (now - llmStats.genStart) / 1000);
        }
        win?.webContents.send('llm:progress', m);
      } else {
        llm.jobs.delete(m.id);
        if (m.type === 'done') job.resolve({ status: 'done', text: m.text });
        else job.resolve(m.aborted ? { status: 'canceled' } : { status: 'error', message: `AI 실행 오류: ${m.message}` });
      }
    });
    proc.on('exit', (code) => {
      if (llm.proc === proc) {
        llm.proc = null;
        llm.ready = null;
      }
      const message =
        'AI 엔진이 중단되었습니다. 메모리가 부족하거나 모델 파일이 손상되었을 수 있습니다.' +
        (process.platform === 'win32' ? ' (Windows에서 계속되면 "Microsoft Visual C++ 재배포 가능 패키지"가 필요할 수 있습니다)' : '') +
        ` [코드 ${code}]`;
      reject(new Error(message));
      for (const job of llm.jobs.values()) job.resolve({ status: 'error', message });
      llm.jobs.clear();
    });
  });
  llm.ready.catch(() => {});
  return llm.ready;
}

handle('llm:status', llmStatus);

async function llmComplete(req) {
  const model = llmModel();
  if (!model) return { status: 'error', message: 'AI 엔진이 설치되어 있지 않습니다. 시작 화면의 [AI 모드]에서 먼저 내려받아 주세요.' };
  clearTimeout(llm.idle);
  let proc;
  try {
    proc = await startLlm();
  } catch (e) {
    return { status: 'error', message: e.message };
  }
  const id = String(req.id);
  const result = await new Promise((resolve) => {
    llm.jobs.set(id, { resolve });
    proc.postMessage({
      type: 'run',
      id,
      modelPath: model.file,
      prompt: String(req.prompt),
      gbnf: req.gbnf ? String(req.gbnf) : '',
      maxTokens: Math.min(2000, Math.max(16, Number(req.maxTokens) || 600)),
      temperature: Math.min(1.5, Math.max(0, Number(req.temperature) || 0.8)),
    });
  });
  // 모델이 메모리를 3GB쯤 쓰므로, 한동안 쓰지 않으면 내려놓습니다.
  clearTimeout(llm.idle);
  if (llm.jobs.size === 0) llm.idle = setTimeout(stopLlm, 5 * 60 * 1000);
  return result;
}
handle('llm:complete', llmComplete);

handle('llm:cancel', (id) => {
  llm.proc?.postMessage({ type: 'abort', id: String(id) });
  return { status: 'ok' };
});

// 처음 실행 안내를 봤는지 기억합니다.
handle('app:tutorialSeen', () => readSettings().tutorialSeen === true);
handle('app:setTutorialSeen', () => {
  writeSettings({ tutorialSeen: true });
  return true;
});

// 응답이 없는 AI 엔진을 강제로 끝냅니다. 대기 중이던 요청은 오류로 돌아갑니다.
handle('llm:stop', () => {
  stopLlm();
  return { status: 'ok' };
});

app.on('will-quit', stopLlm);
app.on('will-quit', () => stopHq());

// ── 업데이트: 프로그램이 인터넷에 접속하는 유일한 기능입니다. 대본 등 사용자 자료는 보내지 않습니다.
const upd = { busy: false };
const autoCheckEnabled = () => readSettings().autoUpdateCheck !== false;

// 화면 배율: Windows에서 글자가 작게 보이지 않도록 기본값을 115%로 두고, 바꾼 값은 다음 실행에도 유지합니다.
const ZOOM_DEFAULT = 1.15;
const ZOOM_STEP = 0.1;
const clampZoom = (z) => Math.min(1.8, Math.max(0.8, Math.round(z * 100) / 100));
const currentZoom = () => {
  const z = Number(readSettings().zoom);
  return Number.isFinite(z) ? clampZoom(z) : ZOOM_DEFAULT;
};
const setZoom = (z) => {
  const zoom = clampZoom(z);
  writeSettings({ zoom });
  for (const w of BrowserWindow.getAllWindows()) w.webContents.setZoomFactor(zoom);
};

function showProgress(text, fraction) {
  if (!win) return;
  win.setProgressBar(fraction == null ? -1 : Math.min(1, Math.max(0, fraction)));
  win.setTitle(text ? `DELTA 출제스튜디오 오프라인 - ${text}` : 'DELTA 출제스튜디오 오프라인');
}

async function checkForUpdate({ manual }) {
  if (upd.busy) return;
  upd.busy = true;
  try {
    let info;
    try {
      info = update.validateManifest(await net.getJson(update.MANIFEST_URL, { hosts: update.HOSTS }));
    } catch (e) {
      if (manual) {
        await dialog.showMessageBox(win, {
          type: 'info',
          title: '업데이트 확인',
          message: e.status === 404 ? '배포된 업데이트가 없습니다.' : '업데이트를 확인하지 못했습니다.',
          detail: e.status === 404 ? `현재 버전 ${app.getVersion()}` : net.explain(e),
        });
      }
      return;
    }
    if (!update.isNewer(info.version, app.getVersion())) {
      if (manual) {
        await dialog.showMessageBox(win, { type: 'info', title: '업데이트 확인', message: `최신 버전입니다. (${app.getVersion()})` });
      }
      return;
    }
    const ask = await dialog.showMessageBox(win, {
      type: 'info',
      title: '업데이트',
      message: `새 버전 ${info.version}이 있습니다. (현재 ${app.getVersion()})`,
      detail: `${info.notes ? `${info.notes}\n\n` : ''}설치 파일(${Math.round(info.bytes / 1e6)}MB)을 내려받습니다. 내려받는 동안 계속 작업할 수 있습니다.`,
      buttons: ['지금 업데이트', '나중에'],
      defaultId: 0,
      cancelId: 1,
    });
    if (ask.response !== 0) return;

    const dir = path.join(app.getPath('temp'), 'delta-studio-update');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, info.file);
    try {
      if (!(fs.existsSync(dest) && (await net.sha256File(dest)) === info.sha256)) {
        fs.rmSync(dest, { force: true });
        await net.download({
          url: info.url,
          hosts: update.HOSTS,
          dest,
          bytes: info.bytes,
          sha256: info.sha256,
          onProgress: (p) =>
            showProgress(p.phase === 'verify' ? '업데이트 파일 검증 중' : `업데이트 내려받는 중 ${Math.floor((p.done / p.total) * 100)}%`, p.done / p.total),
        });
      }
    } catch (e) {
      showProgress('', null);
      await dialog.showMessageBox(win, { type: 'error', title: '업데이트', message: '업데이트를 내려받지 못했습니다.', detail: net.explain(e) });
      return;
    }
    showProgress('', null);
    const go = await dialog.showMessageBox(win, {
      type: 'question',
      title: '업데이트',
      message: `버전 ${info.version} 설치를 시작할까요?`,
      detail: '프로그램이 닫히고 설치 창이 열립니다. 저장하지 않은 작업은 사라지므로, 먼저 [암호화 저장]과 MP3 저장을 해 주세요.',
      buttons: ['지금 설치', '나중에'],
      defaultId: 1,
      cancelId: 1,
    });
    if (go.response !== 0) return;
    spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
    allowClose = true;
    app.quit();
  } finally {
    upd.busy = false;
  }
}


// ── 사용 설명서: 프로그램에 들어 있는 페이지를 별도 창으로 엽니다. (외부 통신·저장 없음)
let manualWin = null;
let appSession = null;
function openManual() {
  if (manualWin && !manualWin.isDestroyed()) {
    manualWin.show();
    manualWin.focus();
    return;
  }
  manualWin = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 640,
    minHeight: 480,
    title: 'DELTA 출제스튜디오 오프라인 사용 설명서',
    backgroundColor: '#F5F7FA',
    autoHideMenuBar: true,
    webPreferences: {
      session: appSession,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  manualWin.setMenuBarVisibility(false);
  const wc = manualWin.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => {
    if (!e.url.startsWith(`${ORIGIN}/manual/`)) e.preventDefault();
  });
  manualWin.on('closed', () => {
    manualWin = null;
  });
  void manualWin.loadURL(`${ORIGIN}/manual/manual.html`);
}
handle('app:openManual', () => openManual());

// ── 버그 신고 · 개선 요청: PC의 메일 프로그램을 열 뿐, 이 프로그램이 직접 보내지 않습니다.
// 메일에는 버전과 Windows 정보만 미리 적고, 대본이나 파일 내용은 넣지 않습니다.
const FEEDBACK_EMAIL = 'wonsanggo@gmail.com';
async function openFeedback() {
  const r = await dialog.showMessageBox(win, {
    type: 'question',
    title: '버그 신고 · 개선 요청',
    message: '버그 신고 · 개선 요청',
    detail:
      `받는 주소: ${FEEDBACK_EMAIL}\n\n` +
      '[메일 쓰기]를 누르면 이 PC의 메일 프로그램이 열립니다. 메일 프로그램이 없으면 [주소 복사]를 눌러 쓰시는 메일에 붙여 넣어 주세요.\n\n' +
      '· 프로그램은 버전 정보만 미리 적어 두며, 대본이나 파일 내용은 넣지 않습니다.\n' +
      '· 시험 대본이나 문항 내용은 메일에 적지 말아 주세요.',
    buttons: ['메일 쓰기', '주소 복사', '취소'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  });
  if (r.response === 1) {
    clipboard.writeText(FEEDBACK_EMAIL);
    return { status: 'copied' };
  }
  if (r.response !== 0) return { status: 'canceled' };
  const subject = `[DELTA 출제스튜디오 오프라인 ${app.getVersion()}] 버그 신고 / 개선 요청`;
  const body = [
    '구분: (버그 신고 / 개선 요청)',
    '',
    '어떤 화면에서 무엇을 했을 때, 어떻게 되었는지 적어 주세요.',
    '',
    '',
    '────────',
    `프로그램 버전: ${app.getVersion()}`,
    `Windows: ${require('node:os').release()} (${process.arch})`,
    '※ 시험 대본이나 문항 내용은 적지 말아 주세요.',
  ].join('\r\n');
  try {
    await shell.openExternal(`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
    return { status: 'ok' };
  } catch {
    clipboard.writeText(FEEDBACK_EMAIL);
    return { status: 'copied' };
  }
}
handle('app:feedback', openFeedback);

function createWindow(ses) {
  appSession = ses;
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    show: !selfTestArg,
    backgroundColor: '#F5F7FA',
    autoHideMenuBar: true,
    webPreferences: {
      session: ses,
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
      devTools: !app.isPackaged,
      backgroundThrottling: false,
    },
  });
  const wc = win.webContents;
  wc.on('did-finish-load', () => wc.setZoomFactor(currentZoom()));
  // 마우스 휠·터치 확대는 저장되지 않아 혼란스러우므로 메뉴와 단축키로만 조절합니다.
  wc.setVisualZoomLevelLimits(1, 1).catch(() => {});
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => {
    if (!e.url.startsWith(`${ORIGIN}/`)) e.preventDefault();
  });
  // 작업 중 닫기: 브라우저와 달리 기본 확인 창이 없으므로 직접 묻습니다.
  wc.on('will-prevent-unload', (e) => {
    const leave = allowClose || dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['계속 작업', '저장하지 않고 닫기'],
      defaultId: 0,
      cancelId: 0,
      title: '저장 확인',
      message: '저장하지 않은 대본과 음원은 사라집니다.',
      detail: '이 프로그램은 자동 저장을 하지 않습니다. 필요한 작업은 [암호화 저장]과 MP3 저장을 먼저 해 주세요.',
    }) === 1;
    if (leave) e.preventDefault();
  });
  win.on('closed', () => (win = null));
  return win.loadURL(`${ORIGIN}/`);
}

async function runSelfTest() {
  const out = selfTestArg.slice('--self-test='.length);
  let result;
  try {
    result = await win.webContents.executeJavaScript('window.__deltaSelfTest()');
    result.windowsVault = windowsVault();
    if (result.windowsVault) {
      const sealed = await vault.seal('점검', { mode: 'windows', wrap });
      result.vaultRoundTrip = (await vault.open(sealed, { wrap })) === '점검';
    }
    // AI 모델을 지정해 둔 경우에만 내장 AI도 점검합니다.
    if (llmModel()) {
      const t0 = Date.now();
      const r = await llmComplete({ id: 'self-test', prompt: 'Reply with one short English greeting.', maxTokens: 24, temperature: 0.2 });
      result.llm = r.status === 'done' ? { ok: r.text.trim().length > 0, text: r.text.trim(), seconds: (Date.now() - t0) / 1000 } : { ok: false, error: r.message || r.status };
      // 실제 대본 생성과 같은 형식 제한(문법)을 걸어, 걸리는 시간도 함께 기록합니다.
      if (result.llm.ok) {
        const line = '[^\\n]+';
        const t1 = Date.now();
        const g = await llmComplete({
          id: 'self-test-2',
          prompt: 'You write scripts for English listening tests. Write ONE dialogue between a woman and a man about choosing a club at school. Every line starts with "W: " or "M: ". Write 6 lines, about 80 words in total.',
          gbnf: `root ::= a b a b a b\na ::= "W: " ${line} "\\n"\nb ::= "M: " ${line} "\\n"`,
          maxTokens: 220,
          temperature: 0.8,
        });
        result.llmScript = g.status === 'done' ? { ok: /^W: /.test(g.text), seconds: (Date.now() - t1) / 1000, words: g.text.split(/\s+/).length, text: g.text.slice(0, 200) } : { ok: false, error: g.message || g.status };
        result.llm.ok = result.llmScript.ok;
      }
    }
    // 고품질 음성 모델이 있는 경우에만 그 엔진도 점검합니다. ("Hi, Mike. Are you still looking?")
    if (hqModelDir()) {
      const r = await hqRun({ id: 'self-test', voice: 'af_heart', maxSeconds: 20, inputIds: [17250, 11, 4995, 13, 4231, 345, 991, 2045, 30, 50256, 50256] });
      result.hqVoice =
        r.status === 'done'
          ? { ok: r.complete && r.pcm.length > 24000 && r.pcm.some((v) => Math.abs(v) > 0.05), seconds: +(r.pcm.length / r.sampleRate).toFixed(1) }
          : { ok: false, error: r.message || r.status };
    }
    result.diagnostics = diagnostics().split('\n');
    const okAudio = (a) => a.seconds > 1 && a.peak > 0.05;
    result.ok =
      result.isolated && result.networkBlocked && okAudio(result.english) && okAudio(result.korean) &&
      (process.platform !== 'win32' || result.vaultRoundTrip === true) &&
      (!result.llm || result.llm.ok) &&
      (!result.hqVoice || result.hqVoice.ok);
  } catch (e) {
    result = { ok: false, error: String((e && e.stack) || e) };
  }
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  allowClose = true;
  app.exit(result.ok ? 0 : 1);
}

if (!selfTestArg && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: '편집',
          submenu: [
            { role: 'undo', label: '실행 취소' }, { role: 'redo', label: '다시 실행' }, { type: 'separator' },
            { role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' },
            { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' },
          ],
        },
        {
          label: '도움말',
          submenu: [
            { label: '사용 설명서', accelerator: 'F1', click: () => openManual() },
            { label: '사용법 다시 보기', click: () => win?.webContents.send('app:showTutorial') },
            { label: '버그 신고 · 개선 요청...', click: () => void openFeedback() },
            { type: 'separator' },
            { label: '업데이트 확인...', enabled: app.isPackaged, click: () => void checkForUpdate({ manual: true }) },
            {
              label: '시작할 때 업데이트 자동 확인 (인터넷 사용)',
              type: 'checkbox',
              checked: autoCheckEnabled(),
              click: (item) => writeSettings({ autoUpdateCheck: item.checked }),
            },
            { type: 'separator' },
            {
              label: '진단 정보 (느리거나 멈출 때)',
              click: async () => {
                const text = diagnostics();
                const r = await dialog.showMessageBox(win, {
                  type: 'info',
                  title: '진단 정보',
                  message: '이 PC의 실행 환경',
                  detail: `${text}\n\n대본이나 파일 내용은 들어 있지 않습니다. AI 대본 생성을 한 번 실행한 뒤에 보면 속도가 함께 표시됩니다.`,
                  buttons: ['복사', '닫기'],
                  defaultId: 0,
                  cancelId: 1,
                });
                if (r.response === 0) clipboard.writeText(text);
              },
            },
            {
              label: '버전 정보',
              click: () =>
                void dialog.showMessageBox(win, {
                  type: 'info',
                  title: '버전 정보',
                  message: `DELTA 출제스튜디오 오프라인 ${app.getVersion()}`,
                  detail:
                    '대본 작성, 음성 합성, AI 대본 생성은 모두 이 PC 안에서만 실행됩니다.\n인터넷은 업데이트 확인과 내려받기에만 쓰며, 그때도 대본이나 파일 내용은 보내지 않습니다.',
                }),
            },
          ],
        },
        {
          label: '보기',
          submenu: [
            { label: '글자 크게', accelerator: 'CmdOrCtrl+=', click: () => setZoom(currentZoom() + ZOOM_STEP) },
            { label: '글자 작게', accelerator: 'CmdOrCtrl+-', click: () => setZoom(currentZoom() - ZOOM_STEP) },
            { label: '기본 크기', accelerator: 'CmdOrCtrl+0', click: () => setZoom(ZOOM_DEFAULT) },
            { type: 'separator' },
            { role: 'togglefullscreen', label: '전체 화면' },
          ],
        },
      ])
    );
    // "persist:"가 없는 파티션은 메모리에만 존재하므로 대본·미리듣기·캐시가 디스크에 남지 않습니다.
    const ses = session.fromPartition('delta-memory-only', { cache: false });
    lockSession(ses);
    lockSession(session.defaultSession);
    ses.protocol.handle('app', serve);
    await createWindow(ses);
    if (selfTestArg) await runSelfTest();
    else if (app.isPackaged && autoCheckEnabled()) setTimeout(() => void checkForUpdate({ manual: false }), 8000);
  });
}
