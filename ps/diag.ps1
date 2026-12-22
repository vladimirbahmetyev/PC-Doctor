# Read-only: full diagnostics. Changes nothing.
. "$PSScriptRoot\common.ps1"
$since = (Get-Date).AddDays(-30)
$R = @{ isAdmin = $script:IsAdmin; generated = (Iso (Get-Date)) }
$steps = 'devices', 'drivers', 'syslog', 'crashes', 'applog', 'dumps', 'services', 'kdrivers', 'startup', 'tasks', 'junk', 'updates', 'power', 'path', 'network'
$i = 0
function Run($id, [scriptblock]$sb) { $script:i++; Emit-Progress $id $script:i $steps.Count; try { $R[$id] = & $sb } catch { $R[$id] = @{ error = "$_" } } }

Run 'devices' {
  $problem = @(Get-PnpDevice -PresentOnly | Where-Object { $_.Status -ne 'OK' -and $_.Status -ne 'Unknown' } | ForEach-Object { @{ status = "$($_.Status)"; cls = $_.Class; name = $_.FriendlyName; id = $_.InstanceId; code = $_.ConfigManagerErrorCode } })
  $g = @(Get-PnpDevice | Where-Object { -not $_.Present })
  @{ problem = $problem; ghostTotal = $g.Count; ghostByClass = @($g | Group-Object Class | Sort-Object Count -Descending | ForEach-Object { @{ cls = $_.Name; count = $_.Count } }) }
}
Run 'drivers' {
  $pk = @(Get-DriverPackages)
  @{ count = $pk.Count; list = @($pk | Sort-Object Orig | ForEach-Object { @{ oem = $_.Oem; orig = $_.Orig; provider = $_.Provider; cls = $_.Class; date = (Iso $_.Date); ver = $_.Ver } }) }
}
Run 'syslog' {
  $ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 1, 2; StartTime = $since } -MaxEvents 5000)
  @{ total = $ev.Count; groups = @($ev | Group-Object ProviderName, Id | Sort-Object Count -Descending | Select-Object -First 40 | ForEach-Object {
    $f = $_.Group[0]; @{ count = $_.Count; provider = $f.ProviderName; id = $f.Id; last = (Iso $f.TimeCreated); msg = (Short $f.Message) } }) }
}
Run 'crashes' {
  $from90 = (Get-Date).AddDays(-90)
  $ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $from90; Level = 1, 2; ProviderName = 'Microsoft-Windows-Kernel-Power', 'Microsoft-Windows-WER-SystemErrorReporting', 'Microsoft-Windows-WHEA-Logger', 'disk', 'Ntfs', 'stornvme', 'storahci', 'volmgr', 'EventLog' } -MaxEvents 300)
  $ev += @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $from90; Id = 41, 6008, 1001 } -MaxEvents 300 | Where-Object { $_.Id -ne 1001 -or $_.ProviderName -like '*WER-SystemErrorReporting*' })
  $ev = $ev | Sort-Object TimeCreated, RecordId -Unique | Sort-Object TimeCreated -Descending
  $thr = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Processor-Power'; Id = 37; StartTime = $since }).Count
  @{ throttling = $thr; events = @($ev | ForEach-Object {
    $m = if ($_.Id -eq 41) { 'BugcheckCode=' + $_.Properties[0].Value + ' PowerButton=' + $_.Properties[3].Value } else { Short $_.Message 260 }
    @{ time = (Iso $_.TimeCreated); provider = $_.ProviderName; id = $_.Id; msg = $m; bugcheck = $(if ($_.Id -eq 41) { [int64]$_.Properties[0].Value } else { $null }) } }) }
}
Run 'applog' {
  $ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 1, 2; StartTime = $since } -MaxEvents 5000)
  $cr = Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1000, 1002; StartTime = $since } -MaxEvents 3000 | ForEach-Object {
    [pscustomobject]@{ Kind = $(if ($_.Id -eq 1000) { 'crash' } else { 'hang' }); App = "$($_.Properties[0].Value)"; Module = $(if ($_.Id -eq 1000) { "$($_.Properties[3].Value)" } else { '' }); Time = $_.TimeCreated } }
  @{ total = $ev.Count
     groups = @($ev | Group-Object ProviderName, Id | Sort-Object Count -Descending | Select-Object -First 25 | ForEach-Object { $f = $_.Group[0]; @{ count = $_.Count; provider = $f.ProviderName; id = $f.Id; last = (Iso $f.TimeCreated); msg = (Short $f.Message) } })
     appCrashes = @($cr | Group-Object Kind, App, Module | Sort-Object Count -Descending | Select-Object -First 30 | ForEach-Object { $f = $_.Group[0]; @{ count = $_.Count; kind = $f.Kind; app = $f.App; module = $f.Module; last = (Iso ($_.Group | Sort-Object Time -Descending | Select-Object -First 1).Time) } }) }
}
Run 'dumps' { @(Get-DumpFiles) }
Run 'services' {
  $all = Get-CimInstance Win32_Service
  $stopped = @($all | Where-Object { $_.StartMode -eq 'Auto' -and $_.State -ne 'Running' } | ForEach-Object { @{ name = $_.Name; display = $_.DisplayName; state = $_.State; exit = $_.ExitCode } })
  $missing = @($all | ForEach-Object {
    $p = $_.PathName; if (-not $p) { return }
    if ($p -match '^"([^"]+)"') { $exe = $matches[1] } else { $exe = ($p -split '\s+(?=-|/)')[0] }
    $exe = [Environment]::ExpandEnvironmentVariables($exe)
    if ($exe -notmatch 'svchost' -and -not (Test-Path $exe)) { @{ name = $_.Name; display = $_.DisplayName; mode = $_.StartMode; path = $p } } })
  @{ stopped = $stopped; missing = $missing }
}
Run 'kdrivers' {
  @(Get-CimInstance Win32_SystemDriver | Where-Object { $_.PathName -and (Test-Path $_.PathName) } | ForEach-Object {
    $fi = Get-Item $_.PathName; $vi = $fi.VersionInfo
    if ($vi.CompanyName -and $vi.CompanyName -notmatch 'Microsoft') { @{ name = $_.Name; start = $_.StartMode; state = $_.State; company = $vi.CompanyName; desc = $vi.FileDescription; date = (Iso $fi.LastWriteTime) } } } | Sort-Object { $_.company })
}
Run 'startup' {
  $state = @{}
  foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run32', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder') {
    $item = Get-Item $k; if ($item) { foreach ($n in $item.GetValueNames()) { $v = $item.GetValue($n); if ($v -is [byte[]]) { $state[$n] = ($v[0] % 2 -eq 0) } } }
  }
  @(Get-CimInstance Win32_StartupCommand | ForEach-Object { @{ name = $_.Name; command = $_.Command; location = $_.Location; enabled = $(if ($state.ContainsKey($_.Name)) { $state[$_.Name] } else { $true }) } } | Sort-Object { $_.name })
}
Run 'tasks' {
  @(Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' -and $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object {
    $a = ($_.Actions | Select-Object -First 1).Execute
    $ok = if ($a) { $e = [Environment]::ExpandEnvironmentVariables($a.Trim('"')); if ($e -notmatch '^[A-Za-z]:\\') { $true } else { [bool](Test-Path $e) } } else { $true }
    @{ task = $_.TaskPath + $_.TaskName; exe = $a; exists = $ok } })
}
Run 'junk' {
  @(foreach ($p in $env:TEMP, 'C:\Windows\Temp', 'C:\Windows\SoftwareDistribution\Download', 'C:\Windows\Logs', 'C:\Windows.old', 'C:\$Windows.~BT', 'C:\Windows\Installer', 'C:\ProgramData\Package Cache', "$env:LOCALAPPDATA\npm-cache", "$env:LOCALAPPDATA\Yarn", "$env:LOCALAPPDATA\Docker", 'C:\Windows\LiveKernelReports') {
    if (Test-Path -LiteralPath $p) { @{ path = $p; size = (SizeOf $p) } } }) +
  @(Get-ChildItem C:\ -Force -File | Where-Object Length -gt 500MB | ForEach-Object { @{ path = $_.FullName; size = $_.Length } })
}
Run 'updates' {
  $wu = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WindowsUpdateClient'; Id = 20; StartTime = (Get-Date).AddDays(-60) } -MaxEvents 30)
  @{ hotfixes = @(Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 8 | ForEach-Object { @{ id = $_.HotFixID; desc = $_.Description; date = (Iso $_.InstalledOn) } })
     failures = @($wu | ForEach-Object { @{ time = (Iso $_.TimeCreated); msg = (Short $_.Message) } }) }
}
Run 'power' {
  $hib = Test-Path 'C:\hiberfil.sys'
  @{ scheme = ((powercfg /getactivescheme) -join ' ').Trim(); fastStartup = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power').HiberbootEnabled; hiberfil = $hib; sleepStates = ((powercfg /a) -join "`n") }
}
Run 'path' {
  @(foreach ($scope in 'Machine', 'User') { ([Environment]::GetEnvironmentVariable('Path', $scope) -split ';') | Where-Object { $_ } | ForEach-Object { @{ scope = $scope; dir = $_; exists = [bool](Test-Path ([Environment]::ExpandEnvironmentVariables($_))) } } })
}
Run 'network' {
  @(Get-NetAdapter | ForEach-Object { @{ name = $_.Name; desc = $_.InterfaceDescription; status = "$($_.Status)"; speed = $_.LinkSpeed; driver = $_.DriverVersion } })
}
$R.programs = @(Get-InstalledApps).Count
Emit-Result $R
