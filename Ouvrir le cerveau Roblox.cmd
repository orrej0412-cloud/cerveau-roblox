@echo off
rem Refait la carte avec les notes du moment, puis l'ouvre.
cd /d "%~dp0"
where node >nul 2>nul && node "outils\regenerer-cerveau.mjs"
if not exist "Cerveau.html" (echo Node.js est introuvable : demande a Claude de l'installer. & pause & exit /b 1)
if /i "%~1"=="sans-ouvrir" exit /b 0
start "" "Cerveau.html"
