const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, safeStorage, session } = require('electron');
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
    const okAudio = (a) => a.seconds > 1 && a.peak > 0.05;
    result.ok =
      result.isolated && result.networkBlocked && okAudio(result.english) && okAudio(result.korean) &&
      (process.platform !== 'win32' || result.vaultRoundTrip === true);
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
