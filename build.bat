@echo off
rem Builds Macro.exe with the C# compiler that ships with Windows (.NET Framework 4). Nothing to install.
rem The window (ui\) and WebView2, the Edge engine that shows it (lib\), go inside the exe: one file to download.
cd /d "%~dp0"
setlocal enabledelayedexpansion
set RES=
for %%f in (lib\*.dll) do set RES=!RES! /resource:%%f,%%~nxf
for %%f in (ui\*.html ui\*.css ui\*.js) do set RES=!RES! /resource:%%f,ui/%%~nxf
for %%f in (ui\fonts\*.woff2) do set RES=!RES! /resource:%%f,ui/fonts/%%~nxf
echo Compiling Macro...
%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /optimize+ /target:winexe /out:Macro.exe ^
  /win32icon:icon\macro.ico /win32manifest:macro.manifest ^
  /resource:icon\macro.ico,Macro.ico /resource:icon\macro-off.ico,MacroOff.ico %RES% ^
  /reference:lib\Microsoft.Web.WebView2.Core.dll /reference:lib\Microsoft.Web.WebView2.WinForms.dll /reference:System.Web.Extensions.dll ^
  Macro.cs Window.cs AssemblyInfo.cs
if %errorlevel% neq 0 (
    echo Compilation failed.
    pause
    exit /b %errorlevel%
)
echo Packing Macro-portable.zip (the same exe plus an empty macros.json)...
powershell -NoProfile -Command "$d = Join-Path $env:TEMP 'macro-portable'; Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory $d | Out-Null; Copy-Item Macro.exe $d; [IO.File]::WriteAllText((Join-Path $d 'macros.json'), '{}'); Compress-Archive (Join-Path $d '*') Macro-portable.zip -Force; Remove-Item $d -Recurse -Force"
echo Done: Macro.exe and Macro-portable.zip
