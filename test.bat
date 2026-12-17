@echo off
rem Self-check of the engine (Selftest.cs): the macros file, random times, triggers, capture and recording
rem through the real Windows hooks. It presses F13, F14, F15 and mouse button 4: harmless keys.
cd /d "%~dp0"
%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:exe /out:"%TEMP%\macro-selftest.exe" /main:MacroApp.Selftest ^
  /reference:lib\Microsoft.Web.WebView2.Core.dll /reference:lib\Microsoft.Web.WebView2.WinForms.dll /reference:System.Web.Extensions.dll ^
  Macro.cs Window.cs Selftest.cs || exit /b 1
"%TEMP%\macro-selftest.exe"
