import { QuestionFormatType, VocabLevelId } from '../types/assessment';

export interface DirectiveItem {
  value: string;
  en: string;
  description: string;
}

export type CsatCategoryId = '대의 파악' | '세부 정보' | '간접 말하기' | '복합 이해';

export interface CsatCategoryMeta {
  id: CsatCategoryId;
  rangeLabel: string;
  description: string;
}

export const CSAT_CATEGORIES: CsatCategoryMeta[] = [
  {
    id: '대의 파악',
    rangeLabel: '1~3번',
    description: '담화 목적 · 대화자 의견 · 담화 요지 (한국어 보기)',
  },
  {
    id: '세부 정보',
    rangeLabel: '5~10번',
    description: '할 일 · 금액 계산 · 이유 · 언급안됨 · 내용일치 · 도표 (4번 그림 제외)',
  },
  {
    id: '간접 말하기',
    rangeLabel: '11~15번',
    description: '짧은/긴 대화 응답 · 상황 설명 후 할 말 (영어 보기)',
  },
  {
    id: '복합 이해',
    rangeLabel: '16~17번',
    description: '긴 담화 2회 청취 · 주제 파악 / 언급되지 않은 것 (영어 보기)',
  },
];

export interface SkillItem {
  value: string;
  label?: string;                 // 화면 표시용 라벨 (예: "담화의 목적 파악")
  csatNo?: string;                // 수능 영어 듣기 공식 문항 번호 (예: "1번", "11~12번")
  csatPart?: '듣기' | '간접 말하기'; // 수능 영어 듣기 영역 구분
  csatCategory?: CsatCategoryId;  // 수능 듣기 4대 출제 영역
  csatTextType?: string;          // 수능 공식 지문 형태 (담화문 / 대화문 / 상황 설명 / 긴 강연)
  csatMarks?: string;             // 수능 표준 배점 (2점 / 2~3점)
  mode: 'ib' | 'std';
  directive: string;
  stdSuffix: string; // 예: "01-01"
  description: string;
  defaultOptionLang: 'en' | 'ko'; // 기출문제 분석 기준 객관식 기본 보기 언어
  optionStyleHintEn: string;      // 영어 보기 출제 시 기출 표준 선지 형식 지침
  optionStyleHintKo: string;      // 한국어 보기 출제 시 기출 표준 선지 형식 지침
}

export interface TopicItem {
  value: string;
  description: string;
  subtopics: { value: string; description: string }[];
}

export interface SubjectInfo {
  schoolLevel: '고' | '중';
  grades: string[];
  subject: string;
  category: string; // 예: "공통과목", "일반 선택", "진로 선택", "융합 선택", "중학교 공통"
  codePrefix: string; // 예: "10공영1", "10기영1", "12영Ⅰ", "12직영", "9영"
  vocabWords: number; // 2022 개정 교육과정 [별표 3] 과목별 권장 어휘 수 (이내)
  recommendedVocabLevel: VocabLevelId;
  curriculumNote?: string;
}

export interface AchievementStandardItem {
  code: string;
  text: string;
  domain: string; // 예: "이해", "표현", "통합"
  directive: string;
  recommendedSkillIb: string;
  recommendedSkillStd: string;
  listeningPrimary?: boolean; // 듣기 문항 자동 배정 시 우선 추천 여부 (기본 true)
}

// 2022 개정 영어과 교육과정(교육부 고시 제2022-33호 [별책 14] <표1> 및 [별표 3]) 공식 과목 체계
export const SUBJECT_OPTIONS: SubjectInfo[] = [
  // 고등학교 1학년 전용 ([공통과목] 4종 — 기본영어1·2는 공통영어1·2 대체 과목)
  {
    schoolLevel: '고',
    grades: ['1학년'],
    subject: '공통영어1',
    category: '공통과목',
    codePrefix: '10공영1',
    vocabWords: 1800,
    recommendedVocabLevel: 'high1_common',
  },
  {
    schoolLevel: '고',
    grades: ['1학년'],
    subject: '공통영어2',
    category: '공통과목',
    codePrefix: '10공영2',
    vocabWords: 1800,
    recommendedVocabLevel: 'high1_common',
  },
  {
    schoolLevel: '고',
    grades: ['1학년'],
    subject: '기본영어1',
    category: '공통과목',
    codePrefix: '10기영1',
    vocabWords: 1600,
    recommendedVocabLevel: 'high1_common',
    curriculumNote: '공통영어1 대체 이수 과목',
  },
  {
    schoolLevel: '고',
    grades: ['1학년'],
    subject: '기본영어2',
    category: '공통과목',
    codePrefix: '10기영2',
    vocabWords: 1600,
    recommendedVocabLevel: 'high1_common',
    curriculumNote: '공통영어2 대체 이수 과목',
  },

  // 고등학교 2·3학년 전용 ([선택과목] 5종 — 듣기 성취기준 포함 과목: 일반 선택 2 · 진로 선택 2 · 융합 선택 1)
  {
    schoolLevel: '고',
    grades: ['2학년', '3학년'],
    subject: '영어Ⅰ',
    category: '일반 선택',
    codePrefix: '12영Ⅰ',
    vocabWords: 2000,
    recommendedVocabLevel: 'high2_general',
  },
  {
    schoolLevel: '고',
    grades: ['2학년', '3학년'],
    subject: '영어Ⅱ',
    category: '일반 선택',
    codePrefix: '12영Ⅱ',
    vocabWords: 2500,
    recommendedVocabLevel: 'high2_general',
  },
  {
    schoolLevel: '고',
    grades: ['2학년', '3학년'],
    subject: '직무 영어',
    category: '진로 선택',
    codePrefix: '12직영',
    vocabWords: 2000,
    recommendedVocabLevel: 'high2_general',
  },
  {
    schoolLevel: '고',
    grades: ['2학년', '3학년'],
    subject: '심화 영어',
    category: '진로 선택',
    codePrefix: '12심영',
    vocabWords: 2800,
    recommendedVocabLevel: 'high3_advanced',
  },
  {
    schoolLevel: '고',
    grades: ['2학년', '3학년'],
    subject: '실생활 영어 회화',
    category: '융합 선택',
    codePrefix: '12실영',
    vocabWords: 1500,
    recommendedVocabLevel: 'mid_basic',
  },

  // 중학교 1~3학년 공통 교육과정
  {
    schoolLevel: '중',
    grades: ['1학년', '2학년', '3학년'],
    subject: '영어',
    category: '중학교 공통',
    codePrefix: '9영',
    vocabWords: 1500,
    recommendedVocabLevel: 'mid_basic',
  },
];

export function getSubjectInfo(subjectName: string): SubjectInfo | undefined {
  const normalized = subjectName === '중학교 영어' ? '영어' : subjectName.trim();
  return SUBJECT_OPTIONS.find((s) => s.subject === normalized);
}

export function getSubjectsForSchoolAndGrade(
  schoolLevel: '고' | '중',
  grade: string
): SubjectInfo[] {
  const matched = SUBJECT_OPTIONS.filter(
    (s) => s.schoolLevel === schoolLevel && s.grades.includes(grade)
  );
  return matched.length > 0
    ? matched
    : SUBJECT_OPTIONS.filter((s) => s.schoolLevel === schoolLevel);
}

export const EVAL_PURPOSES = [
  '정기시험',
  '수행평가',
];

// 고등학교 대구미래역량교육과정 영어 Ⅱ-5. 수행 지시어 정의 (DELTA BankSetup.gs 원본 반영)
export const DIRECTIVES: DirectiveItem[] = [
  {
    value: '파악',
    en: 'identify',
    description: '여러 가능성 중에서 하나의 답을 구하다. 다른 것과 구별되는 사실이나 특징을 인식하고 간략히 진술하다.',
  },
  {
    value: '분석',
    en: 'analyze',
    description: '말이나 글을 구성요소로 나누고 구성요소 사이의 관계나 기능을 체계적으로 검토하여 구조를 끌어내거나 의미를 밝혀내다.',
  },
  {
    value: '추론',
    en: 'infer',
    description: '겉으로 드러나지 않은 정보를 글이나 말의 단서를 통해 짐작하거나 판단하다.',
  },
  {
    value: '요약',
    en: 'summarize',
    description: '말이나 글의 핵심 내용을 짧고 간결하게 정리하다.',
  },
  {
    value: '설명',
    en: 'explain',
    description: '정보, 생각, 감정, 주장 등을 이유·방법 중심으로 체계적으로 조직하여 전달하다.',
  },
  {
    value: '조직',
    en: 'organize',
    description: '정보나 생각을 적절하거나 체계적인 순서로 만들다. 텍스트에 구조를 부여하다.',
  },
  {
    value: '묘사',
    en: 'describe',
    description: '정보, 생각, 감정, 주장 등을 세부 사항 중심으로 체계적으로 조직하여 전달하다.',
  },
  {
    value: '제시',
    en: 'present',
    description: '말이나 글, 혹은 시각적 자료를 활용해 체계적으로 조직하여 청중이나 독자에게 전달하다.',
  },
  {
    value: '상호작용',
    en: 'interact',
    description: '두 사람 이상이 의미를 주고받으며 상대방의 반응에 따라 표현을 조정하며 함께 의미를 구성하다.',
  },
  {
    value: '활용',
    en: 'use',
    description: '지식이나 기능을 새로운 상황이나 과제에 적절히 적용하여 문제를 해결하거나 의미를 구성하다.',
  },
];

