# Build side-by-side images: original (nearest-neighbour 4x) | AI general | AI sharp
param([string]$Dir)
Add-Type -AssemblyName System.Drawing
$font = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold)
$white = [System.Drawing.Brushes]::White
foreach ($f in Get-ChildItem (Join-Path $Dir "original") -Filter *.png) {
    $orig = [System.Drawing.Image]::FromFile($f.FullName)
    $gen = [System.Drawing.Image]::FromFile((Join-Path $Dir "ai_general\$($f.Name)"))
    $sharp = [System.Drawing.Image]::FromFile((Join-Path $Dir "ai_anime\$($f.Name)"))
    $w = $gen.Width; $h = $gen.Height; $gap = 20; $top = 44
    $bmp = New-Object System.Drawing.Bitmap ([int](3 * $w + 4 * $gap)), ([int]($h + $top + $gap))
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::FromArgb(40, 40, 46))
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
    $g.DrawImage($orig, $gap, $top, $w, $h)
    $g.DrawImage($gen, 2 * $gap + $w, $top, $w, $h)
    $g.DrawImage($sharp, 3 * $gap + 2 * $w, $top, $w, $h)
    $g.DrawString("ORIGINAL", $font, $white, $gap, 6)
    $g.DrawString("AI - general", $font, $white, 2 * $gap + $w, 6)
    $g.DrawString("AI - sharp", $font, $white, 3 * $gap + 2 * $w, 6)
    $bmp.Save((Join-Path $Dir "compare_$($f.BaseName).png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $orig.Dispose(); $gen.Dispose(); $sharp.Dispose()
    "made compare_$($f.BaseName).png"
}
