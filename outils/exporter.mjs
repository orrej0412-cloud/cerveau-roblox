// Prépare le dossier « À envoyer » : le cerveau en un seul fichier, le cerveau complet en zip, et les messages à coller.
// Rien n'est envoyé : c'est Owen qui donne les fichiers aux autres IA.
// Usage : node outils/exporter.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const coffre = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sortie = path.join(coffre, 'À envoyer');
const HORS = ['outils', 'Archives', 'À envoyer'];
const lire = f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
const notes = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.isDirectory() - b.isDirectory() || a.name.localeCompare(b.name, 'fr')).flatMap(e => {
  if (e.name.startsWith('.') || HORS.includes(e.name.normalize('NFC'))) return [];
  const p = path.join(d, e.name); return e.isDirectory() ? notes(p) : e.name.endsWith('.md') && !['AGENTS.md', 'CLAUDE.md', 'README.md'].includes(e.name) ? [p] : [];
});
const liste = notes(coffre);

// Garde-fou : on n'exporte pas si une note ressemble à une information privée.
execFileSync(process.execPath, [path.join(coffre, 'outils', 'verifier-prive.mjs')], { stdio: 'inherit' });

fs.mkdirSync(sortie, { recursive: true });
const jour = new Date().toLocaleDateString('fr-FR');
const complet = `# CERVEAU ROBLOX, copie du ${jour}\n\nTout le cerveau en un seul fichier, pour une IA qui n'a pas accès au dossier. Chaque note commence par son chemin. Un nom entre [[doubles crochets]] renvoie à la note du même nom, plus bas ou plus haut.\n\n${lire(path.join(coffre, 'AGENTS.md')).replace(/^# /, '## ')}\n\n` +
  liste.map(f => `\n=====\nFICHIER : ${path.relative(coffre, f).replaceAll('\\', '/')}\n\n${lire(f)}\n`).join('');
fs.writeFileSync(path.join(sortie, 'CERVEAU-ROBLOX.md'), complet);
// Copie dans le dépôt public, pour une IA qui ne sait ouvrir qu'un lien. Écrite par le PC 1 seulement.
fs.writeFileSync(path.join(coffre, 'cerveau-complet.txt'), complet);

const DEPOT = 'https://github.com/orrej0412-cloud/cerveau-roblox';
const base = nom => `Tu es « ${nom} » dans une équipe de quatre IA qui vont créer un jeu Roblox tout nouveau avec Owen. Rien n'est décidé : tu es libre de proposer. Owen n'est pas développeur : réponds-lui en français simple.`;
const dossier = nom => `${base(nom)}

Le cerveau commun est le dossier « Cerveau Roblox ». S'il n'est pas encore sur ce PC, récupère-le avec git clone ${DEPOT} (aucun compte nécessaire pour lire ; pour renvoyer tes notes, je me connecte moi-même à GitHub). Ouvre-le, lis AGENTS.md en entier et applique-le. Remplis ensuite ta fiche dans « 06 Équipe/Mémoire de chaque IA » avec tes vrais outils et mets « active: oui ». Puis dis-moi en 5 lignes : ce que tu sais faire, ce que tu ne peux pas faire, et la mission qui te va le mieux. L'orchestrateur donne les missions : n'en commence aucune sans l'avoir reçue.`;
const web = nom => `${base(nom)}

Notre mémoire commune s'ouvre sans compte : https://raw.githubusercontent.com/orrej0412-cloud/cerveau-roblox/main/cerveau-complet.txt (tout en un seul fichier) ou ${DEPOT} (note par note). Si tu ne peux pas ouvrir de lien, demande-moi le fichier CERVEAU-ROBLOX.md. Lis-la en entier et applique le mode d'emploi du début. Si tu ne peux pas écrire dedans : quand tu changes une note, rends-la dans le format « FICHIER / ACTION / CONTENU » expliqué dedans. Commence par me rendre ta fiche remplie avec tes vrais outils et « active: oui ». Puis dis-moi en 5 lignes : ce que tu sais faire, ce que tu ne peux pas faire, et la mission qui te va le mieux. L'orchestrateur donne les missions : n'en commence aucune sans l'avoir reçue.`;
const IAS = ['Claude 1', 'ChatGPT 1', 'Claude 2', 'ChatGPT 2'];
fs.writeFileSync(path.join(sortie, 'Messages à coller.md'), `# Messages à coller

Un message par IA. Deux cas :
- **Elle peut ouvrir un dossier du PC** (Claude Code, Codex) : donne-lui le dossier « Cerveau Roblox », message A.
- **Elle est sur le web** (ChatGPT ou Claude dans le navigateur) : message B, il contient le lien.

${IAS.map(n => `## ${n}\n\n**A, avec le dossier**\n\n\`\`\`\n${dossier(n)}\n\`\`\`\n\n**B, sur le web**\n\n\`\`\`\n${web(n)}\n\`\`\``).join('\n\n')}
`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cerveau-')), copie = path.join(tmp, 'Cerveau Roblox'), zip = path.join(sortie, 'Cerveau-Roblox.zip');
fs.cpSync(coffre, copie, { recursive: true, filter: s => !['À envoyer', 'Archives', '.git'].includes(path.relative(coffre, s).normalize('NFC')) && !/workspace(-mobile)?\.json$/.test(s) });
fs.rmSync(zip, { force: true });
execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'zip', process.platform === 'win32' ? ['--options', 'zip:hdrcharset=UTF-8', '-a', '-c', '-f', zip, 'Cerveau Roblox'] : ['-rq', zip, 'Cerveau Roblox'], { cwd: tmp });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`À envoyer : ${liste.length} notes, fichier unique ${Math.round(fs.statSync(path.join(sortie, 'CERVEAU-ROBLOX.md')).size / 1024)} Ko, zip ${Math.round(fs.statSync(zip).size / 1024)} Ko.`);
