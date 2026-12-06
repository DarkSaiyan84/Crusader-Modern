# Assemble a self-contained "Crusader Modern" folder for No Remorse (for testing without the installer):
#   Crusader.exe   launcher
#   engine\        our engine build (CrusaderEngine.exe) + DLLs + portable scummvm.ini (settings and saves stay here)
#   game\          Crusader: No Remorse data, HD sprites (hdshapes\) and HD movies (flics_hd\)
param(
    [Parameter(Mandatory)][string]$Out,
    [Parameter(Mandatory)][string]$Dist,   # tools/build/package.sh output
    [Parameter(Mandatory)][string]$Game,   # working game folder (data + HD art)
    [string]$Bin = (Join-Path $PSScriptRoot "..\..\build")   # tools/build/build_win32.sh output
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out, "$Out\engine" | Out-Null

Copy-Item (Join-Path $Bin "Crusader No Remorse.exe") "$Out\Crusader.exe" -Force

# Engine: exe (renamed), DLLs, engine data and GUI themes only (no test files).
Copy-Item "$Dist\scummvm.exe" "$Out\engine\CrusaderEngine.exe" -Force
if (Test-Path "$Out\engine\scummvm.exe") { Remove-Item "$Out\engine\scummvm.exe" -Force }
Get-ChildItem $Dist -File | Where-Object { $_.Extension -in ".dll", ".dat", ".zip" } |
    ForEach-Object { Copy-Item $_.FullName "$Out\engine" -Force }

# Portable settings: create if missing, then make sure our required keys are set.
$ini = "$Out\engine\scummvm.ini"
if (-not (Test-Path $ini)) {
    @"
[scummvm]
enable_unsupported_game_warning=false
confirm_exit=false
gui_return_to_launcher_at_exit=false
fullscreen=true
gfx_mode=opengl
stretch_mode=fit
aspect_ratio=true
filtering=false
gui_theme=scummremastered
subtitles=true

[remorse]
gameid=remorse
description=Crusader: No Remorse
engineid=ultima
extra=
platform=pc
language=en
"@ | Set-Content -Encoding ascii $ini
}

function Set-IniKey([string]$Path, [string]$Section, [string]$Key, [string]$Value) {
    $lines = [System.Collections.Generic.List[string]](Get-Content $Path)
    $start = $lines.IndexOf("[$Section]")
    if ($start -lt 0) { $lines.Add(""); $lines.Add("[$Section]"); $start = $lines.Count - 1 }
    $end = $lines.Count
    for ($i = $start + 1; $i -lt $lines.Count; $i++) { if ($lines[$i] -match '^\[') { $end = $i; break } }
    for ($i = $start + 1; $i -lt $end; $i++) {
        if ($lines[$i] -match "^$([regex]::Escape($Key))=") { $lines[$i] = "$Key=$Value"; Set-Content -Encoding ascii $Path $lines; return }
    }
    $lines.Insert($start + 1, "$Key=$Value")
    Set-Content -Encoding ascii $Path $lines
}
Set-IniKey $ini "remorse" "fluid_movement" "true"
Set-IniKey $ini "remorse" "camera_on_player" "true"
Set-IniKey $ini "remorse" "hd_scale" "2"
Set-IniKey $ini "remorse" "interpolate" "false"
Set-IniKey $ini "remorse" "description" "Crusader: No Remorse"
# The controller's Start button opens the game menu, not ScummVM's own menu.
Set-IniKey $ini "keymapper" "keymap_global_MENU" "C+F5"

# Game data (mirror, so re-running updates it).
robocopy $Game "$Out\game" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE)" }

"Package ready: $Out"
"{0:N0} MB" -f ((Get-ChildItem $Out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)
