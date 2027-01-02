DELTA 출제스튜디오 오프라인 - 포함된 오픈소스와 음성 모델

[음성 모델]
- Supertonic 3 (Supertone Inc.) : OpenRAIL-M. 전문은 Supertonic-3-model-OpenRAIL-M.txt
  사용자는 위 문서 제5조와 Attachment A의 사용 제한을 지켜야 합니다.
  특히 생성한 음성을 배포할 때 "AI(기계)로 합성한 음성"임을 분명히 밝혀야 하고,
  동의 없이 다른 사람을 사칭하는 데 쓸 수 없습니다.
- Kokoro-82M (hexgrad, ONNX 변환 onnx-community) : Apache-2.0
- 고품질 영어 음성: Chatterbox Turbo (Resemble AI, ONNX 변환본) : MIT (Chatterbox-MIT.txt)
  설치 파일에 함께 들어 있습니다. 목소리는 실제 사람의 음성이 아니라
  Kokoro 음성으로 합성한 참고 음성에서 만든 프로필을 사용합니다.

[내장 AI(대본 생성)]
- 실행 엔진: llama.cpp (MIT), node-llama-cpp (MIT)
- AI 모델 파일(.gguf)은 설치 파일 옆에 둔 조각(.part1, .part2)으로 함께 설치되거나, 프로그램의 [AI 모델 받기]로 내려받습니다.
  Gemma 3 4B (Google, ggml-org 변환본)는 Gemma 이용 약관(ai.google.dev/gemma/terms)을 따릅니다.
  AI가 쓴 대본은 틀리거나 어색할 수 있으므로 반드시 검토한 뒤 사용하세요.

[소프트웨어]
- Supertonic 예제 코드 : MIT (Supertonic-code-MIT.txt)
- kokoro-js, transformers.js, phonemizer : Apache-2.0
- eSpeak NG (phonemizer에 포함된 발음 변환 엔진) : GPL-3.0-or-later
  소스: https://github.com/espeak-ng/espeak-ng , https://github.com/xenova/phonemizer.js
- ONNX Runtime Web, ONNX Runtime (onnxruntime-node) : MIT
- Electron : MIT (설치 폴더의 LICENSE.electron.txt, LICENSES.chromium.html)
- Pretendard 글꼴 : SIL Open Font License (Pretendard-OFL.txt)

이 프로그램의 소스: https://github.com/wonsai/delta-listening-studio
