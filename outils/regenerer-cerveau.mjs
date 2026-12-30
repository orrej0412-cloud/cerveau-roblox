// Refait Cerveau.html à partir des notes du coffre.
// Usage : node outils/regenerer-cerveau.mjs            (ou double-clic sur « Ouvrir le cerveau Roblox.cmd »)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const coffre = path.join(ici, '..');
const EXCLUS = new Set(['CLAUDE.md', 'AGENTS.md', 'README.md']);            // consignes pour les agents, pas une note
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function fichiers(dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(e => {
    if (e.name.startsWith('.') || ['outils', 'Archives', 'À envoyer'].includes(e.name.normalize('NFC'))) return [];
    const p = path.join(dossier, e.name);
    return e.isDirectory() ? fichiers(p) : e.name.endsWith('.md') && !EXCLUS.has(e.name) ? [p] : [];
  });
}

const notes = {}, groupes = { '00': 'Accueil' }, echeances = [], alertes = [];
for (const f of fichiers(coffre).sort((a, b) => a.localeCompare(b, 'fr'))) {
  const nom = path.basename(f, '.md').normalize('NFC');
  const dossiers = path.relative(coffre, f).split(path.sep).slice(0, -1);
  const brut = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  if (notes[nom]) { alertes.push(`Deux notes ont le même nom : « ${nom} ». Seule la première est affichée.`); continue; }
  const m = /^(\d\d) (.+)$/.exec(dossiers[0] || '');
  if (m) groupes[m[1]] = m[2];
  const liens = [...new Set([...brut.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)].map(x => x[1].trim().normalize('NFC')))].filter(l => l !== nom);
  const parent = /^Voir : \[\[([^\]|#]+)/m.exec(brut);
  const texte = brut.replace(/^# .*\n/, '').replace(/^## (Liens|Notes)\n[\s\S]*?(?=^## |$(?![\s\S]))/gm, '').replace(/^Voir : .*$/gm, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1').replace(/^> \[!\w+\]\s*/gm, '').replace(/^> ?/gm, '')
    .replace(/^#+ /gm, '').replace(/\*\*|`/g, '').replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2').replace(/\n{3,}/g, '\n\n').trim();
  notes[nom] = { g: m ? m[1] : '00', hub: dossiers.length < 2 ? 1 : 0, p: parent ? parent[1].trim().normalize('NFC') : '', t: texte, l: liens, c: Math.round(Math.min(fs.statSync(f).birthtimeMs, fs.statSync(f).mtimeMs) / 6e4) };
  // une ligne « > [!warning] … 7 janvier 2027 … » devient un rappel sur l'écran d'accueil
  for (const [, ligne] of brut.matchAll(/^> \[!warning\]\s*(.+)$/gm)) {
    const d = new RegExp(`(\\d{1,2})(?:er)? (${MOIS.join('|')}) (\\d{4})`).exec(ligne);
    if (d) echeances.push({ n: nom, t: ligne.replace(/\*\*|\[\[|\]\]/g, ''), d: [+d[3], MOIS.indexOf(d[2]), +d[1]] });
  }
}
let nbLiens = 0;
for (const [nom, n] of Object.entries(notes)) {
  for (const l of n.l) if (!notes[l] && l !== 'AGENTS') alertes.push(`« ${nom} » pointe vers « ${l} », qui n'existe pas.`);
  n.l = n.l.filter(l => notes[l]);
  if (!notes[n.p]) n.p = '';
  if (nom !== 'Accueil' && !n.l.length && !Object.values(notes).some(o => o.l.includes(nom))) alertes.push(`« ${nom} » n'est reliée à rien.`);
}
const paires = new Set();
for (const [a, n] of Object.entries(notes)) for (const b of n.l) paires.add([a, b].sort().join('|'));
nbLiens = paires.size;

// ---------- Chaque point de la carte est un morceau de note ----------
// s : les phrases d'une note. w : ses mots qui comptent [mot, n° de phrase]. idees : les mots qui reviennent dans plusieurs notes.
// Un mot banal devient une idée ? L'ajouter à outils/mots-vides.txt.
const VIDES = new Set(fs.readFileSync(path.join(ici, 'mots-vides.txt'), 'utf8').split(/\s+/).filter(Boolean));
const base = m => { const b = m.toLowerCase().replace(/^(?:l|d|j|n|s|c|m|t|qu)['’]/, ''); return b.length > 4 ? b.replace(/(?<=eau|eu)x$|(?<![sui])s$|(?<=[iu])s$/, '') : b; };
const mentions = {}, formes = {};
for (const [nom, n] of Object.entries(notes)) {
  n.s = (n.t || nom).split(/\n+|(?<=[.!?])\s+/).map(p => p.replace(/^(?:[-*•|]\s*|\d+[.)]\s+)+/, '').trim()).filter(p => p.length > 2);
  if (!n.s.length) n.s = [nom];
  n.w = [];
  n.s.forEach((p, i) => { for (const [mot] of (i ? p : nom + ' ' + p).matchAll(/[\p{L}][\p{L}'’-]{2,}/gu)) { const b = base(mot); if (b.length < 4 || VIDES.has(b) || VIDES.has(mot.toLowerCase())) continue;
    if (!n.w.some(q => q[0] === b && q[1] === i)) n.w.push([b, i]); (mentions[b] ||= []).push([nom, i]); (formes[b] ||= {})[mot] = (formes[b][mot] || 0) + 1; } });
}
const MAX = 90, nbNotes = o => new Set(o.map(q => q[0])).size;
const idees = Object.entries(mentions).filter(([, o]) => nbNotes(o) >= 3).sort((a, b) => nbNotes(b[1]) - nbNotes(a[1]) || a[0].localeCompare(b[0], 'fr')).slice(0, MAX)
  .map(([b, o]) => ({ b, m: Object.entries(formes[b]).filter(([k]) => k === k.toLowerCase() || !formes[b][k.toLowerCase()]).sort((x, y) => y[1] - x[1])[0][0].replace(/^(?:l|d|j|n|s|c|m|t|qu)['’]/i, ''), o: o.filter((q, i) => o.findIndex(r => r[0] === q[0] && r[1] === q[1]) === i) }));

const now = new Date();
const resume = (notes['Rapport du jour']?.t || '').split(/\n\n/)[0].replace(/^[\d-]+ [\d:]+\. /, '');
const donnees = { resume, notes, idees, groupes, echeances, liens: nbLiens, maj: `${now.getDate()} ${MOIS[now.getMonth()]} à ${now.getHours()} h ${String(now.getMinutes()).padStart(2, '0')}` };
const modele = fs.readFileSync(path.join(ici, 'cerveau-modele.html'), 'utf8');
if (!modele.includes('/*DONNEES*/')) throw new Error('Le modèle cerveau-modele.html est abîmé : repère /*DONNEES*/ introuvable.');
const page = modele.replace('/*DONNEES*/', () => JSON.stringify(donnees).replace(/</g, '\\u003c'));
const sortie = path.join(coffre, 'Cerveau.html');
fs.writeFileSync(sortie + '.tmp', page, 'utf8');
fs.renameSync(sortie + '.tmp', sortie);
console.log(`Cerveau refait : ${Object.keys(notes).length} notes, ${nbLiens} liens, ${idees.length} idées.`);
if (process.argv.includes('--idees')) console.log(idees.map(i => i.m + ' ' + nbNotes(i.o)).join(', '));
for (const a of alertes) console.log('A verifier : ' + a);
