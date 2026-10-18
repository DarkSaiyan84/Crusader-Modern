# Replace the audio of each upscaled movie with the audio read directly from its AVI
# (tools\avi_audio.js), keeping the video stream as is. Fixes tracks ffmpeg decoded too long.
param(
    [string]$Movies = "E:\Ai Projects\Crusader 1\Media\Movies_AI_1080p",
    [string]$Avis = "E:\Ai Projects\Crusader 1\Play\FLICS",
    [string]$Temp = "E:\Ai Projects\Crusader 1\Media\_audiofix_tmp"
)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
New-Item -ItemType Directory -Force $Temp | Out-Null
$fixed = 0
foreach ($f in Get-ChildItem $Movies -Filter *.mp4) {
    $durs = ffprobe -v error -show_entries stream=codec_type,duration -of csv=p=0 $f.FullName
    $v = [double](($durs | Where-Object { $_ -like "video*" }) -split ',')[1]
    $a = ($durs | Where-Object { $_ -like "audio*" })
    if ($a -and [math]::Abs([double]($a -split ',')[1] - $v) -lt 0.3) { continue }
    $wav = Join-Path $Temp "a.wav"
    node "$PSScriptRoot\avi_audio.js" (Join-Path $Avis "$($f.BaseName).AVI") $wav | Out-Null
    $tmp = Join-Path $Temp "out.mp4"
    ffmpeg -hide_banner -loglevel error -y -i $f.FullName -i $wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k $tmp
    if (Test-Path $tmp) { Move-Item $tmp $f.FullName -Force; $fixed++; "fixed $($f.BaseName) (video $v s, audio was $a)" }
}
Remove-Item -Recurse -Force $Temp -ErrorAction SilentlyContinue
"done: fixed $fixed"
