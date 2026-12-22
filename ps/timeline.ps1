# Read-only: everything logged before a crash/reboot (default: the last boot)
param([string]$At = '', [int]$Before = 180, [int]$After = 3)
. "$PSScriptRoot\common.ps1"
$t = if ($At) { [datetime]$At } else { (Get-CimInstance Win32_OperatingSystem).LastBootUpTime }
# Crash events (41, 1001) are written after the reboot. Anchor on the boot that followed, and on the last
# event before that boot, which is about when the system died.
$boot = Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-General'; Id = 12; StartTime = $t.AddMinutes(-40); EndTime = $t.AddMinutes(10) } -MaxEvents 5 |
  Sort-Object { [math]::Abs(($_.TimeCreated - $t).TotalSeconds) } | Select-Object -First 1
$mark = if ($boot) { $boot.TimeCreated } else { $t }
$s = $mark.AddMinutes(-$Before); $e = $mark.AddMinutes($After)
$ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System', 'Application'; Level = 1, 2, 3; StartTime = $s; EndTime = $e } -MaxEvents 3000)
$ev += @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41, 6008, 6005, 6006, 6009, 109, 13, 12, 1074; StartTime = $s; EndTime = $e })
$ev += @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Windows Defender/Operational'; StartTime = $s; EndTime = $e } -MaxEvents 100 | Where-Object { $_.Level -le 3 -or $_.Id -in 1000, 1001, 1002 })
$ev = @($ev | Sort-Object TimeCreated, RecordId -Unique | Sort-Object TimeCreated)
$pre = @($ev | Where-Object { $_.TimeCreated -lt $mark })
$post = @($ev | Where-Object { $_.TimeCreated -ge $mark })
$lastAlive = if ($pre.Count) { $pre[-1].TimeCreated } else { $null }
$rows = @(@($pre | Select-Object -Last 250) + @($post | Select-Object -First 40) | ForEach-Object {
  @{ time = (Iso $_.TimeCreated); level = [int]$_.Level; log = $_.LogName; provider = $_.ProviderName; id = $_.Id; msg = (Short $_.Message 400) } })
$relia = @(Get-CimInstance Win32_ReliabilityRecords | Where-Object { $_.TimeGenerated -ge $s.AddHours(-6) -and $_.TimeGenerated -le $e } | Sort-Object TimeGenerated | ForEach-Object {
  @{ time = (Iso $_.TimeGenerated); source = $_.SourceName; product = $_.ProductName; id = $_.EventIdentifier; msg = (Short $_.Message 300) } })
Emit-Result @{ at = (Iso $mark); boot = [bool]$boot; lastAlive = (Iso $lastAlive); from = (Iso $s); to = (Iso $e); events = $rows; reliability = $relia }
