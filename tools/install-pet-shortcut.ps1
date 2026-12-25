# 为「卡皮小医生.exe」创建桌面快捷方式（无需安装 Python）。
$ErrorActionPreference = 'Stop'

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$exe = Join-Path $dir '卡皮小医生.exe'
if (-not (Test-Path $exe)) { throw "找不到 $exe" }

$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop '卡皮小医生.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
$shortcut.TargetPath = $exe
$shortcut.WorkingDirectory = $dir
$shortcut.IconLocation = $exe
$shortcut.Description = '桌面宠物：按时段提醒记录'
$shortcut.Save()

Write-Output "已创建桌面快捷方式：$link"
