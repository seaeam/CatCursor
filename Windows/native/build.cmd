@echo off
setlocal
cd /d "%~dp0"
set "TARGET=%~2"
if not defined TARGET set "TARGET=x64"
set "VCTARGET="
if /i "%TARGET%"=="x64" set "VCTARGET=amd64"
if /i "%TARGET%"=="x86" set "VCTARGET=amd64_x86"
if /i "%TARGET%"=="arm64" set "VCTARGET=amd64_arm64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" if /i "%TARGET%"=="arm64" set "VCTARGET=arm64"
if not defined VCTARGET exit /b 2
if /i not "%VSCMD_ARG_TGT_ARCH%"=="%TARGET%" (
  for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath`) do call "%%i\VC\Auxiliary\Build\vcvarsall.bat" %VCTARGET%
)
if /i not "%VSCMD_ARG_TGT_ARCH%"=="%TARGET%" exit /b 1
set OUT=..\..\dist\native
if not exist "%OUT%" mkdir "%OUT%"
if /i "%1"=="test" (
  cl /nologo /O2 /std:c++17 /utf-8 /EHsc /MT /Fo"%OUT%\animation.obj" /Fe"%OUT%\animation.exe" ..\..\Tests\animation.cpp || exit /b 1
  "%OUT%\animation.exe" || exit /b 1
  exit /b 0
)
if /i not "%1"=="quick" (
  call npm ci --prefer-offline --no-audit --no-fund || exit /b 1
  node pack.cjs "%OUT%" || exit /b 1
)
rc /nologo /fo "%OUT%\app.res" app.rc || exit /b 1
cl /nologo /O2 /std:c++17 /utf-8 /W4 /EHsc /MT /D_WIN32_WINNT=0x0A00 /DUNICODE /D_UNICODE /I"%OUT%" /Fo"%OUT%\main.obj" /Fe"%OUT%\..\CatCursor-Windows-%TARGET%.exe" main.cpp "%OUT%\app.res" user32.lib gdi32.lib shell32.lib ole32.lib chakrart.lib gdiplus.lib shlwapi.lib shcore.lib winmm.lib comdlg32.lib advapi32.lib winhttp.lib bcrypt.lib version.lib uuid.lib /link /SUBSYSTEM:WINDOWS /MANIFEST:NO /OPT:REF /OPT:ICF
