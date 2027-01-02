/**
 * 완전 오프라인 Windows 버전 여부. 웹 버전 빌드에서는 항상 false입니다.
 * (desktop/vite.config.mjs가 VITE_EDITION=offline으로 빌드합니다)
 */
export const OFFLINE: boolean = import.meta.env.VITE_EDITION === 'offline';

/**
 * 오프라인 버전에서 진행 상황·알림 문구를 다듬습니다.
 * 웹 버전의 "무료"(유료 API와 대비되는 말)는 설치형에서는 뜻이 없으므로,
 * 이 PC 안에서만 처리된다는 점이 드러나는 표현으로 바꿉니다.
 */
export function offlineWording(text: string): string {
  if (!OFFLINE || !text.includes('무료')) return text;
  return text
    .replace(/무료 (원어민|한국어) 음성 합성 중/g, '$1 음성을 이 PC 안에서 합성 중 · 외부 전송 없음')
    .replace(/무료 한국어 TTS 생성 중/g, '한국어 음성을 이 PC 안에서 생성 중 · 외부 전송 없음')
    .replace(/(?:브라우저 무료|무료 브라우저) /g, '내장 ')
    .replace(/무료 (원어민|한국어)/g, '내장 $1')
    .replace(/무료 /g, '내장 ');
}

/** desktop/preload.cjs가 노출하는 최소 기능 */
export interface DeltaDesktopApi {
  capabilities: () => Promise<{ windowsVault: boolean }>;
  saveProject: (req: {
    json: string;
    suggestedName: string;
    mode: 'windows' | 'password';
    password?: string;
  }) => Promise<{ status: 'saved'; fileName: string } | { status: 'canceled' } | VaultError>;
  openProject: () => Promise<OpenProjectResult>;
  unlockProject: (password: string) => Promise<OpenProjectResult>;
  /** 내장 AI(로컬 LLM) */
  llmStatus: () => Promise<LlmStatus>;
  llmComplete: (req: {
    id: string;
    prompt: string;
    gbnf?: string;
    maxTokens?: number;
    temperature?: number;
  }) => Promise<{ status: 'done'; text: string } | { status: 'canceled' } | VaultError>;
  llmCancel: (id: string) => Promise<unknown>;
  /** 응답이 없는 AI 엔진을 강제로 끝냅니다. */
  llmStop: () => Promise<unknown>;
  /** 처음 실행 안내 */
  tutorialSeen: () => Promise<boolean>;
  setTutorialSeen: () => Promise<unknown>;
  /** 프로그램에 들어 있는 사용 설명서를 별도 창으로 엽니다. */
  openManual: () => Promise<unknown>;
  /** 버그 신고·개선 요청: PC의 메일 프로그램을 열거나 주소를 복사합니다. */
  feedback: () => Promise<{ status: 'ok' | 'copied' | 'canceled' }>;
  onShowTutorial: (cb: () => void) => () => void;
  /** 고품질 영어 음성(오프라인 전용) */
  hqStatus: () => Promise<HqStatus>;
  hqSetEnabled: (on: boolean) => Promise<HqStatus>;
  hqSynthesize: (req: { id: string; inputIds: number[]; voice: string; maxSeconds: number }) => Promise<
    | { status: 'done'; pcm: Float32Array; sampleRate: number; complete: boolean }
    | { status: 'canceled' }
    | VaultError
  >;
  hqCancel: () => Promise<unknown>;
  hqDownload: () => Promise<HqStatus | { status: 'canceled' } | VaultError>;
  hqCancelDownload: () => Promise<unknown>;
  onHqProgress: (cb: (m: { type: 'stage' | 'progress'; id: string; stage?: 'loading'; tokens?: number }) => void) => () => void;
  onHqDownloadProgress: (cb: (p: { phase: 'download' | 'verify'; done: number; total: number }) => void) => () => void;
  /** 권장 AI 모델을 내려받습니다. 사용자가 버튼을 눌렀을 때만 호출합니다. */
  llmDownload: () => Promise<LlmStatus | { status: 'canceled' } | VaultError>;
  llmCancelDownload: () => Promise<unknown>;
  onLlmDownloadProgress: (cb: (p: { phase: 'download' | 'verify'; done: number; total: number }) => void) => () => void;
  onLlmProgress: (
    cb: (
      m:
        | { type: 'stage'; id: string; stage: 'loading' | 'generating' }
        | { type: 'progress'; id: string; tokens: number }
    ) => void
  ) => () => void;
}

export interface HqStatus {
  status: 'ok';
  /** 모델 파일이 이 PC에 있는지 */
  installed: boolean;
  /** 영어 음성을 고품질 엔진으로 합성할지 */
  enabled: boolean;
  bytes: number;
}

export interface LlmStatus {
  status: 'ok';
  /** 사용 중인 모델 파일. bundled는 설치할 때 함께 들어간 내장 모델, verified는 권장 모델과 일치함을 뜻합니다. */
  model: { name: string; bytes: number; verified: boolean; bundled: boolean } | null;
  recommended: { name: string; url: string; bytes: number };
}

export interface VaultError {
  status: 'error';
  message: string;
}

export type OpenProjectResult =
  | { status: 'opened'; json: string; fileName: string }
  | { status: 'password'; fileName: string }
  | { status: 'canceled' }
  | VaultError;

declare global {
  interface Window {
    deltaDesktop?: DeltaDesktopApi;
  }
}
