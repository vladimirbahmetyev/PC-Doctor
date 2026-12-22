# Read-only: fixed drives and common folders
. "$PSScriptRoot\common.ps1"
Emit-Result @{
  volumes = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.Size -gt 0 -and $_.DriveType -eq 'Fixed' } | Sort-Object DriveLetter | ForEach-Object { @{ letter = "$($_.DriveLetter)"; label = $_.FileSystemLabel; size = $_.Size; free = $_.SizeRemaining } })
  profile = $env:USERPROFILE; appdata = (Join-Path $env:USERPROFILE 'AppData'); isAdmin = $script:IsAdmin
}
