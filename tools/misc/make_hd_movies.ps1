# Convert the AI-upscaled cutscenes into in-game HD movies (Theora + Vorbis, 960x720, 15 fps)
# that the modified engine plays from flics_hd\ instead of flics\.
param(
    [Parameter(Mandatory)][string]$Src,   # upscale_movies.ps1 output
    [Parameter(Mandatory)][string]$Out    # <game folder>\flics_hd
)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
New-Item -ItemType Directory -Force $Out | Out-Null
$n = 0; $files = Get-ChildItem $Src -Filter *.mp4
foreach ($f in $files) {
    $n++
    # T01 is the Origin logo intro: kept original (the AI version of the logo looked wrong in No Regret).
    if ($f.BaseName -eq "T01") { continue }
    $dst = Join-Path $Out "$($f.BaseName).ogv"
    if (Test-Path $dst) { continue }
    ffmpeg -hide_banner -loglevel error -y -i $f.FullName -vf "scale=iw*2/3:ih*2/3:flags=lanczos,fps=15" `
        -c:v libtheora -q:v 8 -c:a libvorbis -q:a 6 -ar 22050 $dst
    $frames = [int](ffprobe -v error -select_streams v:0 -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $dst)
    "[$n/$($files.Count)] $($f.BaseName)  $frames frames"
}
"done: " + (Get-ChildItem $Out -Filter *.ogv).Count + " HD movies"
