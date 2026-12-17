import {
  AssessmentMode,
  DifficultyLevel,
  QuestionFormatType,
  VocabLevelId,
} from '../types/assessment';
import sidoMiddleRaw from './sidoMiddlePastDb.json';
import sidoHighRaw from './sidoHighPastDb.json';

/**
 * 기출문항 레퍼런스 DB 스키마
 * - 2022~2026학년도 전국 시도교육청 중1·중2·중3 영어듣기능력평가 기출(507문항),
 *   2020~2026학년도 전국 시도교육청 고1·고2·고3 영어듣기능력평가 기출(730문항),
 *   2024~2026학년도 대학수학능력시험 영어 영역 듣기평가 기출(45문항),
 *   IB Paper 2 서답형·선택형 기준 샘플(10문항)을 구조화하여 저장합니다.
 * - AI 출제 시 교사가 요청한 각 슬롯(학교급·학년·문항 형식·평가 기능·담화 유형)에 가장 적합한
 *   기출 레퍼런스를 동적 선별(Few-shot RAG)하여 자연스러운 구어체, 발문 어투,
 *   오답 소거 구조, 선지 병렬성과 학년별 난이도 감각을 그대로 반영합니다.
 * - 소재·고유명사·내용은 절대 복제하지 않고 오직 스타일·구조·어휘 수준만 참고합니다.
 */
export interface PastExamReference {
  id: string;
  source: string;              // 예: "2026학년도 수능 영어듣기 1번"
  year?: number;
  itemNumber?: number;
  mode: AssessmentMode;
  schoolLevel: '고' | '중';
  grade?: string;
  questionFormat: QuestionFormatType;
  skill: string;               // 주 평가 기능 (STD_SKILLS 또는 IB_SKILLS value)
  altSkills?: string[];        // 호환 가능한 추가 평가 기능 (예: IB 선택형 매칭용)
  textType: string;            // 예: "대화문", "담화문(안내 방송)"
  difficulty: DifficultyLevel;
  vocabLevelId: VocabLevelId;
  transcript: string;
  questionPrompt: string;
  stimulusTitle?: string;
  stimulusBody?: string;
  options?: string[];
  correctChoice?: number;
  modelAnswer?: string;
  styleNote?: string;          // 출제 시 참고할 핵심 구조·구어체 포인트
}

