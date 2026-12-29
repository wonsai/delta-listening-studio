/**
 * 완전 오프라인 Windows 버전 여부. 웹 버전 빌드에서는 항상 false입니다.
 * (desktop/vite.config.mjs가 VITE_EDITION=offline으로 빌드합니다)
 */
export const OFFLINE: boolean = import.meta.env.VITE_EDITION === 'offline';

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
  llmChooseModel: () => Promise<LlmStatus | { status: 'canceled' } | VaultError>;
  llmComplete: (req: {
    id: string;
    prompt: string;
    gbnf?: string;
    maxTokens?: number;
    temperature?: number;
  }) => Promise<{ status: 'done'; text: string } | { status: 'canceled' } | VaultError>;
  llmCancel: (id: string) => Promise<unknown>;
  onLlmProgress: (
    cb: (
      m:
        | { type: 'stage'; id: string; stage: 'loading' | 'generating' }
        | { type: 'progress'; id: string; tokens: number }
    ) => void
  ) => () => void;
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
