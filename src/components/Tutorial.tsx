import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, FileText, Headphones, Lock, PenLine, ShieldCheck, Volume2, X } from 'lucide-react';

/**
 * 오프라인 버전 전용: 처음 실행할 때 보여 주는 사용법 안내.
 * [도움말 > 사용법 다시 보기]로 언제든 다시 열 수 있습니다.
 */
const SLIDES = [
  {
    icon: Headphones,
    title: '영어 듣기 음원을 만드는 프로그램입니다',
    body: '영어 대본을 원어민 목소리의 MP3 음원으로 만들어 줍니다. 시작할 때 두 가지 모드 중 하나를 고릅니다.',
    points: ['음원 생성 모드: 가지고 있는 대본으로 바로 음원을 만듭니다.', 'AI 모드: AI가 대본을 써 줍니다. 처음 한 번 AI 엔진(2.5GB)을 내려받습니다.'],
  },
  {
    icon: PenLine,
    title: '1단계 · 대본 준비',
    body: '음원 생성 모드에서는 대본을 붙여 넣고, AI 모드에서는 학년과 개수를 고른 뒤 대본마다 문항 유형·형식·소재를 정하면 AI가 씁니다.',
    points: ['말하는 사람이 바뀌는 줄 앞에 W:(여자), M:(남자)를 붙이면 목소리가 나뉩니다.', 'AI 대본은 어색할 수 있으니 꼭 읽어 보고 고쳐 주세요.'],
  },
  {
    icon: Volume2,
    title: '2단계 · 음성 만들기',
    body: '[전체 문항 일괄 생성]을 누르면 대본이 음성으로 바뀝니다. 들어 보고 [타임라인 합본 MP3 저장]으로 저장합니다.',
    points: ['[도우미 시작]을 누르면 시작 안내부터 종료 안내까지 하나씩 물어보며 함께 만듭니다.', '"고품질 영어 음성"을 켜면 더 자연스럽지만 5배쯤 오래 걸립니다.', '목소리와 빠르기는 "음성 합성 엔진" 칸에서 바꿀 수 있습니다.'],
  },
  {
    icon: ShieldCheck,
    title: '인터넷 없이, 이 PC 안에서만',
    body: '대본과 음성은 PC 밖으로 나가지 않습니다. 시험 문제를 다뤄도 안전합니다.',
    points: ['인터넷은 업데이트와 AI 엔진을 내려받을 때만 씁니다.', '그때도 대본이나 파일 내용은 보내지 않습니다.'],
  },
  {
    icon: Lock,
    title: '닫기 전에 꼭 저장하세요',
    body: '보안을 위해 자동 저장을 하지 않습니다. 프로그램을 닫으면 작업이 사라집니다.',
    points: ['MP3는 [타임라인 합본 MP3 저장]으로 저장합니다.', '나중에 이어서 하려면 위쪽의 [암호화 저장]을 누릅니다.', '자세한 방법은 시작 화면의 [사용 설명서 보기]에 있습니다.'],
  },
];

export const Tutorial: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const api = window.deltaDesktop;
    if (!api) return;
    void api.tutorialSeen().then((seen) => {
      if (!seen) setOpen(true);
    });
    return api.onShowTutorial(() => {
      setIndex(0);
      setOpen(true);
    });
  }, []);

  const close = () => {
    setOpen(false);
    void window.deltaDesktop?.setTutorialSeen();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(SLIDES.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const slide = SLIDES[index];
  const Icon = slide.icon;
  const last = index === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="사용법 안내">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl p-8 relative">
        <button type="button" onClick={close} aria-label="안내 닫기" className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="w-5 h-5" />
        </button>
        <div className="text-xs font-extrabold text-emerald-700 tracking-wider mb-4">
          사용법 안내 {index + 1} / {SLIDES.length}
        </div>
        <div className="w-14 h-14 rounded-2xl bg-[#F4F8FD] flex items-center justify-center mb-4">
          <Icon className="w-7 h-7 text-[#09396A]" />
        </div>
        <h2 className="text-2xl font-extrabold text-[#09396A]">{slide.title}</h2>
        <p className="text-base text-slate-700 mt-3 leading-relaxed">{slide.body}</p>
        <ul className="mt-4 space-y-2">
          {slide.points.map((p) => (
            <li key={p} className="flex gap-2.5 text-sm text-slate-700 leading-relaxed">
              <FileText className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              {p}
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between mt-8">
          <div className="flex gap-1.5">
            {SLIDES.map((_, i) => (
              <span key={i} className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-[#09396A]' : 'w-2 bg-slate-300'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">
                <ArrowLeft className="w-4 h-4" />
                이전
              </button>
            )}
            {last ? (
              <button type="button" onClick={close} className="px-6 py-2.5 rounded-xl text-sm font-extrabold text-white bg-emerald-600 hover:bg-emerald-700">
                시작하기
              </button>
            ) : (
              <>
                {index === 0 && (
                  <button type="button" onClick={close} className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-100">
                    건너뛰기
                  </button>
                )}
                <button type="button" onClick={() => setIndex(index + 1)} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-extrabold text-white bg-[#09396A] hover:bg-[#0b4a8a]">
                  다음
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
