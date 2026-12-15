; فحص "البرنامج شغال" عند التثبيت/الإزالة.
; الفحص الأصلي كان يقارن بداية المسار بـ $INSTDIR بدون "\"، فملف التثبيت نفسه
; لو كان جنب مجلد البرنامج (مثلاً E:\system\Hasad-Setup.exe جنب E:\system\Hasad)
; كان يعتبر حاله البرنامج ويعلق على "Hasad cannot be closed".
; هون: بنسكّر حصاد وقاعدة بياناته (postgres) اللي داخل مجلد البرنامج فقط، بدون ما نلمس ملف التثبيت.
!macro customCheckAppRunning
  DetailPrint "Closing Hasad..."
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -C "$$me=$$PID; Get-CimInstance Win32_Process | ? { $$_.Path -and $$_.Path.StartsWith('$INSTDIR\', 'CurrentCultureIgnoreCase') -and $$_.ProcessId -ne $$me } | % { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $0
  Sleep 1500
!macroend
