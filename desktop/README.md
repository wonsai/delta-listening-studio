# DELTA 출제스튜디오 오프라인 (Windows)

인터넷 없이 동작하는 설치형 프로그램입니다. 웹 버전과 화면 코드(`src/`)를 함께 쓰고, 외부 통신이 있는 모듈만 빌드할 때 교체합니다.

## 보안 설계

| 항목 | 적용 내용 |
|---|---|
| 음성 합성 | Kokoro(영어), Supertonic 3(한국어·영어) 모델 내장. PC 안에서만 실행 |
| 외부 전송 | Gemini 코드 제외. 콘텐츠 보안 정책, 요청 차단, 주소 해석 차단을 함께 적용 |
| 자동 저장 | 없음. 브라우저 저장소와 캐시는 메모리에만 존재하고 종료하면 사라짐 |
| 프로젝트 저장 | AES-256-GCM 암호화(`.delta`). 열쇠는 Windows 계정(DPAPI) 또는 비밀번호(scrypt)로 보호 |
| 로그인, API 키 | 없음 |
| AI 대본 생성 | 내장 AI(llama.cpp)가 사용자가 지정한 모델 파일(.gguf)로 PC 안에서만 실행. 통신 포트를 열지 않음 |

**보호하지 못하는 것:** 직접 내보낸 MP3·HWPX·ZIP 파일은 암호화되지 않습니다. 악성코드에 감염된 PC, 화면 캡처, Windows 가상 메모리에 남는 내용도 막지 못합니다.

**주의:** "내 Windows 계정"으로 저장한 파일은 Windows를 다시 설치하거나 `%APPDATA%\DELTA Studio Offline` 폴더를 지우면 열 수 없습니다. 오래 보관할 파일은 비밀번호로 저장하세요.

## 내장 AI(대본 생성)

- 모델 파일은 용량(약 2.5GB) 때문에 설치 파일에 넣지 않습니다. 사용자가 `models.lock.json`의 `llm` 항목에 적힌 권장 모델(Gemma 3 4B, Q4_K_M)을 한 번 내려받아 [AI로 대본만 생성하기] 화면에서 지정합니다. 권장 모델은 SHA-256으로 확인합니다.
- 작은 모델도 형식을 지키도록 출력 문법(GBNF)으로 화자 표기(W:/M:)와 줄 수를 강제합니다(`renderer/localScripts.ts`).
- 문항·선택지·채점기준까지 만드는 자동 출제는 지원하지 않습니다.
- Windows에서 AI 엔진이 시작되지 않으면 "Microsoft Visual C++ 재배포 가능 패키지(x64)"가 필요합니다.
- Linux용 Electron에서는 2GB가 넘는 모델을 올리지 못합니다(개발·점검은 1B 모델로, 품질 확인은 `test/llm-quality.mjs`로 합니다).

## 만들기 (이때만 인터넷 필요, Node.js 22)

```bash
npm ci
cd desktop
npm ci
npm run models   # 음성 모델 약 480MB, SHA-256 검증
npm run dist     # release/DELTA-Studio-Offline-Setup-*.exe (NSIS의 makensis 필요)
```

## 점검

- `npm test`: 암호화, 붙여넣기 줄바꿈 정리 단위 테스트
- `DELTA_LLM_MODEL=<gguf> node test/e2e-llm.mjs`: 붙여넣기 정리와 내장 AI 대본 생성 화면 테스트
- `npm run e2e`: 화면 조작 테스트(대본 → MP3 → 암호화 저장 → 복원, 디스크 잔류 검사)
- `"DELTA Studio Offline.exe" --self-test=결과.json`: 설치된 프로그램 자체 점검
- `npm run build`는 번들에 외부 통신 주소가 남아 있으면 실패합니다.

포함된 모델과 오픈소스의 라이선스는 [`licenses/README.txt`](licenses/README.txt)에 있습니다.
