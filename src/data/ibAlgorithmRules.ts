/**
 * IB DP English B Paper 2 Listening 구조·난이도·채점(Markscheme) 알고리즘 규격
 * - 저작권 준수 원칙: IB 기출 원문(대본·발문·선지·고유명사·채점예시)은 일절 저장하지 않고,
 *   SL/HL 기출 12회차·채점기준표 12건의 구조 분석에서 도출된 순수 출제·기획·검토 알고리즘만 정의합니다.
 */
import { DifficultyLevel, QuestionFormatType, SchoolLevel } from '../types/assessment';

export interface IbDifficultyProfile {
  difficulty: DifficultyLevel;
  ibBandLabel: string;
  targetProgression: string;
  preferredFormats: QuestionFormatType[];
  preferredGenres: string[];
  cognitiveDemand: string;
  distractorStrategy: string;
  markschemeRigor: string;
}

export interface IbFormatAlgorithmSpec {
  id: QuestionFormatType;
  ibTierOrder: number; // Text A(인식·선택) -> Text B(빈칸·매칭) -> Text C(단답·추론·서술)
  maxWordsPerGap?: number;
  expectedOptionCount?: number;
  requiresMarkschemeAcceptReject: boolean;
  requiresTwoSpeakers?: boolean;
  officialStemEn: string;
  officialStemKo: string;
  designMechanics: string;
}

/**
 * IB DP English B Paper 2 Listening 3단계 난이도 계층 프로파일
 * - 하: SL Text A 수준 (명시적 정보 탐색 · 선택형/복수선택 중심)
 * - 중: SL Text B·C / HL Text A·B 수준 (패러프레이징 · 3단어 빈칸 · 조건 매칭)
 * - 상: HL Text B·C 수준 (화자 태도·함축 추론 · 관점 귀속 · 정밀 영어 단답)
 */
export const IB_DIFFICULTY_PROFILES: Record<DifficultyLevel, IbDifficultyProfile> = {
  하: {
    difficulty: '하',
    ibBandLabel: 'IB SL Text A 수준 (입문 · 명시적 정보 파악)',
    targetProgression: 'Text A 단계 — 인식·선택 중심의 명확한 청취 과제',
    preferredFormats: ['ib_mcq_3', 'ib_multi_true', 'gap_poster', 'ib_order'],
    preferredGenres: ['대화문', '담화문(안내 방송)', '인터뷰'],
    cognitiveDemand:
      '명시적으로 언급된 핵심 사실·목적·세부 정보를 1차 청취로 파악하도록 설계하고, 발화 전개 순서와 문항 순서를 일치시키세요.',
    distractorStrategy:
      '대본의 세부 요소(시간·대상·조건)를 일부만 바꾼 명료한 오답을 배치하되, 이중 부정이나 지나치게 미묘한 어조 함정은 피하세요.',
    markschemeRigor:
      '핵심 어구 1~3단어로 명확히 채점되는 모범답안과 괄호( ) 선택어·슬래시(/) 동등 표현을 제시하세요.',
  },
  중: {
    difficulty: '중',
    ibBandLabel: 'IB SL Text B·C / HL Text A·B 수준 (표준 · 패러프레이징·통합)',
    targetProgression: 'Text B 단계 — 3단어 빈칸 완성·패러프레이징 선택·조건 매칭 혼합',
    preferredFormats: [
      'ib_mcq_3',
      'gap_poster',
      'ib_multi_true',
      'ib_speaker_match',
      'short_en',
      'ib_match_info',
    ],
    preferredGenres: ['인터뷰', '대화문', '담화문(강연·발표)', '담화문(안내 방송)'],
    cognitiveDemand:
      '대본 표현을 그대로 복사하지 않고 패러프레이징(재진술)된 발문·노트·선택지를 통해 사실 간 인과·조건·요지를 파악하도록 설계하세요.',
    distractorStrategy:
      '대본에 실제로 언급되지만 조건상 기각되거나(mentioned-but-rejected) 주체가 다른 매력적 오답을 설계해 단순 단어 매칭 풀이를 차단하세요.',
    markschemeRigor:
      'IB Markscheme 표준에 따라 Accept(의미가 같은 대체 표현 + 괄호 선택어 + 슬래시 병기)와 Do not accept(핵심 수식어가 빠진 모호한 답안, 대본 속 함정 오답)를 반드시 쌍으로 명시하세요.',
  },
  상: {
    difficulty: '상',
    ibBandLabel: 'IB HL Text B·C 수준 (심화 · 태도·함축 추론·관점 분석)',
    targetProgression: 'Text C 단계 — 팟캐스트·심층 인터뷰 기반 화자 관점 귀속·영어 단답·근거 추론',
    preferredFormats: [
      'short_en',
      'ib_mcq_3',
      'ib_speaker_match',
      'ib_multi_true',
      'ib_match_info',
      'tf_justify',
    ],
    preferredGenres: ['인터뷰', '토론·의견 교환', '담화문(강연·발표)', '대화문'],
    cognitiveDemand:
      '화자의 태도·입장 변화·함축적 의도·두 화자 간 관점 차이를 추론하도록 설계하고, 팟캐스트·심층 인터뷰·패널 토론 형식의 자연스러운 담화 표지(actually, on the other hand, I used to think...)를 활용하세요.',
    distractorStrategy:
      '화자가 과거에 가졌던 생각, 제3자의 통념, 부분적으로만 참인 진술(half-truth)을 오답으로 활용해 맥락 전체를 이해해야 정답을 고르도록 설계하세요.',
    markschemeRigor:
      'IB HL Markscheme 기준에 따라 의미 초점이 어긋난 답안(wrong focus)과 지나치게 포괄적·모호한 답안(too vague)을 Do not accept로 구체화하고, 복수 요소 질문에는 "In any order" 채점 원칙을 명시하세요.',
  },
};

