# Shared helpers. Every script prints JSON lines: {"t":"progress"|"log"|"result"|"error", ...}
# Any other stdout line (e.g. from DISM/sfc) is shown by the app as a plain log line.
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$script:IsAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

function Emit($obj) { [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 12)); [Console]::Out.Flush() }
function Emit-Progress($step, $i, $n) { Emit @{ t = 'progress'; step = $step; i = $i; n = $n } }
function Emit-Log($line, $level = 'info') { Emit @{ t = 'log'; line = "$line"; level = $level } }
function Emit-Step($id, $state, $info = $null) { Emit @{ t = 'step'; id = $id; state = $state; info = $info } }
function Emit-Result($data) { Emit @{ t = 'result'; data = $data } }

function Iso($d) { if ($d) { try { ([datetime]$d).ToString('s') } catch { $null } } else { $null } }
function Short($m, $len = 300) { if (-not $m) { return '' }; $s = ($m -replace '\s+', ' ').Trim(); $s.Substring(0, [math]::Min($len, $s.Length)) }

# Fast recursive folder size (skips reparse points, ignores access errors)
if (-not ('PcDoc.Fs' -as [type])) {
Add-Type -TypeDefinition @'
using System; using System.IO; using System.Collections.Generic;
namespace PcDoc {
  public class Node { public string Name; public string Path; public long Size; public long Files; public List<Node> Children = new List<Node>(); }
  public static class Fs {
    public static long Size(string path) { long f = 0; return Walk(new DirectoryInfo(path), ref f); }
    static long Walk(DirectoryInfo d, ref long files) {
      long total = 0;
      try {
        foreach (var e in d.EnumerateFileSystemInfos()) {
          try {
            if ((e.Attributes & FileAttributes.ReparsePoint) != 0) continue;
            if ((e.Attributes & FileAttributes.Directory) != 0) total += Walk((DirectoryInfo)e, ref files);
            else { total += ((FileInfo)e).Length; files++; }
          } catch {}
        }
      } catch {}
      return total;
    }
    // Build a tree: every folder gets its full size, children kept down to maxDepth if >= minBytes
    public static Node Tree(string path, int maxDepth, long minBytes) { return Build(new DirectoryInfo(path), 0, maxDepth, minBytes); }
    static Node Build(DirectoryInfo d, int depth, int maxDepth, long minBytes) {
      var n = new Node { Name = d.Name, Path = d.FullName };
      long loose = 0, looseCount = 0;
      try {
        foreach (var e in d.EnumerateFileSystemInfos()) {
          try {
            if ((e.Attributes & FileAttributes.ReparsePoint) != 0) continue;
            if ((e.Attributes & FileAttributes.Directory) != 0) {
              Node c;
              if (depth < maxDepth) c = Build((DirectoryInfo)e, depth + 1, maxDepth, minBytes);
              else { long f = 0; c = new Node { Name = e.Name, Path = e.FullName }; c.Size = Walk((DirectoryInfo)e, ref f); c.Files = f; }
              n.Size += c.Size; n.Files += c.Files;
              if (c.Size >= minBytes) n.Children.Add(c);
            } else {
              long len = ((FileInfo)e).Length; n.Size += len; n.Files++;
              if (len >= minBytes) n.Children.Add(new Node { Name = e.Name, Path = e.FullName, Size = len, Files = -1 });
              else { loose += len; looseCount++; }
            }
          } catch {}
        }
      } catch {}
      n.Children.Sort((a, b) => b.Size.CompareTo(a.Size));
      if (n.Children.Count > 40) n.Children.RemoveRange(40, n.Children.Count - 40);
      return n;
    }
  }
}
'@
}
function SizeOf($p) { if (Test-Path -LiteralPath $p) { [PcDoc.Fs]::Size($p) } else { 0 } }

