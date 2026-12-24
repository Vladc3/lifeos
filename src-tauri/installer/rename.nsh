; PUB-06: the app was called Life OS until 1.6. Tauri keeps an installation under its
; product name, so without this the renamed app would be installed next to the old one,
; and the old one would still start after login over a database it can no longer read.
; The data folder goes by the identifier, which stays. The uninstaller does not touch it.

!define OLD_NAME "Life OS"
!define OLD_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLD_NAME}"
!define RUNKEY "Software\Microsoft\Windows\CurrentVersion\Run"

Var OldUninstaller
Var OldAutostart
Var OldStartMenu
Var OldDesktop

!macro NSIS_HOOK_PREINSTALL
  StrCpy $OldStartMenu 0
  StrCpy $OldDesktop 0
  StrCpy $OldAutostart ""
  ReadRegStr $OldUninstaller HKCU "${OLD_UNINSTKEY}" "UninstallString"
  ${If} $OldUninstaller != ""
    ReadRegStr $OldAutostart HKCU "${RUNKEY}" "${OLD_NAME}"
    ${If} ${FileExists} "$SMPROGRAMS\${OLD_NAME}.lnk"
      StrCpy $OldStartMenu 1
    ${EndIf}
    ${If} ${FileExists} "$DESKTOP\${OLD_NAME}.lnk"
      StrCpy $OldDesktop 1
    ${EndIf}

    ; _?= makes the uninstaller wait instead of copying itself away. It has to come
    ; last and without quotes, and the uninstaller then cannot delete itself.
    ReadRegStr $R9 HKCU "${OLD_UNINSTKEY}" "InstallLocation"
    ${If} $R9 != ""
      StrCpy $R9 $R9 "" 1 ; it is stored in quotes
      StrCpy $R9 $R9 -1
      ExecWait '$OldUninstaller /S _?=$R9' $R8
      Delete "$R9\uninstall.exe"
      SetOutPath $INSTDIR
      RMDir "$R9"
    ${EndIf}
    ; Whatever happened above, the old version must never start by itself again.
    DeleteRegValue HKCU "${RUNKEY}" "${OLD_NAME}"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; An update creates no shortcuts by itself, it expects them to be there.
  ${If} $OldStartMenu = 1
    CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  ${EndIf}
  ${If} $OldDesktop = 1
    CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
  ${EndIf}
  ${If} $OldAutostart != ""
    WriteRegStr HKCU "${RUNKEY}" "${PRODUCTNAME}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  ${EndIf}
!macroend