export const IB_FORMAT_SPECS: Partial<Record<QuestionFormatType, IbFormatAlgorithmSpec>> = {
  ib_mcq_3: {
    id: 'ib_mcq_3',
    ibTierOrder: 1,
    expectedOptionCount: 3,
    requiresMarkschemeAcceptReject: false,
    officialStemEn: 'Choose the correct answer.',
    officialStemKo: '들은 내용을 바탕으로 가장 적절한 답을 고르시오.',
    designMechanics:
      'IB 표준 A/B/C 3지선다. 3개 선지는 동일한 문법 구조와 유사한 길이를 유지하며, 질문형 또는 문장 완성형 줄기를 사용. 단순 어휘 일치가 아니라 패러프레이징·태도·함축을 평가.',
  },
  ib_multi_true: {
    id: 'ib_multi_true',
    ibTierOrder: 2,
    requiresMarkschemeAcceptReject: false,
    officialStemEn: 'Choose the [two / three / four / five] true statements.',
    officialStemKo: '들은 내용과 일치하는 참인 진술을 모두 고르시오.',
    designMechanics:
      'IB 공식 참:전체 비율(약 40~50% — 예: 5개 중 2개, 6개 중 3개, 8개 중 4개, 10개 중 5개)을 준수. 모든 진술문은 대본의 정보를 패러프레이징하며, 채점기준표에 "요구 개수 초과 선택 시 초과당 1점 감점(0점 미만 불가)" 규칙을 명시.',
  },
  ib_speaker_match: {
    id: 'ib_speaker_match',
    ibTierOrder: 3,
    requiresMarkschemeAcceptReject: false,
    requiresTwoSpeakers: true,
    officialStemEn: 'Tick [✓] one correct option for each statement.',
    officialStemKo: '각 진술에 해당하는 화자(남자 / 여자 / 둘 다)를 고르시오.',
    designMechanics:
      '반드시 M과 W 두 화자가 서로 다른 경험·관점을 나누는 인터뷰·토론으로 구성. 3~4개 진술문에 대해 Speaker A / Speaker B / Both(또는 Neither)가 균형 있게 배정되도록 설계.',
  },
  ib_match_info: {
    id: 'ib_match_info',
    ibTierOrder: 4,
    requiresMarkschemeAcceptReject: false,
    officialStemEn:
      'Match each item (1–4) with the correct ending/description (A–F). There are two extra options you do not need.',
    officialStemKo:
      '각 항목(1~4)을 알맞은 설명(A~F)과 연결하시오. (사용되지 않는 보기 2개 포함)',
    designMechanics:
      '좌측 항목 N개(보통 3~4개) 대비 우측 보기는 반드시 N+2개(여분 오답 2개 포함)로 구성해 소거법 찍기를 방지.',
  },
  gap_poster: {
    id: 'gap_poster',
    ibTierOrder: 5,
    maxWordsPerGap: 3,
    requiresMarkschemeAcceptReject: true,
    officialStemEn:
      'Complete the following gaps. Use no more than three words for each gap.',
    officialStemKo:
      '들은 내용을 바탕으로 빈칸을 완성하시오. (각 빈칸당 영어 3단어 이내)',
    designMechanics:
      'IB 공식 3단어 제한(≤3 words per gap) 엄수. 빈칸 주변 문맥은 대본을 패러프레이징해 문법적으로 자연스럽게 연결되도록 설계하고, 모든 모범답안은 1~3단어 이내 + (선택어) / 대체어 표기.',
  },
  short_en: {
    id: 'short_en',
    ibTierOrder: 6,
    requiresMarkschemeAcceptReject: true,
    officialStemEn: 'Answer the following questions.',
    officialStemKo: '들은 내용을 바탕으로 다음 질문에 영어로 간결하게 답하시오.',
    designMechanics:
      '2~3개의 구체적 Wh-질문(또는 2가지 이유/사례를 묻는 "In any order" 질문)으로 구성. 모범답안에 괄호( ) 선택어·슬래시(/) 동등 표현을 쓰고, 채점기준에 Accept(의미 동등 표현·경미한 철자/문법 오류 허용)와 Do not accept(핵심 수식어 누락·초점 이탈 오답) 명시.',
  },
  ib_order: {
    id: 'ib_order',
    ibTierOrder: 7,
    requiresMarkschemeAcceptReject: false,
    officialStemEn: 'Put the following events/steps in the correct order.',
    officialStemKo: '들은 내용의 순서대로 사건·절차를 바르게 배열하시오.',
    designMechanics:
      '대본 속 4~5개 핵심 사건·절차를 시간·논리 표지(first, before, once, eventually 등)와 함께 배치하고, 문항지에는 무작위 순서 (A)~(D/E)로 제시.',
  },
  tf_justify: {
    id: 'tf_justify',
    ibTierOrder: 8,
    requiresMarkschemeAcceptReject: true,
    officialStemEn:
      'Identify whether each statement is True or False and justify your answer.',
    officialStemKo: '각 진술의 참(T)/거짓(F)을 판별하고 들은 근거를 쓰시오.',
    designMechanics:
      '진위 판정만 맞고 근거가 틀리면 만점을 주지 않는 결합 채점 기준을 적용하며, 2~3개 진술문에 True와 False가 모두 포함되도록 구성.',
  },
  short_kr: {
    id: 'short_kr',
    ibTierOrder: 9,
    requiresMarkschemeAcceptReject: true,
    officialStemEn: 'Explain the speaker’s intention and reason based on the recording.',
    officialStemKo: '들은 내용을 바탕으로 화자의 의도와 이유를 우리말로 서술하시오.',
    designMechanics:
      '2개 소항목 틀((1) 의도/요청, (2) 이유/근거 등)을 제공하고, 핵심 의미 요소별 부분점수 채점 기준표(Accept / Do not accept 포함) 작성.',
  },
};

