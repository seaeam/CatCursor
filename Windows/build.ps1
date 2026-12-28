param(
    [ValidateSet('x64', 'x86', 'arm64')]
    [string]$Architecture = $(if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' })
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$architecture = $Architecture.ToLowerInvariant()
& "$PSScriptRoot/native/build.cmd" full $architecture
if ($LASTEXITCODE -ne 0) { throw "Native $architecture build failed" }
$exe = Join-Path $root "dist/CatCursor-Windows-$architecture.exe"
$version = (Get-Content (Join-Path $root VERSION) -Raw).Trim()
if ((Get-Item $exe).VersionInfo.ProductVersion -ne $version) { throw 'Wrong Windows version' }
$pe = [System.IO.File]::ReadAllBytes($exe)
$offset = [BitConverter]::ToInt32($pe, 0x3c)
$machine = @{ x86 = 0x14c; x64 = 0x8664; arm64 = 0xaa64 }
if ([BitConverter]::ToUInt16($pe, $offset + 4) -ne $machine[$architecture]) {
    throw "Unexpected PE architecture for $exe"
}
Get-FileHash -LiteralPath $exe -Algorithm SHA256
