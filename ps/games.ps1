# Read-only: installed games (Steam, Epic, common launcher folders) and their size
. "$PSScriptRoot\common.ps1"
$games = New-Object System.Collections.Generic.List[object]
$known = @{}
Emit-Progress 'Steam' 1 3
$steamRoots = @()
$steamReg = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
$vdfs = @('C:\Program Files (x86)\Steam\steamapps\libraryfolders.vdf', 'C:\Program Files\Steam\steamapps\libraryfolders.vdf')
if ($steamReg) { $vdfs += (Join-Path ($steamReg -replace '/', '\') 'steamapps\libraryfolders.vdf') }
foreach ($vdf in ($vdfs | Sort-Object -Unique)) {
  if (Test-Path $vdf) { foreach ($m in [regex]::Matches((Get-Content $vdf -Raw -Encoding UTF8), '"path"\s+"([^"]+)"')) { $steamRoots += ($m.Groups[1].Value -replace '\\\\', '\') } }
}
foreach ($root in ($steamRoots | Sort-Object -Unique)) {
  Get-ChildItem (Join-Path $root 'steamapps') -Filter 'appmanifest_*.acf' | ForEach-Object {
    $t = Get-Content $_.FullName -Raw -Encoding UTF8
    $name = [regex]::Match($t, '"name"\s+"([^"]+)"').Groups[1].Value
    $dir = [regex]::Match($t, '"installdir"\s+"([^"]+)"').Groups[1].Value
    $appid = [regex]::Match($t, '"appid"\s+"(\d+)"').Groups[1].Value
    $size = [double][regex]::Match($t, '"SizeOnDisk"\s+"(\d+)"').Groups[1].Value
    $lps = [regex]::Match($t, '"LastPlayed"\s+"(\d+)"').Groups[1].Value
    $last = if ($lps -and [long]$lps -gt 0) { Iso ([DateTimeOffset]::FromUnixTimeSeconds([long]$lps).LocalDateTime) } else { $null }
    $p = Join-Path $root "steamapps\common\$dir"; $known[$p.ToLower()] = 1
    $games.Add(@{ launcher = 'Steam'; name = $name; size = $size; lastPlayed = $last; exact = $true; path = $p; appid = $appid })
  }
}
Emit-Progress 'Epic' 2 3
Get-ChildItem 'C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests' -Filter *.item | ForEach-Object {
  $j = Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($j.InstallLocation) { $known[$j.InstallLocation.TrimEnd('\').ToLower()] = 1 }
  $games.Add(@{ launcher = 'Epic'; name = $j.DisplayName; size = [double]$j.InstallSize; lastPlayed = $null; exact = $true; path = $j.InstallLocation })
}
Emit-Progress 'folders' 3 3
$letters = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' } | ForEach-Object { "$($_.DriveLetter):" })
$cands = @('C:\Program Files\EA Games', 'C:\Program Files (x86)\Origin Games', 'C:\XboxGames', 'C:\Program Files (x86)\Ubisoft\Ubisoft Game Launcher\games', 'C:\Program Files (x86)\GOG Galaxy\Games', 'C:\Program Files\Rockstar Games', 'C:\Program Files\Epic Games', 'C:\Riot Games', 'C:\Program Files\HoYoPlay\games', 'C:\Program Files (x86)\Battle.net')
foreach ($l in $letters) { foreach ($n in 'Games', 'EA Games', 'Origin Games', 'XboxGames', 'Ubisoft', 'GOG Games', 'Rockstar Games', 'Epic Games', 'Riot Games', 'SteamLibrary\steamapps\common', 'HoYoPlay\games') { $cands += "$l\$n" } }
foreach ($d in ($cands | Sort-Object -Unique)) {
  if (-not (Test-Path $d)) { continue }
  $label = if ($d -like '*steamapps\common') { 'Steam' } elseif ($d -like '*HoYoPlay*') { 'HoYoPlay' } elseif ($d -like '*XboxGames') { 'Xbox' } elseif ($d -like '*Riot Games') { 'Riot' } else { Split-Path $d -Leaf }
  Get-ChildItem $d -Directory -Force | Where-Object { -not $known.ContainsKey($_.FullName.ToLower()) } | ForEach-Object {
    $known[$_.FullName.ToLower()] = 1
    $games.Add(@{ launcher = $label; name = $_.Name; size = (SizeOf $_.FullName); lastPlayed = (Iso $_.LastWriteTime); exact = $false; path = $_.FullName })
  }
}
Emit-Result @{ games = @($games | Where-Object { $_.size -gt 50MB } | Sort-Object { $_.size } -Descending) }