/**
 * IB Paper 2 공식 Markscheme 5대 채점 원칙 (12/12 기출 채점기준표 공통 구조)
 */
export const IB_MARKSCHEME_CORE_PRINCIPLES = [
  '1) 의미 동등성 원칙: 대본 원어와 달라도 의미가 동일한 표현은 정답으로 인정(Accept)하되, 초점을 흐리거나 무관한 내용을 덧붙여 의미를 왜곡한 답안은 불인정(Do not accept).',
  '2) 철자·문법 관용 원칙: 의미를 변경하지 않는 경미한 철자·문법 오류는 정답으로 인정(Accept spelling and grammatical mistakes provided they do not change the meaning).',
  '3) 표기 규약: 선택적 수식어는 괄호 "( )", 동등 대체 정답은 슬래시 "/"로 병기하며, 2가지 요소를 묻는 경우 순서 무관("In any order") 허용 여부를 명시.',
  '4) 단어 수 제한 엄수(gap_poster): 각 빈칸은 반드시 3단어 이내(≤3 words)로 정답이 완성되도록 설계하며, 3단어 초과 답안은 오답 처리 기준을 rubricRows에 명시.',
  '5) 초과 선택 감점(ib_multi_true): 요구 개수보다 많은 진술을 선택하면 초과 1개당 1점 감점(최저 0점) 원칙을 채점기준표에 명시.',
];