// 대구형(IB·사고력 중심) 듣기 문항 유형 15종 (기출·모델 예시 분석 기반 객관식 기본 보기 언어 매핑 포함)
export const IB_SKILLS: SkillItem[] = [
  {
    value: '세부 정보 파악',
    mode: 'ib',
    directive: '파악',
    stdSuffix: '01',
    description: '말이나 글에 포함된 세부 정보(일시, 장소, 방법, 조건 등)를 파악한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '담화·대화의 세부 사실 진위 여부를 판단할 수 있는 완결된 영어 평서문(또는 수치·시간 질문일 경우 숫자·단위 오름차순 표기) 5개',
    optionStyleHintKo: '담화·대화의 세부 사실과 일치/불일치 여부를 판단할 수 있는 자연스러운 우리말 평서문(수치 질문일 경우 숫자·단위 표기) 5개',
  },
  {
    value: '주제·요지 파악',
    mode: 'ib',
    directive: '파악',
    stdSuffix: '02',
    description: '말이나 글의 핵심 주제나 화자의 요지·주장을 파악한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '수능·IB 주제·제목 유형 스타일의 병렬 구조 영어 명사구 또는 화자의 주장 영어 문장 5개',
    optionStyleHintKo: '화자의 의견·요지를 담은 우리말 완결 문장("~해야 한다.") 또는 핵심 주제 우리말 명사구 5개',
  },
  {
    value: '심정·의도 파악',
    mode: 'ib',
    directive: '추론',
    stdSuffix: '03',
    description: '말이나 글의 분위기나 화자·인물의 심정 및 궁극적 의도(목적)를 파악·추론한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '화자의 심정·어조를 나타내는 영어 형용사(예: relieved, excited, nervous / 또는 worried → grateful 변화쌍) 또는 발화 의도를 나타내는 "To + 동사원형..." 영어 구문 5개',
    optionStyleHintKo: '화자의 심정·태도 어구 또는 발화 목적("~하려고") 우리말 선택지 5개',
  },
  {
    value: '논리적 관계 파악',
    mode: 'ib',
    directive: '추론',
    stdSuffix: '04',
    description: '말이나 글에 나타난 일이나 사건의 인과·선후·비교 등 논리적 관계를 추론한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '원인·이유·인과관계를 나타내는 병렬 구조 영어 진술문("Because ...", "Due to ..." 등) 5개',
    optionStyleHintKo: '인과관계(이유·원인)를 나타내는 "~해서 / ~때문에" 어미가 통일된 우리말 선택지 5개',
  },
  {
    value: '함축적 의미 추론',
    mode: 'ib',
    directive: '추론',
    stdSuffix: '05',
    description: '말이나 글에 포함된 표현이나 맥락의 함축적 의미를 추론한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 21번 및 IB 기출 표준에 맞춘 화자의 특정 발언의 맥락적·함축적 의미를 풀어쓴 병렬 구조 영어 절/어구 5개',
    optionStyleHintKo: '특정 표현의 맥락상 함축적 의미를 풀어쓴 우리말 선택지 5개',
  },
  {
    value: '전개·구조 파악',
    mode: 'ib',
    directive: '파악',
    stdSuffix: '06',
    description: '말이나 글의 전개 방식이나 담화 구조를 파악한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: 'IB 기출 표준에 따라 담화 전개 흐름을 화살표(→)로 구조화한 영어 명사구 흐름 5개 (예: Problem → causes → practical solutions)',
    optionStyleHintKo: '담화의 전개 방식이나 흐름을 화살표(→) 등으로 정리한 우리말 선택지 5개',
  },
  {
    value: '이해 전략 활용',
    mode: 'ib',
    directive: '활용',
    stdSuffix: '07',
    description: '노트테이킹·핵심어 메모·예측 등 듣기 이해 전략을 적용한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '노트테이킹 요약 메모 빈칸이나 수치·조건 계산 결과에 들어갈 영어 핵심 어구·숫자 표기 5개',
    optionStyleHintKo: '노트테이킹 메모 항목 또는 핵심 정리 우리말 선택지 5개',
  },
  {
    value: '관점·의견 분석',
    mode: 'ib',
    directive: '분석',
    stdSuffix: '08',
    description: '말이나 글에 나타난 다양한 관점이나 의견을 분석한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '두 화자 또는 담화 내 다양한 관점·입장 차이를 분석한 병렬 구조 영어 평서문 5개',
    optionStyleHintKo: '화자 간 관점·입장 차이를 분석한 우리말 평서문 5개',
  },
  {
    value: '비판적 이해',
    mode: 'ib',
    directive: '분석',
    stdSuffix: '07',
    description: '다양한 매체의 말이나 글을 타당성·신뢰성 관점에서 비판적으로 이해한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '담화의 논거 타당성, 사실(Fact)과 의견(Opinion) 구분, 출처 신뢰성 등을 평가하는 영어 진술문 5개',
    optionStyleHintKo: '담화의 논거 타당성·신뢰성·사실과 의견 구분을 평가하는 우리말 진술문 5개',
  },
  {
    value: '핵심 내용 요약',
    mode: 'ib',
    directive: '요약',
    stdSuffix: '02',
    description: '들은 담화·대화의 핵심 내용을 안내문·요약문 빈칸으로 간결하게 정리한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: 'stimulusBody에 (A), (B) 빈칸이 포함된 1~2문장 영어 요약 상자를 제시하고, options는 "(A) 단어 — (B) 단어" 형태의 영어 핵심어 쌍 5개로 구성',
    optionStyleHintKo: '담화·대화의 핵심 내용을 한 문장으로 압축한 우리말 요약문 5개',
  },
  {
    value: '정보 조직',
    mode: 'ib',
    directive: '조직',
    stdSuffix: '06',
    description: '들은 정보를 절차·순서·분류표에 맞게 체계적으로 조직한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: 'stimulusBody의 분류표·절차표에 들어갈 영어 항목 또는 "(A) - (B) - (C)" 순서 영어 선택지 5개',
    optionStyleHintKo: '절차·순서·분류표에 맞게 정보를 조직한 우리말 선택지 5개',
  },
  {
    value: '듣고 설명하기',
    mode: 'ib',
    directive: '설명',
    stdSuffix: '04',
    description: '들은 내용의 이유·원인·방법을 우리말 또는 영어로 구체적으로 설명한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '이유·원인·방법을 구체적으로 설명하는 병렬 구조 영어 문장 5개',
    optionStyleHintKo: '이유·원인·방법을 구체적으로 설명하는 우리말 문장 5개',
  },
  {
    value: '듣고 응답하기',
    mode: 'ib',
    directive: '상호작용',
    stdSuffix: '05',
    description: '화자의 마지막 질문이나 요청에 맥락에 맞는 응답을 작성한다.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '대화 마지막 발화 직후 이어질 상대방의 자연스러운 구어체 영어 응답 문장 5개 (대본은 반드시 응답 직전 상대방의 말에서 종료)',
    optionStyleHintKo: '대화 마지막 말에 이어질 자연스러운 우리말 응답 5개',
  },
  {
    value: '듣고 묘사하기',
    mode: 'ib',
    directive: '묘사',
    stdSuffix: '01',
    description: '들은 대상(사물·인물·행사)의 세부 특징을 중심으로 묘사한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '대상의 외형·특징·세부 상태를 묘사한 영어 어구/문장 5개',
    optionStyleHintKo: '대상의 세부 특징을 정확히 묘사한 우리말 선택지 5개',
  },
  {
    value: '듣고 제시하기',
    mode: 'ib',
    directive: '제시',
    stdSuffix: '02',
    description: '들은 정보를 재구성하여 제3자에게 전달할 안내문 형태로 제시한다.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '들은 정보를 바탕으로 제3자에게 전달할 영어 안내·권고 문장 5개',
    optionStyleHintKo: '들은 정보를 재구성하여 전달할 우리말 안내 선택지 5개',
  },
];

