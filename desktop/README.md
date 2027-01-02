# DELTA 출제스튜디오 오프라인 (Windows)

인터넷 없이 동작하는 설치형 프로그램입니다. 인터넷은 업데이트 확인에만 쓰며, 끌 수 있습니다. 웹 버전과 화면 코드(`src/`)를 함께 쓰고, 외부 통신이 있는 모듈만 빌드할 때 교체합니다.

## 보안 설계

| 항목 | 적용 내용 |
|---|---|
| 음성 합성 | Kokoro(영어), Supertonic 3(한국어·영어) 모델 내장. PC 안에서만 실행 |
| 고품질 영어 음성 | Chatterbox Turbo(설치 파일에 포함, 약 0.5GB). 더 자연스럽지만 5배쯤 느림. 합성은 PC 안에서만 실행 |
| 외부 전송 | Gemini 코드 제외. 화면(렌더러)은 콘텐츠 보안 정책, 요청 차단, 주소 해석 차단으로 모든 통신이 막혀 있음 |
| AI 모델 받기 | 사용자가 시작 화면의 [AI 모드]에서 내려받기를 눌렀을 때만 huggingface.co에서 권장 모델을 내려받아 SHA-256으로 검증. 사용자 자료는 보내지 않음 |
| 업데이트 | 메인 프로세스의 `net.cjs`만 인터넷에 접속. HTTPS와 정해진 호스트(github.com)만 허용, 사용자 자료는 보내지 않음. 설치 파일은 SHA-256 검증 후 사용자가 승인해야 실행. [도움말] 메뉴에서 자동 확인을 끌 수 있음 |
| 자동 저장 | 없음. 브라우저 저장소와 캐시는 메모리에만 존재하고 종료하면 사라짐 |
| 프로젝트 저장 | AES-256-GCM 암호화(`.delta`). 열쇠는 Windows 계정(DPAPI) 또는 비밀번호(scrypt)로 보호 |
| 로그인, API 키 | 없음 |
| AI 대본 생성 | 내장 AI(llama.cpp)가 지정된 모델(Gemma 3 4B)로 PC 안에서만 실행. 다른 모델 파일은 쓸 수 없음. 통신 포트를 열지 않음 |

**보호하지 못하는 것:** 직접 내보낸 MP3·HWPX·ZIP 파일은 암호화되지 않습니다. 악성코드에 감염된 PC, 화면 캡처, Windows 가상 메모리에 남는 내용도 막지 못합니다.

**주의:** "내 Windows 계정"으로 저장한 파일은 Windows를 다시 설치하거나 `%APPDATA%\DELTA Studio Offline` 폴더를 지우면 열 수 없습니다. 오래 보관할 파일은 비밀번호로 저장하세요.

## 내장 AI(대본 생성)

- 모델 파일(약 2.5GB, `models.lock.json`의 `llm` 항목)은 NSIS 설치 파일의 2GB 한도를 넘어서 설치 파일 안에 넣지 못합니다. 대신 설치 파일과 같은 폴더에 두면 설치할 때 `resources/llm/`으로 복사됩니다(`installer.nsi`). 업데이트 설치는 이미 설치된 모델을 그대로 씁니다.
- 개발할 때는 `desktop/llm/`에 모델 파일을 두거나 `DELTA_LLM_MODEL` 환경 변수로 지정합니다.
- 작은 모델도 형식을 지키도록 출력 문법(GBNF)으로 화자 표기(W:/M:)와 줄 수를 강제합니다(`renderer/localScripts.ts`).
- 문항·선택지·채점기준까지 만드는 자동 출제는 지원하지 않습니다.
- Windows에서 AI 엔진이 시작되지 않으면 "Microsoft Visual C++ 재배포 가능 패키지(x64)"가 필요합니다.
- Linux용 Electron에서는 2GB가 넘는 모델을 올리지 못합니다(개발·점검은 1B 모델로, 품질 확인은 `test/llm-quality.mjs`로 합니다).

## 업데이트 배포

1. `desktop/package.json`의 `version`을 올리고 커밋합니다.
2. GitHub의 Actions 탭 > Build offline Windows app > [Run workflow]에서 브랜치를 고르고 publish를 체크해 실행하면 GitHub Actions가 Windows에서 설치 파일을 만들고, 설치해서 자체 점검을 통과한 경우에만 `offline-v<버전>` 릴리스로 공개합니다.
3. 설치된 프로그램은 최신 릴리스의 `latest.json`(버전, 크기, SHA-256)을 읽어 더 높은 버전일 때만 알립니다.

- [Run workflow] 버튼은 이 워크플로 파일이 기본 브랜치(main)에 있을 때만 보입니다. 그 전에는 GitHub의 Releases > Draft a new release에서 태그 `offline-v<버전>`을 만들고, 설치 파일과 `node scripts/make-update-manifest.mjs`로 만든 `latest.json`을 직접 올려 공개합니다.
- 릴리스는 누구나 내려받을 수 있습니다. 릴리스의 설치 파일에는 AI 모델이 들어 있지 않고, 업데이트 설치는 이미 설치된 모델을 그대로 씁니다.
- 이 저장소에서 다른 용도의 릴리스를 "Latest"로 만들면 업데이트 확인이 그 릴리스를 보게 되어 실패합니다.
- 코드 서명: Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). 자세한 내용은 [CODE_SIGNING_POLICY.md](../CODE_SIGNING_POLICY.md)를 참고하세요. (GitHub Secrets에 SIGNPATH_API_TOKEN, SIGNPATH_ORG_ID가 설정되어 있으면 릴리스 워크플로가 설치 파일을 서명한 뒤 latest.json을 생성합니다.)

## 만들기 (이때만 인터넷 필요, Node.js 22)

```bash
npm ci
cd desktop
npm ci
npm run models   # 음성 모델 약 480MB, SHA-256 검증
npm run dist     # release/DELTA-Studio-Offline-Setup-*.exe (NSIS의 makensis 필요)
```

## 점검

- `npm test`: 암호화, 붙여넣기 줄바꿈 정리, 업데이트 검증 단위 테스트 (`DELTA_NET_TEST=1`이면 실제 내려받기도 확인)
- `DELTA_LLM_MODEL=<gguf> node test/e2e-llm.mjs`: 붙여넣기 정리와 내장 AI 대본 생성 화면 테스트
- `npm run e2e`: 화면 조작 테스트(대본 → MP3 → 암호화 저장 → 복원, 디스크 잔류 검사)
- `"DELTA Studio Offline.exe" --self-test=결과.json`: 설치된 프로그램 자체 점검
- `npm run build`는 번들에 외부 통신 주소가 남아 있으면 실패합니다.

포함된 모델과 오픈소스의 라이선스는 [`licenses/README.txt`](licenses/README.txt)에 있습니다.
