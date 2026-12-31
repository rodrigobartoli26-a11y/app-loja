@echo off
rem Apaga no banco a area de trabalho do teste e o acesso do DDA deste computador.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dda.ps1" desfazer
pause
