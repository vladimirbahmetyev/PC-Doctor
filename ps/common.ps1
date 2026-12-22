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
