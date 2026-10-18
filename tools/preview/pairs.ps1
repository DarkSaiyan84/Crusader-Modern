param([string]$Dir, [string]$Suffix, [string]$Out, [int]$Scale = 2, [string[]]$Shapes = @("0074", "0075", "0076", "0077"))
# Lays out <shape>_0000 and <shape>_0001 (left and right halves) per row.
Add-Type -AssemblyName System.Drawing
$rows = @()
foreach ($s in $Shapes) {
    $l = [System.Drawing.Image]::FromFile((Join-Path $Dir "${s}_0000$Suffix.png"))
    $r = [System.Drawing.Image]::FromFile((Join-Path $Dir "${s}_0001$Suffix.png"))
    $rows += , @($l, $r)
}
$w = ($rows | ForEach-Object { ($_[0].Width + $_[1].Width) * $Scale } | Measure-Object -Maximum).Maximum
$h = ($rows | ForEach-Object { $_[0].Height * $Scale + 8 } | Measure-Object -Sum).Sum
$bmp = New-Object System.Drawing.Bitmap ([int]$w), ([int]$h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(40, 0, 40))
$g.InterpolationMode = 'NearestNeighbor'
$g.PixelOffsetMode = 'Half'
$y = 0
foreach ($row in $rows) {
    $g.DrawImage($row[0], 0, $y, $row[0].Width * $Scale, $row[0].Height * $Scale)
    $g.DrawImage($row[1], $row[0].Width * $Scale, $y, $row[1].Width * $Scale, $row[1].Height * $Scale)
    $y += $row[0].Height * $Scale + 8
    $row[0].Dispose(); $row[1].Dispose()
}
$bmp.Save($Out)