// 기존 영어듣기 유형: 대학수학능력시험(수능) 영어 영역 듣기 공식 유형 (1번~17번, 4번 그림 제외 13종)
export const STD_SKILLS: SkillItem[] = [
  {
    value: '목적',
    label: '담화의 목적 파악',
    csatNo: '1번',
    csatPart: '듣기',
    csatCategory: '대의 파악',
    csatTextType: '단독 담화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '03',
    description: '다음을 듣고, 남자/여자가 하는 말의 목적으로 가장 적절한 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '"To announce ...", "To request ...", "To promote ..." 등 To부정사구 병렬 구조 영어 선택지 5개',
    optionStyleHintKo: '"~을 안내하려고", "~을 요청하려고", "~을 홍보하려고" 등 "~하려고" 어미로 통일된 수능 표준 우리말 선택지 5개',
  },
  {
    value: '의견',
    label: '대화자의 의견 파악',
    csatNo: '2번',
    csatPart: '듣기',
    csatCategory: '대의 파악',
    csatTextType: '2인 대화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '02',
    description: '대화를 듣고, 남자/여자의 의견으로 가장 적절한 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '화자의 주장을 담은 완결된 영어 평서문 5개 (예: Students should ..., Regular exercise helps ...)',
    optionStyleHintKo: '"~해야 한다.", "~하는 것이 효과적이다." 등 주장·당위형 어미로 통일된 수능 표준 우리말 완결 문장 5개',
  },
  {
    value: '요지',
    label: '담화의 요지 파악',
    csatNo: '3번',
    csatPart: '듣기',
    csatCategory: '대의 파악',
    csatTextType: '단독 담화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '02',
    description: '다음을 듣고, 남자/여자가 하는 말의 요지로 가장 적절한 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '담화의 중심 주장·교훈을 담은 완결된 영어 평서문 5개',
    optionStyleHintKo: '"~하는 것이 중요하다.", "~할 필요가 있다." 등 수능 3번 요지 표준 우리말 완결 문장 5개',
  },
  {
    value: '할일',
    label: '할 일 · 부탁한 일',
    csatNo: '5번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '2인 대화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '01',
    description: '대화를 듣고, 남자/여자가 할 일(또는 부탁한 일)로 가장 적절한 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '"print out the handouts", "check the sound system" 등 동사원형구 병렬 영어 선택지 5개',
    optionStyleHintKo: '"발표 자료 인쇄하기", "강당 좌석 확인하기" 등 "~하기" 명사형으로 통일된 수능 5번 표준 우리말 선택지 5개',
  },
  {
    value: '숫자',
    label: '지불할 금액 계산',
    csatNo: '6번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '2인 대화문',
    csatMarks: '2~3점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '01',
    description: '대화를 듣고, 남자/여자가 지불할 금액을 고르시오. (단가·수량·할인율 복합 계산)',
    defaultOptionLang: 'en',
    optionStyleHintEn: '지불할 금액 표기 5개를 작은 값부터 오름차순으로 배열 (예: $36, $40, $45, $48, $54 — 긴 문장 금지)',
    optionStyleHintKo: '지불할 금액 숫자 표기 5개를 오름차순으로 배열 (예: $36, $40, $45, $48, $54 또는 원화 표기)',
  },
  {
    value: '이유',
    label: '이유 파악',
    csatNo: '7번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '2인 대화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '추론',
    stdSuffix: '04',
    description: '대화를 듣고, 남자/여자가 특정 활동에 참여할 수 없는(또는 행동하는) 이유를 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '"Because ..." 또는 "To + 동사원형 ..." 등 이유를 나타내는 병렬 구조 영어 선택지 5개',
    optionStyleHintKo: '"~해야 해서", "~에 참석해야 해서" 등 인과 어미("~해서/~때문에")로 통일된 수능 7번 표준 우리말 선택지 5개',
  },
  {
    value: '언급안됨',
    label: '언급되지 않은 것',
    csatNo: '8번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '2인 대화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '01',
    description: '대화를 듣고, 행사·프로그램에 관해 언급되지 않은 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '"date", "location", "registration fee", "activities", "souvenir" 등 간결한 영어 명사구 항목 5개',
    optionStyleHintKo: '"개최 일시", "장소", "참가비", "활동 내용", "신청 방법" 등 간결한 수능 8번 표준 우리말 명사구 항목 5개',
  },
  {
    value: '내용일치',
    label: '담화 내용 불일치/일치',
    csatNo: '9번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '단독 담화문',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '01',
    description: '행사·안내 담화를 듣고, 내용과 일치하지 않는(또는 일치하는) 것을 고르시오.',
    defaultOptionLang: 'ko',
    optionStyleHintEn: '담화·안내 방송의 세부 사실과 일치/불일치 여부를 판단할 수 있는 완결된 영어 평서문 5개',
    optionStyleHintKo: '담화·안내 방송의 세부 사실과 일치/불일치 여부를 판단할 수 있는 수능 9번 표준 우리말 평서문("~한다/~이다") 5개',
  },
  {
    value: '도표',
    label: '도표 · 조건표 선택',
    csatNo: '10번',
    csatPart: '듣기',
    csatCategory: '세부 정보',
    csatTextType: '2인 대화문',
    csatMarks: '2~3점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '01',
    description: '다음 표를 보면서 대화를 듣고, 두 사람이 주문/선택할 항목을 고르시오.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 10번 도표 표준에 따라 stimulusTitle·stimulusBody에 (A)~(E) 5개 후보 모델과 4개 조건 열(Model, Price, Size, Feature 등)을 갖춘 영문 표를 작성하고, options는 ["(A)", "(B)", "(C)", "(D)", "(E)"]로 구성',
    optionStyleHintKo: 'stimulusTitle·stimulusBody에 5개 후보 조건표를 제시하고 5개 항목 선택지로 구성',
  },
  {
    value: '짧은응답',
    label: '짧은 대화 응답',
    csatNo: '11~12번',
    csatPart: '간접 말하기',
    csatCategory: '간접 말하기',
    csatTextType: '짧은 대화(3~4턴)',
    csatMarks: '2점',
    mode: 'std',
    directive: '상호작용',
    stdSuffix: '05',
    description: '대화를 듣고, 남자/여자의 마지막 말에 대한 상대방의 응답으로 가장 적절한 것을 고르시오. (3~4턴 짧은 대화)',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 11~12번 표준에 따라 3~4턴 짧은 대화의 마지막 발화 직후 이어질 자연스러운 영어 구어체 응답 문장 5개 (대본은 반드시 응답 직전 상대방의 말에서 종료)',
    optionStyleHintKo: '짧은 대화의 마지막 말에 이어질 상대방의 자연스러운 우리말 응답 문장 5개',
  },
  {
    value: '긴응답',
    label: '긴 대화 응답',
    csatNo: '13~14번',
    csatPart: '간접 말하기',
    csatCategory: '간접 말하기',
    csatTextType: '긴 대화(7~10턴)',
    csatMarks: '2~3점',
    mode: 'std',
    directive: '상호작용',
    stdSuffix: '05',
    description: '대화를 듣고, 남자/여자의 마지막 말에 대한 상대방의 응답으로 가장 적절한 것을 고르시오. (7~10턴 긴 대화)',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 13~14번 표준에 따라 7~10턴 긴 대화의 맥락을 종합해 마지막 말 직후 이어질 자연스러운 영어 응답 문장 5개 (대본은 반드시 응답 직전 상대방의 말에서 종료)',
    optionStyleHintKo: '긴 대화의 마지막 말에 이어질 상대방의 자연스러운 우리말 응답 문장 5개',
  },
  {
    value: '상황',
    label: '상황 설명 후 할 말',
    csatNo: '15번',
    csatPart: '간접 말하기',
    csatCategory: '간접 말하기',
    csatTextType: '상황 설명 담화',
    csatMarks: '2~3점',
    mode: 'std',
    directive: '추론',
    stdSuffix: '05',
    description: '다음 상황 설명을 듣고, 인물 A가 인물 B에게 할 말로 가장 적절한 것을 고르시오.',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 15번 표준에 따라 단독 화자가 상황을 영어로 설명한 뒤 "In this situation, what would [인물 A] most likely say to [인물 B]?"로 대본을 끝맺고, options는 인물 A가 할 자연스러운 영어 발화 문장 5개로 구성',
    optionStyleHintKo: '상황 설명 후 화자가 상대방에게 할 적절한 우리말 발화 문장 5개',
  },
  {
    value: '복합(주제+언급안됨)',
    label: '복합 담화 (주제 · 언급되지 않은 것)',
    csatNo: '16~17번',
    csatPart: '듣기',
    csatCategory: '복합 이해',
    csatTextType: '긴 강연 담화(2회)',
    csatMarks: '2점',
    mode: 'std',
    directive: '파악',
    stdSuffix: '02',
    description: '긴 강연·설명 담화(2회 재생)를 듣고 주제(16번) 또는 언급되지 않은 항목(17번) 고르기',
    defaultOptionLang: 'en',
    optionStyleHintEn: '수능 16~17번 표준에 따라 긴 설명 담화의 핵심 주제를 담은 병렬 구조 영어 명사구 5개(16번형, 예: ways to ..., benefits of ...) 또는 언급되지 않은 영어 명사 항목 5개(17번형)',
    optionStyleHintKo: '긴 설명 담화의 핵심 주제 우리말 명사구 또는 언급되지 않은 세부 항목 우리말 명사구 5개',
  },
];

export function getDefaultEnglishOptionSkills(mode?: 'ib' | 'std'): string[] {
  const pool =
    mode === 'ib'
      ? IB_SKILLS
      : mode === 'std'
      ? STD_SKILLS
      : [...IB_SKILLS, ...STD_SKILLS];
  return pool.filter((s) => s.defaultOptionLang === 'en').map((s) => s.value);
}

function makeStd(
  code: string,
  statement: string,
  domain: string,
  directive: string,
  recommendedSkillIb: string,
  recommendedSkillStd: string,
  listeningPrimary = true
): AchievementStandardItem {
  return {
    code,
    text: `${code} ${statement}`,
    domain,
    directive,
    recommendedSkillIb,
    recommendedSkillStd,
    listeningPrimary,
  };
}

