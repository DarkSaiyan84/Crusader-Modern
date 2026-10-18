param([string]$Script, [string]$Arg, [string]$Out)
$env:JAVA_HOME = (Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory | Select-Object -First 1).FullName
$sp = Join-Path $PSScriptRoot "scripts"
& "C:\tools\ghidra_12.1.4_PUBLIC\support\analyzeHeadless.bat" "E:\Ai Projects\Crusader\ghidra_project" Crusader -process REGRET.EXE -noanalysis -readOnly -scriptPath $sp -postScript $Script $Arg 2>&1 | Out-File -Encoding utf8 $Out
$lines = Get-Content $Out | ForEach-Object { $_ -replace '^INFO  \w+\.java> ','' -replace '\s*\(GhidraScript\)\s*$','' }
$start = ($lines | Select-String -Pattern '^(=====|REF |SEQ |USE |NO FUNCTION)' | Select-Object -First 1).LineNumber
if ($start) { $lines[($start-1)..($lines.Count-1)] | Where-Object { $_ -notmatch '^\s*$|Segment:|Offset:  |Length:  |Min Alloc|Flags:  |^\s+(Code|Data|Fixed|Moveable|LoadOnCall|Impure.*|Preload|Discardable.*|ReadOnly.*)$|^\s+\*/$|INFO  (ANALYZING|REPORT|HEADLESS)' -and $_ -notmatch '^INFO ' } | Set-Content -Encoding utf8 $Out }
Get-Content $Out