/**
 * 난이도·문항 형식에 맞춘 IB 출제 알고리즘 프롬프트 블록 생성 (저작권 안전 · 원문 미포함)
 */
export function buildIbAlgorithmPromptBlock(
  difficulty: DifficultyLevel,
  formats: QuestionFormatType[],
  schoolLevel: SchoolLevel,
  grade: string
): string {
  const prof = IB_DIFFICULTY_PROFILES[difficulty] || IB_DIFFICULTY_PROFILES['중'];
  const uniqueFormats = Array.from(new Set(formats));
  const formatRules = uniqueFormats
    .map((f) => IB_FORMAT_SPECS[f])
    .filter((s): s is IbFormatAlgorithmSpec => Boolean(s))
    .map((s) => `- [${s.id}] ${s.designMechanics}`)
    .join('\n');

  const schoolCalibration =
    schoolLevel === '중'
      ? `대상(${schoolLevel}학교 ${grade}): IB Paper 2 평가 구조(패러프레이징·3단어 빈칸·관점 매칭)는 그대로 유지하되, 대본 어휘와 문장 길이는 중학교 ${grade} 실기출 수준에 맞춰 쉽게 조정하세요.`
      : `대상(${schoolLevel}등학교 ${grade}): IB DP English B Paper 2의 실제 평가 난이도(${prof.ibBandLabel})와 한국 고교 ${grade} 교육과정 어휘 수준을 조화롭게 맞추세요.`;

  return `
[IB DP English B Paper 2 Listening 출제·채점 알고리즘 (SL/HL 12회차 구조 분석 기반)]
- 적용 난이도 계층: ${prof.ibBandLabel} (${prof.targetProgression})
- ${schoolCalibration}
- 인지 요구 수준: ${prof.cognitiveDemand}
- 오답·함정 설계 전략: ${prof.distractorStrategy}
- 채점기준(Markscheme) 설계 강도: ${prof.markschemeRigor}
- 배정 문항 형식별 IB 구조 규격:
${formatRules}
- IB Markscheme 필수 채점 원칙:
  * ${IB_MARKSCHEME_CORE_PRINCIPLES.join('\n  * ')}
`;
}

/**
 * IB 모드에서 난이도별(Text A / B / C 계층) 자동 형식 배분 우선순위 반환
 */
export function getIbFormatsForDifficulty(
  difficulty: DifficultyLevel
): QuestionFormatType[] {
  return (
    IB_DIFFICULTY_PROFILES[difficulty]?.preferredFormats ||
    IB_DIFFICULTY_PROFILES['중'].preferredFormats
  );
}
