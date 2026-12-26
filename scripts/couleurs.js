/*
 * Reporte les couleurs de couleurs.css là où le CSS ne peut pas aller : dessins SVG (et dessins.css, qui les réunit), index.html (barre d'état, écran d'ouverture) et manifeste.
 * Usage : node scripts/couleurs.js          (écrit les fichiers)
 *         node scripts/couleurs.js --verif  (ne change rien ; échoue si un fichier est en retard, ou si une couleur est écrite ailleurs)
 */
'use strict';
const fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '..'), lire = f => fs.readFileSync(path.join(racine, f), 'utf8');
const verif = process.argv.includes('--verif'), retards = [];
const ecrire = (f, avant, apres) => { if (avant === apres) return; retards.push(f); if (!verif) fs.writeFileSync(path.join(racine, f), apres); };

const noms = {};
for (const [, nom, clair, sombre, seul] of lire('couleurs.css').matchAll(/--([\w-]+):(?:light-dark\((#\w+),(#\w+)\)|(#\w+))[;\s]/g)) noms[nom] = [clair || seul, sombre || seul];
const valeur = (nom, nuit, f) => { if (!noms[nom]) throw Error(`${f} : la couleur --${nom} n'existe pas dans couleurs.css`); return noms[nom][nuit ? 1 : 0]; };

/* Dans un dessin, chaque couleur s'écrit var(--son-nom,#valeur) : on ne touche qu'à la valeur. */
for (const f of fs.readdirSync(path.join(racine, 'icons/doodle'))) {
  const g = 'icons/doodle/' + f, s = lire(g), nuit = f.endsWith('-creme.svg');
  ecrire(g, s, s.replace(/var\(--(dessin-[\w-]+),#\w+\)/g, (_, n) => `var(--${n},${valeur(n, nuit, g)})`));
}
/* dessins.css : les dessins dont le style se sert, écrits dans la feuille de style. Un fichier à part serait redemandé à chaque fois
 * qu'un écran se réaffiche, et l'image clignoterait. Le bloc html::after les garde tous prêts, même ceux qu'on ne voit pas encore. */
const servis = [...new Set(fs.readdirSync(racine).filter(x => /\.css$/.test(x) && x !== 'dessins.css').flatMap(f => [...lire(f).matchAll(/var\(--d-([\w-]+)\)/g)].map(m => m[1])))].sort();
const enTexte = n => lire(`icons/doodle/${n}.svg`).trim().replace(/\s*\n\s*/g, ' ').replace(/"/g, "'").replace(/[%#<>]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
ecrire('dessins.css', fs.existsSync(path.join(racine, 'dessins.css')) ? lire('dessins.css') : '', `/* Fabriqué par scripts/couleurs.js à partir de icons/doodle/ : ne pas modifier à la main. */
:root{
${servis.map(n => `  --d-${n}:url("data:image/svg+xml,${enTexte(n)}");`).join('\n')}
}
html::after{content:"";position:fixed;z-index:-1;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;background:${servis.map(n => `var(--d-${n})`).join(',')}}
`);
let s = lire('index.html');
ecrire('index.html', s, s.replace(/(<meta name="theme-color" content=")#\w+(" media="\(prefers-color-scheme: (light|dark)\)">)/g, (_, a, b, m) => a + valeur('bandeau', m === 'dark', 'index.html') + b));
s = lire('manifest.webmanifest');
ecrire('manifest.webmanifest', s, s.replace(/("background_color": ")#\w+/, (_, a) => a + valeur('fond', false)).replace(/("theme_color": ")#\w+/, (_, a) => a + valeur('bandeau', false)));

/* Une couleur écrite en dehors de couleurs.css échapperait au prochain changement. (%23 : les masques, dont la couleur ne se voit pas.) */
const perdues = [];
for (const f of fs.readdirSync(racine).filter(x => /\.(css|js)$/.test(x) && x !== 'couleurs.css' && x !== 'dessins.css'))
  lire(f).split('\n').forEach((l, i) => { const c = l.match(/(?<![&\w'"(])#[0-9a-f]{3,8}\b(?=[\s;,)'"}!]|$)|(?<=[:( ,'"])#[0-9a-f]{6}\b|rgba?\(/i); if (c) perdues.push(`${f}:${i + 1}  ${c[0]}`); });
if (perdues.length) console.log('Couleurs écrites en dehors de couleurs.css :\n  ' + perdues.join('\n  '));
console.log(retards.length ? (verif ? 'En retard : ' : 'Mis à jour : ') + retards.join(', ') : 'Dessins, index.html et manifeste : à jour.');
if (verif && (retards.length || perdues.length)) process.exit(1);
