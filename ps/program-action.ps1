# Uninstall a program, or remove a leftover registry entry (backed up to .reg) and move its folder to the Recycle Bin
param([ValidateSet('uninstall', 'remove-entry')][string]$Action, [string]$Key, [switch]$Folder)
. "$PSScriptRoot\common.ps1"
$ps = "Registry::$Key"
$p = Get-ItemProperty -LiteralPath $ps
if (-not $p) { Emit-Result @{ ok = $false; error = 'not-found' }; exit 0 }

if ($Action -eq 'uninstall') {
  $u = $p.UninstallString
  Emit-Log "Starting uninstaller: $u"
  try {
    if ($u -match '(?i)msiexec.*(\{[0-9A-F-]+\})') { $pr = Start-Process msiexec.exe -ArgumentList "/x $($matches[1])" -Wait -PassThru }
    else { $pr = Start-Process cmd.exe -ArgumentList "/c `"$u`"" -Wait -PassThru -WindowStyle Hidden }
    Start-Sleep -Seconds 2
    $still = [bool](Get-ItemProperty -LiteralPath $ps)
    Emit-Result @{ ok = $true; exit = $pr.ExitCode; stillInstalled = $still }
  } catch { Emit-Result @{ ok = $false; error = "$_" } }
  exit 0
}

# remove-entry
$backupDir = Join-Path $env:LOCALAPPDATA 'PC Doctor\backups'
New-Item -ItemType Directory -Force $backupDir | Out-Null
$safe = ($p.DisplayName -replace '[^\w\.-]+', '_'); if ($safe.Length -gt 60) { $safe = $safe.Substring(0, 60) }
$file = Join-Path $backupDir ("{0}-{1:yyyyMMdd-HHmmss}.reg" -f $safe, (Get-Date))
reg export "$Key" "$file" /y | Out-Null
if ($LASTEXITCODE -ne 0) { Emit-Result @{ ok = $false; error = 'backup-failed' }; exit 0 }
Emit-Log "Backup: $file"
$moved = $null
if ($Folder) {
  $loc = "$($p.InstallLocation)".Trim('"', ' ').TrimEnd('\')
  if ($loc -and (Test-Path -LiteralPath $loc) -and $loc -notmatch '^[A-Za-z]:\\?$' -and $loc -notmatch '^(?i)C:\\(Windows|Program Files|Program Files \(x86\)|Users|ProgramData)\\?$') {
    Add-Type -AssemblyName Microsoft.VisualBasic
    try { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($loc, 'OnlyErrorDialogs', 'SendToRecycleBin'); $moved = $loc; Emit-Log "Moved to Recycle Bin: $loc" }
    catch { Emit-Log "Could not move $loc : $_" 'warn' }
  }
}
try { Remove-Item -LiteralPath $ps -Recurse -Force -ErrorAction Stop; Emit-Result @{ ok = $true; backup = $file; folder = $moved } }
catch { Emit-Result @{ ok = $false; error = "$_"; backup = $file } }
