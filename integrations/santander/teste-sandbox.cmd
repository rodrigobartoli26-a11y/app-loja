@echo off
rem Teste com os dados ficticios do Santander. Nao toca na conta da loja e nao grava nada.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" configurar -Ambiente sandbox
if errorlevel 1 goto fim
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" conferir -Ambiente sandbox -Dias 30
:fim
pause
