# Analyze a crash dump with Microsoft's debugger (cdb). Only reads the dump.
param([string]$Dump = '', [switch]$Install)
. "$PSScriptRoot\common.ps1"

function Find-Cdb {
  $c = @('C:\Program Files (x86)\Windows Kits\10\Debuggers\x64\cdb.exe', 'C:\Program Files\Windows Kits\10\Debuggers\x64\cdb.exe')
  $pkg = Get-AppxPackage -AllUsers Microsoft.WinDbg | Select-Object -First 1
  if (-not $pkg) { $pkg = Get-AppxPackage Microsoft.WinDbg | Select-Object -First 1 }
  if ($pkg) { $c += (Join-Path $pkg.InstallLocation 'amd64\cdb.exe') }
  $c | Where-Object { Test-Path $_ } | Select-Object -First 1
}

$cdb = Find-Cdb
if (-not $cdb -and $Install) {
  Emit-Log 'Installing WinDbg via winget...'
  winget install --id Microsoft.WinDbg -e --accept-source-agreements --accept-package-agreements 2>&1 | ForEach-Object { Emit-Log $_ }
  $cdb = Find-Cdb
}
if (-not $cdb) { Emit-Result @{ needInstall = $true }; exit 0 }
if (-not $Dump) { Emit-Result @{ needInstall = $false; cdb = $cdb }; exit 0 }
if (-not $script:IsAdmin) { Emit-Result @{ error = 'admin' }; exit 0 }

New-Item -ItemType Directory -Force 'C:\symbols' | Out-Null
Emit-Log "Debugger: $cdb"
Emit-Log 'Analyzing (first run downloads Microsoft symbols, 3-10 min)...'
$lines = New-Object System.Collections.Generic.List[string]
& $cdb -z $Dump -y 'srv*C:\symbols*https://msdl.microsoft.com/download/symbols' -c '.echo ===ANALYZE===; !analyze -v; .echo ===END===; q' 2>&1 | ForEach-Object {
  $l = "$_"; $lines.Add($l)
  if ($l -match '^\s*(BUGCHECK_CODE|BUGCHECK_STR|PROCESS_NAME|MODULE_NAME|IMAGE_NAME|FAILURE_BUCKET_ID|SYMBOL_NAME|PROBABLY_CAUSED_BY|Probably caused by)') { Emit-Log $l 'hit' }
}
$text = $lines -join "`n"
function Field($n) { if ($text -match "(?m)^\s*$n\s*[:=]\s*(.+)$") { $matches[1].Trim() } else { $null } }
$cause = if ($text -match 'Probably caused by\s*:\s*(.+)') { $matches[1].Trim() } else { $null }
$i = $text.IndexOf('===ANALYZE==='); $analysis = if ($i -ge 0) { $text.Substring($i) } else { $text }
Emit-Result @{ needInstall = $false; dump = $Dump; cause = $cause; bugcheck = (Field 'BUGCHECK_CODE'); bugcheckStr = (Field 'BUGCHECK_STR'); module = (Field 'MODULE_NAME'); image = (Field 'IMAGE_NAME'); process = (Field 'PROCESS_NAME'); bucket = (Field 'FAILURE_BUCKET_ID'); symbol = (Field 'SYMBOL_NAME'); text = $analysis }
