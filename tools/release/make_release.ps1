# Assemble the public release of Crusader Modern: one folder (and zip) per game, containing
#   Install Crusader Modern.exe
#   files\setup.ini, files\engine\, files\launcher\, files\hd\, files\docs\
# No game data from GOG is included: the installer takes that from the player's own copy.
#
#   -Engine     the packaged engine (tools/build/package.sh output; serves both games)
#   -Bin        the installer and launchers (tools/build/build_win32.sh output)
#   -RemorsePlay / -RegretPlay   working game folders holding each game's HD art
#                                (hdshapes, hdgumps*, hdmouse, hdfonts, flics_hd)
param(
    [Parameter(Mandatory)][string]$Engine,
    [Parameter(Mandatory)][string]$RemorsePlay,
    [Parameter(Mandatory)][string]$RegretPlay,
    [string]$Bin = (Join-Path $PSScriptRoot "..\..\build"),
    [string]$Out = (Join-Path $PSScriptRoot "..\..\release-out"),
    [string]$Version = "1.0",
    [switch]$NoZip
)
$ErrorActionPreference = "Stop"
$Docs = Join-Path $PSScriptRoot "docs"
$games = @(
    @{ id = "remorse"; name = "Crusader: No Remorse"; short = "No Remorse"; gogid = "1207658933"; play = $RemorsePlay },
    @{ id = "regret";  name = "Crusader: No Regret";  short = "No Regret";  gogid = "1207658982"; play = $RegretPlay }
)
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path

function Mirror($src, $dst) {
    robocopy $src $dst /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy $src -> $dst failed ($LASTEXITCODE)" }
}

foreach ($g in $games) {
    $dir = Join-Path $Out "Crusader Modern - $($g.short)"
    $files = Join-Path $dir "files"
    "== $($g.name) -> $dir"
    New-Item -ItemType Directory -Force "$files\engine", "$files\launcher", "$files\hd", "$files\docs" | Out-Null

    Copy-Item (Join-Path $Bin "Install Crusader Modern.exe") $dir -Force
    @"
[setup]
game=$($g.id)
name=$($g.name)
gogid=$($g.gogid)
launcher=Crusader $($g.short).exe
version=$Version
"@ | Set-Content -Encoding Unicode "$files\setup.ini"

    # Engine: exe (renamed), DLLs, engine data and the GUI theme. No test files.
    Get-ChildItem "$files\engine" | Remove-Item -Recurse -Force
    Copy-Item "$Engine\scummvm.exe" "$files\engine\CrusaderEngine.exe"
    Get-ChildItem $Engine -File | Where-Object { $_.Extension -eq ".dll" -or $_.Name -in "ultima8.dat", "scummremastered.zip", "scummclassic.zip" } |
        ForEach-Object { Copy-Item $_.FullName "$files\engine" }

    Get-ChildItem "$files\launcher" | Remove-Item -Force
    Copy-Item (Join-Path $Bin "Crusader $($g.short).exe") "$files\launcher\Crusader $($g.short).exe"

    # HD pack: the HD art folders and HD cutscenes from the working game folder.
    foreach ($d in "hdshapes", "hdgumps", "hdgumps_misc", "hdgumps_diff", "hdmouse", "hdfonts", "flics_hd") {
        Mirror (Join-Path $g.play $d) "$files\hd\$d"
    }

    # Docs: the player's guide (top level, and installed with the game) and licences.
    Mirror $Docs "$files\docs"
    Copy-Item "$Docs\README.txt" "$dir\README.txt" -Force

    $mb = (Get-ChildItem $dir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
    "   {0:N0} MB" -f $mb
    if (-not $NoZip) {
        $zip = Join-Path $Out ("CrusaderModern-{0}-{1}.zip" -f ($g.short -replace ' ', ''), $Version)
        if (Test-Path $zip) { Remove-Item $zip -Force }
        # tar ships with Windows 10+ and handles big zips well.
        Push-Location $Out
        tar -a -c -f $zip "Crusader Modern - $($g.short)"
        Pop-Location
        "   zip: {0:N0} MB" -f ((Get-Item $zip).Length / 1MB)
    }
}
