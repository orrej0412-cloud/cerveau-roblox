// L'orchestrateur : distribue les missions, repère les conflits, relance, fait contrôler, écrit le rapport du jour.
// Aucune IA dedans, donc gratuit. Il ne réveille personne et ne publie rien : il écrit seulement dans 06 Équipe.
// Usage : node outils/orchestrateur.mjs            (ou double-clic sur « Lancer l'orchestrateur.cmd », sur UN SEUL PC)
//         node outils/orchestrateur.mjs --essai    (montre ce qu'il ferait, sans rien écrire)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url)), coffre = path.join(ici, '..'), eq = path.join(coffre, '06 Équipe');
const ESSAI = process.argv.includes('--essai');
const R = JSON.parse(fs.readFileSync(path.join(ici, 'reglages.json'), 'utf8'));
const deux = n => String(n).padStart(2, '0'), now = new Date();
const jour = `${now.getFullYear()}-${deux(now.getMonth() + 1)}-${deux(now.getDate())}`, maintenant = `${jour} ${deux(now.getHours())}:${deux(now.getMinutes())}`;
const ecrire = (f, t) => { if (ESSAI) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t, 'utf8') };
const alertes = [], faits = [];

// ---------- Fiches : des champs « nom: valeur » entre deux lignes --- ----------
function fiches(dossier) {
  const d = path.join(eq, dossier); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(f => f.endsWith('.md')).sort().map(f => {
    const brut = fs.readFileSync(path.join(d, f), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), m = /^---\n([\s\S]*?)\n---\n/.exec(brut), c = {};
    if (!m) { alertes.push(`« ${f} » n'a pas de champs en haut : fiche ignorée.`); return null }
    for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) c[l.slice(0, i).trim()] = l.slice(i + 1).trim() }
    return { f: path.join(d, f), nom: path.basename(f, '.md').normalize('NFC'), c, corps: brut.slice(m[0].length), avant: JSON.stringify(c) };
  }).filter(Boolean);
}
const sauver = x => { if (JSON.stringify(x.c) !== x.avant) ecrire(x.f, `---\n${Object.entries(x.c).map(([k, v]) => `${k}: ${v}`.trimEnd()).join('\n')}\n---\n${x.corps}`) };
const listeDe = s => (s || '').split(',').map(v => v.trim()).filter(Boolean);
const age = s => { const d = new Date((s || '').replace(' ', 'T')); return isNaN(d) ? null : (now - d) / 36e5 };

const ias = fiches('Mémoire de chaque IA'), missions = fiches('Missions'), messages = fiches('Messages');
const actives = ias.filter(i => i.c.active === 'oui'), parId = {};
for (const m of missions) {
  if (!m.c.mission || parId[m.c.mission]) alertes.push(`« ${m.nom} » : numéro de mission absent ou déjà pris.`); else parId[m.c.mission] = m;
  if (m.c.ia && !ias.some(i => i.nom === m.c.ia)) alertes.push(`« ${m.nom} » est donnée à « ${m.c.ia} », qui n'a pas de fiche.`);
}
const STATUTS = ['attend-owen', 'a-faire', 'attribuee', 'en-cours', 'a-controler', 'terminee', 'echouee', 'bloquee'];
for (const m of missions) if (!STATUTS.includes(m.c.statut)) alertes.push(`« ${m.nom} » : statut « ${m.c.statut || 'vide'} » inconnu.`);
const poser = (m, statut, quoi) => { m.c.statut = statut; m.c.maj = maintenant; faits.push(`${m.c.mission} : ${quoi}`) };

