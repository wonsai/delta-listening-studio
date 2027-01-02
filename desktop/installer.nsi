; Wine 없이 Linux에서도 만들 수 있는 설치 프로그램
; node scripts/make-installer.mjs 가 호출합니다.
Unicode true
!include "MUI2.nsh"
!define NAME "DELTA 출제스튜디오 오프라인"
!define EXE "DELTA Studio Offline.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DeltaStudioOffline"
Name "${NAME}"
OutFile "${OUT}"
RequestExecutionLevel user
; 제거할 때 폴더를 통째로 지우므로 설치 위치를 전용 폴더로 고정합니다.
InstallDir "$LOCALAPPDATA\Programs\DELTA Studio Offline"
SetCompressor zlib
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "FileDescription" "${NAME} 설치"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "DELTA"

Section
  SetOutPath "$INSTDIR"
  File /r "${APPFILES}"
  ; 내장 AI 모델: 용량(약 2.5GB)이 설치 파일 한도(2GB)를 넘으므로 설치 파일 옆에 둔 파일을 설치합니다.
  ; 통째 파일(.gguf)이 있으면 복사하고, 두 조각(.part1, .part2)이 있으면 이어 붙입니다.
  ; 업데이트 설치처럼 옆에 모델이 없으면 건너뛰고, 이미 설치된 모델을 그대로 씁니다.
  IfFileExists "$EXEDIR\${MODEL}" 0 model_parts
    DetailPrint "AI 모델을 설치하는 중입니다 (약 2.5GB). 잠시 기다려 주세요..."
    CreateDirectory "$INSTDIR\resources\llm"
    CopyFiles /SILENT "$EXEDIR\${MODEL}" "$INSTDIR\resources\llm\${MODEL}"
    Goto model_done
  model_parts:
  IfFileExists "$EXEDIR\${MODEL}.part1" 0 model_done
  IfFileExists "$EXEDIR\${MODEL}.part2" 0 model_done
    DetailPrint "AI 모델을 설치하는 중입니다 (약 2.5GB). 잠시 기다려 주세요..."
    CreateDirectory "$INSTDIR\resources\llm"
    nsExec::Exec 'cmd /c copy /b /y "$EXEDIR\${MODEL}.part1"+"$EXEDIR\${MODEL}.part2" "$INSTDIR\resources\llm\${MODEL}"'
    Pop $0
  model_done:
  WriteUninstaller "$INSTDIR\제거.exe"
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\제거.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; %APPDATA%의 암호화 열쇠는 남깁니다. 지우면 "내 Windows 계정"으로 저장한 프로젝트를 열 수 없습니다.
  Delete "$DESKTOP\${NAME}.lnk"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