function Get-DriverPackages {
  $list = @(); $cur = @{}
  foreach ($l in (pnputil /enum-drivers)) {
    if ($l -match '^\s*$') { if ($cur.Count) { $list += [pscustomobject]$cur; $cur = @{} }; continue }
    if ($l -match '^\s*([^:]+):\s*(.*)$') { $cur[$matches[1].Trim()] = $matches[2].Trim() }
  }
  if ($cur.Count) { $list += [pscustomobject]$cur }
  foreach ($x in $list) {
    $dv = "$($x.'Driver Version')" -split '\s+'
    $date = $null; try { $date = [datetime]::ParseExact($dv[0], 'MM/dd/yyyy', $null) } catch {}
    [pscustomobject]@{ Oem = $x.'Published Name'; Orig = $x.'Original Name'; Provider = $x.'Provider Name'; Class = $x.'Class Name'; Date = $date; Ver = $(if ($dv.Count -gt 1) { $dv[1] } else { '' }) }
  }
}

function Get-InstalledApps {
  $keys = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
  Get-ItemProperty $keys | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName }
}

function Read-DumpHeader($f) {
  try {
    $fs = [IO.File]::Open($f.FullName, 'Open', 'Read', 'ReadWrite'); $buf = New-Object byte[] 0x60; [void]$fs.Read($buf, 0, 0x60); $fs.Close()
    $sig = [Text.Encoding]::ASCII.GetString($buf, 0, 8)
    if ($sig -eq 'PAGEDU64') {
      $p = 0..3 | ForEach-Object { '0x{0:X}' -f [BitConverter]::ToUInt64($buf, 0x40 + 8 * $_) }
      return @{ code = ('0x{0:X}' -f [BitConverter]::ToUInt32($buf, 0x38)); params = @($p) }
    }
    return @{ code = $null; params = @(); note = "sig=$sig" }
  } catch { return @{ code = $null; params = @(); note = 'no access (admin required)' } }
}

function Get-DumpFiles {
  $files = @()
  $files += Get-ChildItem C:\Windows\Minidump, C:\Windows\Minidumps -File
  $files += Get-ChildItem C:\Windows\LiveKernelReports -Recurse -File -Filter *.dmp
  if (Test-Path C:\Windows\MEMORY.DMP) { $files += Get-Item C:\Windows\MEMORY.DMP }
  foreach ($f in ($files | Sort-Object LastWriteTime -Descending)) {
    $h = Read-DumpHeader $f
    $kind = if ($f.FullName -like '*LiveKernelReports*') { 'live' } elseif ($f.Name -eq 'MEMORY.DMP') { 'full' } else { 'mini' }
    @{ path = $f.FullName; name = $f.Name; time = (Iso $f.LastWriteTime); mb = [math]::Round($f.Length / 1MB, 1); kind = $kind; code = $h.code; params = $h.params; note = $h.note }
  }
}

