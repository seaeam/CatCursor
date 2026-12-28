$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$arch = switch ($env:PROCESSOR_ARCHITECTURE) {
    'ARM64' { 'arm64' }
    'x86'   { 'x86' }
    default { 'x64' }
}
& "$root/Windows/build.ps1" -Architecture $arch
& "$root/Windows/native/build.cmd" test $arch
if ($LASTEXITCODE -ne 0) { throw 'Animation tests failed' }

Push-Location "$root/dist"
try {
    $app = ".\CatCursor-Windows-$arch.exe"
    foreach ($mode in 'self-test','render-settings','benchmark') {
        $p = Start-Process -FilePath $app -ArgumentList "--$mode" -Wait -PassThru
        if (Test-Path "$mode.txt") { Get-Content "$mode.txt" }
        if ($p.ExitCode -ne 0) {
            if (Test-Path failure.txt) { Get-Content failure.txt }
            throw "$mode failed with exit code $($p.ExitCode)"
        }
    }
} finally {
    Pop-Location
}
