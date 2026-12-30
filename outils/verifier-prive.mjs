// Le dépôt est public : arrête l'envoi si un fichier ressemble à une information privée.
// Usage : node outils/verifier-prive.mjs (lancé tout seul par Synchroniser.cmd et exporter.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const coffre = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HORS = ['.git', 'Archives', 'À envoyer', 'Cerveau.html', 'verifier-prive.mjs'];
const PRIVE = [[/[\w.+-]+@(?!users\.noreply)[\w-]+\.[a-z]{2,}/i, 'adresse e-mail'], [/[A-Z]:[\\/]+Users[\\/]/i, 'dossier personnel'], [/\b(?:sk-|ghp_|github_pat_|xox[bp]-)[\w-]{10,}/, 'clé secrète'], [/\b(?:\d{4}[ -]){3}\d{4}\b/, 'numéro de carte'], [/\b(?:mot de passe|password)\s*[:=]\s*\S+/i, 'mot de passe'], [/(?<!\d)0[67](?:[ .]?\d{2}){4}(?!\d)/, 'numéro de téléphone']];
const fichiers = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => HORS.includes(e.name.normalize('NFC')) || /^workspace/.test(e.name) ? [] : e.isDirectory() ? fichiers(path.join(d, e.name)) : [path.join(d, e.name)]);
const fuites = fichiers(coffre).flatMap(f => { const t = fs.readFileSync(f, 'utf8'); return PRIVE.filter(([r]) => r.test(t)).map(([, q]) => `${path.relative(coffre, f)} : ${q}`); });
if (fuites.length) { console.error('Arrêté : information privée possible.\n' + fuites.join('\n')); process.exit(1); }
console.log('Rien de privé trouvé.');