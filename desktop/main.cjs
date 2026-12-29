const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, safeStorage, session, utilityProcess } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const vault = require('./vault.cjs');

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

function llmModel() {
  const dev = !app.isPackaged && process.env.DELTA_LLM_MODEL;
  const s = readSettings();
  const file = dev || s.llmModelPath;
  if (!file || !fs.existsSync(file)) return null;
  return { file, verified: dev ? false : s.llmModelSha256 === RECOMMENDED_LLM.sha256 };
}

function llmStatus() {
  const m = llmModel();
  return {
    status: 'ok',
    model: m && { name: path.basename(m.file), bytes: fs.statSync(m.file).size, verified: m.verified },
    recommended: { name: RECOMMENDED_LLM.file, url: RECOMMENDED_LLM.page, bytes: RECOMMENDED_LLM.bytes },
  };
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
    stdio: 'ignore',
    env: { ...process.env, NODE_LLAMA_CPP_SKIP_DOWNLOAD: 'true' },
  });
  llm.proc = proc;
  llm.ready = new Promise((resolve, reject) => {
    proc.on('message', (m) => {
      if (m.type === 'ready') return resolve(proc);
      const job = llm.jobs.get(m.id);
      if (!job) return;
      if (m.type === 'stage' || m.type === 'progress') {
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

const sha256File = (file) =>
  new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file, { highWaterMark: 4 << 20 })
      .on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });

handle('llm:status', llmStatus);

handle('llm:chooseModel', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'AI 모델 파일(.gguf) 선택',
    filters: [{ name: 'AI 모델 (GGUF)', extensions: ['gguf'] }],
    properties: ['openFile', 'dontAddToRecent'],
  });
  if (r.canceled || !r.filePaths[0]) return { status: 'canceled' };
  const file = r.filePaths[0];
  const fd = fs.openSync(file, 'r');
  const magic = Buffer.alloc(4);
  fs.readSync(fd, magic, 0, 4, 0);
  fs.closeSync(fd);
  if (magic.toString('latin1') !== 'GGUF') {
    return { status: 'error', message: 'GGUF 형식의 AI 모델 파일이 아닙니다. 내려받기가 끝난 .gguf 파일을 골라 주세요.' };
  }
  const size = fs.statSync(file).size;
  // 권장 모델과 크기가 같을 때만 해시를 계산해 변조·손상 여부를 확인합니다.
  const sha = size === RECOMMENDED_LLM.bytes ? await sha256File(file) : '';
  stopLlm();
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), llmModelPath: file, llmModelSha256: sha }, null, 2));
  return llmStatus();
});

async function llmComplete(req) {
  const model = llmModel();
  if (!model) return { status: 'error', message: 'AI 모델 파일이 설정되지 않았습니다.' };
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

app.on('will-quit', stopLlm);

function createWindow(ses) {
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
      const r = await llmComplete({ id: 'self-test', prompt: 'Reply with one short English greeting.', maxTokens: 24, temperature: 0.2 });
      result.llm = r.status === 'done' ? { ok: r.text.trim().length > 0, text: r.text.trim() } : { ok: false, error: r.message || r.status };
    }
    const okAudio = (a) => a.seconds > 1 && a.peak > 0.05;
    result.ok =
      result.isolated && result.networkBlocked && okAudio(result.english) && okAudio(result.korean) &&
      (process.platform !== 'win32' || result.vaultRoundTrip === true) &&
      (!result.llm || result.llm.ok);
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
          label: '보기',
          submenu: [
            { role: 'zoomIn', label: '확대', accelerator: 'CmdOrCtrl+=' }, { role: 'zoomOut', label: '축소' },
            { role: 'resetZoom', label: '원래 크기' }, { role: 'togglefullscreen', label: '전체 화면' },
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
  });
}
