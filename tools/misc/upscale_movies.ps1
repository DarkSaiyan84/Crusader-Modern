# AI-upscale every Crusader: No Remorse cutscene: clean frames (from the engine's decoder) -> Real-ESRGAN 4x -> MP4 at 6x the original size with original audio.
param(
    [Parameter(Mandatory)][string]$Frames,   # cru_dump_movies output
    [Parameter(Mandatory)][string]$Avis,     # the game's FLICS folder
    [Parameter(Mandatory)][string]$Out,
    [string]$Temp = (Join-Path $env:TEMP "crusader_upscale_tmp"),
    [string]$Esrgan = $(if ($env:REALESRGAN) { $env:REALESRGAN } else { "realesrgan-ncnn-vulkan.exe" })
)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$esrgan = $Esrgan
New-Item -ItemType Directory -Force $Out | Out-Null
# T01 (the Origin logo intro) stays original.
$movies = Get-ChildItem $Frames -Directory | Where-Object { $_.Name -ne "T01" }
$n = 0; $failed = @()
foreach ($m in $movies) {
    $n++
    $dst = Join-Path $Out "$($m.Name).mp4"
    if (Test-Path $dst) { continue }
    $frameCount = (Get-ChildItem $m.FullName -Filter *.png).Count
    Remove-Item -Recurse -Force $Temp -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force $Temp | Out-Null
    & $esrgan -i $m.FullName -o $Temp -n realesr-animevideov3 -s 4 -f png 2>&1 | Out-Null

    # The AVIs' audio timestamps (and some chunk headers) are broken, so read the audio chunks
    # directly into a WAV (ffmpeg makes some No Remorse tracks far too long).
    $avi = Join-Path $Avis "$($m.Name).AVI"
    $wav = Join-Path $Temp "audio.wav"
    node "$PSScriptRoot\avi_audio.js" $avi $wav | Out-Null
    $audioArgs = if (Test-Path $wav) { @("-i", $wav, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k") } else { @("-map", "0:v") }

    $tmpOut = Join-Path $Temp "out.mp4"
    ffmpeg -hide_banner -loglevel error -y -framerate 15 -i "$Temp\f%05d.png" @audioArgs `
        -vf "scale=iw*3/2:ih*3/2:flags=lanczos" -c:v h264_nvenc -preset p7 -tune hq -rc vbr -cq 18 -b:v 0 -pix_fmt yuv420p $tmpOut

    # Verify: every source frame made it into the video.
    $vframes = 0
    if (Test-Path $tmpOut) { $vframes = [int](ffprobe -v error -select_streams v:0 -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $tmpOut) }
    if ($vframes -eq $frameCount -and $frameCount -gt 0) {
        Move-Item $tmpOut $dst
        "[$n/$($movies.Count)] $($m.Name)  ok ($frameCount frames)"
    } else {
        $failed += $m.Name
        "[$n/$($movies.Count)] $($m.Name)  FAILED (expected $frameCount frames, got $vframes)"
    }
}
Remove-Item -Recurse -Force $Temp -ErrorAction SilentlyContinue
"done: " + (Get-ChildItem $Out -Filter *.mp4).Count + " movies; failed: " + ($failed -join ', ')
