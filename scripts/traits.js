/*
 * Vérifie qu'aucune épaisseur de trait n'est écrite à la main : bords, cadres et soulignés passent tous par les noms
 * définis en haut de composants.css (--fin, --bord, --couture, --filet, --contour, --fleche, --souligne).
 * Usage : node scripts/traits.js   (ne change rien ; échoue si un trait échappe à la règle)
 */
'use strict';
const fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '..');
const NOMS = ['fin', 'bord', 'couture', 'filet', 'contour', 'fleche', 'souligne'];
/* L'écran d'ouverture est un dessin : son trait se règle comme dans un fichier de icons/doodle. */
const DESSIN = /^#ouverture /;

const EPAISSEUR = /(?<![\w.-])(?:\d*\.?\d*[1-9]\d*(?:px|em|rem|pt)?|thin|medium|thick)(?![\w%.-])/;   // tout sauf 0
const TRAIT = /^(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-width)?|outline(?:-width)?|column-rule(?:-width)?|text-decoration(?:-thickness)?|-webkit-text-stroke(?:-width)?|stroke-width)$/;
const STYLE = /\b(?:solid|dashed|dotted|double)\b/;

/* Une déclaration « nom: valeur » est-elle un trait dessiné à la main ? */
function ecart(nom, valeur, regle) {
  const v = valeur.replace(/var\([^()]*\)/g, 'VAR');
  if (nom.startsWith('--')) return STYLE.test(v) && EPAISSEUR.test(v) || NOMS.includes(nom.slice(2));   // un nouveau nom, ou un nom de la liste redéfini ailleurs
  if (/^box-shadow$/.test(nom)) return /(?:^|,|\s)0 0 0 \.?[\d.]*[1-9]/.test(v) && !/scotch-bord/.test(valeur);   // un anneau est un bord déguisé ; celui du scotch est une texture
  if (!TRAIT.test(nom) || nom === 'stroke-width' && DESSIN.test(regle)) return false;
  if (EPAISSEUR.test(v)) return true;
  return /^(?:border|outline)/.test(nom) && STYLE.test(v) && !/VAR (?:solid|dashed)/.test(v) && !/border-width:/.test(regle);   // « solid » sans épaisseur : le navigateur en met 3 px
}

const ecarts = [];
const noter = (f, texte, i, d) => ecarts.push(`${f}:${texte.slice(0, i).split('\n').length}  ${d.trim().slice(0, 90)}`);
for (const f of fs.readdirSync(racine).filter(x => /\.(css|js|html)$/.test(x) && x !== 'sw.js')) {
  const s = fs.readFileSync(path.join(racine, f), 'utf8');
  /* CSS : les commentaires et les images sont blanchis, pour garder les numéros de ligne. */
  const blanc = t => t.replace(/[^\n]/g, ' ');
  if (f.endsWith('.css')) {
    const t = s.replace(/\/\*[\s\S]*?\*\//g, blanc).replace(/url\("[^"]*"\)/g, blanc);
    for (const r of t.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const sel = r[1].trim(), debut = r.index + r[1].length + 1;
      for (const d of r[2].matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) {
        if (f === 'composants.css' && sel === ':root' && NOMS.includes(d[1].slice(2))) continue;   // la définition elle-même
        if (ecart(d[1], d[2], sel + ' ' + r[2])) noter(f, t, debut + d.index, `${sel} { ${d[0]} }`);
      }
    }
  } else {
    /* Pages et scripts : les styles écrits dans le HTML, ou posés sur un élément. */
    for (const a of s.matchAll(/style="([^"]*)"/g)) for (const d of a[1].matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) if (ecart(d[1], d[2], a[1])) noter(f, s, a.index, d[0]);
    for (const d of s.matchAll(/(?:\.style\.|[{,]\s*)(border\w*|outline\w*)\s*[=:]\s*['"`]([^'"`]*)['"`]/g))
      if (!/Radius|Offset|Color/.test(d[1]) && EPAISSEUR.test(d[2])) noter(f, s, d.index, d[0]);
  }
}
if (ecarts.length) { console.log('Épaisseurs écrites à la main (utiliser --bord, --couture, --filet…) :\n  ' + ecarts.join('\n  ')); process.exit(1); }
console.log('Traits : tous passent par les noms communs.');
