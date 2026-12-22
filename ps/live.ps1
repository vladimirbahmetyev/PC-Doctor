# Read-only: live load and temperature for the Overview page.
# Prints {"t":"sample","data":{...}} every -Interval seconds until the app stops it
# (or its stdout closes). Never prints a result line.
param([int]$Interval = 2, [int]$SlowEvery = 15)
. "$PSScriptRoot\common.ps1"

$smi = (Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue).Source

# CPU temperature: Windows has no standard source. Use LibreHardwareMonitor or
# OpenHardwareMonitor if one of them is running (they publish sensors over WMI).
function Find-SensorNamespace {
  foreach ($n in 'LibreHardwareMonitor', 'OpenHardwareMonitor') {
    if (Get-CimInstance -Namespace root -ClassName __NAMESPACE -Filter "Name='$n'") { return "root\$n" }
  }
  $null
}
function Get-CpuTemp($ns) {
  if (-not $ns) { return $null }
  $t = @(Get-CimInstance -Namespace $ns -ClassName Sensor -Filter "SensorType='Temperature'" | Where-Object { $_.Identifier -match 'cpu' })
  if (-not $t.Count) { return $null }
  $pick = $t | Where-Object { $_.Name -match 'Package|Tctl|Tdie' } | Select-Object -First 1
  if (-not $pick) { $pick = $t | Sort-Object Value -Descending | Select-Object -First 1 }
  [math]::Round($pick.Value)
}

function Get-Gpu {
  if ($smi) {
    $rows = @(& $smi --query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw,fan.speed --format=csv,noheader,nounits 2>$null)
    $list = foreach ($r in $rows) {
      $c = $r -split ',\s*'
      if ($c.Count -lt 7) { continue }
      $n = { param($v) $x = 0.0; if ([double]::TryParse($v, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$x)) { $x } else { $null } }
      @{ name = $c[0]; load = (& $n $c[1]); temp = (& $n $c[2]); vramUsed = (& $n $c[3]); vramTotal = (& $n $c[4]); power = (& $n $c[5]); fan = (& $n $c[6]) }
    }
    $list = @($list)
    if ($list.Count) { return ($list | Sort-Object { $_.load } -Descending | Select-Object -First 1) }
  }
  # Any vendor: GPU engine counters, the way Task Manager does it (busiest engine of the busiest adapter)
  $eng = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine)
  if (-not $eng.Count) { return $null }
  $max = 0
  foreach ($g in ($eng | Group-Object { ($_.Name -replace '^pid_\d+_', '') -replace '_eng_\d+', '' })) {
    $sum = ($g.Group | Measure-Object UtilizationPercentage -Sum).Sum
    if ($sum -gt $max) { $max = $sum }
  }
  @{ name = $null; load = [math]::Min(100, $max); temp = $null; vramUsed = $null; vramTotal = $null; power = $null; fan = $null }
}

$ns = $null
$diskTemps = @{}
$tick = 0
while ($true) {
  if ($tick % $SlowEvery -eq 0) {
    # slow sources, refreshed every $SlowEvery samples
    $ns = Find-SensorNamespace
    if ($script:IsAdmin) {
      $diskTemps = @{}
      foreach ($c in Get-PhysicalDisk | Get-StorageReliabilityCounter) { if ($c.Temperature) { $diskTemps["$($c.DeviceId)"] = $c.Temperature } }
    }
  }

  $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  $os = Get-CimInstance Win32_OperatingSystem
  $disks = @(Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object { $_.Name -ne '_Total' } | ForEach-Object {
    $id = ($_.Name -split ' ')[0]
    @{ id = $id; busy = [math]::Max(0, 100 - [int]$_.PercentIdleTime); read = $_.DiskReadBytesPersec; write = $_.DiskWriteBytesPersec; temp = $diskTemps[$id] }
  })

  try {
    Emit @{ t = 'sample'; data = @{
      time = (Iso (Get-Date))
      cpu = @{ load = $cpu; temp = (Get-CpuTemp $ns) }
      ram = @{ total = [double]$os.TotalVisibleMemorySize * 1KB; free = [double]$os.FreePhysicalMemory * 1KB }
      gpu = (Get-Gpu)
      disks = $disks
      sensors = [bool]$ns
    } }
  } catch { exit 0 } # the app is gone

  $tick++
  Start-Sleep -Seconds $Interval
}
