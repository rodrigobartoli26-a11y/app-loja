@echo off
rem Lista os boletos do DDA na tela. Nao paga nada e nao grava nada.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dda.ps1" testar
pause
