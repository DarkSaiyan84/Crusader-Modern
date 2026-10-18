# Launch a packaged Crusader windowed and grab what's on screen in its window several times a second.
param([string]$Exe = "E:\Ai Projects\Crusader 1\Crusader Modern\Crusader.exe", [string]$Out = "C:\dev\crusader-dist-remorse\at\startup", [int]$Shots = 16, [int]$EveryMs = 150)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class WinRect {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public struct RECT { public int L, T, R, B; }
}
"@
New-Item -ItemType Directory -Force $Out | Out-Null
Remove-Item "$Out\*.png" -ErrorAction SilentlyContinue
Start-Process $Exe -ArgumentList "--no-fullscreen"
$sw = [Diagnostics.Stopwatch]::StartNew()
for ($i = 0; $i -lt $Shots; $i++) {
    Start-Sleep -Milliseconds $EveryMs
    $p = Get-Process CrusaderEngine -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $p) { continue }
    $p.Refresh()
    $h = $p.MainWindowHandle
    if ($h -eq [IntPtr]::Zero) { "{0,5} ms: no window" -f $sw.ElapsedMilliseconds; continue }
    [WinRect]::SetForegroundWindow($h) | Out-Null
    $r = New-Object WinRect+RECT
    [WinRect]::GetWindowRect($h, [ref]$r) | Out-Null
    $w = $r.R - $r.L; $hh = $r.B - $r.T
    if ($w -le 0 -or $hh -le 0) { continue }
    $bmp = New-Object System.Drawing.Bitmap $w, $hh
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
    $f = "$Out\s{0:D2}.png" -f $i
    $bmp.Save($f); $g.Dispose(); $bmp.Dispose()
    "{0,5} ms: title='{1}' saved s{2:D2}" -f $sw.ElapsedMilliseconds, $p.MainWindowTitle, $i
}
Get-Process CrusaderEngine -ErrorAction SilentlyContinue | Stop-Process -Force
