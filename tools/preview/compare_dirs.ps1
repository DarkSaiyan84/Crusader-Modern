# Side-by-side preview of the same frames from two folders (top row: A, bottom row: B).
param([string]$A, [string]$B, [string[]]$Frames, [string]$Out, [double]$Scale = 2)
Add-Type -AssemblyName System.Drawing
$imgs = foreach ($f in $Frames) { , @([System.Drawing.Image]::FromFile((Join-Path $A "$f.png")), [System.Drawing.Image]::FromFile((Join-Path $B "$f.png"))) }
$w = ($imgs | ForEach-Object { [math]::Max($_[0].Width, $_[1].Width) * $Scale + 10 } | Measure-Object -Sum).Sum
$h = ($imgs | ForEach-Object { ($_[0].Height + $_[1].Height) * $Scale + 10 } | Measure-Object -Maximum).Maximum
$bmp = New-Object System.Drawing.Bitmap ([int]$w), ([int]$h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(45, 45, 45))
$g.InterpolationMode = 'NearestNeighbor'
$g.PixelOffsetMode = 'Half'
$x = 0
foreach ($p in $imgs) {
    $g.DrawImage($p[0], $x, 0, $p[0].Width * $Scale, $p[0].Height * $Scale)
    $g.DrawImage($p[1], $x, $p[0].Height * $Scale + 10, $p[1].Width * $Scale, $p[1].Height * $Scale)
    $x += [math]::Max($p[0].Width, $p[1].Width) * $Scale + 10
    $p[0].Dispose(); $p[1].Dispose()
}
$bmp.Save($Out)
