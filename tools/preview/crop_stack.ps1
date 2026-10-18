# Stack the same crop from several screenshots vertically: -Files a.png,b.png -Rect x,y,w,h -Out out.png
param([string[]]$Files, [int[]]$Rect, [string]$Out, [double]$Scale = 1)
Add-Type -AssemblyName System.Drawing
$w = [int]($Rect[2] * $Scale); $h = [int]($Rect[3] * $Scale)
$bmp = New-Object System.Drawing.Bitmap $w, (($h + 4) * $Files.Count)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Magenta)
$g.InterpolationMode = 'NearestNeighbor'
$y = 0
foreach ($f in $Files) {
    $img = [System.Drawing.Image]::FromFile($f)
    $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, $y, $w, $h), (New-Object System.Drawing.Rectangle $Rect[0], $Rect[1], $Rect[2], $Rect[3]), 'Pixel')
    $img.Dispose()
    $y += $h + 4
}
$bmp.Save($Out)
