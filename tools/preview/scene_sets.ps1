# Render test scenes with different HD sprite folders (swaps the Play\hdshapes link, then restores it).
# Each shot <name>.png the script writes is kept as <name>_<set>.png.
param([string[]]$Sets = @("hdshapes"), [string]$Script = "C:\dev\crusader-dist-remorse\at\scene3.txt",
      [string[]]$Shots = @("scene", "scene_m3", "scene_m6"))
$play = "E:\Ai Projects\Crusader 1\Play\hdshapes"
$media = "E:\Ai Projects\Crusader 1\Media"
$at = "C:\dev\crusader-dist-remorse\at"
foreach ($s in $Sets) {
    cmd /c rmdir "$play" | Out-Null          # removes the link only
    cmd /c mklink /J "$play" "$media\$s" | Out-Null
    powershell -ExecutionPolicy Bypass -File C:\dev\crusader-dist-remorse\run_at.ps1 -Script $Script -Scale 2 -TimeoutSec 90 | Out-Null
    foreach ($shot in $Shots) { if (Test-Path "$at\$shot.png") { Copy-Item "$at\$shot.png" "$at\${shot}_$s.png" -Force } }
    "rendered $s"
}
cmd /c rmdir "$play" | Out-Null
cmd /c mklink /J "$play" "$media\hdshapes" | Out-Null
