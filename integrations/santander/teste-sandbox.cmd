@echo off
rem Teste com os dados ficticios do Santander. Nao toca na conta da loja e nao grava nada. Usa o acesso ja guardado.
if exist "%LOCALAPPDATA%\RoboSantander\sandbox.json" goto testar
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" configurar -Ambiente sandbox
if errorlevel 1 goto fim
:testar
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" conferir -Ambiente sandbox -Dias 30
:fim
pause