const BASE_PAST_ITEMS_DB: PastExamReference[] = [
  // =========================================================================
  // 2024학년도 대학수학능력시험 영어 영역 듣기평가 (1~17번, 그림 4번 제외 15문항)
  // =========================================================================
  {
    id: 'csat-2024-01',
    source: '2024학년도 수능 영어듣기 1번',
    year: 2024,
    itemNumber: 1,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '목적',
    altSkills: ['심정·의도 파악', '주제·요지 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, Timberglade High School students. This is your P.E. teacher, Ms. Larsen. I'd like to announce that we're looking for volunteers to help with the charity soccer match next month. As you know, our best players will compete against our graduates at Ebanwood Stadium. Volunteers will show the audience to their seats and tidy up after the match. All the money from the ticket sales will get donated to the local children's hospital. This will be a great opportunity to get involved in helping children. Please don't hesitate to apply for this volunteer work at our charity soccer match. For more information, you can check the school website. Thank you.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 목적으로 가장 적절한 것을 고르시오.',
    options: [
      '축구 경기장 사용 수칙을 설명하려고',
      '지역 아동 병원의 개원을 홍보하려고',
      '자선 축구 경기의 변경된 일정을 공지하려고',
      '축구 경기 티켓의 구매 사이트를 소개하려고',
      '자선 축구 경기 자원봉사자 모집을 안내하려고',
    ],
    correctChoice: 5,
    styleNote:
      '교내 안내 방송(약 115단어). 초반 "I’d like to announce that..."과 후반 "Please don’t hesitate to apply..."로 목적을 자연스럽게 재강조. 5개 선지 모두 "~하려고" 어미 통일.',
  },
  {
    id: 'csat-2024-02',
    source: '2024학년도 수능 영어듣기 2번',
    year: 2024,
    itemNumber: 2,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '의견',
    altSkills: ['주제·요지 파악', '관점·의견 분석'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Ellie, you seem down. What's on your mind?
W: Well, Dad, Tiffany and I got into an argument at school.
M: You two are so close. What happened?
W: During our student council meeting, she was taking too long to make her point, so I had to jump in to finish her sentence.
M: Oh, no. You shouldn't interrupt someone when they're in the middle of speaking.
W: I know. But she kept talking about so many details.
M: Still, that's not polite. How would you feel if you were her?
W: I'd probably be upset.
M: Exactly. That's why when somebody's talking, you shouldn't cut them off.
W: You're right. I guess I didn't see things from her point of view.
M: So, how about letting others finish what they're saying next time?
W: Okay. Thanks, Dad. I'll apologize to her tomorrow.`,
    questionPrompt: '대화를 듣고, 남자의 의견으로 가장 적절한 것을 고르시오.',
    options: [
      '상대방이 말할 때는 말을 끊지 말아야 한다.',
      '회의 발언은 주제에서 벗어나지 않아야 한다.',
      '적절한 제스처는 대화의 전달력을 높일 수 있다.',
      '회의를 진행할 때는 개인적인 감정을 배제해야 한다.',
      '자신의 의견을 주장할 때는 충분한 근거를 들어야 한다.',
    ],
    correctChoice: 1,
    styleNote:
      '일상 구어체(seem down, What’s on your mind, jump in, cut them off) 12턴 대화. 핵심 의견을 중반·후반에 다른 표현으로 패러프레이징. 5개 선지 모두 "~해야 한다/~할 수 있다" 평서문 통일.',
  },
  {
    id: 'csat-2024-03',
    source: '2024학년도 수능 영어듣기 3번',
    year: 2024,
    itemNumber: 3,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '주제',
    altSkills: ['주제·요지 파악', '의견'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, listeners. This is Dr. Graham's One-minute Health Tips. Getting a good night's sleep is important for your health. But recently, more and more people are experiencing trouble falling asleep. If that's your case, wearing an eye mask for sleeping can help you fall asleep. If your room doesn't get dark enough, it'll be difficult to fall asleep. This is because light interferes with the release of the hormone that makes you sleepy. An eye mask can block the light, which makes it easier for you to fall asleep. Why not try one tonight? I'll be back with more tips next time!`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 요지로 가장 적절한 것을 고르시오.',
    options: [
      '일정한 실내 온도 유지는 건강에 중요한 역할을 한다.',
      '충분한 햇빛 노출은 수면 호르몬 분비를 촉진한다.',
      '정서 안정을 위해서는 양질의 수면이 필요하다.',
      '수면 안대를 착용하면 잠드는 데 도움이 될 수 있다.',
      '적당한 밝기의 조명은 일의 능률을 향상시킬 수 있다.',
    ],
    correctChoice: 4,
    styleNote:
      '라디오/유튜브 1분 팁 형식 담화(약 108단어). 문제 제기 → 해결책(요지) → 과학적/논리적 이유 → 권유의 4단 구조.',
  },
  {
    id: 'csat-2024-05',
    source: '2024학년도 수능 영어듣기 5번',
    year: 2024,
    itemNumber: 5,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '할일',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Oliver, I'm so excited about the party for the new members of our tennis club this Friday.
M: Me, too. Let's go through the to-do list. I want it to be perfect.
W: Agreed. Did you reserve the Mexican restaurant downtown for the party?
M: Yes, I did. The restaurant is spacious, so it's perfect for a party like ours.
W: Plus, the food there is terrific. And you prepared gifts for the new members, right?
M: Yeah, they're in my car. Did you remind the members about the party?
W: I've just sent a text message to everyone.
M: Great. What about the tennis competition schedule? Have you printed it out?
W: Oh, I almost forgot. I'll do it tonight. Um, is the music ready?
M: Uh-huh. I made a playlist last night.
W: That's great. I think we're good to go!`,
    questionPrompt: '대화를 듣고, 여자가 할 일로 가장 적절한 것을 고르시오.',
    options: [
      '신입 회원 선물 준비하기',
      '대회 일정 인쇄하기',
      '음악 재생 목록 만들기',
      '식당 예약하기',
      '문자 메시지 보내기',
    ],
    correctChoice: 2,
    styleNote:
      '체크리스트 점검 전형: 5개 선지 모두 대본에 등장시키되 4개는 이미 완료/상대방 담당, 1개만 "Oh, I almost forgot. I’ll do it tonight."로 미래 할 일 확정. 선지는 "~하기" 명사형 통일.',
  },
  {
    id: 'csat-2024-06',
    source: '2024학년도 수능 영어듣기 6번',
    year: 2024,
    itemNumber: 6,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '숫자',
    altSkills: ['세부 정보 파악', '이해 전략 활용'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Welcome to Jamie's Gift Shop! What can I do for you?
M: Hi. I need to get Christmas gifts for my friends. Is there anything you can recommend?
W: Sure. How about this photo tumbler? You can insert a picture of your friends into the tumbler to decorate it.
M: Ooh, my friends will love it. How much is it?
W: It's $30.
M: It seems a bit pricey, but I like it. I'll take two of them.
W: Okay. Anything else?
M: These Christmas key chains look cute. Oh, they're $5 each.
W: Yes. They're only available this month.
M: Are they? I'll take four then. I think that's all.
W: So, that's two tumblers and four key chains.
M: That's right.
W: And you get 10% off the total cost for our Christmas promotion.
M: Great. Here's my credit card.`,
    questionPrompt: '대화를 듣고, 남자가 지불할 금액을 고르시오. [3점]',
    options: ['$63', '$70', '$72', '$78', '$80'],
    correctChoice: 3,
    styleNote:
      '금액 계산 전형: 품목1($30×2=$60) + 품목2($5×4=$20) = $80, 10% 할인 = $72. 반드시 할인 전 합계($80)와 흔한 계산 실수 값을 매력적 오답으로 포함해 오름차순 배열.',
  },
  {
    id: 'csat-2024-07',
    source: '2024학년도 수능 영어듣기 7번',
    year: 2024,
    itemNumber: 7,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '이유',
    altSkills: ['논리적 관계 파악', '듣고 설명하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: It was nice having lunch outside the office.
M: Yes. It feels so good now that fall is in the air. Shall we take a walk as usual before going back to the office?
W: I'd love to, but I can't today.
M: Is it too cold? Your jacket does look thin.
W: No, I'm okay. This jacket is warmer than it looks.
M: Then, are your allergy symptoms bothering you again?
W: Not really. I had a runny nose, but I've already seen a doctor. It's okay now.
M: So, why not today?
W: Actually, I need to visit the police station. I got a text message saying that my new driver's license is ready.
M: I see. Then I'll just go back to prepare for the afternoon meeting.
W: Okay. See you at the office.`,
    questionPrompt: '대화를 듣고, 여자가 산책을 할 수 없는 이유를 고르시오.',
    options: [
      '얇은 재킷을 입어서',
      '회의 준비를 해야 해서',
      '알레르기 증상이 심해서',
      '경찰서에 방문해야 해서',
      '병원 진료를 받아야 해서',
    ],
    correctChoice: 4,
    styleNote:
      '이유 추론 전형: 상대방의 추측 2~3개(오답 선지)를 "No, I’m okay", "Not really"로 차례로 소거한 뒤 "Actually, ..."로 진짜 이유 제시. 모든 선지 "~해서/~어서" 통일.',
  },
  {
    id: 'csat-2024-08',
    source: '2024학년도 수능 영어듣기 8번',
    year: 2024,
    itemNumber: 8,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '언급안됨',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Jason Theater. How may I help you?
M: Hi, this is William Parker from Breezeville Senior Center.
W: Oh, Mr. Parker. You called yesterday about bringing your seniors to see the play.
M: Yes. Before I book, I'd like to double check the title. It's The Shiny Moments, right?
W: That's right. Have you decided on the date?
M: Yes. Could I reserve seats for 25 people on December 27th?
W: Absolutely. But in that case, you'll need to pay today.
M: Okay. You said admission tickets for seniors are $30 each.
W: That's correct. I'll send you the link for the payment.
M: Thank you. I'll pay tonight.
W: That'll be fine. The play starts at 3 p.m., but please come 30 minutes early.
M: No problem. See you then.`,
    questionPrompt: '대화를 듣고, 남자가 예약할 연극 공연에 관해 언급되지 않은 것을 고르시오.',
    options: ['제목', '날짜', '출연자', '입장료', '시작 시각'],
    correctChoice: 3,
    styleNote:
      '언급안됨 전형: 전화 문의 대화에서 4개 항목(제목·날짜·입장료·시작 시각)을 자연스럽게 주고받고 1개 항목만 철저히 누락. 선지는 간결한 1~2어절 명사구.',
  },
  {
    id: 'csat-2024-09',
    source: '2024학년도 수능 영어듣기 9번',
    year: 2024,
    itemNumber: 9,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '내용일치',
    altSkills: ['세부 정보 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Hello, viewers. Are you looking for an interesting experience? How about joining the Golden Palette Walking Tour? You'll get the chance to see some of the famous filming sites from the movie Golden Palette. This tour runs every day in November. It's a three-hour walking tour with one of our professional guides. Also, brochures are provided for free, and you can find additional information about the filming sites there. The tour begins at 10:30 a.m. and takes you to six locations from the movie. The starting point is at the north gate of Central Studio. The price for this tour is $40 per person. All participants will receive a postcard as a gift. Book it now on our website!`,
    questionPrompt: 'Golden Palette Walking Tour에 관한 다음 내용을 듣고, 일치하지 않는 것을 고르시오.',
    options: [
      '11월에 매일 진행된다.',
      '안내 책자가 무료로 제공된다.',
      '오전 10시 30분에 시작한다.',
      '출발 지점은 Central Studio의 남쪽 문이다.',
      '참가자 전원은 선물을 받을 것이다.',
    ],
    correctChoice: 4,
    styleNote:
      '내용일치 전형: 5개 선지가 대본 정보 제시 순서와 정확히 일치하도록 배열. 정답 선지 1개만 핵심어 하나(north gate → 남쪽 문)를 명확히 반대로 바꿈.',
  },
  {
    id: 'csat-2024-10',
    source: '2024학년도 수능 영어듣기 10번',
    year: 2024,
    itemNumber: 10,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '도표',
    altSkills: ['정보 조직', '세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Honey, what are you doing on your laptop?
M: I'm trying to choose one of these foldable carts. You know our cart broke yesterday.
W: Oh, that's right. Let me see the ones you're looking at.
M: Sure. There are these five. They all look good, but let's not spend more than $50.
W: All right. How about the weight limit? Our last one was 30 kilograms.
M: Hmm, that wasn't strong enough.
W: Okay. Then, this one won't be any good.
M: Yeah. Do you have any color preference?
W: The old one was blue. Why don't we get a different color this time?
M: Good idea. Now, there are two options left. Which handle material do you like better?
W: Well, metal gets too cold in winter.
M: Good point. Then, let's get the other model. I'll order it now.`,
    questionPrompt: '다음 표를 보면서 대화를 듣고, 남자가 주문할 접이식 카트를 고르시오.',
    stimulusTitle: 'Foldable Carts',
    stimulusBody: `Model | Price | Weight Limit | Color | Handle Material
(A) | $38 | 30kg | Black | Silicone
(B) | $42 | 40kg | Green | Silicone
(C) | $44 | 45kg | Blue | Metal
(D) | $48 | 50kg | White | Metal
(E) | $53 | 45kg | Red | Rubber`,
    options: ['(A)', '(B)', '(C)', '(D)', '(E)'],
    correctChoice: 2,
    styleNote:
      '도표 소거 전형: 5개 모델 × 4개 열. 조건1(≤$50→E제거) → 조건2(>30kg→A제거) → 조건3(≠Blue→C제거) → 조건4(≠Metal→D제거) → 정확히 1개(B) 남는 완벽한 소거 설계.',
  },
  {
    id: 'csat-2024-11',
    source: '2024학년도 수능 영어듣기 11번',
    year: 2024,
    itemNumber: 11,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Dad, we should leave soon to watch the fireworks in the park. Shall we bring something to eat?
M: Yeah, we might get hungry. Oh, we also need the picnic mat to sit on. I think I put it on one of the shelves in the storage room, but I'm not sure.
W: Then, could you find the mat while I pack some snacks and soft drinks?`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'Right. We should’ve watched them.',
      'Why not? Just put the mat on the shelf.',
      'Great. We can store some snacks at home.',
      'I’m sorry. I can’t find the parking lot.',
      'No problem. I’ll take care of it.',
    ],
    correctChoice: 5,
    styleNote:
      '짧은 응답 전형(3턴 직후 종료). 오답은 대본의 핵심 단어(mat, shelf, snacks)를 살짝 차용하되 논리가 어긋나게 구성.',
  },
  {
    id: 'csat-2024-12',
    source: '2024학년도 수능 영어듣기 12번',
    year: 2024,
    itemNumber: 12,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Hey, Tina. I have something to tell you about your birthday party this Saturday.
W: Oh, Clark. You're coming, right? I'd really love it if you could come. All our friends will be there.
M: I'm afraid I can't make it this time. I have to go on a business trip with my boss this weekend.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'That’s too bad. I was looking forward to seeing you there.',
      'Thank you. I’m so glad you could make it to the party.',
      'That’s okay. The birthday party has already finished.',
      'Sure. I’ll arrange the business trip for you and your team.',
      'Don’t worry. My boss will return from the trip this Monday.',
    ],
    correctChoice: 1,
    styleNote:
      '짧은 응답 전형(3턴). 자연스러운 감정 반응("That’s too bad.") + 후속 구어 문장 1개로 구성. 5개 선택지 길이와 구조 균일.',
  },
  {
    id: 'csat-2024-13',
    source: '2024학년도 수능 영어듣기 13번',
    year: 2024,
    itemNumber: 13,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기', '함축적 의미 추론'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high3_advanced',
    transcript: `W: Shaun, you really rocked the runway as a senior fashion model yesterday!
M: Thanks for coming to my first show, Grace.
W: My pleasure. You'll be an inspiration to many people our age.
M: I'm so flattered.
W: It's amazing that you successfully switched careers.
M: Thank you. My dream has finally come true.
W: It couldn't have been easy to realize your dream in your 60s.
M: It wasn't. But I've always believed in myself, and age was never an issue for me.
W: You make me think of my old passion to be a painter, but I put it off for too long.
M: Now is the time to give it a try.
W: I think it's too late for that.`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'Don’t give up! You’ve inspired me to be a painter.',
      'Cheer up! The fashion market is open to everybody.',
      'You have a point. I don’t have any fashion sense at all.',
      'I agree. You should make a balance between work and life.',
      'Be positive. You can start pursuing your dream at any time.',
    ],
    correctChoice: 5,
    styleNote:
      '긴 대화 응답 전형(11턴, 3점). 대화 전체의 주제("age was never an issue")를 반영해 마지막 주저함에 격려 응답.',
  },
  {
    id: 'csat-2024-14',
    source: '2024학년도 수능 영어듣기 14번',
    year: 2024,
    itemNumber: 14,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Excuse me. Can you tell me where the non-fiction books are?
M: Sure. They're right over here. Are you looking for anything in particular?
W: I want to buy the latest book by Harriot Braun.
M: You mean Follow Your Own Trail?
W: Yes, that's the book.
M: Sorry. We don't have any copies left at the moment.
W: I can't believe it. It just came out three weeks ago.
M: The book is so popular that it sold out very quickly. Do you want me to find out if any of our other stores has a copy?
W: Yes, please. I really need to buy one for my book club meeting tomorrow. Could you check the store downtown? It's on my way home.
M: Certainly. Let me look it up in our system. Oh, there's one copy left there, but unfortunately we can't hold it for you.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'No worries. I can go pick it up now.',
      'All right. Just be sure to return it tomorrow.',
      'That’s okay. We can fix the system next week.',
      'Sorry to hear that. You can buy it next time.',
      'Never mind. I’ll bring a new copy for you.',
    ],
    correctChoice: 1,
    styleNote:
      '긴 대화 응답 전형(10턴). 실생활 서점 상황: "on my way home" + "tomorrow" 단서를 종합해 "I can go pick it up now." 도출.',
  },
  {
    id: 'csat-2024-15',
    source: '2024학년도 수능 영어듣기 15번',
    year: 2024,
    itemNumber: 15,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '상황',
    altSkills: ['듣고 제시하기', '심정·의도 파악'],
    textType: '담화문(상황 설명)',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `M: Jake and Yuna are members of a climbing club. Today, they're visiting a national park with other club members. At the top of the mountain, Jake sees a beautiful rock. He starts taking selfies with it. When Yuna sees Jake, she offers to take photos for him. Jake finds a great spot to take a photo with the rock and gives Yuna his smartphone. After Yuna takes some photos of him, Jake looks at the photos and notices that the rock is not in them. So Jake wants to ask Yuna to get another shot of him and this time include the rock. In this situation, what would Jake most likely say to Yuna?`,
    questionPrompt: '다음 상황 설명을 듣고, Jake가 Yuna에게 할 말로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'Could you please take my picture again with the rock in it?',
      'I’d appreciate it if you could come to the mountain with me.',
      'You shouldn’t take any photos while climbing the rock.',
      'I’m wondering if you can pose in front of the rock.',
      'Why don’t you take a selfie in the national park?',
    ],
    correctChoice: 1,
    styleNote:
      '상황 설명 전형: 단독 화자가 3인칭으로 상황 설명 → "So [A] wants to ask/suggest..." → 반드시 "In this situation, what would [A] most likely say to [B]?"로 끝맺음.',
  },
  {
    id: 'csat-2024-16',
    source: '2024학년도 수능 영어듣기 16~17번',
    year: 2024,
    itemNumber: 16,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '복합(주제+언급안됨)',
    altSkills: ['주제', '주제·요지 파악', '핵심 내용 요약'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high3_advanced',
    transcript: `W: Hello, students. Last week, we learned about upcycling, the process of reusing old materials to make a new object more valuable than the original pieces. Today, I'll focus on how this eco-friendly practice is employed in architecture around the world. Our first example is a community center in Singapore, called Enabling Village. Its buildings are famous for being made from old shipping containers. Second, we have a hotel in Mexico, called Tubohotel. The capsule-style rooms of this hotel were built using huge upcycled concrete pipes. Next, Microlibrary Bima is a small local library located in Indonesia. The building was constructed by arranging 2,000 plastic ice cream buckets. Finally, there's the Circular Pavilion in France. It is known for its exterior design which consists of 180 reused wooden doors. Each of these examples shows how upcycling is applied in architecture globally to minimize our environmental footprint. Now, let's watch a video showing how these buildings were made.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 주제로 가장 적절한 것을 고르시오.',
    options: [
      'various natural materials as a source of building supplies',
      'how upcycling is used in architecture across the globe',
      'strategic use of upcycled plastics in different countries',
      'impact of architectural waste on the global environment',
      'why nations should employ eco-friendly shipping methods',
    ],
    correctChoice: 2,
    styleNote:
      '미니 강연(16~17번) 전형: 주제 도입 → First/Second/Next/Finally 4개 사례 열거 → 요약 마무리. 16번은 영어 명사구 주제 5개, 17번은 언급되지 않은 사례 1개(예: Australia).',
  },

  // =========================================================================
  // 2025학년도 대학수학능력시험 영어 영역 듣기평가 (1~17번, 그림 4번 제외 15문항)
  // =========================================================================
  {
    id: 'csat-2025-01',
    source: '2025학년도 수능 영어듣기 1번',
    year: 2025,
    itemNumber: 1,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '목적',
    altSkills: ['심정·의도 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `W: Good morning, students. This is your vice principal, Ms. Morris. I want to inform you that each class period will be reduced from 50 minutes to 40 minutes next Tuesday. Due to the parent-teacher conferences that will be held on that day, school will end one hour earlier than usual. You'll still take the same classes that you normally would on that day. The starting and ending bells will ring according to the reduced class time schedule. Once again, please keep in mind that next Tuesday's class periods will be shortened by 10 minutes each. Thank you.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 목적으로 가장 적절한 것을 고르시오.',
    options: [
      '학교 종소리 교체 계획을 알리려고',
      '학교 수업 시간 단축을 공지하려고',
      '등교 시간 변경을 안내하려고',
      '학부모 상담 신청서 제출을 독려하려고',
      '학교 행사 후 교실 정리 정돈을 당부하려고',
    ],
    correctChoice: 2,
    styleNote:
      '학교 교감선생님 안내 방송(약 97단어). 간결한 일상 학교 어휘 사용, 마지막 문장 "Once again, please keep in mind that..."으로 핵심 목적 재확인.',
  },
  {
    id: 'csat-2025-02',
    source: '2025학년도 수능 영어듣기 2번',
    year: 2025,
    itemNumber: 2,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '의견',
    altSkills: ['주제·요지 파악', '관점·의견 분석'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Honey, I was thinking about asking our daughter to sign up for drama camp this winter. What do you think?
W: Hmm. Why do you want her to participate in drama camp?
M: I think drama camp is helpful for gaining diverse perspectives.
W: How will the camp help her with that?
M: In the camp, she'll play different types of characters. This can help her see things from others' perspectives.
W: That makes sense.
M: Also, she'll be expected to listen to other kids while collaborating with them.
W: Oh, that could help her broaden her views.
M: Right. So, participating in drama camp is helpful for obtaining various perspectives.
W: Okay. Then let's suggest it to her.`,
    questionPrompt: '대화를 듣고, 남자의 의견으로 가장 적절한 것을 고르시오.',
    options: [
      '드라마 캠프는 효율적인 여가 시간 활용 수단이다.',
      '좋은 연기를 하려면 다른 사람과의 협력이 중요하다.',
      '드라마에는 독특한 개성을 가진 등장인물이 필요하다.',
      '원만한 교우 관계를 위해 친구의 말에 귀 기울여야 한다.',
      '드라마 캠프 참여는 다양한 시각을 갖는 데 도움이 된다.',
    ],
    correctChoice: 5,
    styleNote:
      '의견 대화 전형: 의견 제시("I think...") → 근거1 → 맞장구("That makes sense.") → 근거2("Also...") → 의견 재진술 → 동의 마무리.',
  },
  {
    id: 'csat-2025-03',
    source: '2025학년도 수능 영어듣기 3번',
    year: 2025,
    itemNumber: 3,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '주제',
    altSkills: ['주제·요지 파악', '의견'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, viewers! I'm Kate and welcome back to my channel, Art Pier 25. Have you ever felt like you couldn't understand the artwork in a museum? If so, here's a simple tip for understanding artists' work better. Knowing about the artists can deepen your appreciation of their work. Art is often a reflection of their feelings and thoughts. Therefore, by exploring their lives and experiences, you can see what influenced their work. So, the next time you go to an art museum, why not explore the artists' backgrounds first? Once you know about the artists, you'll be able to have a better understanding of their work. I hope this helps.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 요지로 가장 적절한 것을 고르시오.',
    options: [
      '예술가에 관해 알면 작품을 더 잘 이해할 수 있다.',
      '지역 사회는 예술가에 대한 지원을 확대해야 한다.',
      '예술 작품을 전시할 때 조명 효과를 고려해야 한다.',
      '정기적인 미술관 방문은 작품 감상 능력을 높여 준다.',
      '예술 작품은 보는 사람에 따라 다양한 해석이 가능하다.',
    ],
    correctChoice: 1,
    styleNote:
      '온라인 채널 팁 담화(약 112단어). 공감 질문("Have you ever felt like...") → 요지 제시 → 부연 설명 → 실천 제안("why not...").',
  },
  {
    id: 'csat-2025-05',
    source: '2025학년도 수능 영어듣기 5번',
    year: 2025,
    itemNumber: 5,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '할일',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `W: Hey, Brian. The Playful Cat Photo Contest is only two days away.
M: That's right, Lisa. Many students are excited about our club's contest.
W: Yeah. Let's check the preparations we've done so far.
M: Alright. I checked our email and confirmed that all the participants had submitted their photos.
W: Great. I'll print them out tomorrow.
M: Okay. What about the bulletin board in the school lobby? We'll need it to post the photos on.
W: Don't worry. I already got permission to use it. Have you ordered stickers yet?
M: Yes, I ordered enough for everyone to use when voting for their favorite photos.
W: Good. What about the trophy for the winner?
M: It's at my house. I'll bring it tomorrow.
W: Thanks. I think we're all set.`,
    questionPrompt: '대화를 듣고, 남자가 할 일로 가장 적절한 것을 고르시오.',
    options: [
      '트로피 가져오기',
      '사진 출력하기',
      '이메일 확인하기',
      '스티커 주문하기',
      '게시판 사용 허락받기',
    ],
    correctChoice: 1,
    styleNote:
      '할일 전형: 여자가 할 일("I’ll print them out tomorrow")을 매력적 오답으로 넣고, 남자가 앞으로 할 일("It’s at my house. I’ll bring it tomorrow.")을 정답으로 구분.',
  },
  {
    id: 'csat-2025-06',
    source: '2025학년도 수능 영어듣기 6번',
    year: 2025,
    itemNumber: 6,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '숫자',
    altSkills: ['세부 정보 파악', '이해 전략 활용'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Welcome to Camoo Traditional Village. How can I help you?
W: Hi. I'd like to buy admission tickets for my family. Is there a discount for senior citizens?
M: Yes. Regular tickets are $30 each, and senior tickets are $20 each for people over 65 years old.
W: Good. My parents are in their 70s. So I'll take two regular tickets and two senior tickets.
M: Great. Would you also like lunch tickets? We serve traditional local food. It's $25 per person.
W: I'd love that. Is the lunch ticket cheaper for senior citizens?
M: No. I'm sorry. It's the same price.
W: Ah, okay. I'll buy four lunch tickets as well.
M: Alright. So you want two regular tickets and two senior tickets with four lunch tickets, right?
W: That's right. Here's my credit card.`,
    questionPrompt: '대화를 듣고, 여자가 지불할 금액을 고르시오.',
    options: ['$100', '$150', '$180', '$200', '$220'],
    correctChoice: 4,
    styleNote:
      '금액 계산 전형: 일반2($60)+경로2($40)+식권4($100)=$200. 식권에는 경로 할인이 없다는 조건 확인 포인트. 선지는 5개 오름차순.',
  },
  {
    id: 'csat-2025-07',
    source: '2025학년도 수능 영어듣기 7번',
    year: 2025,
    itemNumber: 7,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '이유',
    altSkills: ['논리적 관계 파악', '듣고 설명하기'],
    textType: '대화문',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `W: Hey, John. Come and look at this poster.
M: Hi, Sharon. The Streamline Broadcasting Workshop? What's that?
W: It's a student workshop that offers an opportunity to connect with experts in broadcasting. How about going together?
M: Oh, it's on Friday. I wish I could, but I can't.
W: Why not? Is your dance club's performance on that day?
M: No, the performance is next month.
W: Then, is your little brother's birthday party on Friday?
M: No, it was last week. I got him a hat as a present.
W: So why can't you go to the workshop?
M: Actually, I'm going to see a baseball game on that day. I have tickets for that game.
W: Oh, I see. I hope your team wins.`,
    questionPrompt: '대화를 듣고, 남자가 Streamline Broadcasting Workshop에 갈 수 없는 이유를 고르시오.',
    options: [
      '동아리 공연에 참여해야 해서',
      '교내 방송 준비를 해야 해서',
      '야구 경기를 보러 가야 해서',
      '생일 파티에 참석해야 해서',
      '선물을 사러 가야 해서',
    ],
    correctChoice: 3,
    styleNote:
      '학생 일상 구어체(약 115단어). 2개의 오답 추측(동아리 공연·동생 생일)을 시간 차이(next month / last week)로 소거 후 진짜 이유 제시.',
  },
  {
    id: 'csat-2025-08',
    source: '2025학년도 수능 영어듣기 8번',
    year: 2025,
    itemNumber: 8,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '언급안됨',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Honey, did you hear that the local aquarium is holding an event called Outstanding Octopuses?
W: Outstanding Octopuses? What's it for?
M: The purpose of the event is to promote World Octopus Day.
W: Sounds interesting. What programs does the event have?
M: There are several programs. They include exhibiting various octopuses from the Pacific Ocean and showing a documentary about how to protect them.
W: Really? Let me search for more information on my phone. Oh, it's sponsored by the Aqua Life Council.
M: I'm glad that they're helping people realize how remarkable these creatures are.
W: I agree. The event started on October 4th and will end on December 8th.
M: Good. We still have a lot of time to visit.
W: You're right. Let's make plans to go soon.`,
    questionPrompt: '대화를 듣고, Outstanding Octopuses 행사에 관해 언급되지 않은 것을 고르시오.',
    options: ['목적', '프로그램', '후원 기관', '입장료', '기간'],
    correctChoice: 4,
    styleNote:
      '언급안됨 전형: 부부 일상 대화 속에서 행사 정보 4가지를 자연스럽게 확인(스마트폰 검색 상황 활용), 입장료만 미언급.',
  },
  {
    id: 'csat-2025-09',
    source: '2025학년도 수능 영어듣기 9번',
    year: 2025,
    itemNumber: 9,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '내용일치',
    altSkills: ['세부 정보 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Hello, listeners. Are you looking for something fun to do with your family? Well, we're pleased to announce that the 2024 Grand Butterfly Circus is coming to town. It'll run for five days from November 15th to 19th. The circus starts at 8 p.m. each night at City Square. It includes a spectacular magic show, high-rope walking, and juggling. Admission tickets are $35 per person, and children under 2 years old are admitted for free. Tickets are available online as well as on site. You can download a discount coupon on the circus website. If you want the best seats, please come early because there are no assigned seats. Join us for a breathtaking night of excitement for you and your family!`,
    questionPrompt: '2024 Grand Butterfly Circus에 관한 다음 내용을 듣고, 일치하지 않는 것을 고르시오.',
    options: [
      '5일 동안 진행될 것이다.',
      '마술 쇼를 포함한다.',
      '2세 미만의 아이는 무료로 입장한다.',
      '할인 쿠폰을 웹사이트에서 다운로드할 수 있다.',
      '지정석이 있다.',
    ],
    correctChoice: 5,
    styleNote:
      '라디오 행사 안내 담화(약 120단어). 5개 선지가 대본 등장 순서대로 배치되며 마지막 조건("no assigned seats" → "지정석이 있다")으로 불일치 출제.',
  },
  {
    id: 'csat-2025-10',
    source: '2025학년도 수능 영어듣기 10번',
    year: 2025,
    itemNumber: 10,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '도표',
    altSkills: ['정보 조직', '세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `W: Jason, what's that in your hand?
M: It's a flyer from the neighborhood flower shop, Mom.
W: Oh, they're selling plant seed kits! I want one. Can you help me choose?
M: Sure. I don't think you need the most expensive kit since it's your first try.
W: Right. But I'd like some variety. So, at least four kinds of plants would be nice.
M: Okay. What about the pots? They come in different materials.
W: I don't want the ceramic one. It'll be too heavy for me.
M: Good point. I think the one that comes with a plant growing guide would be helpful for you.
W: Yes, I can easily find out how to grow plants.
M: Then this seed kit is perfect for you.
W: Thanks for helping me. I'll buy that one.`,
    questionPrompt: '다음 표를 보면서 대화를 듣고, 여자가 구입할 식물 씨앗 키트를 고르시오.',
    stimulusTitle: 'Plant Seed Kits',
    stimulusBody: `Kit | Price | Plant Varieties | Pot Material | Plant Growing Guide
(A) | $40 | 3 | Plastic | X
(B) | $45 | 4 | Wood | O
(C) | $45 | 5 | Metal | X
(D) | $50 | 5 | Ceramic | O
(E) | $60 | 6 | Glass | O`,
    options: ['(A)', '(B)', '(C)', '(D)', '(E)'],
    correctChoice: 2,
    styleNote:
      '도표 소거 전형: 최고가 제외(E) → 4종 이상(A제외) → 세라믹 제외(D제외) → 가이드 포함(C제외) → B 확정.',
  },
  {
    id: 'csat-2025-11',
    source: '2025학년도 수능 영어듣기 11번',
    year: 2025,
    itemNumber: 11,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `M: Jane, have you ordered a cake for our tennis coach's farewell party next week?
W: Yes, I ordered a walnut cake with pistachio nuts on top. I'll pick it up next Wednesday afternoon from the bakery.
M: Oh, no. I should have told you that he's allergic to all kinds of nuts.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'Great idea! Let’s ask him to come to the party.',
      'That’s okay. I’ll check if I can change the order.',
      'I can’t believe it! We finally won a tennis match.',
      'No thanks. I don’t really like cakes with nuts on them.',
      'No problem. I won’t eat foods that cause allergic reactions.',
    ],
    correctChoice: 2,
    styleNote:
      '짧은 응답 3점 문항: 상대방의 실수 고백("I should have told you...")에 대한 실용적 해결 응답("I’ll check if I can change the order.").',
  },
  {
    id: 'csat-2025-12',
    source: '2025학년도 수능 영어듣기 12번',
    year: 2025,
    itemNumber: 12,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `W: Honey, the hotel offers a free yoga class on the beach to the guests. Do you want to go with me tomorrow morning?
M: Oh, really? I definitely want to try yoga, but I'm afraid we might be the only beginners.
W: Don't worry. This class is for true beginners who have never done yoga before. So why don't we take it?`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'In that case, let’s give it a try.',
      'I don’t know. It’s a bit expensive.',
      'That’s the best class we’ve ever taken.',
      'I’d be happy to teach yoga to beginners.',
      'You’re right. The hotel’s view is amazing.',
    ],
    correctChoice: 1,
    styleNote:
      '짧은 응답 전형: 걱정이 해소된 뒤 자연스러운 수락 구어체("In that case, let’s give it a try.").',
  },
  {
    id: 'csat-2025-13',
    source: '2025학년도 수능 영어듣기 13번',
    year: 2025,
    itemNumber: 13,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Hi, Rachel. What's up?
W: Hi, Kevin. Do you have any plans for next weekend?
M: No, I'm free. Why do you ask?
W: The City Transportation Office is hosting a bike auction at their parking lot. Do you want to check it out together?
M: Sounds like fun. Are they selling new bicycles?
W: No, they're selling used bikes. People have donated them for a good cause.
M: What's the cause?
W: I heard all the money they raise will be used to support youth sports clubs.
M: Oh, really? Then, I'd like to contribute to the auction. Actually, I have a bike that I don't ride anymore.
W: That's great. Just make sure it's in a good enough condition to be sold.
M: Not to worry. It's only been used two or three times.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'Too bad. I hope you can find your lost bike.',
      'Good job. You’ll get used to riding a bike soon.',
      'Awesome! Thank you for lending me your new bike.',
      'I’m sorry. I’m afraid our auction has already finished.',
      'Excellent! I’m sure your donation will be appreciated.',
    ],
    correctChoice: 5,
    styleNote:
      '긴 대화 응답(11턴). 자연스러운 구어체 전환("What’s up?", "Sounds like fun.", "Not to worry.") 모범 사례.',
  },
  {
    id: 'csat-2025-14',
    source: '2025학년도 수능 영어듣기 14번',
    year: 2025,
    itemNumber: 14,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, Dr. Wilson speaking.
M: Hello, this is Glenn Scott from the organizing committee of the National Science Talent Competition.
W: Hi, Mr. Scott. How can I help you?
M: I'm calling to see if you would be a judge for this year's competition.
W: Thanks. I'd be happy to take part in it again. When is the competition?
M: It starts on December 9th and continues for three days.
W: Oh, no. I have a meeting to attend on December 9th.
M: Is there any chance that you can change the date of your meeting? I really want to have you as a judge.
W: I'm afraid I can't answer that right now.
M: When can you let me know? I can wait a couple of days.
W: I'll let you know by the end of the day.`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'Sure. I hope you’ll be able to judge the competition.',
      'Well done. You’ve advanced to the final round.',
      'Great. Text me the dates of the competition.',
      'Don’t worry. We’ll announce the winners shortly.',
      'I understand. It’s hard to be fair when judging others.',
    ],
    correctChoice: 1,
    styleNote:
      '격식 있는 전화 대화 응답(11턴). 직함·일정 조율 구어체("I’m calling to see if...", "Is there any chance that...", "by the end of the day") 모범.',
  },
  {
    id: 'csat-2025-15',
    source: '2025학년도 수능 영어듣기 15번',
    year: 2025,
    itemNumber: 15,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '상황',
    altSkills: ['듣고 제시하기', '심정·의도 파악'],
    textType: '담화문(상황 설명)',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `M: Sophia and Jack are sister and brother. They're going to their favorite singer's concert tonight. The concert starts at 7 p.m., and since it takes an hour to get to the concert, Jack proposes that they leave their house at 6 p.m. While this is Jack's first time going to a concert, Sophia has been to several concerts. She knows that even after they arrive at the concert site, it takes a long time to go through the security line and get to their seats. Also, she wants to take pictures and stop by the gift shops before the concert. So, Sophia wants to suggest to Jack that they should leave for the concert much earlier than he proposed. In this situation, what would Sophia most likely say to Jack?`,
    questionPrompt: '다음 상황 설명을 듣고, Sophia가 Jack에게 할 말로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'I think it’ll be better to stick to your plan.',
      'Let’s head out for the concert far in advance.',
      'We can ask for a seat change so we can sit together.',
      'Don’t you think we need to rehearse one more time?',
      'How about leaving the concert early to avoid traffic?',
    ],
    correctChoice: 2,
    styleNote:
      '상황 설명 전형: 대본의 "leave for the concert much earlier"를 선택지에서 "head out for the concert far in advance"로 자연스럽게 패러프레이징.',
  },
  {
    id: 'csat-2025-16',
    source: '2025학년도 수능 영어듣기 16~17번',
    year: 2025,
    itemNumber: 16,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '복합(주제+언급안됨)',
    altSkills: ['주제', '주제·요지 파악', '핵심 내용 요약'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high3_advanced',
    transcript: `W: Hello, students. As you know, we may be facing serious food shortages down the road. So, today let's talk about foods that are appropriate for dealing with food shortages in the future. First, seaweed is cost-efficient because it doesn't take up land or need to be watered. It not only contains lots of minerals and vitamins but also can be used to make diverse types of dishes. Second, beans are adapted to growing in a wide range of environments from ocean shores to mountain slopes. Plus, they offer us a rich source of fiber and protein. Third, pumpkins grow large and their leaves and flowers can be consumed as well. These precious parts are often thrown away, but they are a good source of nutrients and flavor. Finally, mushrooms grow all year round and where many other foods would not. They are very affordable and rich in various nutrients. Now let's watch a video demonstrating the value of these foods.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 주제로 가장 적절한 것을 고르시오.',
    options: [
      'desirable conditions to store food',
      'importance of having a nutritious diet',
      'suitable foods to solve future food shortages',
      'popular dishes made from unusual ingredients',
      'future technologies to cope with food shortages',
    ],
    correctChoice: 3,
    styleNote:
      '미니 강연(16~17번): 미래 식량 부족 해결 식품 4종(seaweed, beans, pumpkins, mushrooms)을 First~Finally로 구조화. 17번 언급안됨 정답: potatoes.',
  },

  // =========================================================================
  // 2026학년도 대학수학능력시험 영어 영역 듣기평가 (1~17번, 그림 4번 제외 15문항)
  // =========================================================================
  {
    id: 'csat-2026-01',
    source: '2026학년도 수능 영어듣기 1번',
    year: 2026,
    itemNumber: 1,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '목적',
    altSkills: ['심정·의도 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `M: Hello, viewers. It's Ryan. Welcome back to Only4Health Channel. Do you want to have good sleep? Then, the app Nightly Journey is perfect for you. This app provides a variety of aids that help you sleep well, such as calming sounds, peaceful and quiet music, and bedtime stories. It also offers audio exercises that teach you how to breathe in order to sleep better. Next time when you go to bed, consider Nightly Journey. Then, you'll wake up feeling refreshed the next morning. Why don't you try this app and get some good sleep tonight? Thank you for watching.`,
    questionPrompt: '다음을 듣고, 남자가 하는 말의 목적으로 가장 적절한 것을 고르시오.',
    options: [
      '명상에 도움이 되는 호흡 방법을 설명하려고',
      '숙면을 위한 균형 잡힌 식단을 권장하려고',
      '잠을 잘 자게 도와주는 앱을 소개하려고',
      '아침에 듣기 좋은 음악 채널을 홍보하려고',
      '수면 시간을 측정하는 앱 설치 방법을 안내하려고',
    ],
    correctChoice: 3,
    styleNote:
      '유튜브/채널 소개 담화(약 100단어). 쉬운 구어체(calming sounds, wake up feeling refreshed, Why don’t you try...). 5개 선지 모두 "~하려고" 통일.',
  },
  {
    id: 'csat-2026-02',
    source: '2026학년도 수능 영어듣기 2번',
    year: 2026,
    itemNumber: 2,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '의견',
    altSkills: ['주제·요지 파악', '관점·의견 분석'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: How's it going, Liam?
M: Good, Emily. Are you about to go indoor rock climbing like you do every weekend?
W: I am. Do you want to try it, too?
M: Maybe, but I wonder why you enjoy it so much.
W: I think indoor rock climbing helps improve problem-solving skills.
M: Really? How so?
W: You use strategic thinking to solve the problem of getting to the top. That means you have to strategically plan the holds to grab.
M: Hmm, I can see that. What if the plan doesn't work though?
W: You have to adapt your plan while climbing. It makes you better at adjusting to new information. That's the basics of solving problems.
M: That makes sense.
W: Yeah. I'm sure your problem-solving skills will improve if you go indoor rock climbing.
M: Okay. I'll try it.`,
    questionPrompt: '대화를 듣고, 여자의 의견으로 가장 적절한 것을 고르시오.',
    options: [
      '규칙적인 운동을 하면 상황에 따른 적응 능력이 길러진다.',
      '실내 암벽 등반은 문제 해결 능력 향상에 도움이 된다.',
      '등산할 때 실행 가능한 계획을 세우는 것이 중요하다.',
      '실내 암벽 등반 장비를 정비해야 부상 위험이 줄어든다.',
      '실내 암벽 등반을 동료와 함께 하면 팀워크가 향상된다.',
    ],
    correctChoice: 2,
    styleNote:
      '친구 간 구어체 대화(How’s it going?, Really? How so?, That makes sense.). 의견 제시 → 구체적 이유 2가지 → 결론 재강조.',
  },
  {
    id: 'csat-2026-03',
    source: '2026학년도 수능 영어듣기 3번',
    year: 2026,
    itemNumber: 3,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '주제',
    altSkills: ['주제·요지 파악', '의견'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Good afternoon, students. I'm Mr. Flynn, your school counselor. If you become anxious when facing an important job interview or presentation, I have a useful tip for you. Making a big pose can relieve your anxiety. For example, you can stretch out your arms in a V-shape and hold that pose. Also, you could make a big pose as your favorite superhero does in the movies. When you make a big pose, you'll occupy more space. Then, your body will send a message to your brain saying that you're powerful, which will ease your anxiety. Next time you want to feel less anxious, try to make a big pose.`,
    questionPrompt: '다음을 듣고, 남자가 하는 말의 요지로 가장 적절한 것을 고르시오.',
    options: [
      '큰 포즈를 취하면 불안감을 완화할 수 있다.',
      '적절한 긴장감은 일의 수행 능력을 향상시킨다.',
      '발표할 때 큰 포즈를 취하면 전달력이 높아진다.',
      '불안감 완화를 위해 영화를 보는 것이 효과적이다.',
      '면접에서 적절한 제스처를 사용하면 좋은 인상을 남긴다.',
    ],
    correctChoice: 1,
    styleNote:
      '학교 상담교사 팁 담화(약 112단어). 구체적 예시(V-shape, superhero)와 원리 설명으로 귀로 듣고 즉각 이해되도록 구성.',
  },
  {
    id: 'csat-2026-05',
    source: '2026학년도 수능 영어듣기 5번',
    year: 2026,
    itemNumber: 5,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '할일',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `M: Honey, I'm excited that we're opening our homemade-pie store tomorrow.
W: Me, too. Do you think everything's ready?
M: I do. But let's go over what we've done.
W: Good idea. I completed the product list for sale. Did you take photos of the pies?
M: I took photos of the walnut, pumpkin, blueberry, and apple pies.
W: Perfect. What about uploading information onto social media?
M: Don't worry. I advertised our pies on social media.
W: I hope it brings in a lot of customers. I also prepared forks and plates for customers on our opening day.
M: One more thing, don't forget to confirm the delivery of the ingredients for making more pies.
W: Right. I'll do that this afternoon.
M: Wonderful. See, we're ready for tomorrow.`,
    questionPrompt: '대화를 듣고, 여자가 할 일로 가장 적절한 것을 고르시오.',
    options: [
      '재료 배송 확인하기',
      '파이 사진 찍기',
      '포크와 접시 준비하기',
      '제품 목록 완성하기',
      '소셜 미디어에 홍보하기',
    ],
    correctChoice: 1,
    styleNote:
      '할일 전형: 4개 완료 항목을 차례로 점검 후 "One more thing, don’t forget to..." → "Right. I’ll do that this afternoon."로 미완료 1건 확정.',
  },
  {
    id: 'csat-2026-06',
    source: '2026학년도 수능 영어듣기 6번',
    year: 2026,
    itemNumber: 6,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '숫자',
    altSkills: ['세부 정보 파악', '이해 전략 활용'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `W: Welcome to Winter Land Mart. How may I help you?
M: Hi. I'm shopping for an electric heater.
W: How about this type? It's very popular.
M: Let me see. Oh, I like it.
W: Well, we have it in three sizes. The small one is $50, the medium is $70, and the large is $100.
M: I'll take one medium-sized heater. Do you also have slippers?
W: Yes. We have wool and leather ones. A pair of wool slippers is $5, and a pair of leather ones is $10.
M: Hmm, I'll take two pairs of leather ones.
W: Great. So, one medium-sized electric heater and two pairs of leather slippers. Is that correct?
M: Yes, that's right. Can I use this 10% off coupon?
W: I'll check. Oh, I'm sorry. You cannot use this coupon because it isn't valid anymore.
M: That's okay. Here's my credit card.`,
    questionPrompt: '대화를 듣고, 남자가 지불할 금액을 고르시오.',
    options: ['$63', '$70', '$81', '$90', '$108'],
    correctChoice: 4,
    styleNote:
      '금액 계산 함정 전형: $70 + ($10×2) = $90. 10% 쿠폰이 만료되어 적용 불가이므로 할인된 값($81)이 강력한 매력적 오답으로 작동!',
  },
  {
    id: 'csat-2026-07',
    source: '2026학년도 수능 영어듣기 7번',
    year: 2026,
    itemNumber: 7,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '이유',
    altSkills: ['논리적 관계 파악', '듣고 설명하기'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Good morning, Ms. Lee. Are you heading to Morning Tea Club?
W: Not today, Mr. Thomson. I can't attend it this time.
M: Really? But you enjoy starting the workday by drinking tea with co-workers. Did you forget to bring your tea?
W: No, I always keep it in my bag.
M: Are you just too tired this morning because you worked late last night?
W: Not at all. I feel fine, just like usual.
M: Then, has your doctor told you not to drink too much tea?
W: No, my doctor actually encourages me to drink tea. He says it's good for my health.
M: Oh, I see. Something else must have come up then.
W: Yes. I have an early business meeting that overlaps with the tea club.
M: That's too bad. I hope your meeting goes well.`,
    questionPrompt: '대화를 듣고, 여자가 Morning Tea Club에 참석할 수 없는 이유를 고르시오.',
    options: [
      '비즈니스 미팅이 있어서',
      '아침 식사를 해야 해서',
      '차를 가져오지 않아서',
      '과도한 업무로 피곤해서',
      '의사가 차를 마시지 말라고 해서',
    ],
    correctChoice: 1,
    styleNote:
      '이유 추론 전형: 3개 추측(차 미지참·피곤함·의사 권고)을 "No / Not at all / No"로 모두 소거한 뒤 "Something else must have come up" → 진짜 이유 제시.',
  },
  {
    id: 'csat-2026-08',
    source: '2026학년도 수능 영어듣기 8번',
    year: 2026,
    itemNumber: 8,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '언급안됨',
    altSkills: ['세부 정보 파악'],
    textType: '대화문',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `W: Hey, Nathan. Have you heard of the Autumn Treasure Hunt event that is coming soon?
M: Autumn Treasure Hunt? That's interesting. Where will it take place?
W: It'll be held in Pinenut Park. Participants can search for hidden treasure there.
M: Sounds fun. You know I'm a great treasure hunter. When is it?
W: It's this Saturday, November 22nd.
M: Perfect. I'm free that day. There must be a big prize for the winner. Do you know what it is?
W: Yeah. If you collect the most treasure, you'll get a gift card worth $100 as a reward.
M: Wow, that's a big prize. How can I sign up for the Autumn Treasure Hunt event?
W: You can visit its website and register online.
M: Awesome! Let's go there together.
W: That'd be great.`,
    questionPrompt: '대화를 듣고, Autumn Treasure Hunt 행사에 관해 언급되지 않은 것을 고르시오.',
    options: ['장소', '날짜', '상품', '신청 방법', '후원 기관'],
    correctChoice: 5,
    styleNote:
      '언급안됨 전형: "Where / When / prize / How can I sign up" 질문 4개로 장소·날짜·상품·신청 방법을 명쾌하게 주고받고 후원 기관만 미언급.',
  },
  {
    id: 'csat-2026-09',
    source: '2026학년도 수능 영어듣기 9번',
    year: 2026,
    itemNumber: 9,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '내용일치',
    altSkills: ['세부 정보 파악'],
    textType: '담화문(안내 방송)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, listeners. This is Lisa Cooperson from Leverin Radio Station. Are you considering a career related to law? The 2025 Court Visit Program will be held on November 19th at Woodfield County Courthouse. It allows high school students to experience working in law. This program offers an opportunity to meet with judges and lawyers and learn what happens in court. Its activities include a trial role-play. Also, the program gives participants a certificate that shows completion of the program. To join, you must apply as a team, not as an individual. Applications should be submitted to the courthouse by the end of this week. Lastly, the program includes a free lunch, so you won't need to bring your own. Don't miss this wonderful opportunity!`,
    questionPrompt: '2025 Court Visit Program에 관한 다음 내용을 듣고, 일치하지 않는 것을 고르시오.',
    options: [
      '11월 19일에 개최된다.',
      '판사와 변호사를 만날 기회를 제공한다.',
      '참가자에게 수료증을 준다.',
      '개인별로 신청해야 한다.',
      '무료 점심 식사를 포함한다.',
    ],
    correctChoice: 4,
    styleNote:
      '내용일치 전형: "must apply as a team, not as an individual" 대비를 활용해 4번 "개인별로 신청해야 한다" 불일치 구성.',
  },
  {
    id: 'csat-2026-10',
    source: '2026학년도 수능 영어듣기 10번',
    year: 2026,
    itemNumber: 10,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '도표',
    altSkills: ['정보 조직', '세부 정보 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Hey, Madelyn. Can you help me?
W: Sure, Kevin. What is it?
M: I'm looking for a butter knife set for my family. Among these five best-selling sets, which would you recommend?
W: If I were you, I wouldn't spend more than $10. That's too expensive.
M: You're right. What about the handle material?
W: I don't recommend a wood handle because it's harder to wash.
M: That's a good point. Next is the number of knives.
W: Well, each person in your family needs their own knife.
M: There's my wife, my son, and me. That means I'll need at least three knives.
W: That leaves two options. I guess you'll need a gift box.
M: No, my wife doesn't like packaging waste.
W: That's good. Then, you've made your decision.
M: Yes. I'll buy this set. Thanks for your help.`,
    questionPrompt: '다음 표를 보면서 대화를 듣고, 남자가 구입할 버터나이프 세트를 고르시오.',
    stimulusTitle: 'Butter Knife Sets',
    stimulusBody: `Model | Price | Handle Material | Number of Knives | Gift Box
(A) | $6 | Plastic | 2 | X
(B) | $7 | Wood | 4 | X
(C) | $8 | Ceramic | 4 | O
(D) | $9 | Ceramic | 6 | X
(E) | $12 | Stainless Steel | 6 | O`,
    options: ['(A)', '(B)', '(C)', '(D)', '(E)'],
    correctChoice: 4,
    styleNote:
      '도표 소거 전형: ≤$10(E제외) → 나무 손잡이 제외(B제외) → 3개 이상(A제외) → 선물상자 제외(C제외) → D 확정.',
  },
  {
    id: 'csat-2026-11',
    source: '2026학년도 수능 영어듣기 11번',
    year: 2026,
    itemNumber: 11,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '하',
    vocabLevelId: 'high1_common',
    transcript: `W: Hello, Tony. I'm driving now to pick up my daughter from your place but I'm going to be late.
M: Well, your daughter is having fun with my kids now. But my family does have to leave in 30 minutes. When do you think you can make it here?
W: By car, I'll get there in 10 minutes. Can you watch her until I arrive?`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오.',
    options: [
      'Of course. Just be careful while you’re driving.',
      'Thank you for taking good care of my kids.',
      'No worries. We’ll pick up your daughter.',
      'I’m afraid that you can’t borrow my car.',
      'All right. I can give you a ride to work.',
    ],
    correctChoice: 1,
    styleNote:
      '짧은 응답 전형: 시간 계산(30분 여유 vs 10분 내 도착)을 반영해 자연스럽게 수락 + 운전 조심 당부.',
  },
  {
    id: 'csat-2026-12',
    source: '2026학년도 수능 영어듣기 12번',
    year: 2026,
    itemNumber: 12,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `M: Jenny, have you responded to the survey on where to go for our school trip?
W: Not yet, Jamie. Both places look good, so I'll go with whichever place has a direct bus from our town.
M: I've been to both and only Rosemary Amusement Park has a direct one. Bus number 20 goes straight there.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'I agree. I’ll vote for both places.',
      'Terrific. Then, I’ll choose that place.',
      'Sure. We ought to transfer to another bus.',
      'Too late. I completed the survey yesterday.',
      'Don’t worry. Our school will find the best place.',
    ],
    correctChoice: 2,
    styleNote:
      '짧은 응답 3점 문항: 화자가 미리 밝힌 선택 기준("whichever place has a direct bus")에 따라 즉각 결정하는 응답.',
  },
  {
    id: 'csat-2026-13',
    source: '2026학년도 수능 영어듣기 13번',
    year: 2026,
    itemNumber: 13,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `M: Hello, Griffin's Furnishings. How may I help you?
W: Hello, I'm calling because I have an issue with the chair kit I received.
M: Could you please tell me your full name?
W: I'm Sally Park.
M: Give me a moment. I see that you ordered a do-it-yourself chair, which was delivered yesterday.
W: Yes, that's correct. While putting the chair together, I found a problem.
M: I'm sorry to hear that. Can you be more specific about the issue?
W: There's a big scratch on one of the chair legs.
M: Are the rest of the chair parts in good condition?
W: Yes, all of the other parts are fine. It's only the left front leg that is damaged.
M: In that case, you can get a whole new kit or just the part you need.
W: I'm almost done putting the chair together, so I don't need a whole chair kit.`,
    questionPrompt: '대화를 듣고, 여자의 마지막 말에 대한 남자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'I’m sorry, but getting a whole chair kit takes longer.',
      'Then, we’ll send you a replacement part right away.',
      'You can save your money by making furniture yourself.',
      'We’ll make it easier for customers to put the chair together.',
      'Unfortunately, we didn’t receive the part you sent back to us.',
    ],
    correctChoice: 2,
    styleNote:
      '긴 고객상담 전화 응답(12턴, 3점). 두 선택지(whole new kit vs just the part) 중 하나를 거절하면 나머지 선택지를 즉시 확정 응답.',
  },
  {
    id: 'csat-2026-14',
    source: '2026학년도 수능 영어듣기 14번',
    year: 2026,
    itemNumber: 14,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '응답',
    altSkills: ['듣고 응답하기'],
    textType: '대화문',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Hey, Jake.
M: Anna, what's wrong? You look so worried.
W: My five-year-old daughter doesn't eat a variety of foods.
M: Is she willing to taste new foods?
W: That's the problem. She won't even try them. She eats only foods she's used to.
M: Oh, that seems like a big problem. Why don't you prepare meals together with her?
W: How might that help?
M: Getting children involved in meal preparation makes them interested in new foods, which can increase the variety of foods they eat.
W: I can see that. But would it work for my daughter?
M: It was a success with my son when he was your daughter's age.
W: Really? Does he eat diverse foods now?
M: Of course, he does. His eating habits improved after we prepared meals together. You should do it this weekend.`,
    questionPrompt: '대화를 듣고, 남자의 마지막 말에 대한 여자의 응답으로 가장 적절한 것을 고르시오. [3점]',
    options: [
      'No wonder. People have different tastes in food.',
      'That’s sad. You should’ve tried many foods as a child.',
      'Good idea. I hope it gets my daughter to try different foods.',
      'Sure. His bad eating habits can’t be changed quickly.',
      'Too bad. I completely forgot how to cook that food.',
    ],
    correctChoice: 3,
    styleNote:
      '긴 일상 고민 상담 응답(12턴, 3점). 조언 + 경험담 제시 → 수용 및 기대 응답("Good idea. I hope it gets...").',
  },
  {
    id: 'csat-2026-15',
    source: '2026학년도 수능 영어듣기 15번',
    year: 2026,
    itemNumber: 15,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '상황',
    altSkills: ['듣고 제시하기', '심정·의도 파악'],
    textType: '담화문(상황 설명)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Olivia and Andy are classmates who are taking a history course together. In the class, they're assigned a team project. For this project, they decide to create a bicycling route map of local historical sites. First, they pick some historical sites to include in the map. Next, they start discussing how to create the map. Andy says that they can generate the route map by using only the Internet. However, Olivia has a different idea. She thinks the Internet cannot provide all the information they need, such as closed paths or less difficult routes for bicycling. So, Olivia wants to suggest that they go to each site themselves by riding their bicycles for the project. In this situation, what would Olivia most likely say to Andy?`,
    questionPrompt: '다음 상황 설명을 듣고, Olivia가 Andy에게 할 말로 가장 적절한 것을 고르시오.',
    options: [
      'We need to delay the history project until next month.',
      'We should check the map before going on the bike trip.',
      'Let’s visit every site in person on our bicycles for this project.',
      'How about asking teachers how to make bicycling route maps?',
      'You’d better skip some historical sites and select the easy ones.',
    ],
    correctChoice: 3,
    styleNote:
      '상황 설명 전형: "go to each site themselves by riding their bicycles" → "visit every site in person on our bicycles"로 자연스러운 패러프레이징.',
  },
  {
    id: 'csat-2026-16',
    source: '2026학년도 수능 영어듣기 16~17번',
    year: 2026,
    itemNumber: 16,
    mode: 'std',
    schoolLevel: '고',
    grade: '3학년',
    questionFormat: 'mcq_5',
    skill: '복합(주제+언급안됨)',
    altSkills: ['주제', '주제·요지 파악', '핵심 내용 요약'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high3_advanced',
    transcript: `W: Hello, students. Do you know that plants often help scientists understand the wonders of nature? Let's look at some plants that are perfect for science experiments because they grow quickly. First, bamboo is known for quick growth, with some varieties growing inches per day. Therefore, it absorbs a large amount of CO2, so it's often used in studies about how to reduce climate change. Second, lettuce grows quickly and is sensitive to environmental conditions. So, scientists grow it to see the effects of various chemicals on plant growth. Third, sunflowers are known for their remarkable growth rate, sometimes reaching several feet in just a few months. That's why scientists use them to learn about the effects of soils on plant height. Finally, peas are classic plants for experiments about genetics as they grow quickly and have easily observable characteristics like seed color and shape. For these reasons, the famous scientist, Mendel, studied them. After a short break, we'll look at other plants that are good for science experiments.`,
    questionPrompt: '다음을 듣고, 여자가 하는 말의 주제로 가장 적절한 것을 고르시오.',
    options: [
      'fast growing plants used for science experiments',
      'how scientists preserve diverse species of plants',
      'factors to consider when buying plants',
      'what crucial conditions make plants grow fast',
      'reasons why certain plants grow faster than others',
    ],
    correctChoice: 1,
    styleNote:
      '미니 강연(16~17번): 과학 실험용 빨리 자라는 식물 4종(bamboo, lettuce, sunflowers, peas)을 First~Finally로 설명. 17번 언급안됨 정답: corn.',
  },

  // =========================================================================
  // 대구형(IB·서답형) 구어체 기준 샘플 (서답형 기출 DB 추가 시 계속 누적)
  // =========================================================================
  {
    id: 'ref-ib-notice-01',
    source: 'DELTA 대구형 구어체 기준 샘플 (고1 안내방송·포스터 빈칸)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '1학년',
    questionFormat: 'gap_poster',
    skill: '세부 정보 파악',
    altSkills: ['이해 전략 활용', '정보 조직'],
    textType: '담화문(안내 방송)',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `W: Good afternoon, everyone. This is Ms. Lee from the school library. Next Thursday is our annual Book Swap Day! If you have any books at home that you've already read, bring them to the library between Monday and Wednesday. For every book you bring, you'll get one ticket. Then, on Thursday afternoon, you can use your tickets to pick out new books at the student lounge on the second floor. Please remember that textbooks and comic books are not accepted. Come join us and find your next favorite read!`,
    questionPrompt:
      '다음 교내 안내 방송을 듣고, ‘Book Swap Day’ 안내문의 빈칸 (1)~(3)에 들어갈 알맞은 말을 영어로 쓰시오. (각 빈칸당 1~2단어)',
    stimulusTitle: '[Annual Book Swap Day]',
    stimulusBody: `• Drop-off Period: Monday to (   1   ) at the school library
• Event Place: (   2   ) on the second floor
• Not Accepted: Textbooks and (   3   )`,
    modelAnswer: '(1) Wednesday\n(2) student lounge\n(3) comic books',
    styleNote:
      '대본을 보지 않고 음성만 듣고 노트테이킹 가능한 친숙한 핵심 단어(Wednesday, student lounge, comic books)만 빈칸으로 출제.',
  },
  {
    id: 'ref-ib-short-kr-01',
    source: 'DELTA 대구형 구어체 기준 샘플 (고1 음성메시지·우리말 서술형)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '1학년',
    questionFormat: 'short_kr',
    skill: '심정·의도 파악',
    altSkills: ['논리적 관계 파악', '듣고 설명하기'],
    textType: '담화문(음성 메시지)',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Hi, Ms. Jung. This is Minho from the school photography club. I'm calling about the club photo exhibition scheduled for this Friday afternoon in the main hall. Earlier today, our club members checked the hall, and we realized the hallway lights are too dim for visitors to see the black-and-white photos clearly. Would it be possible to borrow two standing lamps from the art room for the exhibition? We'll make sure to return them right after we clean up on Friday evening. Please let me know if that's okay. Thank you!`,
    questionPrompt:
      '다음 음성 메시지를 듣고, 남자가 정 선생님께 연락한 목적(요청 사항)과 그 이유를 우리말로 구체적으로 쓰시오.',
    stimulusBody: `(1) 남자의 요청 사항:\n(2) 요청하게 된 이유:`,
    modelAnswer:
      '(1) 금요일 사진 전시회를 위해 미술실 스탠드 조명 두 개를 빌리고 싶음.\n(2) 중앙 홀의 조명이 너무 어두워 관람객들이 흑백 사진을 선명하게 보기 어렵기 때문임.',
    styleNote:
      '일상 학교 구어체(약 95단어). 대본을 읽지 않고 1회 청취만으로 요청과 이유를 정확히 파악해 우리말로 서술 가능한 구조.',
  },
  // =========================================================================
  // IB English B Paper 2 (SL/HL) 평가 아키텍처 기반 창작 레퍼런스 (저작권 무관 순수 창작)
  // =========================================================================
  {
    id: 'ref-ib-gap-slide-02',
    source: 'DELTA IB Paper 2 설계형 (발표 슬라이드 빈칸 완성 · SL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '1학년',
    questionFormat: 'gap_poster',
    skill: '세부 정보 파악',
    altSkills: ['이해 전략 활용', '정보 조직', '핵심 내용 요약'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Hi everyone! Thanks for inviting me to your school's Career Talk. I've been working as a sound designer for animated films for eight years now. Many students think you need a music degree to enter this field, but actually most beginners start by practicing with free audio software at home. Once you build a small portfolio, you usually apply for a summer internship at a studio. What makes a great sound designer? Technical skill matters, of course, yet patience is even more important because matching a two-second footstep sound can take an entire afternoon. Also, you should stay curious about everyday noises around you. So next time you walk to school, try listening closely to the world!`,
    questionPrompt:
      '다음 진로 특강 발표를 듣고, 발표 슬라이드의 빈칸 (1)~(3)을 각각 3단어 이내의 영어로 완성하시오. (Use no more than three words for each gap.)',
    stimulusTitle: '[Career Talk Slide: Becoming a Sound Designer]',
    stimulusBody: `• Common First Step: practicing with (   1   ) at home
• Next Stage: applying for a (   2   ) at a studio
• Most Important Quality: having (   3   ) during detailed work`,
    modelAnswer:
      '(1) (free) audio software / free software\n(2) (summer) internship\n(3) patience / being patient',
    styleNote:
      'IB Paper 2 슬라이드 빈칸 완성형: 빈칸당 1~3단어 이내, 대본 문장을 패러프레이징한 틀 제시. 채점 시 괄호() 선택어 및 의미를 해치지 않는 경미한 철자 오류 허용(Accept), 불완전·오답 함정(music degree) 불인정(Do not accept).',
  },
  {
    id: 'ref-ib-gap-notes-03',
    source: 'DELTA IB Paper 2 설계형 (인터뷰 메모 빈칸 완성 · HL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '2학년',
    questionFormat: 'gap_poster',
    skill: '핵심 내용 요약',
    altSkills: ['세부 정보 파악', '이해 전략 활용', '전개·구조 파악'],
    textType: '인터뷰',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Welcome back to City Pulse Radio. Today I'm talking with Dr. Han about urban rooftop gardens. Dr. Han, why are more cities turning flat roofs into gardens?
M: Well, the biggest advantage isn't just fresh vegetables. Rooftop soil and plants absorb rainwater, which helps prevent street flooding during heavy summer storms.
W: That's smart! Are there any challenges when setting one up on an older building?
M: Definitely. Before planting anything, engineers must check the roof's weight limit so the structure stays safe. Also, strong wind up high can dry out plants quickly, so choosing native herbs works much better than delicate flowers.
W: And can residents visit them freely?
M: Most community roofs open on weekends, though visitors have to sign a simple safety rule sheet first.`,
    questionPrompt:
      '다음 라디오 인터뷰를 듣고, 진행자의 요약 메모 빈칸 (1)~(3)을 각각 3단어 이내의 영어로 완성하시오.',
    stimulusTitle: '[Interviewer’s Notes: Urban Rooftop Gardens]',
    stimulusBody: `• Main Environmental Benefit: absorbing rainwater to prevent (   1   )
• Required Check for Older Buildings: inspecting the roof's (   2   )
• Recommended Plants for Windy Roofs: (   3   )`,
    modelAnswer:
      '(1) (street) flooding / floods\n(2) weight limit\n(3) native herbs',
    styleNote:
      'IB Paper 2 인터뷰어 메모형: 대본의 함정 정보(fresh vegetables, delicate flowers)를 피하고 핵심 요점만 1~3단어로 정확히 채우도록 설계.',
  },
  {
    id: 'ref-ib-short-en-01',
    source: 'DELTA IB Paper 2 설계형 (집중 단답형 Wh-질문 · SL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '1학년',
    questionFormat: 'short_en',
    skill: '세부 정보 파악',
    altSkills: ['듣고 설명하기', '논리적 관계 파악'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `W: Hey, Lucas. I heard you joined the neighborhood repair café last Saturday. How was it?
M: Honestly, it was way more fun than I expected! Instead of throwing away broken things, people bring them in and fix them together with local volunteers.
W: Cool! What did you bring? Your old toaster?
M: I thought about it, but I brought my desk lamp instead because its switch was loose. An older retired electrician showed me how to reconnect the wire safely.
W: Nice! Did you have to pay for the repair?
M: No, the service is completely free, though people can leave a small donation for spare parts. You should come next month—they're moving from the youth center to the community library.`,
    questionPrompt:
      '다음 대화를 듣고, 질문 (1)~(3)에 대한 답을 각각 짧은 영어 어구(1~4단어)로 쓰시오.',
    stimulusTitle: '[Repair Café Listening Check]',
    stimulusBody: `(1) What broken item did Lucas actually bring to the repair café?\n(2) What can visitors optionally give to help cover spare parts?\n(3) Where will next month's repair café be held?`,
    modelAnswer:
      '(1) (his) desk lamp\n(2) (a small) donation\n(3) (the) community library',
    styleNote:
      'IB Paper 2 집중 단답형: 명확한 Wh-질문 3개, 각 답은 1~4단어 핵심어구. 대본 내 함정(old toaster, youth center)은 채점기준의 불인정(Do not accept) 예시로 명시.',
  },
  {
    id: 'ref-ib-short-en-02',
    source: 'DELTA IB Paper 2 설계형 (2가지 요소 영어 단답 · HL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '2학년',
    questionFormat: 'short_en',
    skill: '논리적 관계 파악',
    altSkills: ['핵심 내용 요약', '듣고 설명하기', '비판적 이해'],
    textType: '담화문(강연·발표)',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Hello, podcast listeners. Today let's talk about "silent reading clubs," which are popping up in cafés and parks everywhere. Unlike traditional book clubs, everyone brings their own book and reads quietly together for an hour—no assigned chapters and no pressure to give a clever review. Why are young adults so drawn to this? First, putting phones away in a group makes it much easier to stay focused without checking notifications. Second, sharing a quiet space gives people a sense of community without the stress of small talk. Some café owners even offer a slight discount on tea to welcome readers. Still, organizers warn that seats fill up quickly, so arriving ten minutes early is a good idea.`,
    questionPrompt:
      '다음 팟캐스트를 듣고, 젊은 성인들이 ‘조용한 독서 모임’에 끌리는 두 가지 이유를 영어로 간략히 쓰시오. (Give two answers. 순서 무관)',
    stimulusBody: `(a) ________________________________________\n(b) ________________________________________`,
    modelAnswer:
      '(a) (easier to) stay focused / better focus (without phone notifications)\n(b) (a) sense of community (without small talk)',
    styleNote:
      'IB Paper 2 2점 복수 요소 서답형("Give two answers"): 순서 무관(In any order), 동등 의미 표현(Accept) 및 불충분·무관 답안(discount on tea 등 Do not accept)을 채점기준표에 명확히 구분.',
  },
  {
    id: 'ref-ib-short-kr-02',
    source: 'DELTA IB Paper 2 설계형 (우리말 인과·대안 서술형 · SL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '1학년',
    questionFormat: 'short_kr',
    skill: '논리적 관계 파악',
    altSkills: ['듣고 설명하기', '비판적 이해'],
    textType: '대화문',
    difficulty: '중',
    vocabLevelId: 'high1_common',
    transcript: `M: Hey, Jiwon. Did you hear the school might shorten lunch break by ten minutes so we can finish classes earlier?
W: Yeah, I saw the survey on the student council board. At first I liked the idea of going home earlier, but now I'm not so sure.
M: Really? Why did you change your mind?
W: Well, the cafeteria line is already super long. If lunch is ten minutes shorter, students in the back of the line will have to rush through their meals, which isn't healthy at all.
M: Good point. Plus, clubs that meet during lunch wouldn't have enough time to practice.
W: Exactly. Instead of cutting lunch time, I think the school should open a second serving line so everyone gets their food faster.`,
    questionPrompt:
      '다음 대화를 듣고, 여자가 점심시간 단축에 반대하게 된 이유와 여자가 제안하는 대안을 우리말로 쓰시오.',
    stimulusBody: `(1) 점심시간 단축에 반대하는 이유:\n(2) 여자가 제안하는 대안:`,
    modelAnswer:
      '(1) 급식 줄이 이미 길어서 점심시간이 줄어들면 뒷줄 학생들이 급하게 식사해야 해 건강에 좋지 않기 때문임.\n(2) 점심시간을 줄이는 대신 두 번째 배식 줄을 추가로 열어 학생들이 더 빨리 식사를 받게 해야 함.',
    styleNote:
      '일상 학교 대화(약 120단어). 화자의 입장 변화("At first..., but now...")와 구체적 근거·대안을 청취만으로 정확히 파악하는 서술형.',
  },
  {
    id: 'ref-ib-tf-justify-01',
    source: 'DELTA IB Paper 2 설계형 (진위 T/F 판별 및 근거 서술 · SL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '2학년',
    questionFormat: 'tf_justify',
    skill: '비판적 이해',
    altSkills: ['세부 정보 파악', '논리적 관계 파악'],
    textType: '담화문(강연·발표)',
    difficulty: '중',
    vocabLevelId: 'high2_general',
    transcript: `M: Good morning, everyone. Today I'd like to share a few surprising facts about night lighting in cities. Many people assume brighter streetlights automatically make neighborhoods safer, yet recent city surveys show that overly bright white lights actually create harsh shadows and glare for drivers. That's why our city council started replacing old street lamps with warm-colored lights that point strictly downward. Not only do these new lamps cut electricity use by about thirty percent, they also help migrating birds find their way at night. By the way, the upgrade project only covers main roads this year—smaller side streets will be updated next spring.`,
    questionPrompt:
      '다음 안내 강연을 듣고, 아래 진술 (1), (2)의 참(T)/거짓(F)을 판별한 뒤 그렇게 판단한 근거를 우리말(또는 영어)로 쓰시오.',
    stimulusTitle: '[True / False & Justification]',
    stimulusBody: `(1) Overly bright white streetlights improve visibility for drivers at night.  [ T / F ]\n    근거:\n(2) The city's new downward-facing lamps reduce electricity use and protect migrating birds.  [ T / F ]\n    근거:`,
    modelAnswer:
      '(1) F — 지나치게 밝은 백색 가로등은 오히려 심한 그림자와 눈부심(harsh shadows and glare)을 유발하기 때문임.\n(2) T — 새 조명은 전력 사용을 약 30% 줄여 주고 철새들이 밤에 길을 찾는 데 도움을 주기 때문임.',
    styleNote:
      'IB 진위+근거형: 단순 찍기를 방지하기 위해 T/F 판별과 구체적 청취 근거를 함께 요구. 오답 함정(main roads vs side streets)을 활용한 정밀 청취 유도.',
  },
  {
    id: 'ref-ib-tf-opinion-02',
    source: 'DELTA IB Paper 2 설계형 (화자 관점 귀속: 남/여/둘 다 · SL/HL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '2학년',
    questionFormat: 'tf_justify',
    skill: '관점·의견 분석',
    altSkills: ['비판적 이해', '심정·의도 파악'],
    textType: '토론·의견 교환',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Hey, Sam. Have you tried the new AI study app everyone's talking about?
M: Yeah, I used it for math yesterday. Honestly, the step-by-step explanations are super clear when you're stuck on a problem late at night.
W: True, I love that part too. It feels like having a patient tutor whenever you need one.
M: Right? Still, I worry some students just copy the final answer without thinking.
W: Hmm, I actually think most students figure out pretty quickly that copying doesn't help on real exams. What bothers me more is that the app costs a monthly fee, so not everyone can use it equally.
M: Oh, that's a fair point. Maybe the school could offer free access to all students.`,
    questionPrompt:
      '다음 대화를 듣고, 아래 (1)~(3)이 누구의 의견인지 [남자 / 여자 / 둘 다] 중에서 고르고, (3)에 대한 근거를 간략히 쓰시오.',
    stimulusTitle: '[Whose Opinion? — AI Study App]',
    stimulusBody: `(1) The app gives clear step-by-step help when studying late.  → (          )\n(2) Some students might just copy answers without thinking.  → (          )\n(3) The monthly fee creates an unfair gap among students.  → (          )\n    (3)의 근거:`,
    modelAnswer:
      '(1) 둘 다 (Both)\n(2) 남자 (Man)\n(3) 여자 (Woman) — 앱이 월 구독료를 받기 때문에 모든 학생이 공평하게 이용하기 어렵다고 지적함 (남자도 이에 타당하다고 공감하며 학교 무료 제공을 제안함).',
    styleNote:
      'IB Paper 2 대표 유형 "Whose opinion? (Speaker A / Speaker B / Both)": 두 화자의 합의점과 입장 차이를 정교하게 판별하도록 설계.',
  },
  {
    id: 'ref-ib-mcq-paraphrase-01',
    source: 'DELTA IB Paper 2 설계형 (패러프레이징 선택형 · HL)',
    mode: 'ib',
    schoolLevel: '고',
    grade: '2학년',
    questionFormat: 'mcq_5',
    skill: '함축적 의미 추론',
    altSkills: ['관점·의견 분석', '주제·요지 파악', '비판적 이해'],
    textType: '인터뷰',
    difficulty: '상',
    vocabLevelId: 'high2_general',
    transcript: `W: Thanks for joining us, Coach Miller. Your community running group started with just five neighbors and now has over two hundred members. What's the secret?
M: Well, people often assume we focus on fast lap times or marathon medals. Actually, we don't even keep a stopwatch at our Saturday runs!
W: Wait—no timers at all?
M: None. Most adults quit running because they feel judged by numbers on a screen. So we pair beginners with experienced runners at a conversational pace—meaning if you can't chat comfortably, you're going too fast. Once the pressure disappears, people keep showing up week after week.`,
    questionPrompt:
      '다음 인터뷰를 듣고, Coach Miller가 토요일 달리기 모임에서 초시계를 사용하지 않는 핵심 이유로 가장 적절한 것을 고르시오.',
    options: [
      '회원들의 달리기 기록을 앱으로 자동 측정하기 위해',
      '마라톤 대회 입상을 위한 장거리 훈련에 집중하기 위해',
      '기록 경쟁의 부담을 없애 초보자도 꾸준히 참여하게 하기 위해',
      '숙련된 주자들끼리 자유롭게 속도를 조절하도록 배려하기 위해',
      '장비 구매 비용을 절감해 모임 회비를 낮추기 위해',
    ],
    correctChoice: 3,
    styleNote:
      'IB 패러프레이징 선택형: 대본의 일상 구어("feel judged by numbers", "Once the pressure disappears, people keep showing up")를 선택지에서 간결한 개념어로 재진술.',
  },
];

const SIDO_MIDDLE_ITEMS_DB: PastExamReference[] =
  sidoMiddleRaw as PastExamReference[];

const SIDO_HIGH_ITEMS_DB: PastExamReference[] =
  sidoHighRaw as PastExamReference[];

export const PAST_ITEMS_DB: PastExamReference[] = [
  ...BASE_PAST_ITEMS_DB,
  ...SIDO_MIDDLE_ITEMS_DB,
  ...SIDO_HIGH_ITEMS_DB,
];

export const PAST_DB_STATS = {
  totalCount: PAST_ITEMS_DB.length,
  csatCount: PAST_ITEMS_DB.filter((r) => r.id.startsWith('csat-')).length,
  csatYears: Array.from(
    new Set(
      PAST_ITEMS_DB.filter((r) => r.id.startsWith('csat-') && r.year).map(
        (r) => r.year as number
      )
    )
  ).sort(),
  sidoMiddleCount: SIDO_MIDDLE_ITEMS_DB.length,
  sidoMiddleYears: Array.from(
    new Set(
      SIDO_MIDDLE_ITEMS_DB.filter((r) => r.year).map((r) => r.year as number)
    )
  ).sort(),
  sidoMiddleByGrade: {
    '1학년': SIDO_MIDDLE_ITEMS_DB.filter((r) => r.grade === '1학년').length,
    '2학년': SIDO_MIDDLE_ITEMS_DB.filter((r) => r.grade === '2학년').length,
    '3학년': SIDO_MIDDLE_ITEMS_DB.filter((r) => r.grade === '3학년').length,
  },
  sidoHighCount: SIDO_HIGH_ITEMS_DB.length,
  sidoHighYears: Array.from(
    new Set(
      SIDO_HIGH_ITEMS_DB.filter((r) => r.year).map((r) => r.year as number)
    )
  ).sort(),
  sidoHighByGrade: {
    '1학년': SIDO_HIGH_ITEMS_DB.filter((r) => r.grade === '1학년').length,
    '2학년': SIDO_HIGH_ITEMS_DB.filter((r) => r.grade === '2학년').length,
    '3학년': SIDO_HIGH_ITEMS_DB.filter((r) => r.grade === '3학년').length,
  },
  ibSampleCount: PAST_ITEMS_DB.filter((r) => r.mode === 'ib').length,
};

export interface ReferenceSlotQuery {
  mode: AssessmentMode;
  schoolLevel: '고' | '중';
  grade?: string;
  format: QuestionFormatType;
  skill: string;
  textType: string;
  difficulty: DifficultyLevel;
  vocabLevelId: VocabLevelId;
}

function parseGradeNumber(grade?: string): number {
  if (!grade) return 0;
  const m = grade.match(/([123])/);
  return m ? Number(m[1]) : 0;
}

function scoreReferenceForQuery(
  ref: PastExamReference,
  q: ReferenceSlotQuery
): number {
  let s = 0;
  if (ref.questionFormat === q.format) s += 5.5;
  if (ref.skill === q.skill) s += 8;
  else if (ref.altSkills?.includes(q.skill)) s += 4.5;
  if (ref.textType === q.textType) s += 2.5;
  if (ref.mode === q.mode) s += 2.5;

  // 학교급 및 학년 정밀 매칭 (중1·중2·중3 시도교육청 기출 vs 고등 수능 기출 구분)
  if (ref.schoolLevel === q.schoolLevel) {
    s += 6;
    const qGradeNum = parseGradeNumber(q.grade);
    const refGradeNum = parseGradeNumber(ref.grade);
    if (qGradeNum > 0 && refGradeNum > 0) {
      if (qGradeNum === refGradeNum) s += 4.5;
      else if (Math.abs(qGradeNum - refGradeNum) === 1) s += 1.5;
    }
  } else if (q.schoolLevel === '중' && q.mode === 'std') {
    // 중학교 선택형 출제 시 고등 수능 지문이 무분별하게 섞이지 않도록 감점
    s -= 3;
  }

  if (ref.difficulty === q.difficulty) s += 1.2;
  if (ref.vocabLevelId === q.vocabLevelId) s += 1.0;
  return s;
}

/**
 * 시도교육청 중1~3(507문항) · 고1~3(730문항) 기출 1,237문항 분석에서 도출된 학년별 실증 벤치마크 가이드
 */
export function getGradeBenchmarkGuidance(
  schoolLevel: '고' | '중',
  grade?: string
): string {
  const gNum = parseGradeNumber(grade);
  if (schoolLevel === '중') {
    if (gNum === 1) {
      return `\n[시도교육청 중1 영어듣기 기출 실증 벤치마크 (2022~2026, ${PAST_DB_STATS.sidoMiddleByGrade['1학년']}문항 분석)]\n- 실제 중1 기출 평균 길이는 약 52단어(짧은 6~8턴 구어체 대화 또는 간결한 안내 담화)이며, 기본 시제·간단한 조동사(can, will, should)·초빈출 일상 어휘 중심으로 구성됩니다.\n- 단문 위주의 명료한 화자 전환을 유지하고, 교사가 지정한 목표 단어 수를 준수하되 중1 수준을 넘는 복잡한 복문·고교 추상 어휘를 배제하세요.`;
    }
    if (gNum === 2) {
      return `\n[시도교육청 중2 영어듣기 기출 실증 벤치마크 (2022~2026, ${PAST_DB_STATS.sidoMiddleByGrade['2학년']}문항 분석)]\n- 실제 중2 기출 평균 길이는 약 65단어이며, 과거·미래·현재완료·이유(because)/조건(if) 표현을 활용한 자연스러운 일상 대화(할 일, 이유, 언급안됨, 금액, 응답 등)가 핵심입니다.\n- 교사가 지정한 목표 단어 수를 준수하되 중2 학습자가 귀로 한 번에 이해할 수 있는 일상 구어체와 명료한 오답 소거 단서를 사용하세요.`;
    }
    return `\n[시도교육청 중3 영어듣기 기출 실증 벤치마크 (2022~2026, ${PAST_DB_STATS.sidoMiddleByGrade['3학년']}문항 분석)]\n- 실제 중3 기출 평균 길이는 약 83단어이며, 도표 조건 소거, 금액 할인 계산, 7~9턴 대화 후 영어 응답, 상황 설명 후 할 말 등 수능 입문형 구조가 고루 등장합니다.\n- 중3 교육과정 어휘(1,500단어 내외)와 자연스러운 구어체 표현을 유지하면서 명확한 맥락 단서와 매력적인 오답 선지를 설계하세요.`;
  }

  // 고등학교 1·2·3학년 실증 벤치마크
  if (gNum === 1) {
    return `\n[시도교육청 고1 영어듣기 기출 실증 벤치마크 (2020~2026, ${PAST_DB_STATS.sidoHighByGrade['1학년']}문항 분석)]\n- 실제 고1 기출 평균 길이는 약 98단어이며, 공통영어1·2 수준의 자연스러운 학교·일상·지역사회 대화와 방송 담화(목적·의견·이유·금액·도표·응답·상황)가 중심입니다.\n- 지나치게 학술적인 고3 추상 어휘를 피하고, 1,800단어 이내의 친숙한 구어체 표현과 명확한 조건 소거·재진술 구조를 활용하세요.`;
  }
  if (gNum === 2) {
    return `\n[시도교육청 고2 영어듣기 기출 실증 벤치마크 (2020~2026, ${PAST_DB_STATS.sidoHighByGrade['2학년']}문항 분석)]\n- 실제 고2 기출 평균 길이는 약 111단어이며, 영어Ⅰ·Ⅱ 수준의 의견·요지·긴 응답·상황 설명 및 1지문 2문항 복합 강연 담화(주제+언급안됨)까지 폭넓게 출제됩니다.\n- 2,000~2,500단어 수준의 자연스러운 구어체와 다단계 조건 소거, 패러프레이징 기반 선지를 균형 있게 구성하세요.`;
  }
  return `\n[시도교육청 고3 · 수능 영어듣기 기출 실증 벤치마크 (2020~2026, 고3 ${PAST_DB_STATS.sidoHighByGrade['3학년']}문항 + 수능 ${PAST_DB_STATS.csatCount}문항 분석)]\n- 실제 고3·수능 기출 평균 길이는 약 114단어(복합 강연 담화는 150~180단어)이며, 수능 1~17번 표준 유형과 정교한 패러프레이징·오답 매력도·맥락 추론이 핵심입니다.\n- 원어민 자연 구어체를 유지하면서도 단순 단어 일치가 아닌 화자 의도·논리 관계·다조건 소거를 평가하는 실전 수능 수준으로 설계하세요.`;
}

/**
 * 출제 슬롯별 맞춤형 기출 레퍼런스를 선별합니다.
 * - 다문항 배치 시 각기 다른 평가 기능(skill)과 학교급·학년에 맞는 대표 기출 1개씩 골고루 매칭하여
 *   시도교육청(중1~3)·수능·IB 기출의 실제 구어체 톤, 오답 소거 패턴, 선지 구조를 최대한 반영합니다.
 * - 동일 점수의 연도별 기출 중에서는 매 출제 시 다양하게 순환 선택합니다.
 */
export function selectReferenceExamples(
  queries: ReferenceSlotQuery[],
  maxExamples = 4
): PastExamReference[] {
  if (PAST_ITEMS_DB.length === 0 || queries.length === 0) return [];

  const chosen: PastExamReference[] = [];
  const chosenIds = new Set<string>();
  const seed = Math.floor(Date.now() / 1000);

  // 1차: 각 슬롯별로 가장 잘 맞는 고유 기출 1개씩 우선 매칭 (서로 다른 유형 커버리지 극대화)
  for (let qIdx = 0; qIdx < queries.length && chosen.length < maxExamples; qIdx++) {
    const q = queries[qIdx];
    const candidates = PAST_ITEMS_DB.filter((r) => !chosenIds.has(r.id)).map(
      (ref, idx) => ({
        ref,
        score: scoreReferenceForQuery(ref, q),
        tieBreak: ((seed + qIdx * 7 + idx * 13) % 100) / 1000,
      })
    );
    candidates.sort((a, b) => b.score + b.tieBreak - (a.score + a.tieBreak));
    const best = candidates[0];
    if (best && best.score >= 5) {
      chosen.push(best.ref);
      chosenIds.add(best.ref.id);
    }
  }

  return chosen;
}

/**
 * 프롬프트에 삽입할 기출 스타일 레퍼런스 블록을 생성합니다.
 */
export function formatReferenceExamplesForPrompt(
  refs: PastExamReference[]
): string {
  if (refs.length === 0) return '';

  const blocks = refs.map((r, idx) => {
    const lines: string[] = [
      `[기출 레퍼런스 ${idx + 1}: ${r.source} | 대상=${r.schoolLevel}${r.grade || ''} | 형식=${r.questionFormat} | 평가기능=${r.skill} | 담화유형=${r.textType}]`,
      `발문: ${r.questionPrompt}`,
      `대본:\n${r.transcript}`,
    ];
    if (r.stimulusTitle || r.stimulusBody) {
      lines.push(
        `표/안내문 상자: ${r.stimulusTitle || ''}\n${r.stimulusBody || ''}`.trim()
      );
    }
    if (r.options && r.options.length > 0) {
      const circled = ['①', '②', '③', '④', '⑤'];
      lines.push(
        `선택지(정답 ${r.correctChoice || 1}번):\n${r.options
          .map((o, i) => `${circled[i] || `${i + 1}.`} ${o}`)
          .join('\n')}`
      );
    }
    if (r.modelAnswer) {
      lines.push(`모범답안: ${r.modelAnswer}`);
    }
    if (r.styleNote) {
      lines.push(`출제 패턴 포인트: ${r.styleNote}`);
    }
    return lines.join('\n');
  });

  return `\n[실제 기출문제 레퍼런스 DB (시도교육청 중1~3 507문항 · 고1~3 730문항 · 수능 45문항 · IB Paper 2) — 소재·고유명사·상황은 절대 복제하지 말고, 해당 학년의 원어민 구어체 수준, 대본 길이, 오답 소거 구조, 발문·선지 병렬 형식만 정확히 본받으세요]\n${blocks.join(
    '\n---\n'
  )}\n`;
}
