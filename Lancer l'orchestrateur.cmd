@echo off
rem Distribue les missions et ecrit le rapport du jour. A lancer sur un seul PC.
cd /d "%~dp0"
chcp 65001 >nul
where node >nul 2>nul || (echo Node.js est introuvable sur ce PC : demande a Claude de l'installer. & pause & exit /b 1)
node "outils\orchestrateur.mjs"
if /i "%~1"=="sans-ouvrir" exit /b %errorlevel%
pause