// Un message par sujet : tant qu'il n'est pas traité, il n'est pas envoyé deux fois.
function message(pour, m, sujet, texte) {
  const nom = `Orchestrateur vers ${pour} - ${m.c.mission} ${sujet}`; if (!pour || messages.some(x => x.nom === nom)) return;
  const c = { de: 'Orchestrateur', pour, statut: 'non-lu', date: maintenant }, corps = `# ${nom}\n\n${texte}\n\nMission : [[${m.nom}]]\n\nVoir : [[Messagerie]]\n`, f = path.join(eq, 'Messages', nom + '.md');
  messages.push({ f, nom, c, corps, avant: JSON.stringify(c) }); ecrire(f, `---\n${Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${corps}`);
}

// ---------- 1. Échecs, retards et contrôles ----------
function rater(m, raison) {
  m.c.essais = String((+m.c.essais || 0) + 1); m.c.verdict = '';
  if (+m.c.essais >= (+m.c.essais_max || R.essaisMax)) { m.c.raison = `${raison} (${m.c.essais} essais)`; poser(m, 'bloquee', `arrêtée après ${m.c.essais} essais, Owen décide`) }
  else { poser(m, 'attribuee', `relancée, ${raison} (essai ${+m.c.essais + 1})`); message(m.c.ia, m, `relance ${m.c.essais}`, `La mission revient vers toi : ${raison}. Lis les remarques dans la mission avant de recommencer. Change de méthode si la première a échoué.`) }
}
for (const m of missions) {
  if (m.c.statut === 'echouee') rater(m, "l'essai a échoué");
  else if (m.c.statut === 'en-cours') { const a = age(m.c.maj); if (a === null) { m.c.maj = maintenant; alertes.push(`${m.c.mission} : date illisible, remise à maintenant.`) } else if (a > R.relanceHeures) rater(m, `aucune nouvelle depuis ${Math.floor(a)} heures`) }
  if (m.c.statut === 'terminee' && (m.c.verdict !== 'go' || !m.c.controleur || m.c.controleur === m.c.ia)) { m.c.verdict = ''; poser(m, 'a-controler', 'déclarée finie sans contrôle, renvoyée au contrôle') }
  if (m.c.statut !== 'a-controler') continue;
  if (m.c.controleur && m.c.controleur === m.c.ia) { m.c.controleur = ''; m.c.verdict = ''; alertes.push(`${m.c.mission} : ${m.c.ia} ne peut pas contrôler son propre travail.`) }
  if (m.c.controleur && m.c.verdict === 'go') { poser(m, 'terminee', `GO de ${m.c.controleur}`); continue }
  if (m.c.controleur && m.c.verdict === 'no-go') { rater(m, `NO-GO de ${m.c.controleur}`); continue }
  if (!m.c.controleur || !actives.some(i => i.nom === m.c.controleur)) {
    const famille = n => (n || '').split(' ')[0], charge = i => missions.filter(o => o.c.controleur === i.nom && o.c.statut === 'a-controler').length;
    const c = actives.filter(i => i.nom !== m.c.ia && listeDe(i.c.competences).includes('controle')).sort((a, b) => (famille(a.nom) === famille(m.c.ia)) - (famille(b.nom) === famille(m.c.ia)) || charge(a) - charge(b))[0];
    if (c) { m.c.controleur = c.nom; m.c.maj = maintenant; faits.push(`${m.c.mission} : contrôle confié à ${c.nom}`); message(c.nom, m, `contrôle ${(+m.c.essais || 0) + 1}`, 'Ouvre le vrai travail, réponds aux [[Questions du contrôleur]], puis écris `verdict: go` ou `verdict: no-go` dans la mission, avec tes raisons.') }
    else alertes.push(`${m.c.mission} attend un contrôle, mais aucune autre IA n'est connectée.`);
  }
}