// 2022 개정 영어과 교육과정(교육부 고시 제2022-33호 [별책 14]) 과목별 성취기준 원문 100% 수록
const CURRICULUM_2022_STANDARDS: Record<string, AchievementStandardItem[]> = {
  // 1. 고등학교 공통과목: 공통영어1 (PDF pp. 48, 50)
  '공통영어1': [
    makeStd('[10공영1-01-01]', '말이나 글에 포함된 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '내용일치', true),
    makeStd('[10공영1-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '의견', true),
    makeStd('[10공영1-01-03]', '말이나 글의 분위기나 화자나 인물의 심정 및 의도 등을 추론한다.', '이해', '추론', '심정·의도 파악', '목적', true),
    makeStd('[10공영1-01-04]', '말이나 글에 나타난 일이나 사건의 논리적 관계를 파악한다.', '이해', '파악', '논리적 관계 파악', '이유', true),
    makeStd('[10공영1-01-05]', '말이나 글에 포함된 표현의 함축적 의미를 추론한다.', '이해', '추론', '함축적 의미 추론', '긴응답', true),
    makeStd('[10공영1-01-06]', '말이나 글의 전개 방식이나 구조를 파악한다.', '이해', '파악', '전개·구조 파악', '도표', true),
    makeStd('[10공영1-01-07]', '말이나 글의 이해를 위한 적절한 전략을 적용한다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[10공영1-01-08]', '말이나 글에 나타난 다양한 관점이나 의견을 포용적인 태도로 분석한다.', '이해', '분석', '관점·의견 분석', '의견', true),
    makeStd('[10공영1-02-01]', '실물, 그림, 사진, 도표 등을 활용하여 내용을 설명한다.', '표현', '설명', '정보 조직', '도표', false),
    makeStd('[10공영1-02-02]', '사실적 정보나 지식을 말이나 글로 전달한다.', '표현', '제시', '듣고 제시하기', '내용일치', false),
    makeStd('[10공영1-02-03]', '경험이나 계획 등을 말하거나 기술한다.', '표현', '묘사', '듣고 묘사하기', '할일', false),
    makeStd('[10공영1-02-04]', '자신의 생각이나 의견, 감정, 감상 등을 표현한다.', '표현', '설명', '듣고 설명하기', '의견', false),
    makeStd('[10공영1-02-05]', '듣거나 읽은 내용을 요약하여 말하거나 기술한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[10공영1-02-06]', '어휘나 표현을 점검하여 내용을 명확하게 전달한다.', '표현', '활용', '핵심 내용 요약', '긴응답', false),
    makeStd('[10공영1-02-07]', '적절한 전략과 다양한 매체를 활용하여 상황과 목적에 맞게 말하거나 쓴다.', '표현', '활용', '듣고 제시하기', '상황', false),
    makeStd('[10공영1-02-08]', '상대방의 생각이나 관점을 존중하고 언어 예절을 갖추어 표현한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 2. 고등학교 공통과목: 공통영어2 (PDF pp. 55, 57)
  '공통영어2': [
    makeStd('[10공영2-01-01]', '말이나 글에 포함된 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '언급안됨', true),
    makeStd('[10공영2-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '의견', true),
    makeStd('[10공영2-01-03]', '말이나 글의 분위기나 등장인물의 심정 및 의도 등을 추론한다.', '이해', '추론', '심정·의도 파악', '상황', true),
    makeStd('[10공영2-01-04]', '말이나 글에 나타난 일이나 사건의 논리적 관계를 파악한다.', '이해', '파악', '논리적 관계 파악', '이유', true),
    makeStd('[10공영2-01-05]', '말이나 글에 포함된 표현의 함축적 의미를 추론한다.', '이해', '추론', '함축적 의미 추론', '상황', true),
    makeStd('[10공영2-01-06]', '말이나 글의 전개 방식이나 구조를 파악한다.', '이해', '파악', '전개·구조 파악', '도표', true),
    makeStd('[10공영2-01-07]', '다양한 매체의 말이나 글을 비판적으로 이해한다.', '이해', '분석', '비판적 이해', '내용일치', true),
    makeStd('[10공영2-01-08]', '말이나 글의 이해를 위한 적절한 전략을 적용한다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[10공영2-02-01]', '실물, 그림, 사진, 도표 등을 활용하여 내용을 설명한다.', '표현', '설명', '정보 조직', '도표', false),
    makeStd('[10공영2-02-02]', '사실적 정보나 지식을 말이나 글로 전달한다.', '표현', '제시', '듣고 제시하기', '내용일치', false),
    makeStd('[10공영2-02-03]', '경험이나 계획 등을 말하거나 기술한다.', '표현', '묘사', '듣고 묘사하기', '할일', false),
    makeStd('[10공영2-02-04]', '자신의 생각이나 의견, 감정, 감상 등을 표현한다.', '표현', '설명', '듣고 설명하기', '의견', false),
    makeStd('[10공영2-02-05]', '듣거나 읽은 내용을 요약하여 말하거나 기술한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[10공영2-02-06]', '다양한 소통의 목적에 맞게 말하거나 글로 표현한다.', '표현', '제시', '듣고 제시하기', '목적', false),
    makeStd('[10공영2-02-07]', '어휘나 표현을 점검하여 내용을 명확하게 전달한다.', '표현', '활용', '핵심 내용 요약', '긴응답', false),
    makeStd('[10공영2-02-08]', '적절한 전략과 다양한 매체를 활용하여 상황과 목적에 맞게 말하거나 쓴다.', '표현', '활용', '듣고 제시하기', '상황', false),
    makeStd('[10공영2-02-09]', '다른 사람과 의견을 조율하며 문제 해결을 위해 협력한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 3. 고등학교 공통과목: 기본영어1 (PDF pp. 69, 71)
  '기본영어1': [
    makeStd('[10기영1-01-01]', '말이나 글의 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '내용일치', true),
    makeStd('[10기영1-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '요지', true),
    makeStd('[10기영1-01-03]', '화자나 필자 또는 인물의 의도 및 목적을 파악한다.', '이해', '파악', '심정·의도 파악', '목적', true),
    makeStd('[10기영1-01-04]', '화자나 필자 또는 인물의 심정이나 태도를 파악한다.', '이해', '파악', '심정·의도 파악', '상황', true),
    makeStd('[10기영1-01-05]', '말이나 글에 나타난 일이나 사건의 절차나 순서를 파악한다.', '이해', '조직', '정보 조직', '할일', true),
    makeStd('[10기영1-01-06]', '말이나 글의 전개 방식이나 구조를 파악한다.', '이해', '파악', '전개·구조 파악', '도표', true),
    makeStd('[10기영1-01-07]', '적절한 듣기 또는 읽기 전략을 적용하고 성찰한다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[10기영1-01-08]', '다양한 매체로 듣거나 읽으며 학습 동기를 형성한다.', '이해', '활용', '세부 정보 파악', '내용일치', false),
    makeStd('[10기영1-02-01]', '실물, 그림, 사진, 도표 등에 포함된 사실적 정보를 설명한다.', '표현', '설명', '정보 조직', '도표', false),
    makeStd('[10기영1-02-02]', '경험이나 사건을 묘사한다.', '표현', '묘사', '듣고 묘사하기', '할일', false),
    makeStd('[10기영1-02-03]', '자신의 의견이나 감정을 표현한다.', '표현', '설명', '듣고 설명하기', '의견', false),
    makeStd('[10기영1-02-04]', '목적에 적합한 매체를 활용하여 정보를 전달한다.', '표현', '제시', '듣고 제시하기', '목적', false),
    makeStd('[10기영1-02-05]', '주어진 서식에 맞게 말하거나 글을 쓸 수 있다.', '표현', '조직', '핵심 내용 요약', '내용일치', false),
    makeStd('[10기영1-02-06]', '말이나 글의 목적에 맞게 내용이나 표현을 점검하여 고쳐 쓴다.', '표현', '활용', '핵심 내용 요약', '긴응답', false),
    makeStd('[10기영1-02-07]', '적절한 말하기 또는 쓰기 전략을 적용하고 성찰한다.', '표현', '활용', '듣고 응답하기', '상황', false),
    makeStd('[10기영1-02-08]', '의사소통 활동에 흥미와 자신감을 가지고 능동적으로 참여한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 4. 고등학교 공통과목: 기본영어2 (PDF pp. 75, 77)
  '기본영어2': [
    makeStd('[10기영2-01-01]', '말이나 글의 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '언급안됨', true),
    makeStd('[10기영2-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '의견', true),
    makeStd('[10기영2-01-03]', '화자나 필자 또는 인물의 의도 및 목적을 근거를 찾아 파악한다.', '이해', '추론', '심정·의도 파악', '목적', true),
    makeStd('[10기영2-01-04]', '화자나 필자 또는 인물의 심정이나 태도를 근거를 찾아 파악한다.', '이해', '추론', '심정·의도 파악', '상황', true),
    makeStd('[10기영2-01-05]', '말이나 글에 나타난 일이나 사건의 절차나 순서를 파악한다.', '이해', '조직', '정보 조직', '할일', true),
    makeStd('[10기영2-01-06]', '말이나 글의 전개 구조 및 논리적 관계를 파악한다.', '이해', '파악', '논리적 관계 파악', '이유', true),
    makeStd('[10기영2-01-07]', '적절한 듣기 또는 읽기 전략을 적용하고 성찰한다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[10기영2-01-08]', '다양한 매체로 듣거나 읽으며 학습 동기를 형성한다.', '이해', '활용', '세부 정보 파악', '내용일치', false),
    makeStd('[10기영2-02-01]', '실물, 그림, 사진, 도표 등에 포함된 사실적 정보를 설명한다.', '표현', '설명', '정보 조직', '도표', false),
    makeStd('[10기영2-02-02]', '경험이나 사건을 묘사한다.', '표현', '묘사', '듣고 묘사하기', '할일', false),
    makeStd('[10기영2-02-03]', '의견이나 감정을 근거를 들어 표현한다.', '표현', '설명', '듣고 설명하기', '이유', false),
    makeStd('[10기영2-02-04]', '목적에 적합한 매체를 활용하여 정보를 전달한다.', '표현', '제시', '듣고 제시하기', '목적', false),
    makeStd('[10기영2-02-05]', '주어진 서식을 활용하여 말하거나 글을 쓴다.', '표현', '조직', '핵심 내용 요약', '내용일치', false),
    makeStd('[10기영2-02-06]', '말이나 글의 목적에 맞게 내용이나 표현을 점검하여 고쳐 쓴다.', '표현', '활용', '핵심 내용 요약', '긴응답', false),
    makeStd('[10기영2-02-07]', '적절한 말하기 또는 쓰기 전략을 적용하고 성찰한다.', '표현', '활용', '듣고 응답하기', '상황', false),
    makeStd('[10기영2-02-08]', '의사소통 활동에 흥미와 자신감을 가지고 능동적으로 참여한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 5. 일반 선택: 영어Ⅰ (PDF pp. 92, 95)
  '영어Ⅰ': [
    makeStd('[12영Ⅰ-01-01]', '말이나 글의 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '내용일치', true),
    makeStd('[12영Ⅰ-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '요지', true),
    makeStd('[12영Ⅰ-01-03]', '화자나 필자의 심정이나 의도를 추론한다.', '이해', '추론', '심정·의도 파악', '목적', true),
    makeStd('[12영Ⅰ-01-04]', '말이나 글에서 일이나 사건의 논리적 관계를 파악한다.', '이해', '파악', '논리적 관계 파악', '이유', true),
    makeStd('[12영Ⅰ-01-05]', '말이나 글의 맥락을 바탕으로 어구나 문장의 함축적 의미를 추론한다.', '이해', '추론', '함축적 의미 추론', '긴응답', true),
    makeStd('[12영Ⅰ-01-06]', '말이나 글의 전개 방식이나 구조를 파악한다.', '이해', '파악', '전개·구조 파악', '도표', true),
    makeStd('[12영Ⅰ-01-07]', '적절한 전략을 활용하여 다양한 매체로 된 말이나 글의 의미를 파악한다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[12영Ⅰ-01-08]', '우리 문화 및 타 문화의 다양한 관점에 대해 포용하고 공감하는 태도를 가진다.', '이해', '분석', '관점·의견 분석', '의견', false),
    makeStd('[12영Ⅰ-02-01]', '사실적 정보를 말이나 글로 설명한다.', '표현', '설명', '듣고 설명하기', '내용일치', false),
    makeStd('[12영Ⅰ-02-02]', '경험이나 계획 또는 일이나 사건을 말이나 글로 설명한다.', '표현', '설명', '듣고 묘사하기', '할일', false),
    makeStd('[12영Ⅰ-02-03]', '상대방을 배려하고 존중하는 태도로 자신의 의견이나 감정을 표현한다.', '표현', '상호작용', '듣고 응답하기', '의견', false),
    makeStd('[12영Ⅰ-02-04]', '듣거나 읽은 내용을 말이나 글로 요약한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[12영Ⅰ-02-05]', '서신, 신청서, 지원서 등의 서식을 목적에 맞게 작성한다.', '표현', '조직', '정보 조직', '언급안됨', false),
    makeStd('[12영Ⅰ-02-06]', '글의 구조나 내용 및 표현을 점검하고 쓰기 윤리를 준수하여 고쳐 쓴다.', '표현', '활용', '핵심 내용 요약', '내용일치', false),
    makeStd('[12영Ⅰ-02-07]', '다양한 매체와 적절한 전략을 활용하여 정보를 창의적으로 전달한다.', '표현', '제시', '듣고 제시하기', '상황', false),
    makeStd('[12영Ⅰ-02-08]', '협력적이고 능동적으로 말하기나 쓰기 과업을 수행한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 6. 일반 선택: 영어Ⅱ (PDF pp. 108, 110)
  '영어Ⅱ': [
    makeStd('[12영Ⅱ-01-01]', '다양한 주제에 대한 말이나 글의 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '언급안됨', true),
    makeStd('[12영Ⅱ-01-02]', '말이나 글의 주제나 요지를 파악한다.', '이해', '파악', '주제·요지 파악', '요지', true),
    makeStd('[12영Ⅱ-01-03]', '말이나 글에 나타난 화자, 필자, 인물 등의 심정이나 의도를 추론한다.', '이해', '추론', '심정·의도 파악', '상황', true),
    makeStd('[12영Ⅱ-01-04]', '말이나 글에서 일이나 사건의 논리적 관계를 추론한다.', '이해', '추론', '논리적 관계 파악', '이유', true),
    makeStd('[12영Ⅱ-01-05]', '말이나 글의 맥락을 바탕으로 함축된 의미를 추론한다.', '이해', '추론', '함축적 의미 추론', '상황', true),
    makeStd('[12영Ⅱ-01-06]', '다양한 유형의 말이나 글의 전개 방식이나 구조를 파악한다.', '이해', '파악', '전개·구조 파악', '복합(주제+언급안됨)', true),
    makeStd('[12영Ⅱ-01-07]', '적절한 전략을 적용하여 다양한 매체 자료의 말이나 글을 이해한다.', '이해', '활용', '이해 전략 활용', '도표', true),
    makeStd('[12영Ⅱ-01-08]', '다양한 문화와 관점에 대해 포용하고 공감하는 태도를 가진다.', '이해', '분석', '관점·의견 분석', '의견', false),
    makeStd('[12영Ⅱ-02-01]', '다양한 주제에 대한 사실적 정보를 말이나 글로 설명한다.', '표현', '설명', '듣고 설명하기', '내용일치', false),
    makeStd('[12영Ⅱ-02-02]', '지식과 경험을 활용하여 자신의 감상이나 느낌을 표현한다.', '표현', '묘사', '듣고 묘사하기', '상황', false),
    makeStd('[12영Ⅱ-02-03]', '상대방을 배려하고 존중하는 태도로 자신의 의견이나 주장을 제시한다.', '표현', '제시', '관점·의견 분석', '의견', false),
    makeStd('[12영Ⅱ-02-04]', '다양한 주제에 대해 듣거나 읽은 내용을 재구성하여 요약한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[12영Ⅱ-02-05]', '적절한 전략을 활용하여 논리적으로 대상을 설득한다.', '표현', '설명', '듣고 설명하기', '목적', false),
    makeStd('[12영Ⅱ-02-06]', '자기소개서, 이력서, 보고서 등의 서식을 목적에 맞게 작성한다.', '표현', '조직', '정보 조직', '언급안됨', false),
    makeStd('[12영Ⅱ-02-07]', '글을 쓰는 과정에서 글의 내용과 형식을 점검하고 쓰기 윤리를 준수하여 고쳐 쓴다.', '표현', '활용', '핵심 내용 요약', '내용일치', false),
    makeStd('[12영Ⅱ-02-08]', '다양한 매체를 활용하여 정보를 창의적이고 효과적으로 전달한다.', '표현', '제시', '듣고 제시하기', '도표', false),
    makeStd('[12영Ⅱ-02-09]', '원활한 의견 교환을 위해 협력적이고 능동적으로 의사소통 활동에 참여한다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 7. 진로 선택: 직무 영어 (PDF p. 137)
  '직무 영어': [
    makeStd('[12직영01-01]', '진로 및 직무 관련 주제에 관하여 주요 내용을 파악한다.', '통합', '파악', '주제·요지 파악', '요지', true),
    makeStd('[12직영01-02]', '직무 수행과 관련된 말이나 대화를 듣고 상황 및 화자 간의 관계를 파악한다.', '통합', '추론', '심정·의도 파악', '짧은응답', true),
    makeStd('[12직영01-03]', '진로 탐색 및 직무 수행과 관련된 일이나 사건의 절차나 순서를 파악한다.', '통합', '조직', '정보 조직', '할일', true),
    makeStd('[12직영01-04]', '직무 수행과 관련된 정보에 대해 적절한 의사소통 전략을 적용하여 묻고 답한다.', '통합', '상호작용', '듣고 응답하기', '긴응답', true),
    makeStd('[12직영01-05]', '직무 수행과 관련된 사실적 정보를 다양한 매체를 활용하여 재구성하여 전달한다.', '통합', '제시', '듣고 제시하기', '도표', true),
    makeStd('[12직영01-06]', '진로 탐색 및 직무 수행 상황이나 목적에 맞는 서식의 글을 작성한다.', '통합', '조직', '세부 정보 파악', '언급안됨', false),
    makeStd('[12직영01-07]', '직무와 관련된 문화의 다양성에 대해 공감하며 협력적으로 소통하는 태도를 가진다.', '통합', '상호작용', '관점·의견 분석', '상황', false),
    makeStd('[12직영01-08]', '직무 의사소통과 관련하여 개인의 권리와 정보 보안에 대한 책무성을 인식한다.', '통합', '분석', '비판적 이해', '내용일치', false),
  ],

  // 8. 진로 선택: 심화 영어 (PDF pp. 164, 166)
  '심화 영어': [
    makeStd('[12심영01-01]', '다양한 주제나 기초 학문 분야 주제의 말이나 글의 주요 내용을 파악한다.', '이해', '파악', '주제·요지 파악', '복합(주제+언급안됨)', true),
    makeStd('[12심영01-02]', '다양한 장르의 말이나 글에서 화자, 필자, 등장인물 등의 심정이나 의도를 추론한다.', '이해', '추론', '심정·의도 파악', '목적', true),
    makeStd('[12심영01-03]', '다양한 장르의 말이나 글을 듣거나 읽고 이어질 내용을 예측한다.', '이해', '추론', '듣고 응답하기', '긴응답', true),
    makeStd('[12심영01-04]', '말이나 글의 구성 방식을 파악하여 내용의 논리적 관계를 추론한다.', '이해', '추론', '논리적 관계 파악', '이유', true),
    makeStd('[12심영01-05]', '말이나 글로 표현된 어휘, 어구, 문장의 함축적 의미를 맥락에 맞게 추론한다.', '이해', '추론', '함축적 의미 추론', '상황', true),
    makeStd('[12심영01-06]', '다양한 매체의 말이나 글에 표현된 의견이나 주장을 비판적으로 평가한다.', '이해', '분석', '비판적 이해', '의견', true),
    makeStd('[12심영01-07]', '우리 문화 및 타 문화의 생활 양식, 사고방식, 의사소통 방식에 관한 말이나 글을 듣거나 읽고 문화의 다양성에 대한 포용적인 태도를 기른다.', '이해', '분석', '관점·의견 분석', '내용일치', false),
    makeStd('[12심영01-08]', '적절한 전략을 적용하여 다양한 매체로 표현된 말이나 글을 이해한다.', '이해', '활용', '이해 전략 활용', '도표', true),
    makeStd('[12심영02-01]', '사실적 정보를 기술하거나 설명한다.', '표현', '설명', '듣고 설명하기', '내용일치', false),
    makeStd('[12심영02-02]', '다양한 장르의 글을 읽고 자신의 감상이나 느낌을 표현한다.', '표현', '묘사', '듣고 묘사하기', '상황', false),
    makeStd('[12심영02-03]', '상대방의 의사소통 방식을 고려하여 의견을 조정하며 토의한다.', '표현', '상호작용', '듣고 응답하기', '의견', false),
    makeStd('[12심영02-04]', '듣거나 읽은 내용을 자신의 말이나 글로 요약한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[12심영02-05]', '말이나 글의 내용을 비교·대조한다.', '표현', '분석', '정보 조직', '도표', false),
    makeStd('[12심영02-06]', '다양한 매체의 정보를 재구성하여 발표한다.', '표현', '제시', '듣고 제시하기', '언급안됨', false),
    makeStd('[12심영02-07]', '글의 내용과 형식을 점검하여 정보 윤리에 맞게 고쳐 쓴다.', '표현', '활용', '핵심 내용 요약', '내용일치', false),
    makeStd('[12심영02-08]', '적절한 전략을 적용하여 다양한 언어·문화적 배경을 가진 영어 사용자와 공감하며 소통하는 태도를 가진다.', '표현', '상호작용', '듣고 응답하기', '긴응답', false),
  ],

  // 9. 융합 선택: 실생활 영어 회화 (PDF p. 205)
  '실생활 영어 회화': [
    makeStd('[12실영01-01]', '실생활에 관한 말이나 대화를 듣고 핵심 정보를 파악한다.', '통합', '파악', '세부 정보 파악', '내용일치', true),
    makeStd('[12실영01-02]', '실생활에 관한 말이나 대화를 듣고 화자의 의도나 목적을 추론한다.', '통합', '추론', '심정·의도 파악', '목적', true),
    makeStd('[12실영01-03]', '자신이나 주변 사람 또는 사물을 자신감 있게 소개한다.', '통합', '묘사', '듣고 묘사하기', '짧은응답', false),
    makeStd('[12실영01-04]', '존중과 배려의 자세로 상대방의 말을 경청하고 자신의 의견이나 감정을 표현한다.', '통합', '상호작용', '심정·의도 파악', '상황', true),
    makeStd('[12실영01-05]', '실생활에 관한 경험이나 사건 또는 간단한 시각 자료를 묘사한다.', '통합', '묘사', '정보 조직', '도표', true),
    makeStd('[12실영01-06]', '실생활에 필요한 일의 방법이나 절차를 설명한다.', '통합', '설명', '듣고 설명하기', '할일', true),
    makeStd('[12실영01-07]', '실생활에서 상황이나 목적에 맞게 대화를 이어 간다.', '통합', '상호작용', '듣고 응답하기', '긴응답', true),
    makeStd('[12실영01-08]', '의사소통 상황이나 목적에 맞게 언어적·비언어적 표현을 사용하여 반응한다.', '통합', '상호작용', '듣고 응답하기', '상황', true),
    makeStd('[12실영01-09]', '의사소통 상황이나 목적에 맞게 적절한 전략을 적용하여 대화에 참여한다.', '통합', '활용', '이해 전략 활용', '할일', true),
  ],

  // 10. 중학교 공통 교육과정: 영어 (PDF pp. 26, 28)
  '영어': [
    makeStd('[9영01-01]', '단어, 어구, 문장을 듣고 연음이나 축약된 소리를 식별한다.', '이해', '파악', '세부 정보 파악', '할일', true),
    makeStd('[9영01-02]', '친숙한 주제에 관한 담화나 글에서 세부 정보를 파악한다.', '이해', '파악', '세부 정보 파악', '내용일치', true),
    makeStd('[9영01-03]', '친숙한 주제에 관한 담화나 글의 중심 내용을 파악한다.', '이해', '파악', '주제·요지 파악', '요지', true),
    makeStd('[9영01-04]', '친숙한 주제에 관한 담화나 글에서 일이나 사건의 논리적 관계를 파악한다.', '이해', '파악', '논리적 관계 파악', '이유', true),
    makeStd('[9영01-05]', '친숙한 주제에 관한 담화나 글에서 인물의 기분이나 감정을 추론한다.', '이해', '추론', '심정·의도 파악', '상황', true),
    makeStd('[9영01-06]', '친숙한 주제에 관한 담화나 글에서 화자나 필자의 의도나 목적을 추론한다.', '이해', '추론', '심정·의도 파악', '목적', true),
    makeStd('[9영01-07]', '단어, 어구, 문장의 함축적 의미를 추론한다.', '이해', '추론', '함축적 의미 추론', '긴응답', true),
    makeStd('[9영01-08]', '적절한 전략을 활용하여 다양한 매체로 표현된 담화나 글을 듣거나 읽는다.', '이해', '활용', '이해 전략 활용', '숫자', true),
    makeStd('[9영01-09]', '다양한 관점을 존중하는 태도로 듣거나 읽는다.', '이해', '분석', '관점·의견 분석', '의견', false),
    makeStd('[9영01-10]', '자신의 관심사에 관한 다양한 담화나 글을 선택하여 적극적으로 듣거나 읽는다.', '이해', '활용', '세부 정보 파악', '언급안됨', false),
    makeStd('[9영02-01]', '연음이나 축약된 소리를 활용하여 단어, 어구, 문장을 말한다.', '표현', '활용', '듣고 응답하기', '긴응답', false),
    makeStd('[9영02-02]', '대상이나 인물의 감정을 묘사한다.', '표현', '묘사', '듣고 묘사하기', '상황', false),
    makeStd('[9영02-03]', '친숙한 주제에 관해 사실적 정보를 설명한다.', '표현', '설명', '듣고 설명하기', '도표', false),
    makeStd('[9영02-04]', '친숙한 주제에 관해 경험이나 계획을 설명한다.', '표현', '설명', '듣고 묘사하기', '할일', false),
    makeStd('[9영02-05]', '친숙한 주제에 관해 일이나 사건의 논리적 관계를 설명한다.', '표현', '설명', '논리적 관계 파악', '이유', false),
    makeStd('[9영02-06]', '친숙한 주제에 관해 자신의 의견을 주장한다.', '표현', '제시', '주제·요지 파악', '의견', false),
    makeStd('[9영02-07]', '친숙한 주제에 관해 듣거나 읽고 내용을 요약한다.', '표현', '요약', '핵심 내용 요약', '요지', false),
    makeStd('[9영02-08]', '간단한 일기, 편지, 이메일 등의 글을 쓴다.', '표현', '조직', '정보 조직', '언급안됨', false),
    makeStd('[9영02-09]', '적절한 매체를 활용하여 정보 윤리를 준수하며 말하거나 쓴다.', '표현', '제시', '듣고 제시하기', '목적', false),
    makeStd('[9영02-10]', '적절한 전략을 활용하여 상황이나 목적에 맞게 말하거나 쓴다.', '표현', '활용', '듣고 응답하기', '상황', false),
    makeStd('[9영02-11]', '상대방을 배려하는 태도로 말하거나 쓴다.', '표현', '상호작용', '듣고 응답하기', '짧은응답', false),
  ],
};

// 과목별 성취기준 조회 헬퍼 (2022 개정 영어과 교육과정 전 과목 완벽 매핑)
export function getAchievementStandardsForSubject(subjectName: string): AchievementStandardItem[] {
  const normalized = subjectName === '중학교 영어' ? '영어' : subjectName.trim();
  return CURRICULUM_2022_STANDARDS[normalized] || CURRICULUM_2022_STANDARDS['공통영어1'];
}

// 자동 배정용 핵심 듣기·이해 성취기준 조회 헬퍼
export function getListeningPrimaryStandardsForSubject(subjectName: string): AchievementStandardItem[] {
  const all = getAchievementStandardsForSubject(subjectName);
  const primary = all.filter((s) => s.listeningPrimary !== false);
  return primary.length > 0 ? primary : all;
}

// [별표 1] 소재 9대 범주 및 35개 소범주 (대구미래역량교육과정 원문)
export const TOPICS: TopicItem[] = [
  {
    value: '학교생활',
    description: '학교 행사, 동아리, 수행평가, 교우 관계, 진로·진학 등 학교 일상',
    subtopics: [
      { value: '학교 활동', description: '교내 특강, 축제, 동아리, 학사 일정 및 학교 행사' },
      { value: '교우 관계', description: '친구 간 협력, 조별 과제, 학교생활 소통' },
      { value: '진로·진학', description: '멘토링, 진로 탐색, 대학·직업 체험' },
    ],
  },
  {
    value: '개인생활',
    description: '취미·여행·운동·쇼핑 등 여가 선용, 개인 건강 관리, 개인 일상',
    subtopics: [
      { value: '여가 선용', description: '취미, 오락, 여행, 운동, 쇼핑 등 여가 활동' },
      { value: '건강 관리', description: '보건, 위생, 수면, 영양, 운동 습관' },
      { value: '개인 일상', description: '일정 관리, 관심사, 생활 습관' },
    ],
  },
  {
    value: '사회생활',
    description: '봉사·근로·직업 윤리, 온·오프라인 대인 관계, 지역사회 행사',
    subtopics: [
      { value: '대인 관계', description: '음성 메시지, 소셜 미디어 소통, 약속 조정' },
      { value: '사회적 행사', description: '지역 도서관·박물관 프로그램, 지역 축제, 캠페인' },
      { value: '근로', description: '아르바이트, 인턴십, 직업 윤리' },
    ],
  },
  {
    value: '생태전환',
    description: '기후변화와 생태계 문제, 친환경 실천, 다회용기·자원 순환',
    subtopics: [
      { value: '생태전환 실천', description: '다회용 컵 공유, 플라스틱 감축, 업사이클링, 에너지 절약' },
      { value: '기후변화·생태계 문제', description: '탄소 발자국, 기후 위기, 생물 다양성 보전' },
      { value: '생태계와 인간', description: '자연환경과 생태 윤리, 지속가능 발전' },
    ],
  },
  {
    value: '디지털·인공지능',
    description: 'AI·디지털 기술 활용, 온라인 협업, 디지털 안전 및 미디어 윤리',
    subtopics: [
      { value: '디지털 기술 활용', description: '생성형 AI, 스마트 학습 도구, 앱 활용' },
      { value: '디지털 안전·윤리', description: '알고리즘 편향, 개인정보 보호, 딥페이크·저작권 윤리' },
      { value: '디지털 의사소통·협력', description: '온라인 플랫폼 협업 및 정보 공유' },
      { value: '정보 처리·생성', description: '데이터 분석, 디지털 콘텐츠 제작' },
    ],
  },
  {
    value: '민주시민',
    description: '봉사·배려·책임감, 미디어 리터러시, 합리적 소비 및 사회 현안',
    subtopics: [
      { value: '사회 현안', description: '합리적 소비, 행동경제학(희소성 효과), 청소년·인구 현안' },
      { value: '인성', description: '지역사회 봉사, 공중도덕, 배려와 협력' },
      { value: '미디어 리터러시·비판적 사고', description: '광고·뉴스 비평, 팩트체크, 민주적 의사 결정' },
      { value: '민주시민·세계시민 의식', description: '인권, 글로벌 에티켓, 공정 무역' },
      { value: '공동체 참여', description: '학생 자치, 지역 공동체 문제 해결' },
    ],
  },
  {
    value: '가정생활',
    description: '의복·명절·음식·주거, 가족 행사 및 가사 분담',
    subtopics: [
      { value: '가정 일상', description: '가족 행사 준비, 집안일 분담, 주말 계획' },
      { value: '의식주', description: '요리, 식습관, 주거 환경 정리' },
    ],
  },
  {
    value: '문화',
    description: '우리 문화 소개, 세대·문화권 간 관습 차이, 예술·스포츠 교류',
    subtopics: [
      { value: '우리 문화 소개', description: '한식, 전통문화, K-컬처 체험 안내' },
      { value: '문화권의 관습·가치', description: '세계 각국의 생활 양식과 의사소통 예절' },
      { value: '세계 문화의 일상', description: '세계 축제, 예술, 건축, 여행지' },
      { value: '세대·성별 문화 차이', description: '세대 간 소통과 공감' },
      { value: '언어·문화 차이', description: '비언어적 표현 및 문화적 맥락 차이' },
      { value: '문화 간 교류·협력', description: '국제 교류 프로그램, 교환학생 활동' },
    ],
  },
  {
    value: '일반교양',
    description: '안전 교육, 자연·과학 원리, 경제·심리·인문·예술 교양',
    subtopics: [
      { value: '교양 지식', description: '행동경제학, 심리 효과, 생활 과학, 우주·해양' },
      { value: '안전', description: '생활 안전, 실험실·재난·교통 안전 수칙' },
      { value: '학문적 소양', description: '인문학, 사회 과학, 자연 과학 강연' },
      { value: '자연 현상', description: '동식물 생태, 계절과 기상 현상' },
      { value: '언어·문학·예술', description: '전시회, 음악회, 창작 활동' },
      { value: '애국·평화·통일', description: '역사 유산 보존 및 평화 교육' },
    ],
  },
];

// 문항 형식 옵션 (IB DP English B Paper 2 기출 6종 + IB 확장·대구형 3종 + 기존 수능형 5지선다)
export interface QuestionFormatMeta {
  id: QuestionFormatType;
  label: string;
  shortBadge: string;
  isConstructed: boolean;
  choiceCount?: 3 | 5;
  group: 'ib_paper2' | 'daegu_ib' | 'std_mcq';
  ibTaskInstruction?: string; // 영문 발문 지시문 패턴
  taskInstructionKo?: string; // 한국어 번역 발문 지시문 패턴
  typicalMarks?: string;      // 권장 배점
  ibTextPairing?: string;     // 어울리는 오디오 텍스트 유형
  description: string;
  pdfRef: string;
}

export const QUESTION_FORMATS: QuestionFormatMeta[] = [
  {
    id: 'ib_mcq_3',
    label: '5지선다 선택형 (① ~ ⑤)',
    shortBadge: '5지선다(①~⑤)',
    isConstructed: false,
    choiceCount: 5,
    group: 'ib_paper2',
    ibTaskInstruction: 'Choose the correct answer.',
    taskInstructionKo: '다음을 듣고, 가장 적절한 답을 고르시오.',
    typicalMarks: '2점',
    ibTextPairing: '대화 · 인터뷰 · 강연',
    description: '질문형 또는 문장 완성형(…) 5지선다 객관식 — 요지·화자 태도·함축 추론 평가',
    pdfRef: '핵심 유형 · MCQ',
  },
  {
    id: 'gap_poster',
    label: '노트·표·안내문 빈칸 완성형 (3단어 이내)',
    shortBadge: '노트·표 빈칸(≤3단어)',
    isConstructed: true,
    group: 'ib_paper2',
    ibTaskInstruction: 'Complete the gaps. Use no more than three words.',
    taskInstructionKo: '다음을 듣고, 빈칸에 들어갈 말을 각각 영어 3단어 이내로 쓰시오.',
    typicalMarks: '3점',
    ibTextPairing: '안내 방송 · 강연 · 인터뷰',
    description: '노트·안내문·포스터·요약표의 빈칸 [–1–]~[–3–] 완성 — 괄호 허용·대체 정답 채점기준 적용',
    pdfRef: '핵심 유형 · Gap-fill',
  },
  {
    id: 'ib_multi_true',
    label: '참인 진술 복수 선택형 (True Statements)',
    shortBadge: '참인 진술 복수선택',
    isConstructed: true,
    group: 'ib_paper2',
    ibTaskInstruction: 'Choose the [two/four] true statements.',
    taskInstructionKo: '다음을 듣고, 내용과 일치하는 참인 진술 2개(또는 4개)를 고르시오.',
    typicalMarks: '2~4점',
    ibTextPairing: '담화 · 인터뷰 · 대화',
    description: '제시된 진술문(A~E / A~H) 중 대본 내용과 일치하는 참인 진술 복수 선택 (초과 선택 감점 규칙 반영)',
    pdfRef: '핵심 유형 · Multi-True',
  },
  {
    id: 'short_en',
    label: '영어 단답형 (Wh-질문)',
    shortBadge: '영어 단답형',
    isConstructed: true,
    group: 'ib_paper2',
    ibTaskInstruction: 'Answer the following questions.',
    taskInstructionKo: '다음을 듣고, 물음에 영어로 간결하게 답하시오.',
    typicalMarks: '3점',
    ibTextPairing: '인터뷰 · 강연 · 대화',
    description: 'Who·What·Why·How 직접 질문에 영어 핵심 어구로 답하기 (허용/불허 채점기준 포함)',
    pdfRef: '핵심 유형 · Short Answer',
  },
  {
    id: 'ib_speaker_match',
    label: '화자·관점 매칭 체크표 (Whose opinion?)',
    shortBadge: '화자·관점 매칭표',
    isConstructed: true,
    group: 'ib_paper2',
    ibTaskInstruction: 'Tick [✓] Speaker A / Speaker B / Both.',
    taskInstructionKo: '대화를 듣고, 각 진술에 해당하는 화자(남자/여자/둘 다)에 체크(✓)하시오.',
    typicalMarks: '3~4점',
    ibTextPairing: '토론 · 인터뷰 · 2인 대화',
    description: '두 화자의 의견·경험을 듣고 각 진술의 주체(Speaker A / Speaker B / Both)를 체크표에 분류',
    pdfRef: '핵심 유형 · Speaker Match',
  },
  {
    id: 'ib_match_info',
    label: '정보·문장 연결 매칭형 (여분 보기 포함)',
    shortBadge: '정보·문장 매칭',
    isConstructed: true,
    group: 'ib_paper2',
    ibTaskInstruction: 'Match items / sentence halves (extra options).',
    taskInstructionKo: '다음을 듣고, 항목(1~4)과 알맞은 설명(A~F)을 연결하시오. (남는 보기 2개 포함)',
    typicalMarks: '3~4점',
    ibTextPairing: '강연 · 인터뷰 · 안내 담화',
    description: '문장 앞·뒷부분 또는 인물·주제(1~4)와 핵심 설명(A~F 여분 오답 포함)을 정확히 짝짓기',
    pdfRef: '핵심 유형 · Matching',
  },
  {
    id: 'tf_justify',
    label: '진위(T/F) 판별 및 근거 서술형',
    shortBadge: 'T/F + 근거 서술',
    isConstructed: true,
    group: 'daegu_ib',
    ibTaskInstruction: 'State True or False and justify your answer.',
    taskInstructionKo: '다음을 듣고, 각 진술의 참/거짓(True/False)을 판별하고 근거를 쓰시오.',
    typicalMarks: '3~4점',
    ibTextPairing: '토론 · 강연 · 대화',
    description: '진술문의 참/거짓(True/False)을 판별하고 담화 속 핵심 근거를 함께 서술 (판정+근거 결합 채점)',
    pdfRef: '확장 서답 · T/F Justification',
  },
  {
    id: 'ib_order',
    label: '사건·절차 순서 배열형 (Sequencing)',
    shortBadge: '순서 배열형',
    isConstructed: true,
    group: 'daegu_ib',
    ibTaskInstruction: 'Put the events/steps in the correct order.',
    taskInstructionKo: '다음을 듣고, 사건이나 절차를 일어난 순서대로 배열하시오.',
    typicalMarks: '2~3점',
    ibTextPairing: '안내 방송 · 절차 설명 · 대화',
    description: '담화·대화에 제시된 사건·절차·지시사항(A~D)을 들은 순서대로 올바르게 배열',
    pdfRef: '확장 서답 · Sequencing',
  },
  {
    id: 'short_kr',
    label: '우리말 의도·이유·함축 서술형',
    shortBadge: '우리말 서술형',
    isConstructed: true,
    group: 'daegu_ib',
    ibTaskInstruction: 'Explain the speaker’s intention, reason, or implied meaning in Korean.',
    taskInstructionKo: '다음을 듣고, 화자의 의도·이유·함축 의미를 우리말로 구체적으로 서술하시오.',
    typicalMarks: '3~4점',
    ibTextPairing: '음성 메시지 · 대화 · 강연',
    description: '음성 메시지·대화를 듣고 화자의 궁극적 의도(요청 사항), 이유, 함축적 의미를 우리말로 서술',
    pdfRef: '확장 서답 · 우리말 서술',
  },
  {
    id: 'mcq_5',
    label: '수능형 5지선다 객관식 (①~⑤)',
    shortBadge: '수능 5지선다',
    isConstructed: false,
    choiceCount: 5,
    group: 'std_mcq',
    typicalMarks: '2~3점',
    ibTextPairing: '수능 1~17번 공식 유형',
    description: '대학수학능력시험 영어 듣기(1~17번) 공식 5지선다 객관식',
    pdfRef: '수능 1~17번 · 5지선다',
  },
];

// 어휘 수준 정의
export interface VocabLevelMeta {
  id: VocabLevelId;
  label: string;
  shortLabel: string;
  wordPoolDesc: string;
  cefr: string;
  promptGuide: string;
}

export const VOCAB_LEVELS: VocabLevelMeta[] = [
  {
    id: 'mid_basic',
    label: '중학교 영어 · 실생활 영어 회화 수준 ([별표 3] 1,500단어 이내)',
    shortLabel: '중학·실생활회화 (1,500단어 이내)',
    wordPoolDesc: '1,500단어 이내 (CEFR A2)',
    cefr: 'CEFR A2',
    promptGuide: '2022 개정 [별표 3] 중학교·실생활 회화 권장 어휘(1,500단어 이내, CEFR A2) 범위의 아주 친숙한 일상 구어체만 사용하세요. 한 문장 12단어 내외로 간결하게 쓰고, 추상적·전문적 문어 어휘(예: meteorological, utilize, relocate, ecological 등)를 절대 쓰지 마세요.',
  },
  {
    id: 'high1_common',
    label: '고1 공통영어1·2(1,800단어) · 기본영어1·2(1,600단어) 수준',
    shortLabel: '고1 공통·기본영어 (1,600~1,800단어)',
    wordPoolDesc: '1,600~1,800단어 이내 (CEFR B1)',
    cefr: 'CEFR B1',
    promptGuide: '2022 개정 [별표 3] 고1 공통·기본영어(1,600~1,800단어 이내, CEFR B1) 수준의 자연스러운 원어민 일상 구어체만 사용하세요. 귀로 1회 듣고 바로 이해할 수 있는 쉬운 동사·명사(weather forecast, move, fix, start, bad weather 등)를 우선하고, 문어체·학술어·한국어 직역 전문용어를 철저히 배제하세요.',
  },
  {
    id: 'high2_general',
    label: '일반·진로 선택 수준 (영어Ⅰ·직무 영어 2,000 ~ 영어Ⅱ 2,500단어)',
    shortLabel: '일반·진로 선택 (2,000~2,500단어)',
    wordPoolDesc: '2,000~2,500단어 이내 (CEFR B1+~B2)',
    cefr: 'CEFR B1+~B2',
    promptGuide: '2022 개정 [별표 3] 영어Ⅰ·직무 영어(2,000단어) ~ 영어Ⅱ(2,500단어, CEFR B1+~B2) 수준의 자연스러운 구어체와 담화 연결어를 사용하세요. 강연·발표가 아닌 일반 대화에서는 불필요한 학술·행정 문어체 직역을 피하고 원어민이 실제 말하는 표현으로 구성하세요.',
  },
  {
    id: 'high3_advanced',
    label: '심화 영어 · 수능 영어듣기 수준 ([별표 3] 2,800단어 이내)',
    shortLabel: '심화 영어·수능 (2,800단어 이내)',
    wordPoolDesc: '2,800단어 이내 (CEFR B2)',
    cefr: 'CEFR B2',
    promptGuide: '2022 개정 [별표 3] 심화 영어(2,800단어 이내) 및 수능 영어듣기 수준(CEFR B2)의 자연스러운 구어체와 패러프레이징을 활용하세요. 난이도는 생소한 저빈도 전문어가 아니라 맥락 추론과 정보 재진술로 구현하세요.',
  },
];

// 담화·대화 텍스트 유형
export const TEXT_TYPES = [
  { id: '대화문', label: '남·여 2인 대화', promptLabel: '대화문 (남·여 2인 대화)', desc: '학생 간, 교사-학생, 일상·학교 상황 대화' },
  { id: '담화문(안내 방송)', label: '안내 방송·공지', promptLabel: '담화문 (안내 방송·공지)', desc: '교내 방송, 행사·시설 이용 안내' },
  { id: '담화문(음성 메시지)', label: '음성 메시지·전화', promptLabel: '담화문 (음성 메시지·전화)', desc: '일정 변경 요청, 문의, 용건 전달 메시지' },
  { id: '담화문(강연·발표)', label: '수업·특강·발표', promptLabel: '담화문 (수업·특강·발표)', desc: '과학·심리·환경·문화 주제 미니 특강 및 학생 발표' },
  { id: '인터뷰', label: '대담', promptLabel: '인터뷰 (대담)', desc: '전문가·동아리 부장·졸업생 인터뷰 대화' },
  { id: '토론·의견 교환', label: '토론 · 의견 교환', promptLabel: '토론 · 의견 교환', desc: '교내 정책·환경·디지털 이슈에 대한 두 관점 비교' },
];

// [별표 2] 주요 의사소통 기능 대표 항목 (DELTA 91항목 중 듣기 출제 빈출 핵심 태그 + 전체 지원)
export const EXPRESSION_GROUPS: { group: string; items: string[] }[] = [
  {
    group: 'Ⅰ. 정보 전달·요구',
    items: [
      '개인 정보 제공하기',
      '시간 말하기',
      '장소 묘사하기',
      '사물 묘사하기',
      '습관과 일과 묘사하기',
      '경험이나 사건 묘사하기',
      '수정하기',
      '질문하고 답하기',
      '(정체) 확인하기와 상술하기',
    ],
  },
  {
    group: 'Ⅱ. 태도·의견·설득',
    items: [
      '제안·권유하기',
      '도움 제안이나 요청하기',
      '(도움) 제안·권유·요청에 답하기',
      '의견 묻거나 표현하기',
      '동의하기',
      '이의 제기하거나 부인하기',
      '의도 표현하기',
      '의무 표현하기',
      '가능성 정도 표현하기',
      '선호 표현하기',
      '만족이나 불만족 표현하기',
      '유감이나 동정 표현하기',
      '걱정·두려움 표현하기',
      '충고하거나 구하기',
      '허락 요청하고 답하기',
      '행동이나 방향 지시하기',
      '경고하기',
    ],
  },
  {
    group: 'Ⅲ. 사교 및 담화 구성',
    items: [
      '주의 끌기',
      '주제 소개하기',
      '예시 들기',
      '강조하기',
      '정의하기',
      '요약하기',
      '사과하고 수용하기',
      '감사 표현하고 답하기',
      '축하·칭찬하기',
      '격려하기',
      '확인 요청하기',
      '설명 요청하기',
    ],
  },
];

// [별표 4] 의사소통에 필요한 언어 형식 40범주 (DELTA 원본 40개 중 핵심 구문 라벨)
export const STRUCTURE_ITEMS: { id: string; ko: string; example: string }[] = [
  { id: 'To-Infinitive', ko: 'to부정사', example: 'sign up to join / decided to move' },
  { id: 'Gerunds', ko: '동명사', example: 'find it annoying to carry / instead of canceling' },
  { id: 'Passive Voice', ko: '수동태', example: 'was scheduled to take place / were moved to' },
  { id: 'Relative Clauses', ko: '관계절 (관계대명사·부사)', example: 'Mina Park, who is scheduled for next Saturday' },
  { id: 'Postmodification', ko: '분사 후치 수식', example: 'graduates working in IT / a message saying...' },
  { id: 'Real Conditionals', ko: '조건문 (if / unless / in case)', example: 'If students can borrow a clean cup, everyone will...' },
  { id: 'Unreal Conditionals', ko: '가정법', example: 'If I had known earlier, I would have...' },
  { id: 'Subordinating Conjunctions', ko: '종속접속사 (since, although, while)', example: 'since so many students showed interest' },
  { id: 'Perfectives', ko: '완료형 (현재·과거완료)', example: 'nothing has changed / have been waiting' },
  { id: 'Modals', ko: '조동사 (should, must, would, might)', example: 'our snack bar should introduce...' },
  { id: 'Causative Verbs / Sensory Perception Verbs', ko: '사역·지각동사', example: 'made me buy / saw people lining up' },
  { id: 'Comparatives', ko: '비교급 강조', example: 'much more convenient than bringing tumblers' },
  { id: 'Superlatives', ko: '최상급', example: 'the most effective way to reduce waste' },
  { id: 'Anticipatory It', ko: '가주어·가목적어 it', example: 'would it be possible to switch... / find it annoying to...' },
  { id: 'Adverbial Participles', ko: '분사구문', example: 'Looking at the poster, I realized...' },
  { id: 'Reports of Questions and Statements', ko: '간접의문문·간접화법 전달', example: 'how that works / said that they agreed' },
  { id: 'Focus / Emphasis', ko: '강조 구문 (It-분열문, 강조 do)', example: 'It was convenience that made the difference.' },
  { id: 'Appositives', ko: '동격 절·구', example: 'the idea that students can share cups' },
];
