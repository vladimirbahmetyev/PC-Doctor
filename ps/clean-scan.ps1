# Read-only: what the cleanup would touch. Changes nothing.
. "$PSScriptRoot\common.ps1"
$R = @{ isAdmin = $script:IsAdmin }
$n = 7

Emit-Progress 'restore' 1 $n
$rp = @(Get-ComputerRestorePoint | Sort-Object SequenceNumber -Descending)
$R.restore = @{ count = $rp.Count; last = $(if ($rp.Count) { Iso ([Management.ManagementDateTimeConverter]::ToDateTime($rp[0].CreationTime)) } else { $null }); lastDesc = $(if ($rp.Count) { $rp[0].Description } else { $null }) }

Emit-Progress 'ghosts' 2 $n
$skip = 'VolumeSnapshot', 'SoftwareDevice', 'SoftwareComponent'
$R.ghosts = @(Get-PnpDevice | Where-Object { -not $_.Present -and $_.Class -notin $skip } | Sort-Object Class, FriendlyName | ForEach-Object { @{ id = $_.InstanceId; cls = $_.Class; name = $_.FriendlyName } })

Emit-Progress 'drivers' 3 $n
$pkgs = @(Get-DriverPackages)
$inUse = @{}; Get-CimInstance Win32_PnPSignedDriver | Where-Object InfName | ForEach-Object { $inUse[$_.InfName.ToLower()] = $true }
$old = @{}
foreach ($grp in ($pkgs | Group-Object Orig | Where-Object Count -gt 1)) {
  $sorted = $grp.Group | Sort-Object Date, @{ e = { try { [version]($_.Ver -replace '[^0-9.]', '') } catch { [version]'0.0' } } } -Descending
  $sorted | Select-Object -Skip 1 | ForEach-Object { $old[$_.Oem] = $true }
}
$R.drivers = @($pkgs | Where-Object { -not $inUse[$_.Oem.ToLower()] } | Sort-Object Provider, Orig | ForEach-Object {
  @{ oem = $_.Oem; orig = $_.Orig; provider = $_.Provider; cls = $_.Class; date = (Iso $_.Date); ver = $_.Ver; old = [bool]$old[$_.Oem] } })
$R.driversTotal = $pkgs.Count

Emit-Progress 'tasks' 4 $n
$R.tasks = @(Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object {
  $a = ($_.Actions | Select-Object -First 1).Execute
  if ($a) { $e = [Environment]::ExpandEnvironmentVariables($a.Trim('"'))
    if ($e -match '^[A-Za-z]:\\' -and -not (Test-Path $e)) { @{ id = $_.TaskPath + $_.TaskName; exe = $a; state = "$($_.State)" } } } })

Emit-Progress 'security' 5 $n
$R.security = @(foreach ($cls in 'AntiVirusProduct', 'FirewallProduct', 'AntiSpywareProduct') {
  Get-CimInstance -Namespace root/SecurityCenter2 -ClassName $cls | ForEach-Object {
    $exe = [Environment]::ExpandEnvironmentVariables("$($_.pathToSignedProductExe)")
    $exists = if ($exe -like 'windowsdefender://*' -or -not $exe) { $true } else { [bool](Test-Path $exe) }
    @{ id = "$cls|$($_.instanceGuid)"; cls = $cls; name = $_.displayName; exe = $exe; exists = $exists } } })

Emit-Progress 'path' 6 $n
$R.path = @(foreach ($scope in 'Machine', 'User') { ([Environment]::GetEnvironmentVariable('Path', $scope) -split ';') | Where-Object { $_ -and -not (Test-Path ([Environment]::ExpandEnvironmentVariables($_))) } | ForEach-Object { @{ id = "$scope|$_"; scope = $scope; dir = $_ } } })

Emit-Progress 'space' 7 $n
$cut = (Get-Date).AddDays(-2)
$tmp = 0; foreach ($t in @($env:TEMP, 'C:\Windows\Temp')) { Get-ChildItem $t -Force | Where-Object { $_.LastWriteTime -lt $cut } | ForEach-Object { if ($_.PSIsContainer) { $tmp += SizeOf $_.FullName } else { $tmp += $_.Length } } }
$hib = Get-Item 'C:\hiberfil.sys' -Force
$R.space = @{
  temp = $tmp
  hiberfil = $(if ($hib) { $hib.Length } else { 0 })
  fastStartup = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power').HiberbootEnabled
  doCache = (SizeOf 'C:\Windows\ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache') + (SizeOf 'C:\Windows\SoftwareDistribution\DeliveryOptimization')
  wuDownload = (SizeOf 'C:\Windows\SoftwareDistribution\Download')
  dumps = (SizeOf 'C:\Windows\LiveKernelReports') + (SizeOf 'C:\Windows\Minidump') + (SizeOf 'C:\Windows\Minidumps') + $(if (Test-Path C:\Windows\MEMORY.DMP) { (Get-Item C:\Windows\MEMORY.DMP).Length } else { 0 })
  recycle = $(try { $sh = New-Object -ComObject Shell.Application; ($sh.Namespace(10).Items() | Measure-Object -Property Size -Sum).Sum } catch { 0 })
  free = (Get-PSDrive C).Free
}
Emit-Result $R
