# 生成桌面与项目内的启动快捷方式。
#   「慢慢健康」   → 直接指向 index.html，双击用默认浏览器打开
#   「卡皮小医生」 → 用 pythonw 起桌宠，不留命令行窗口（只用标准库，任意 3.x 都行）
# 项目换位置后重跑一次这个脚本即可（快捷方式里存的是绝对路径）。
#
# 用法：powershell -ExecutionPolicy Bypass -File tools\make-shortcuts.ps1

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$desktop = [Environment]::GetFolderPath('Desktop')
$icon = Join-Path $root 'assets\brand\brand-mark.ico'
$index = Join-Path $root 'index.html'
$pet = Join-Path $root 'pet\capybara_pet.pyw'
$petExe = Join-Path $root '卡皮小医生.exe'

if (-not (Test-Path $index)) { throw "找不到 index.html：$index" }

function Find-Pythonw {
    # 桌宠只用 ctypes 等标准库，任意 Python 3 都能跑；
    # 但必须用 pythonw，否则双击会挂一个黑窗口在后面。
    $list = @()
    if ($env:LOCALAPPDATA) {
        foreach ($v in @('313', '312', '311', '310', '39', '38')) {
            $list += (Join-Path $env:LOCALAPPDATA "Programs\Python\Python$v\pythonw.exe")
        }
    }
    $found = Get-Command 'pythonw.exe' -ErrorAction SilentlyContinue
    if ($found) { $list += $found.Source }
    foreach ($candidate in $list) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

$shell = New-Object -ComObject WScript.Shell

function New-Shortcut {
    param($Path, $Target, $Arguments, $WorkDir, $Desc)

    $link = $shell.CreateShortcut($Path)
    $link.TargetPath = $Target
    if ($Arguments) { $link.Arguments = $Arguments }
    $link.WorkingDirectory = $WorkDir
    if (Test-Path $icon) { $link.IconLocation = $icon }
    $link.Description = $Desc
    $link.Save()
    Write-Output ("  " + $Path)
}

$targets = @($desktop, $root)
Write-Output '慢慢健康'
foreach ($dir in $targets) {
    if (-not (Test-Path $dir)) { continue }
    New-Shortcut -Path (Join-Path $dir '慢慢健康.lnk') -Target $index `
        -Arguments '' -WorkDir $root -Desc '个人慢性病健康日志'
}

Write-Output '卡皮小医生'
if (Test-Path $petExe) {
    foreach ($dir in $targets) {
        if (-not (Test-Path $dir)) { continue }
        New-Shortcut -Path (Join-Path $dir '卡皮小医生.lnk') -Target $petExe `
            -Arguments '' -WorkDir $root -Desc '桌面宠物：按时段提醒记录'
    }
    Write-Output '  使用独立版 exe（无需 Python）'
} else {
    $pythonw = Find-Pythonw
    if (-not $pythonw) {
        Write-Output '  没找到 pythonw.exe，跳过桌宠快捷方式'
    } elseif (-not (Test-Path $pet)) {
        Write-Output "  找不到 $pet"
    } else {
        foreach ($dir in $targets) {
            if (-not (Test-Path $dir)) { continue }
            New-Shortcut -Path (Join-Path $dir '卡皮小医生.lnk') -Target $pythonw `
                -Arguments ('"' + $pet + '"') -WorkDir (Split-Path -Parent $pet) `
                -Desc '桌面宠物：按时段提醒记录'
        }
        Write-Output ("  使用 " + $pythonw)
    }
}

Write-Output '完成'
