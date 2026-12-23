# Read-only: crashes, unexpected shutdowns, freezes (last 90 days) and crash dumps
. "$PSScriptRoot\common.ps1"
$from = (Get-Date).AddDays(-90)
Emit-Progress 'events' 1 4
$list = @()
foreach ($e in Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 41, 6008, 1001; StartTime = $from } -MaxEvents 500) {
  if ($e.Id -eq 41) {
    $list += @{ time = (Iso $e.TimeCreated); kind = 'kp41'; bugcheck = ('0x{0:X}' -f [int64]$e.Properties[0].Value); powerButton = [int]$e.Properties[3].Value; sleep = [int]$e.Properties[2].Value }
  } elseif ($e.Id -eq 6008) {
    # message contains the real time the system went down
    $list += @{ time = (Iso $e.TimeCreated); kind = 'unexpected'; msg = (Short $e.Message 200); downAt = "$($e.Properties[1].Value) $($e.Properties[0].Value)" }
  } elseif ($e.ProviderName -like '*WER-SystemErrorReporting*') {
    $code = if ($e.Message -match '0x([0-9a-fA-F]{8})') { '0x' + ([Convert]::ToInt64($matches[1], 16)).ToString('X') } else { $null }
    $list += @{ time = (Iso $e.TimeCreated); kind = 'bugcheck'; bugcheck = $code; msg = (Short $e.Message 400) }
  }
}
Emit-Progress 'whea' 2 4
$whea = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WHEA-Logger'; StartTime = $from } -MaxEvents 100 | ForEach-Object { @{ time = (Iso $_.TimeCreated); id = $_.Id; level = $_.LevelDisplayName; msg = (Short $_.Message 300) } })
Emit-Progress 'dumps' 3 4
$dumps = @(Get-DumpFiles)
$hangs = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1002; StartTime = (Get-Date).AddDays(-30) } -MaxEvents 200 | ForEach-Object { @{ time = (Iso $_.TimeCreated); app = "$($_.Properties[0].Value)" } })
$boots = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-General'; Id = 12; StartTime = $from } -MaxEvents 300 | ForEach-Object { Iso $_.TimeCreated })
Emit-Progress 'changes' 4 4
$logFrom = $from
try { $o = (Get-WinEvent -LogName System -Oldest -MaxEvents 1).TimeCreated; if ($o -gt $from) { $logFrom = $o } } catch {}
# a week more than the crashes: what changed before the oldest one matters too
$changes = @(Get-Changes $from.AddDays(-7) $logFrom)
Emit-Result @{ isAdmin = $script:IsAdmin; events = $list; whea = $whea; dumps = $dumps; hangs = $hangs; boots = $boots; changes = $changes; logFrom = (Iso $logFrom); lastBoot = (Iso (Get-CimInstance Win32_OperatingSystem).LastBootUpTime) }
