# Removes the installed JAID app (its folder keeps the old name, Goal Setter), its shortcuts, and the startup entry.
# Run: powershell -ExecutionPolicy Bypass -File uninstall.ps1
$ErrorActionPreference = 'SilentlyContinue'

$dest = "$env:LOCALAPPDATA\Programs\Goal Setter"
Remove-Item -Recurse -Force $dest

foreach ($name in 'JAID', 'Goal Setter') {
  Remove-Item -Force (Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk")
  Remove-Item -Force "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$name.lnk"
}

Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Goal Setter'

Write-Host "JAID uninstalled. (Your saved tasks in %APPDATA%\Goal Setter are left intact — delete that folder too if you want a full wipe.)"
