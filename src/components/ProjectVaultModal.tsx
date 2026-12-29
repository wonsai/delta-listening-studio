import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, Lock, Monitor, X } from 'lucide-react';

interface ProjectVaultModalProps {
  mode: 'save' | 'unlock';
  fileName?: string;
  onClose: () => void;
  /** 실패하면 오류 메시지를, 성공하거나 취소하면 null을 돌려줍니다. */
  onSave: (mode: 'windows' | 'password', password?: string) => Promise<string | null>;
  onUnlock: (password: string) => Promise<string | null>;
}

/** 오프라인 버전 전용: 프로젝트 암호화 저장 / 비밀번호로 열기 */
export const ProjectVaultModal: React.FC<ProjectVaultModalProps> = ({
  mode,
  fileName,
  onClose,
  onSave,
  onUnlock,
}) => {
  const [windowsVault, setWindowsVault] = useState(true);
  const [method, setMethod] = useState<'windows' | 'password'>('windows');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void window.deltaDesktop?.capabilities().then((c) => {
      setWindowsVault(c.windowsVault);
      if (!c.windowsVault) setMethod('password');
    });
  }, []);

  const needsPassword = mode === 'unlock' || method === 'password';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'save' && method === 'password') {
      if (password.length < 8) return setError('비밀번호는 8자 이상으로 정해 주세요.');
      if (password !== confirm) return setError('두 비밀번호가 서로 다릅니다.');
    }
    setBusy(true);
    setError('');
    const message =
      mode === 'unlock'
        ? await onUnlock(password)
        : await onSave(method, method === 'password' ? password : undefined);
    setBusy(false);
    if (message) setError(message);
  };

  const options = [
    {
      id: 'windows' as const,
      icon: Monitor,
      title: '이 PC의 내 Windows 계정',
      desc: windowsVault
        ? '비밀번호 없이 열립니다. 다른 PC나 다른 계정에서는 열 수 없고, Windows를 다시 설치해도 열 수 없습니다.'
        : '이 PC에서는 사용할 수 없습니다.',
      disabled: !windowsVault,
    },
    {
      id: 'password' as const,
      icon: KeyRound,
      title: '비밀번호',
      desc: '다른 PC로 옮기거나 동료와 공유할 때, 오래 보관할 때 적합합니다. 잊으면 복구할 수 없습니다.',
      disabled: false,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'save' ? '암호화 저장' : '비밀번호로 열기'}
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200"
      >
        <div className="delta-brand-band" />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#EAF2FB] text-[#09396A] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {mode === 'save' ? '프로젝트 암호화 저장' : '비밀번호로 열기'}
                </h2>
                <p className="text-xs text-slate-500">
                  {mode === 'save' ? '문항·대본·설정을 저장합니다. 음원은 포함되지 않습니다.' : fileName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {mode === 'save' && (
            <div className="space-y-2">
              {options.map((o) => (
                <label
                  key={o.id}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition ${
                    method === o.id ? 'border-[#357DC7] bg-[#F4F8FD]' : 'border-slate-200'
                  } ${o.disabled ? 'opacity-50' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name="vault-method"
                    className="mt-1"
                    checked={method === o.id}
                    disabled={o.disabled}
                    onChange={() => {
                      setMethod(o.id);
                      setError('');
                    }}
                  />
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                      <o.icon className="w-4 h-4 text-[#357DC7]" />
                      {o.title}
                    </span>
                    <span className="block text-xs text-slate-600 mt-0.5 leading-relaxed">{o.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          )}

          {needsPassword && (
            <div className="space-y-2">
              <input
                type="password"
                autoFocus
                aria-label="비밀번호"
                placeholder={mode === 'save' ? '비밀번호 (8자 이상)' : '비밀번호'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
              />
              {mode === 'save' && (
                <input
                  type="password"
                  aria-label="비밀번호 확인"
                  placeholder="비밀번호 확인"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#357DC7]"
                />
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-rose-600">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={busy || (mode === 'unlock' && !password)}
              className="px-4 py-2 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0c4b8a] transition disabled:opacity-50"
            >
              {busy ? '처리 중...' : mode === 'save' ? '저장 위치 선택' : '열기'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
