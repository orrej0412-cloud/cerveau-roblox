@echo off
rem Recupere les notes de l'autre PC et envoie les tiennes dans le depot public. N'ecrase jamais rien.
cd /d "%~dp0"
chcp 65001 >nul
where git >nul 2>nul || (echo Git est introuvable : demande a Claude de l'installer. & set R=1 & goto fin)
where node >nul 2>nul || (echo Node.js est introuvable : demande a Claude de l'installer. & set R=1 & goto fin)
node outils\verifier-prive.mjs || (echo Rien n'a ete envoye. Corrige la note indiquee, puis relance. & set R=1 & goto fin)
git config user.email >nul 2>nul || (git config user.name "Cerveau Roblox" & git config user.email "cerveau@users.noreply.invalid")
git add -A
git diff --cached --quiet || git commit -q -m "Mise a jour du cerveau" || (set R=1 & goto fin)
git pull --rebase -q || (git rebase --abort >nul 2>nul & echo Les deux PC ont change la meme note. Rien n'est perdu : demande a Claude de reunir les deux versions. & set R=1 & goto fin)
git push -q || (echo Envoi impossible : verifie internet et la connexion a GitHub. & set R=1 & goto fin)
echo C'est synchronise.
set R=0
:fin
if /i not "%~1"=="sans-pause" pause
exit /b %R%