// ---------- 2. Conflits ----------
const occupe = m => ['attribuee', 'en-cours', 'a-controler'].includes(m.c.statut), zones = m => listeDe(m.c.zones).map(z => z.toLowerCase());
const croise = (a, b) => zones(a).find(x => zones(b).some(y => x === y || x.startsWith(y + '/') || y.startsWith(x + '/')));
const rang = (a, b) => (+a.c.priorite || 9) - (+b.c.priorite || 9) || a.c.mission.localeCompare(b.c.mission);
const triees = missions.filter(m => m.c.mission).sort(rang);
for (const a of triees) for (const b of triees) { if (rang(a, b) >= 0 || !occupe(a) || !occupe(b)) continue; const z = croise(a, b); if (!z) continue;
  const lache = b.c.statut === 'attribuee' ? b : a.c.statut === 'attribuee' ? a : null;
  if (lache) { poser(lache, 'a-faire', `remise en attente, la zone « ${z} » est prise par ${(lache === b ? a : b).c.mission}`) }
  else { alertes.push(`CONFLIT : ${a.c.mission} (${a.c.ia}) et ${b.c.mission} (${b.c.ia}) touchent « ${z} » en même temps.`); for (const [x, y] of [[a, b], [b, a]]) message(x.c.ia, x, `conflit avec ${y.c.mission}`, `${y.c.mission} (${y.c.ia}) touche aussi « ${z} ». Ne modifie plus cette zone avant de vous être mis d'accord par message. La priorité la plus petite passe d'abord.`) } }
(function fouiller(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'outils') continue; const p = path.join(d, e.name); if (e.isDirectory()) { fouiller(p); continue }
  if (!e.name.endsWith('.md')) continue; if (/conflicted copy|sync-conflict|copie en conflit| \(\d+\)\.md$/i.test(e.name)) alertes.push(`Fichier en double : « ${e.name} ». Deux PC l'ont modifié en même temps.`);
  if (/^<{7} /m.test(fs.readFileSync(p, 'utf8'))) alertes.push(`« ${e.name} » contient deux versions mélangées.`) } })(coffre);

// ---------- 3. Distribution ----------
let donnees = missions.filter(m => (m.c.attribuee_le || '').startsWith(jour)).length;
for (const m of triees.filter(m => m.c.statut === 'a-faire')) {
  const manque = listeDe(m.c.depend).filter(d => parId[d]?.c.statut !== 'terminee'); if (manque.length) continue;
  if (!zones(m).length) { alertes.push(`${m.c.mission} n'a pas de zone : je ne la donne pas, je ne pourrais pas voir un conflit.`); continue }
  if (triees.some(o => o !== m && occupe(o) && croise(m, o))) continue;
  const charge = i => missions.filter(o => o.c.ia === i.nom && ['attribuee', 'en-cours'].includes(o.c.statut)).length;
  const capables = actives.filter(i => m.c.ia ? i.nom === m.c.ia : listeDe(i.c.competences).includes(m.c.besoin));
  if (!capables.length) { if (actives.length) alertes.push(m.c.ia ? `${m.c.mission} attend ${m.c.ia}, pas encore connectée.` : `${m.c.mission} : aucune IA connectée ne sait faire « ${m.c.besoin} ».`); continue }
  const i = capables.filter(i => charge(i) < R.missionsParIA).sort((a, b) => charge(a) - charge(b))[0]; if (!i) continue;
  if (donnees >= R.missionsParJour) { alertes.push(`Limite du jour atteinte (${R.missionsParJour} missions) : la suite attend demain.`); break }
  donnees++; m.c.ia = i.nom; m.c.attribuee_le = maintenant; poser(m, 'attribuee', `donnée à ${i.nom}`); message(i.nom, m, 'nouvelle mission', "Lis la mission en entier, passe-la en `en-cours`, et n'ouvre que les zones qu'elle liste.");
}

// ---------- 4. Messages ----------
for (const i of [...ias.map(i => i.nom)]) { const n = messages.filter(x => x.c.de === i && (x.c.date || '').startsWith(jour)).length; if (n > R.messagesParJour) alertes.push(`${i} a envoyé ${n} messages aujourd'hui : discussion qui tourne en rond ?`) }
let ranges = 0; const encore = messages.filter(x => { if (x.c.statut !== 'traite') return true; ranges++; if (!ESSAI) { const d = path.join(coffre, 'Archives', 'Messages'); fs.mkdirSync(d, { recursive: true }); fs.renameSync(x.f, path.join(d, `${maintenant.replace(':', 'h')} ${x.nom}.md`)) } return false });

