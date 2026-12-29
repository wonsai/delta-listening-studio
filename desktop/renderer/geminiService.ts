/**
 * 오프라인 버전용 대체 모듈. src/services/geminiService.ts(외부 AI 통신) 대신 묶이므로
 * 프로그램 안에는 Gemini 통신 코드가 들어가지 않습니다.
 * 대본 생성만 내장 AI(로컬 LLM)로 대신합니다.
 */
import type * as Web from '../../src/services/geminiService';
import { generateAudioScriptsLocally } from './localScripts';

const unavailable = async (): Promise<never> => {
  throw new Error('오프라인 버전에서는 문항 자동 출제를 지원하지 않습니다.');
};

export const getSavedApiKey: typeof Web.getSavedApiKey = () => '';
export const saveApiKey: typeof Web.saveApiKey = () => undefined;
export const hydratePersistedApiKey: typeof Web.hydratePersistedApiKey = async () => '';
export const hydrateModelPreference: typeof Web.hydrateModelPreference = async () => '';
export const generateListeningItems: typeof Web.generateListeningItems = unavailable;
export const refineSingleItem: typeof Web.refineSingleItem = unavailable;
export const auditAndFixListeningItem: typeof Web.auditAndFixListeningItem = unavailable;
export const generateAudioScriptsOnly: typeof Web.generateAudioScriptsOnly = (_apiKey, req, onStatus, signal) =>
  generateAudioScriptsLocally(req, onStatus, signal);
