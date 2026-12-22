# Cleanup. Runs only the steps and items listed in the plan file (JSON). Needs admin.
param([string]$Plan)
. "$PSScriptRoot\common.ps1"
if (-not $script:IsAdmin) { Emit-Result @{ ok = $false; error = 'admin' }; exit 0 }
$P = Get-Content -LiteralPath $Plan -Raw -Encoding UTF8 | ConvertFrom-Json
$steps = @($P.steps)
$freeBefore = (Get-PSDrive C).Free
$summary = @{}

function Native([scriptblock]$sb, [switch]$Unicode) {
  $prev = [Console]::OutputEncoding
  if ($Unicode) { [Console]::OutputEncoding = [Text.Encoding]::Unicode }
  try { & $sb 2>&1 | ForEach-Object { $l = "$_".Trim([char]0, ' '); if ($l) { if ($l -match '\d+(\.\d+)?\s?%') { Emit-Log $l 'tick' } else { Emit-Log $l } } } }
  finally { [Console]::OutputEncoding = $prev }
  return $LASTEXITCODE
}
function Has($id) { $steps -contains $id }

foreach ($id in $steps) {
  Emit-Step $id 'running'
  try {
    switch ($id) {
      'restore' {
        Enable-ComputerRestore -Drive 'C:\'
        New-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore' -Name SystemRestorePointCreationFrequency -Value 0 -PropertyType DWord -Force | Out-Null
        try { Checkpoint-Computer -Description 'PC Doctor: before cleanup' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop; Emit-Step $id 'done' 'created' }
        catch {
          Emit-Log "Restore point failed: $_" 'error'; Emit-Step $id 'error' "$_"
          if ($P.stopIfNoRestore) { Emit-Result @{ ok = $false; error = 'restore'; summary = $summary }; exit 0 }
        }
      }
      'dism' { $c = Native { DISM /Online /Cleanup-Image /RestoreHealth }; Emit-Step $id $(if ($c -eq 0) { 'done' } else { 'error' }) "exit $c" }
      'sfc' { $c = Native { sfc /scannow } -Unicode; Emit-Step $id $(if ($c -eq 0) { 'done' } else { 'warn' }) "exit $c" }
      'ghosts' {
        $ok = 0; foreach ($d in @($P.ghosts)) { pnputil /remove-device "$d" | Out-Null; if ($LASTEXITCODE -eq 0) { $ok++; Emit-Log "removed: $d" } else { Emit-Log "skip: $d" 'warn' } }
        $summary.ghosts = $ok; Emit-Step $id 'done' "$ok / $(@($P.ghosts).Count)"
      }
      'drivers' {
        $ok = 0; foreach ($d in @($P.drivers)) { $o = pnputil /delete-driver $d /uninstall; if ($LASTEXITCODE -eq 0) { $ok++; Emit-Log "deleted: $d" } else { Emit-Log "skip (in use?): $d" 'warn' } }
        $summary.drivers = $ok; Emit-Step $id 'done' "$ok / $(@($P.drivers).Count)"
      }
      'tasks' {
        $ok = 0; foreach ($t in @($P.tasks)) {
          $i = $t.LastIndexOf('\'); $path = $t.Substring(0, $i + 1); $name = $t.Substring($i + 1)
          try { Unregister-ScheduledTask -TaskName $name -TaskPath $path -Confirm:$false -ErrorAction Stop; $ok++; Emit-Log "removed task: $t" } catch { Emit-Log "skip: $t ($_)" 'warn' } }
        Emit-Step $id 'done' "$ok / $(@($P.tasks).Count)"
      }
      'security' {
        $ok = 0; foreach ($s in @($P.security)) {
          $cls, $guid = $s -split '\|', 2
          Get-CimInstance -Namespace root/SecurityCenter2 -ClassName $cls | Where-Object { $_.instanceGuid -eq $guid } | ForEach-Object { Remove-CimInstance $_; $ok++; Emit-Log "removed: $($_.displayName)" } }
        Emit-Step $id 'done' "$ok"
      }
      'path' {
        foreach ($scope in 'Machine', 'User') {
          $drop = @($P.path | Where-Object { $_ -like "$scope|*" } | ForEach-Object { $_.Substring($scope.Length + 1) })
          if (-not $drop.Count) { continue }
          $cur = [Environment]::GetEnvironmentVariable('Path', $scope) -split ';' | Where-Object { $_ }
          $keep = $cur | Where-Object { $_ -notin $drop }
          $drop | ForEach-Object { Emit-Log "PATH ($scope) -: $_" }
          [Environment]::SetEnvironmentVariable('Path', ($keep -join ';'), $scope)
        }
        Emit-Step $id 'done'
      }
      'hibernate' { $c = Native { powercfg /h off }; Emit-Step $id $(if ($c -eq 0) { 'done' } else { 'error' }) }
      'temp' {
        $cut = (Get-Date).AddDays(-2)
        foreach ($t in @($env:TEMP, 'C:\Windows\Temp')) { Get-ChildItem $t -Force | Where-Object { $_.LastWriteTime -lt $cut } | Remove-Item -Recurse -Force }
        try { Delete-DeliveryOptimizationCache -Force -ErrorAction Stop; Emit-Log 'Delivery Optimization cache cleared' } catch {}
        Emit-Step $id 'done'
      }
      'wu' {
        Stop-Service wuauserv, bits -Force
        Get-ChildItem 'C:\Windows\SoftwareDistribution\Download' -Force | Remove-Item -Recurse -Force
        Start-Service wuauserv, bits
        Emit-Step $id 'done'
      }
      'dumps' {
        Get-ChildItem C:\Windows\LiveKernelReports -Recurse -File -Filter *.dmp | Remove-Item -Force
        Get-ChildItem C:\Windows\Minidump, C:\Windows\Minidumps -File | Remove-Item -Force
        Remove-Item C:\Windows\MEMORY.DMP -Force
        Emit-Step $id 'done'
      }
      'recycle' { Clear-RecycleBin -Force; Emit-Step $id 'done' }
      'components' { $c = Native { DISM /Online /Cleanup-Image /StartComponentCleanup }; Emit-Step $id $(if ($c -eq 0) { 'done' } else { 'error' }) "exit $c" }
      default { Emit-Step $id 'error' 'unknown step' }
    }
  } catch { Emit-Log "$_" 'error'; Emit-Step $id 'error' "$_" }
}
$freed = (Get-PSDrive C).Free - $freeBefore
Emit-Result @{ ok = $true; freed = $freed; summary = $summary }