# What changed on the PC since $from: third-party drivers, Windows updates, programs, kernel drivers
# loaded by programs (anti-cheat, monitoring tools). All sources are locale-independent.
# -> @{ time; kind = driver|windows|app|kernel; name; ver; cls; provider; day = $true when only the date is known }
function Get-InfValue($text, $key) {
  if ($text -notmatch "(?im)^\s*$key\s*=\s*`"?([^`";\r\n]+)") { return $null }
  $v = $matches[1].Trim()
  if ($v -match '^%(.+)%$') { $k = [regex]::Escape($matches[1]); $v = if ($text -match "(?im)^\s*$k\s*=\s*`"?([^`"\r\n]+)") { $matches[1].Trim() } else { $null } }
  $v
}

function Get-Changes($from, $logFrom) {
  # drivers: a package gets its folder in the driver store when it is installed
  $dirs = @(Get-ChildItem C:\Windows\System32\DriverStore\FileRepository -Directory | Where-Object { $_.CreationTime -gt $from })
  $pnp = $null
  foreach ($d in $dirs) {
    try {
      $inf = Join-Path $d.FullName ($d.Name -replace '\.inf_.*$', '.inf')
      if (Test-Path -LiteralPath $inf) {
        $t = [IO.File]::ReadAllText($inf)
        $prov = Get-InfValue $t 'Provider'; $cls = Get-InfValue $t 'Class'; $ver = ("$(Get-InfValue $t 'DriverVer')" -split ',')[-1].Trim()
      } else {
        # the package was removed later and left an empty folder: take the details from the PnP log
        if ($null -eq $pnp) {
          $pnp = @{}
          $guid = @{ '4d36e968-e325-11ce-bfc1-08002be10318' = 'Display'; '4d36e96c-e325-11ce-bfc1-08002be10318' = 'MEDIA'; '4d36e972-e325-11ce-bfc1-08002be10318' = 'Net'; '4d36e97d-e325-11ce-bfc1-08002be10318' = 'System' }
          foreach ($e in Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Kernel-PnP/Configuration'; Id = 400; StartTime = $from } -MaxEvents 3000) {
            $p = $e.Properties; if ($p.Count -lt 6) { continue }
            $pnp["$($p[$p.Count - 1].Value)"] = @{ provider = "$($p[5].Value)"; ver = "$($p[4].Value)"; cls = $guid["$($p[2].Value)".Trim('{}').ToLower()] }
          }
        }
        $x = $pnp[$d.Name]; if (-not $x) { continue }
        $prov = $x.provider; $cls = $x.cls; $ver = $x.ver
      }
      if (-not $prov -or $prov -match '^Microsoft') { continue } # inbox drivers come with Windows updates
      @{ time = (Iso $d.CreationTime); kind = 'driver'; name = ($d.Name -replace '\.inf_.*$', '.inf'); provider = $prov; cls = $cls; ver = $ver }
    } catch {}
  }
  # Windows updates, without daily Defender definitions and Store apps
  $seen = @{}
  foreach ($e in @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WindowsUpdateClient'; Id = 19; StartTime = $from }) | Sort-Object TimeCreated) {
    $title = "$($e.Properties[0].Value)"
    if ($title -notmatch 'KB\d{6,7}' -or $title -match 'KB2267602|KB4052623|KB890830|KB5007651' -or $seen[$title]) { continue }
    $seen[$title] = $true
    @{ time = (Iso $e.TimeCreated); kind = 'windows'; name = $title }
  }
  # programs: the registry keeps only the date of the last install or update
  foreach ($a in Get-InstalledApps) {
    if ("$($a.InstallDate)" -notmatch '^(\d{4})(\d{2})(\d{2})$') { continue }
    $day = "$($matches[1])-$($matches[2])-$($matches[3])T00:00:00"
    try { if ([datetime]$day -lt $from -or [datetime]$day -gt (Get-Date)) { continue } } catch { continue }
    @{ time = $day; kind = 'app'; name = "$($a.DisplayName)"; ver = "$($a.DisplayVersion)"; day = $true }
  }
  # kernel drivers of programs: logged on every start, so only the first time counts, and only when
  # the log goes back far enough to tell a new one from an old one
  $first = @{}
  foreach ($e in Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Service Control Manager'; Id = 7045; StartTime = $from }) {
    $file = "$($e.Properties[1].Value)"
    if ($file -match '\.sys' -and $file -notmatch 'DriverStore|drivers\\wd\\') { $first["$($e.Properties[0].Value)"] = @{ t = $e.TimeCreated; file = $file } }
  }
  foreach ($k in $first.Keys) {
    if ($first[$k].t -lt $logFrom.AddDays(14)) { continue }
    $prog = if ($first[$k].file -match '\\Program Files(?: \(x86\))?\\(?:Common Files\\)?([^\\]+)\\') { $matches[1] } else { $k }
    @{ time = (Iso $first[$k].t); kind = 'kernel'; name = $prog; file = ($first[$k].file -split '\\')[-1] }
  }
}
