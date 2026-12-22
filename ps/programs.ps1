# Read-only: installed programs with broken-entry detection
. "$PSScriptRoot\common.ps1"
function ExePath($u) {
  if (-not $u) { return $null }
  if ($u -match '(?i)msiexec') { return 'msi' }
  if ($u -match '^\s*"([^"]+)"') { return [Environment]::ExpandEnvironmentVariables($matches[1]) }
  if ($u -match '^\s*(.+?\.exe)') { return [Environment]::ExpandEnvironmentVariables($matches[1]) }
  return $null
}
$apps = @(Get-InstalledApps | ForEach-Object {
  $exe = ExePath $_.UninstallString
  $loc = "$($_.InstallLocation)".Trim('"', ' ').TrimEnd('\')
  $locMissing = [bool]($loc -and -not (Test-Path -LiteralPath $loc))
  # only absolute paths can be checked; "rundll32.exe ..." etc. are resolved via PATH
  $exeMissing = [bool]($exe -and $exe -match '^[A-Za-z]:\\' -and -not (Test-Path -LiteralPath $exe))
  $date = $null; if ($_.InstallDate -match '^(\d{4})(\d{2})(\d{2})$') { $date = "$($matches[1])-$($matches[2])-$($matches[3])" }
  @{ name = $_.DisplayName; version = $_.DisplayVersion; publisher = $_.Publisher; date = $date; sizeKB = $_.EstimatedSize
     location = $loc; uninstall = $_.UninstallString; quiet = $_.QuietUninstallString; key = $_.PSPath -replace '^Microsoft\.PowerShell\.Core\\Registry::', ''
     scope = $(if ($_.PSPath -like '*HKEY_CURRENT_USER*') { 'user' } else { 'machine' }); orphan = ($locMissing -or $exeMissing -or -not $_.UninstallString); locMissing = $locMissing; exeMissing = $exeMissing }
} | Sort-Object { $_.name } )
Emit-Result @{ apps = $apps; isAdmin = $script:IsAdmin }
