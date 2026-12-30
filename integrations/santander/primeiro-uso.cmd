@echo off
rem Primeiro uso: guarda o acesso neste computador e mostra saldo e ultimos 5 dias. So consulta, nao grava nada.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" configurar -Ambiente producao
if errorlevel 1 goto fim
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0robo.ps1" conferir -Ambiente producao -Dias 5
:fim
pause
