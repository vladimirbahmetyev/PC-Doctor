# Read-only: quick system snapshot for the dashboard
. "$PSScriptRoot\common.ps1"

$os = Get-CimInstance Win32_OperatingSystem
$cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$cs = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$bios = Get-CimInstance Win32_BIOS
$board = Get-CimInstance Win32_BaseBoard
$cpuLoad = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average

$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  @{ name = $_.Name; driver = $_.DriverVersion; driverDate = (Iso $_.DriverDate); res = $(if ($_.CurrentHorizontalResolution) { "$($_.CurrentHorizontalResolution)x$($_.CurrentVerticalResolution)" } else { '' }); hz = $_.CurrentRefreshRate }
})
$mem = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
  @{ slot = $_.DeviceLocator; vendor = "$($_.Manufacturer)".Trim(); part = "$($_.PartNumber)".Trim(); gb = [math]::Round($_.Capacity / 1GB); speed = $_.Speed; configured = $_.ConfiguredClockSpeed }
})

$rel = @{}
foreach ($c in Get-PhysicalDisk | Get-StorageReliabilityCounter) { $rel[$c.DeviceId] = $c }
$disks = @(Get-PhysicalDisk | ForEach-Object {
  $r = $rel[$_.DeviceId]
  @{ id = $_.DeviceId; name = $_.FriendlyName; media = "$($_.MediaType)"; bus = "$($_.BusType)"; health = "$($_.HealthStatus)"; status = "$($_.OperationalStatus)"; gb = [math]::Round($_.Size / 1GB)
     temp = $r.Temperature; tempMax = $r.TemperatureMax; wear = $r.Wear; readErr = $r.ReadErrorsTotal; writeErr = $r.WriteErrorsTotal; hours = $r.PowerOnHours }
})
$volumes = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.Size -gt 0 } | Sort-Object DriveLetter | ForEach-Object {
  @{ letter = "$($_.DriveLetter)"; label = $_.FileSystemLabel; fs = $_.FileSystem; health = "$($_.HealthStatus)"; size = $_.Size; free = $_.SizeRemaining }
})

$battery = $null
$b = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($b) {
  $design = (Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData | Select-Object -First 1).DesignedCapacity
  $full = (Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
  $cyc = (Get-CimInstance -Namespace root\wmi -ClassName BatteryCycleCount | Select-Object -First 1).CycleCount
  $battery = @{ charge = $b.EstimatedChargeRemaining; status = $b.BatteryStatus; design = $design; full = $full; cycles = $cyc; health = $(if ($design -and $full) { [math]::Round(100 * $full / $design) } else { $null }) }
}

$stab = @(Get-CimInstance Win32_ReliabilityStabilityMetrics | Sort-Object TimeGenerated -Descending | Select-Object -First 30 | ForEach-Object { @{ t = (Iso $_.TimeGenerated); v = [math]::Round($_.SystemStabilityIndex, 2) } })
[array]::Reverse($stab)

$mp = Get-MpComputerStatus
$av = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | ForEach-Object { @{ name = $_.displayName; state = $_.productState } })
$problem = @(Get-PnpDevice -PresentOnly | Where-Object { $_.Status -ne 'OK' -and $_.Status -ne 'Unknown' }).Count
$since = (Get-Date).AddDays(-30)
# crash events of the last 30 days, same shape as incidents.ps1; the UI merges one crash's events
$crashes = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41, 6008, 1001; StartTime = $since } -MaxEvents 200 | Where-Object { $_.Id -ne 1001 -or $_.ProviderName -like '*WER-SystemErrorReporting*' } | ForEach-Object {
  if ($_.Id -eq 41) { @{ time = (Iso $_.TimeCreated); kind = 'kp41'; bugcheck = ('0x{0:X}' -f [int64]$_.Properties[0].Value) } }
  elseif ($_.Id -eq 6008) { @{ time = (Iso $_.TimeCreated); kind = 'unexpected' } }
  else { @{ time = (Iso $_.TimeCreated); kind = 'bugcheck'; bugcheck = $(if ($_.Message -match '0x([0-9a-fA-F]{8})') { '0x' + ([Convert]::ToInt64($matches[1], 16)).ToString('X') } else { $null }) } }
})
$sb = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\SecureBoot\State').UEFISecureBootEnabled

Emit-Result @{
  isAdmin = $script:IsAdmin
  computer = $env:COMPUTERNAME
  os = @{ caption = $os.Caption; version = $cv.DisplayVersion; build = "$($cv.CurrentBuild).$($cv.UBR)"; installed = (Iso $os.InstallDate); boot = (Iso $os.LastBootUpTime) }
  model = @{ vendor = $cs.Manufacturer; model = $cs.Model; board = "$($board.Manufacturer) $($board.Product)".Trim(); bios = $bios.SMBIOSBIOSVersion; biosDate = (Iso $bios.ReleaseDate); secureBoot = $sb }
  cpu = @{ name = "$($cpu.Name)".Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors; mhz = $cpu.MaxClockSpeed; load = $cpuLoad }
  ram = @{ total = [double]$os.TotalVisibleMemorySize * 1KB; free = [double]$os.FreePhysicalMemory * 1KB; modules = $mem }
  gpus = $gpus; disks = $disks; volumes = $volumes; battery = $battery
  stability = $stab
  defender = @{ rtp = $mp.RealTimeProtectionEnabled; sig = (Iso $mp.AntivirusSignatureLastUpdated); quick = (Iso $mp.QuickScanEndTime) }
  av = $av
  counts = @{ problemDevices = $problem }
  crashes = $crashes
}
