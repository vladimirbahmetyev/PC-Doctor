# Read-only: folder size tree for a drive or folder
param([string]$Path = 'C:\', [int]$Depth = 4, [long]$MinMB = 50)
. "$PSScriptRoot\common.ps1"
$min = $MinMB * 1MB
$root = Get-Item -LiteralPath $Path -Force
$kids = @(Get-ChildItem -LiteralPath $Path -Force | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) })
$children = New-Object System.Collections.Generic.List[object]
$total = 0; $files = 0; $i = 0
foreach ($k in $kids) {
  $i++
  if ($k.PSIsContainer) {
    Emit-Progress $k.Name $i $kids.Count
    $n = [PcDoc.Fs]::Tree($k.FullName, $Depth - 1, $min)
  } else {
    $n = New-Object PcDoc.Node; $n.Name = $k.Name; $n.Path = $k.FullName; $n.Size = $k.Length; $n.Files = -1
  }
  $total += $n.Size; $files += [math]::Max(0, $n.Files)
  if ($n.Size -ge $min) { $children.Add($n) }
}
function Conv($n) { @{ n = $n.Name; p = $n.Path; s = $n.Size; f = $n.Files; c = @($n.Children | ForEach-Object { Conv $_ }) } }
$sorted = @($children | Sort-Object Size -Descending)
$drive = $null
if ($Path -match '^([A-Za-z]):\\?$') { $v = Get-Volume -DriveLetter $matches[1]; $drive = @{ size = $v.Size; free = $v.SizeRemaining } }
Emit-Result @{ root = @{ n = $root.FullName; p = $root.FullName; s = $total; f = $files; c = @($sorted | ForEach-Object { Conv $_ }) }; drive = $drive; isAdmin = $script:IsAdmin }
