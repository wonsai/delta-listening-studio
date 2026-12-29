; Wine 없이 Linux에서도 만들 수 있는 설치 프로그램
; makensis -INPUTCHARSET UTF8 -DOUT=<절대경로>.exe -DAPP=<win-unpacked 절대경로> -DICON=<ico> installer.nsi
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
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "FileDescription" "${NAME} 설치"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "DELTA"

Section
  SetOutPath "$INSTDIR"
  File /r "${APP}/*.*"
  WriteUninstaller "$INSTDIR\제거.exe"
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "1.0.0"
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
