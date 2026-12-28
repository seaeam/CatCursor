$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$publish = Join-Path $root 'dist/native'
$zip = Join-Path $root 'dist/CatCursor-Windows-x64.zip'
& "$PSScriptRoot/native/build.cmd"
if ($LASTEXITCODE -ne 0) { throw 'Native build failed' }
# Keep the relative paths used by both READMEs without packaging the source tree.
tar.exe -a -cf $zip -C $publish CatCursor.exe -C $root LICENSE README.md VERSION CHANGELOG.md Assets/SleepingCat.png Windows/native/README.md
if ($LASTEXITCODE -ne 0) { throw 'Packaging failed' }
Get-FileHash -LiteralPath $zip -Algorithm SHA256
