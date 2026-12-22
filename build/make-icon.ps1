# Генерирует build\icon.ico (16..256) и build\icon.png (256): белая линия пульса на синем скруглённом квадрате.
# Линия та же, что в логотипе заголовка окна (src\renderer\index.html): M3 12h4l2.5-6 4 12 2.5-6H21.
# Результат лежит в репозитории; запускать вручную, если захочется поменять иконку:
#   npm run icon
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$sizes = 16, 20, 24, 32, 40, 48, 64, 128, 256
# точки линии в координатах viewBox 0..24
$pts = @(@(3, 12), @(7, 12), @(9.5, 6), @(13.5, 18), @(16, 12), @(21, 12))

function New-Icon([int]$s) {
  $bmp = New-Object System.Drawing.Bitmap($s, $s)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)

  # скруглённый квадрат с градиентом
  $r = [Math]::Max(2, [int]($s * 0.22))
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2; $w = $s - 1
  $path.AddArc(0, 0, $d, $d, 180, 90)
  $path.AddArc($w - $d, 0, $d, $d, 270, 90)
  $path.AddArc($w - $d, $w - $d, $d, $d, 0, 90)
  $path.AddArc(0, $w - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)), (New-Object System.Drawing.Point($s, $s)),
    [System.Drawing.Color]::FromArgb(255, 92, 170, 255), [System.Drawing.Color]::FromArgb(255, 22, 96, 196))
  $g.FillPath($bg, $path)

  # линия пульса: viewBox 24x24 вписан в 80% иконки, по центру
  $k = $s * 0.80 / 24.0
  $off = ($s - 24 * $k) / 2
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [single][Math]::Max(1.3, 2.3 * $k))
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  $line = foreach ($p in $pts) { New-Object System.Drawing.PointF([single]($off + $p[0] * $k), [single]($off + $p[1] * $k)) }
  $g.DrawLines($pen, [System.Drawing.PointF[]]$line)
  $g.Dispose()
  $bmp
}

# icon.ico: PNG-кадры всех размеров в одном файле
$frames = foreach ($s in $sizes) {
  $bmp = New-Icon $s
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  if ($s -eq 256) { $bmp.Save((Join-Path $PSScriptRoot 'icon.png'), [System.Drawing.Imaging.ImageFormat]::Png) }
  $bmp.Dispose()
  , @($s, $ms.ToArray())
}
$fs = [System.IO.File]::Create((Join-Path $PSScriptRoot 'icon.ico'))
$bw = New-Object System.IO.BinaryWriter($fs)
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$frames.Count)
$offset = 6 + 16 * $frames.Count
foreach ($f in $frames) {
  $s = $f[0]; $len = $f[1].Length
  $bw.Write([byte]($s % 256)); $bw.Write([byte]($s % 256)); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$len); $bw.Write([uint32]$offset)
  $offset += $len
}
foreach ($f in $frames) { $bw.Write([byte[]]$f[1]) }
$bw.Close()
Write-Host 'Готово: build\icon.ico, build\icon.png'
