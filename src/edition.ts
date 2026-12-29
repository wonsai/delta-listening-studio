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
