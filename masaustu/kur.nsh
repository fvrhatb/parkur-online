; Kaldırırken parkuronline:// kaydı da silinir. Güncelleme de eski sürümü kaldırdığı için o sırada dokunulmaz.
!macro customUnInstall
  ; Deneme paketi (--deneme) gerçek uygulamanın kaydına dokunmaz.
  ${ifNot} ${isUpdated}
  ${andIf} "${PRODUCT_NAME}" == "Parkur Online"
    DeleteRegKey HKCU "Software\Classes\parkuronline"
  ${endIf}
  ; Güncelleyicinin sakladığı son kurulum dosyası (yaklaşık 110 MB)
  !ifdef APP_PACKAGE_NAME
    ${ifNot} ${isUpdated}
      RMDir /r "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
    ${endIf}
  !endif
!macroend

; Windows'taki "Kaldır" düğmesi bizim ekranı (resources\Kaldir.exe) açar. Sessiz kaldırma kaydı düz kaldırıcıda kalır.
!macro customInstall
  ${if} ${FileExists} "$INSTDIR\resources\Kaldir.exe"
    WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString '"$INSTDIR\resources\Kaldir.exe"'
  ${endIf}
!macroend

; Güncelleme, eski sürümü UninstallString kaydındaki exe ile kaldırır; o yüzden kurulum başlarken düz kaldırıcıya döndürülür.
!macro customInit
  ReadRegStr $R9 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString
  ${if} $R9 != ""
    ReadRegStr $R8 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${if} ${FileExists} "$R8\${UNINSTALL_FILENAME}"
      WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString '"$R8\${UNINSTALL_FILENAME}" /currentuser'
    ${endIf}
  ${endIf}
!macroend