// ---------- 5. Tableau et rapport ----------
missions.forEach(sauver);
const de = s => triees.filter(m => m.c.statut === s), lien = m => `- [[${m.nom}]]`;
const bloc = (t, l) => l.length ? `**${t}**\n${l.join('\n')}\n\n` : '';
const qui = m => m.c.ia ? `, ${m.c.ia}` : '', prio = m => `, priorité ${m.c.priorite || '?'}`;
const attente = m => { const d = listeDe(m.c.depend).filter(d => parId[d]?.c.statut !== 'terminee'); if (d.length) return `, après ${d.join(' et ')}`; const o = triees.find(o => o !== m && occupe(o) && croise(m, o)); return o ? `, attend la zone de ${o.c.mission}` : '' };
const tableau = bloc('Owen doit décider', de('attend-owen').map(m => lien(m) + prio(m))) + bloc('Bloquées', de('bloquee').map(m => `${lien(m)} : ${m.c.raison || 'raison absente'}`)) +
  bloc('En cours', [...de('en-cours'), ...de('attribuee')].map(m => lien(m) + qui(m) + (m.c.statut === 'attribuee' ? ', pas commencée' : ''))) + bloc('En contrôle', de('a-controler').map(m => `${lien(m)}${qui(m)}, contrôle : ${m.c.controleur || 'personne'}`)) +
  bloc('À faire', de('a-faire').map(m => lien(m) + prio(m) + attente(m))) + bloc('Terminées', de('terminee').map(m => lien(m) + qui(m)));
ecrire(path.join(eq, 'Tableau de missions.md'), `# Tableau de missions\n\nÉcrit par l'[[Orchestrateur]] le ${maintenant} : ne pas modifier à la main. Pour changer une mission, ouvrir sa fiche.\n\n${tableau}Voir : [[Équipe]]\n`);
const total = triees.length, fini = de('terminee').length;
const nonLus = encore.filter(x => x.c.statut === 'non-lu').length;
const rapport = `# Rapport du jour\n\n${maintenant}. ${fini} mission${fini > 1 ? 's' : ''} terminée${fini > 1 ? 's' : ''} sur ${total}. IA connectées : ${actives.map(i => i.nom).join(', ') || 'aucune'}.\n\n` +
  bloc('Tu dois décider', [...de('attend-owen').map(m => `${lien(m)} : ${m.c.raison || 'voir la mission'}`), ...de('bloquee').map(m => `${lien(m)} : ${m.c.raison || 'bloquée'}`)]) +
  bloc('Attention', alertes.map(a => '- ' + a)) + bloc("Ce que l'orchestrateur vient de faire", faits.map(a => '- ' + a)) + bloc('En cours', [...de('en-cours'), ...de('attribuee'), ...de('a-controler')].map(m => lien(m) + qui(m))) +
  `Messages non lus : ${nonLus}. Missions données aujourd'hui : ${donnees} sur ${R.missionsParJour} au plus.\n\nVoir : [[Équipe]]\n`;
ecrire(path.join(eq, 'Rapport du jour.md'), rapport); ecrire(path.join(coffre, 'Archives', 'Rapports', jour + '.md'), rapport);
console.log((ESSAI ? "ESSAI, rien n'est écrit.\n" : '') + rapport.replace(/\*\*|\[\[|\]\]/g, '').replace(/^Voir : .*\n/m, '') + (ranges ? `${ranges} message(s) rangé(s).\n` : ''));
if (!ESSAI) for (const o of ['regenerer-cerveau.mjs', 'exporter.mjs']) execFileSync(process.execPath, [path.join(ici, o)], { stdio: 'inherit' });
