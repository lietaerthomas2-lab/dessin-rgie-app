// Génère les symboles du « Tableau 2.23 — Symboles graphiques » du RGIE (livre 1, partie 2, chap. 2.13).
// Usage : node packages/symbols/outils/generer-tableau-2-23.mjs
// Écrit data/<id>.json, svg/<id>.svg et (si le symbole a un rôle) svg-uni/<id>.svg.
// Les symboles déjà dessinés à la main (sans la marque "source") ne sont jamais écrasés.
// Pour corriger un dessin : modifier ici puis relancer le script (les fichiers générés sont écrasés).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'RGIE livre 1, tableau 2.23';
const n = (v) => String(Math.round(v * 100) / 100);

// ---------- petites briques de dessin (repère 200 × 200, centre 100,100) ----------
const L = (x1, y1, x2, y2) => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"/>`;
const C = (cx, cy, r, plein = false) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${plein ? ' fill="currentColor"' : ''}/>`;
const R = (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/>`;
const P = (d, plein = false) => `<path d="${d}"${plein ? ' fill="currentColor"' : ''}/>`;
const E = (cx, cy, rx, ry) => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
const T = (txt, x, y, taille = 40) =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${taille}" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="currentColor" stroke="none">${txt}</text>`;
const croix = (cx, cy, r) => L(cx - r, cy - r, cx + r, cy + r) + L(cx + r, cy - r, cx - r, cy + r);
const lampe = (cx, cy, r) => C(cx, cy, r) + croix(cx, cy, r * 0.7);
const pointe = (x, y, dx, dy) => {
  // petite flèche pleine dirigée selon (dx, dy), pointe en (x, y)
  const l = Math.hypot(dx, dy);
  const ux = dx / l, uy = dy / l;
  const bx = x - ux * 20, by = y - uy * 20;
  return P(`M${n(x)} ${n(y)} L${n(bx - uy * 9)} ${n(by + ux * 9)} L${n(bx + uy * 9)} ${n(by - ux * 9)} Z`, true);
};
const sinus = (x, y, w, h) => P(`M${n(x)} ${n(y)} C${n(x)} ${n(y - h)} ${n(x + w / 2)} ${n(y - h)} ${n(x + w / 2)} ${n(y)} C${n(x + w / 2)} ${n(y + h)} ${n(x + w)} ${n(y + h)} ${n(x + w)} ${n(y)}`);
const continu = (x, y, w) => L(x, y, x + w, y) + L(x, y + 12, x + w * 0.3, y + 12) + L(x + w * 0.4, y + 12, x + w * 0.7, y + 12) + L(x + w * 0.8, y + 12, x + w, y + 12);

// ---------- interrupteurs : rond en bas à gauche, tige oblique, traits de pôles ----------
function interrupteur({ cx = 75, cy = 140, r = 18, poles = 1, longueur = 78 }) {
  const dx = 0.45, dy = -0.89;
  const sx = cx + r * dx, sy = cy + r * dy;
  const ex = cx + longueur * dx, ey = cy + longueur * dy;
  let s = C(cx, cy, r) + L(sx, sy, ex, ey);
  for (let k = 0; k < poles; k++) {
    const px = ex - k * 15 * dx, py = ey - k * 15 * dy;
    s += L(px, py, px + 22, py - 12);
  }
  return { svg: s, pivot: { cx, cy, r }, ex, ey, dx, dy };
}

// ---------- prises : fil qui arrive du mur (bas), cuvette ouverte vers la pièce ----------
const cuvette = P('M58 100 A42 42 0 0 0 142 100');
const filPrise = L(100, 190, 100, 142);
const prise = (extra = '', corps = cuvette) => filPrise + corps + extra;

// ---------- liste des symboles ----------
// role : 'charge' | 'commande' → présent dans l'unifilaire ; rot : rotation du dessin dans l'unifilaire
const defs = [];
const ajouter = (d) => defs.push(d);

// A. Généralités
ajouter({ id: 'courant-continu', nom: 'Courant continu', cat: 'généralités', h: 0, svg: L(20, 100, 180, 100) });
ajouter({ id: 'courant-alternatif', nom: 'Courant alternatif (général)', cat: 'généralités', h: 0, svg: sinus(25, 100, 150, 45) });
ajouter({ id: 'courant-alternatif-monophase', nom: 'Courant alternatif monophasé', cat: 'généralités', h: 0, svg: T('1', 35, 120, 60) + sinus(60, 100, 120, 40) });
ajouter({ id: 'courant-alternatif-triphase', nom: 'Courant alternatif triphasé', cat: 'généralités', h: 0, svg: T('3', 35, 120, 60) + sinus(60, 100, 120, 40) });

// B. Appareillages
ajouter({ id: 'tableau-repartition', nom: 'Tableau de répartition et de manœuvre', cat: 'appareillage', h: 150, svg: R(20, 75, 160, 50), desc: 'Représentation générale d’un tableau.' });
ajouter({
  id: 'tableau-repartition-5-canalisations',
  nom: 'Tableau avec 5 canalisations',
  cat: 'appareillage',
  h: 150,
  svg: R(20, 110, 160, 50) + [35, 67, 100, 133, 165].map((x) => L(x, 50, x, 110)).join(''),
});
ajouter({ id: 'boite', nom: 'Boîte (symbole général)', cat: 'appareillage', h: 30, svg: C(100, 100, 70) });
ajouter({ id: 'boite-derivation', nom: 'Boîte de connexion, de dérivation', cat: 'appareillage', h: 30, svg: C(100, 100, 70) + C(100, 100, 28, true), desc: 'Boîte de connexion, de dérivation, de raccordement.' });
ajouter({ id: 'coffret-branchement', nom: 'Coffret de branchement', cat: 'appareillage', h: 100, svg: R(25, 80, 150, 40) + L(10, 100, 190, 100) + C(100, 100, 8, true) });
ajouter({ id: 'sectionneur-terre', nom: 'Sectionneur de terre', cat: 'appareillage', h: 100, svg: L(10, 100, 55, 100) + L(55, 70, 55, 130) + L(72, 70, 72, 130) + L(72, 100, 128, 100) + L(128, 70, 128, 130) + L(145, 70, 145, 130) + L(145, 100, 190, 100) });

// C. Canalisations
const trait = L(10, 100, 190, 100);
ajouter({ id: 'canalisation', nom: 'Canalisation électrique', cat: 'canalisations', h: 0, svg: trait, desc: 'Symbole général.' });
ajouter({ id: 'canalisation-souterraine', nom: 'Canalisation souterraine', cat: 'canalisations', h: 0, svg: L(10, 140, 190, 140) + L(100, 35, 100, 70) + L(65, 70, 135, 70) + L(78, 85, 122, 85) + L(90, 100, 110, 100) });
ajouter({ id: 'canalisation-aerienne', nom: 'Canalisation aérienne', cat: 'canalisations', h: 0, svg: trait + C(100, 100, 16) });
ajouter({ id: 'canalisation-conduit', nom: 'Canalisation dans un conduit', cat: 'canalisations', h: 0, svg: L(10, 140, 190, 140) + E(100, 100, 14, 22) });
ajouter({ id: 'canalisation-faisceau-6-conduits', nom: 'Faisceau de six conduits', cat: 'canalisations', h: 0, svg: L(10, 140, 190, 140) + C(95, 105, 14) + L(105, 95, 135, 65) + T('6', 150, 70, 36) });
const encastre = (x) => P(`M${x - 18} 130 V100 H${x + 18} V130 M${x} 100 V130`);
ajouter({ id: 'canalisation-encastree', nom: 'Canalisation encastrée dans une paroi', cat: 'canalisations', h: 0, svg: L(10, 130, 190, 130) + encastre(55) + encastre(145) });
ajouter({ id: 'canalisation-apparente', nom: 'Canalisation apparente sur une paroi', cat: 'canalisations', h: 0, svg: L(10, 80, 190, 80) + encastre(55).replace(/130/g, '150').replace(/100/g, '120') + encastre(145).replace(/130/g, '150').replace(/100/g, '120') });
ajouter({ id: 'canalisation-conduit-encastre', nom: 'Canalisation dans un conduit encastré', cat: 'canalisations', h: 0, svg: L(10, 130, 190, 130) + encastre(50) + E(150, 95, 14, 22) });
ajouter({ id: 'canalisations-2', nom: 'Deux canalisations', cat: 'canalisations', h: 0, svg: trait + L(94, 70, 94, 130) + L(106, 70, 106, 130) });
ajouter({ id: 'canalisations-n', nom: 'n canalisations', cat: 'canalisations', h: 0, svg: trait + L(100, 100, 100, 60) + T('n', 100, 50, 34) });
ajouter({ id: 'canalisation-3-conducteurs', nom: 'Canalisation à 3 conducteurs', cat: 'canalisations', h: 0, svg: trait + [78, 100, 122].map((x) => L(x - 10, 120, x + 10, 80)).join('') });
ajouter({ id: 'canalisation-n-conducteurs', nom: 'Canalisation à n conducteurs', cat: 'canalisations', h: 0, svg: trait + L(90, 122, 110, 78) + T('n', 130, 78, 34), desc: 'n donne toujours le nombre total de conducteurs de la canalisation.' });

// D. Dispositifs de protection
const fusible = R(65, 78, 70, 44) + L(10, 100, 65, 100) + L(135, 100, 190, 100) + L(65, 100, 135, 100);
ajouter({ id: 'coupe-circuit-fusible', nom: 'Coupe-circuit à fusible', cat: 'protection', h: 150, svg: fusible });
ajouter({ id: 'coupe-circuit-fusible-16a-gg', nom: 'Coupe-circuit à fusible 16 A gG', cat: 'protection', h: 150, svg: fusible.replace(/y1="100"/g, 'y1="85"').replace(/y2="100"/g, 'y2="85"') + T('gG 16A', 100, 160, 34) });
ajouter({ id: 'disjoncteur', nom: 'Disjoncteur', cat: 'protection', h: 150, svg: L(100, 15, 100, 75) + L(100, 185, 100, 120) + L(100, 120, 72, 70) + croix(64, 62, 9) });
ajouter({ id: 'petit-disjoncteur-c20', nom: 'Petit disjoncteur 20 A courbe C', cat: 'protection', h: 150, svg: L(70, 15, 70, 70) + L(70, 185, 70, 120) + L(70, 120, 45, 75) + C(70, 124, 7, true) + T('C20', 135, 110, 36) });
ajouter({ id: 'differentiel-40a-300ma', nom: 'Différentiel 40 A / 300 mA type A', cat: 'protection', h: 150, svg: L(55, 15, 55, 70) + L(55, 185, 55, 120) + L(55, 120, 30, 75) + C(55, 124, 7, true) + T('40/0.3A', 135, 100, 30) + T('type A', 135, 135, 30) });
ajouter({ id: 'disjoncteur-m2-o', nom: 'Disjoncteur tripolaire M₂ + O', cat: 'protection', h: 150, svg: L(55, 15, 55, 70) + L(55, 185, 55, 120) + L(55, 120, 30, 75) + croix(25, 67, 8) + T('M₂ + O', 135, 125, 36), desc: 'Deux déclencheurs à maximum de courant et un à manque de tension.' });

// E. Interrupteurs
const sw = (opts = {}) => interrupteur(opts);
const cmd = (id, nom, f, extra = {}) => {
  const base = f();
  ajouter({ id, nom, cat: 'commandes', h: 110, mur: 'bas', role: 'commande', ...extra, svg: base.svg, pivot: base.pivot });
};
cmd('interrupteur-lampe-temoin', 'Interrupteur à lampe témoin', () => {
  const s = sw({ cy: 125 });
  return { ...s, svg: s.svg + lampe(75, 170, 13) };
}, { desc: 'La lampe brille toujours et sert à retrouver l’interrupteur dans l’obscurité.' });
cmd('interrupteur-ouverture-retardee', 'Interrupteur à ouverture retardée', () => {
  const s = sw({});
  return { ...s, svg: s.svg + T('t', s.ex + 12, s.ey + 40, 34) };
});
cmd('interrupteur-bipolaire', 'Interrupteur bipolaire', () => sw({ poles: 2 }));
cmd('interrupteur-tripolaire', 'Interrupteur tripolaire', () => sw({ poles: 3 }));
cmd('commutateur-double-allumage', 'Commutateur (double allumage)', () => {
  const cx = 100, cy = 150, r = 18;
  const s = C(cx, cy, r) + L(cx - 8, cy - 16, cx - 40, cy - 82) + L(cx - 40, cy - 82, cx - 62, cy - 92) + L(cx + 8, cy - 16, cx + 40, cy - 82) + L(cx + 40, cy - 82, cx + 62, cy - 92);
  return { svg: s, pivot: { cx, cy, r } };
}, { desc: 'Établit ou interrompt séparément deux circuits d’un seul endroit.' });
cmd('interrupteur-bipolaire-va-et-vient', 'Interrupteur bipolaire va-et-vient', () => {
  const s = sw({ cy: 130, poles: 2 });
  return { ...s, svg: s.svg + L(75 - 14, 130 + 12, 75 - 38, 130 + 24) };
});
cmd('commutateur-intermediaire', 'Commutateur intermédiaire', () => {
  const cx = 100, cy = 100, r = 14;
  const bras = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const s = C(cx, cy, r) + bras.map(([sx, sy]) => L(cx + sx * 10, cy + sy * 10, cx + sx * 42, cy + sy * 72) + L(cx + sx * 42, cy + sy * 72, cx + sx * 62, cy + sy * 80)).join('');
  return { svg: s, pivot: { cx, cy, r } };
}, { desc: 'Associé à deux va-et-vient, permet de commander un circuit d’un nombre quelconque d’endroits.' });
cmd('gradateur', 'Gradateur', () => {
  const s = sw({});
  return { ...s, svg: s.svg + P(`M${n(s.ex - 32)} ${n(s.ey + 42)} L${n(s.ex + 18)} ${n(s.ey + 58)} V${n(s.ey + 28)} Z`) };
});
cmd('interrupteur-tirette', 'Interrupteur à tirette', () => {
  const s = sw({});
  return { ...s, svg: s.svg + L(s.ex, s.ey, s.ex, s.ey + 50) + pointe(s.ex, s.ey + 52, 0, 1) };
});
cmd('interrupteur-lampe-signalisation', 'Interrupteur à lampe de signalisation', () => {
  const s = sw({ cx: 110, cy: 140 });
  return { ...s, svg: s.svg + lampe(62, 140, 14) };
}, { desc: 'La lampe brille lorsque l’appareil desservi est en service.' });
cmd('interrupteur-tableau', 'Interrupteur dans un tableau', () => {
  const s = sw({ cx: 78, cy: 130, r: 14, longueur: 62 });
  return { ...s, svg: R(35, 25, 130, 150) + L(35, 160, 165, 160) + s.svg };
}, { desc: 'Interrupteur installé dans un tableau de répartition et de manœuvre.' });
ajouter({ id: 'bouton-poussoir-lampe-temoin', nom: 'Bouton-poussoir à lampe témoin', cat: 'commandes', h: 110, mur: 'bas', role: 'commande', svg: C(100, 100, 60) + lampe(100, 100, 18), pivot: { cx: 100, cy: 100, r: 60 }, desc: 'Pour retrouver le bouton-poussoir dans l’obscurité.' });
ajouter({ id: 'bouton-poussoir-glace', nom: 'Bouton-poussoir à glace à briser', cat: 'commandes', h: 110, mur: 'bas', role: 'commande', svg: C(90, 100, 55) + C(90, 100, 15) + P('M145 50 H170 V150 H145'), pivot: { cx: 90, cy: 100, r: 55 }, desc: 'Bouton-poussoir à accès protégé.' });
ajouter({ id: 'minuterie', nom: 'Minuterie', cat: 'commandes', h: 150, mur: 'bas', svg: R(20, 72, 160, 56) + T('t', 100, 113, 40) });
ajouter({ id: 'interrupteur-horaire', nom: 'Interrupteur horaire', cat: 'commandes', h: 150, mur: 'bas', svg: R(15, 72, 170, 56) + C(50, 100, 18) + L(50, 100, 50, 88) + L(50, 100, 58, 100) + L(85, 106, 105, 106) + L(105, 106, 135, 92) + L(135, 106, 170, 106) });
ajouter({ id: 'telerupteur', nom: 'Télérupteur', cat: 'commandes', h: 150, mur: 'bas', svg: R(20, 72, 160, 56) + P('M35 112 H55 V90') + P('M120 90 V112 H140') });
ajouter({ id: 'thermostat', nom: 'Thermostat', cat: 'commandes', h: 150, mur: 'bas', svg: R(20, 72, 160, 56) + C(100, 100, 20) + L(80, 100, 120, 100) });
ajouter({
  id: 'controleur-ronde',
  nom: 'Contrôleur de ronde, serrure de verrouillage',
  cat: 'commandes',
  h: 110,
  mur: 'bas',
  svg: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M40 40H160V160H40Z M100 62 a20 20 0 1 0 0.01 0 Z M88 96 H112 L122 142 H78 Z"/>',
});
ajouter({
  id: 'detecteur-mouvement',
  nom: 'Détecteur de mouvement',
  cat: 'commandes',
  h: 220,
  mur: 'bas',
  svg: R(55, 25, 90, 150) + L(55, 138, 145, 138) + P('M90 55 Q104 72 90 90') + P('M108 55 Q122 72 108 90') + T('*', 100, 170, 36),
  desc: 'Symbole général. Mentionner la technologie : IR, radar ou combinaison.',
});

// F. Socles de prise de courant
const barrePE = L(50, 100, 150, 100);
const ticEnfant = L(100, 142, 100, 118);
const prisesDefs = [
  ['prise-generale', 'Prise de courant (symbole général)', filPrise + cuvette, 'Socle de prise de courant, symbole général.'],
  ['prise-etanche', 'Prise semi-étanche, étanche ou hermétique', prise(T('h', 160, 70, 50)), 'La lettre h indique une prise hermétique.'],
  ['prise-terre-protection', 'Prise avec contact de protection (terre)', prise(barrePE), 'Socle avec contact pour conducteur de protection.'],
  ['prise-protection-enfant', 'Prise avec protection enfant', prise(L(100, 142, 100, 122) + L(88, 122, 112, 122)), 'Socle de prise de courant avec protection « enfant ».'],
  ['prise-terre-protection-enfant', 'Prise avec terre et protection enfant', prise(barrePE + L(88, 122, 112, 122)), 'Contact de protection et protection « enfant ».'],
  ['prise-interrupteur-bipolaire', 'Prise avec interrupteur bipolaire', prise(L(100, 100, 128, 40) + L(128, 40, 148, 30) + L(118, 58, 138, 48)), ''],
  ['prise-interrupteur-bipolaire-verrouillage', 'Prise avec interrupteur bipolaire de verrouillage', prise(L(100, 100, 128, 40) + L(128, 40, 148, 30) + L(118, 58, 138, 48) + C(100, 100, 9, true)), ''],
  ['prise-transformateur-separation', 'Prise avec transformateur de séparation (rasoir)', prise(C(88, 70, 16) + C(112, 70, 16), P('M58 100 A42 42 0 0 0 142 100')), 'Par exemple : socle de prise de courant pour rasoir.'],
  ['prise-data', 'Prise data', L(100, 190, 100, 95) + P('M55 125 V95 H145 V125'), 'Socle de prise data.'],
];
for (const [id, nom, svg, desc] of prisesDefs) ajouter({ id, nom, cat: 'prises', h: 30, mur: 'bas', role: 'charge', rot: 90, svg, desc: desc || undefined });

// G. Appareils d’éclairage
ajouter({ id: 'point-attente-eclairage', nom: 'Point d’attente d’éclairage avec canalisation', cat: 'éclairage', h: 250, role: 'charge', svg: L(10, 100, 120, 100) + croix(140, 100, 22), lead: 0, desc: 'Représenté avec la canalisation électrique.' });
ajouter({ id: 'eclairage-fluorescent', gauche: 25, nom: 'Appareil à fluorescence', cat: 'éclairage', h: 250, role: 'charge', svg: L(25, 65, 25, 135) + L(175, 65, 175, 135) + L(25, 100, 175, 100), desc: 'Symbole général.' });
ajouter({ id: 'eclairage-fluorescent-3-tubes', gauche: 20, nom: 'Appareil à trois tubes fluorescents', cat: 'éclairage', h: 250, role: 'charge', svg: L(20, 78, 130, 78) + L(20, 100, 130, 100) + L(20, 122, 130, 122) + L(145, 65, 145, 135) + T('3', 175, 100, 40) });
ajouter({ id: 'projecteur', gauche: 38, nom: 'Projecteur', cat: 'éclairage', h: 250, role: 'charge', svg: P('M95 40 A62 62 0 0 0 95 160') + lampe(118, 100, 30), desc: 'Symbole général.' });
ajouter({ id: 'projecteur-faisceau-etroit', gauche: 13, nom: 'Projecteur à faisceau peu divergent', cat: 'éclairage', h: 250, role: 'charge', svg: P('M70 40 A62 62 0 0 0 70 160') + lampe(95, 100, 26) + L(130, 80, 165, 80) + pointe(180, 80, 1, 0) + L(130, 120, 165, 120) + pointe(180, 120, 1, 0) });
ajouter({ id: 'projecteur-faisceau-divergent', gauche: 13, nom: 'Projecteur à faisceau divergent', cat: 'éclairage', h: 250, role: 'charge', svg: P('M70 40 A62 62 0 0 0 70 160') + lampe(95, 100, 26) + L(125, 80, 160, 52) + pointe(175, 40, 1, -0.8) + L(125, 120, 160, 148) + pointe(175, 160, 1, 0.8) });
ajouter({ id: 'luminaire-interrupteur-incorpore', gauche: 40, nom: 'Luminaire avec interrupteur incorporé', cat: 'éclairage', h: 250, role: 'charge', svg: L(55, 55, 145, 145) + L(145, 55, 55, 145) + L(55, 145, 40, 165) + L(40, 165, 40, 165), desc: 'Luminaire avec interrupteur unipolaire incorporé.' });
ajouter({ id: 'eclairage-securite', gauche: 58, nom: 'Éclairage de sécurité (circuit de sécurité)', cat: 'éclairage', h: 250, role: 'charge', svg: croix(100, 100, 42) + C(100, 100, 12, true) });
ajouter({ id: 'bloc-autonome-securite', gauche: 30, nom: 'Bloc autonome d’éclairage de sécurité', cat: 'éclairage', h: 250, role: 'charge', svg: R(30, 30, 140, 140) + croix(100, 100, 42) + C(100, 100, 12, true) });
ajouter({ id: 'appareil-auxiliaire-decharge', gauche: 25, nom: 'Appareil auxiliaire pour lampe à décharge', cat: 'éclairage', h: 250, role: 'charge', svg: R(25, 70, 150, 60) + R(55, 90, 90, 20), desc: 'Uniquement lorsqu’il n’est pas incorporé au luminaire.' });

// Signalisation
const fil = (x) => L(10, 100, x, 100);
const sign = (id, nom, svg, desc) => ajouter({ id, nom, cat: 'signalisation', h: 220, role: 'charge', svg, lead: true, desc });
sign('sonnerie', 'Sonnerie', fil(100) + P('M100 62 V138 Q172 138 172 100 Q172 62 100 62'));
sign('vibreur', 'Vibreur, trembleur', fil(115) + P('M115 70 V130 Q148 130 148 100 Q148 70 115 70'));
sign('trompe', 'Trompe, corne', fil(80) + R(80, 75, 50, 50) + P('M130 100 L170 78 V122 Z'));
sign('sirene', 'Sirène', fil(100) + P('M100 62 L170 100 L100 138 Z'));
ajouter({ id: 'horloge', gauche: 38, nom: 'Horloge', cat: 'signalisation', h: 220, role: 'charge', svg: C(100, 100, 62) + C(100, 100, 8, true) + L(100, 100, 100, 55), desc: undefined });
ajouter({ id: 'horloge-mere', gauche: 32, nom: 'Horloge mère', cat: 'signalisation', h: 220, role: 'charge', svg: C(100, 100, 68) + C(100, 100, 52) + C(100, 100, 6, true) + L(100, 100, 100, 62) + L(100, 100, 120, 100) });
ajouter({ id: 'gache-electrique', gauche: 25, nom: 'Gâche électrique', cat: 'signalisation', h: 110, role: 'charge', svg: P('M25 90 H130 L175 155 H25 Z') + P('M42 128 q7 -24 14 0 q7 -24 14 0 q7 -24 14 0 q7 -24 14 0') + L(100, 50, 100, 90), desc: 'Ouverture et fermeture de porte.' });

// Ventilation, chauffage
ajouter({ id: 'ventilateur', nom: 'Ventilateur', cat: 'ventilation', h: 220, role: 'charge', lead: true, svg: R(85, 65, 90, 70) + C(115, 100, 16) + C(145, 100, 16), desc: 'Représenté avec la canalisation électrique.' });
const lignesV = (x1, x2, y1, y2, pas) => {
  let s = '';
  for (let x = x1; x <= x2; x += pas) s += L(x, y1, x, y2);
  return s;
};
ajouter({ id: 'chauffage', nom: 'Appareil de chauffage', cat: 'chauffage', h: 30, role: 'charge', lead: true, svg: R(85, 55, 90, 90) + lignesV(100, 160, 55, 145, 15) });
ajouter({ id: 'chauffage-accumulation', nom: 'Chauffage à accumulation', cat: 'chauffage', h: 30, role: 'charge', lead: true, svg: R(80, 50, 100, 100) + R(98, 65, 64, 70) + lignesV(110, 150, 65, 135, 10) });
ajouter({ id: 'chauffage-accumulation-ventilateur', nom: 'Chauffage à accumulation avec ventilateur', cat: 'chauffage', h: 30, role: 'charge', lead: true, svg: R(55, 65, 125, 70) + R(65, 80, 55, 40) + lignesV(77, 108, 80, 120, 10) + C(138, 100, 10) + C(158, 100, 10) });
const lignesCercle = (cx, cy, r, pas) => {
  let s = '';
  for (let dx = -r + pas; dx < r - 1; dx += pas) {
    const h = Math.sqrt(r * r - dx * dx);
    s += L(cx + dx, cy - h, cx + dx, cy + h);
  }
  return s;
};
ajouter({ id: 'chauffe-eau', nom: 'Chauffe-eau électrique', cat: 'chauffage', h: 30, svg: C(100, 100, 66) + lignesCercle(100, 100, 66, 14) });
ajouter({ id: 'chauffe-eau-accumulation', nom: 'Chauffe-eau à accumulation', cat: 'chauffage', h: 30, svg: C(100, 100, 68) + C(100, 100, 44) + lignesCercle(100, 100, 44, 12) });

// Appareils électrodomestiques
const app = (id, nom, interieur, extra = {}) => ajouter({ id, nom, cat: 'appareils', h: 90, role: 'charge', lead: true, svg: R(80, 50, 100, 100) + interieur, ...extra });
app('electromenager-fixe', 'Appareil électrodomestique fixe', '', { desc: 'Symbole général.' });
app('cuisiniere', 'Cuisinière / taque de cuisson', C(112, 78, 10, true) + C(148, 78, 10, true) + C(130, 125, 10, true));
app('micro-ondes', 'Four à micro-ondes', P('M100 90 q12 -18 24 0 t24 0 t24 0') + P('M100 118 q12 -18 24 0 t24 0 t24 0'));
app('four-electrique', 'Four électrique', L(80, 80, 180, 80) + C(130, 118, 10, true));
app('lave-linge', 'Lave-linge', C(130, 100, 36) + C(130, 100, 10, true));
app('seche-linge', 'Sèche-linge', L(80, 85, 180, 85) + C(118, 70, 9) + C(142, 70, 9) + C(130, 120, 10, true));
app('lave-vaisselle', 'Lave-vaisselle', L(80, 50, 118, 88) + L(180, 50, 142, 88) + L(80, 150, 118, 112) + L(180, 150, 142, 112) + C(130, 100, 16));
app('frigo', 'Réfrigérateur', L(130, 70, 130, 130) + L(104, 85, 156, 115) + L(104, 115, 156, 85));
ajouter({ id: 'congelateur', nom: 'Congélateur, surgélateur', cat: 'appareils', h: 90, role: 'charge', lead: true, svg: R(75, 70, 105, 60) + [100, 127, 154].map((x) => L(x, 90, x, 110) + L(x - 9, 100, x + 9, 100) + L(x - 6, 93, x + 6, 107) + L(x - 6, 107, x + 6, 93)).join('') });
ajouter({ id: 'moteur', nom: 'Moteur', cat: 'appareils', h: 90, role: 'charge', lead: true, svg: C(125, 100, 50) + T('M', 125, 118, 56) });
ajouter({
  id: 'borne-recharge-vehicule', gauche: 55,
  nom: 'Borne de charge pour véhicules électriques',
  cat: 'appareils',
  h: 100,
  role: 'charge',
  svg: R(55, 20, 80, 160) + R(72, 38, 46, 34) + T('V', 70, 120, 20) + T('E', 70, 148, 20) + T('E', 120, 120, 20) + T('V', 120, 148, 20) + L(155, 25, 155, 150) + L(170, 25, 170, 150) + L(155, 25, 170, 25),
});
ajouter({ id: 'compteur-kwh', nom: 'Compteur kWh', cat: 'appareils', h: 150, role: 'charge', lead: true, svg: R(80, 45, 100, 110) + L(80, 80, 180, 80) + T('kWh', 130, 130, 32) });

// H. Sources
ajouter({ id: 'transformateur', nom: 'Transformateur', cat: 'sources', h: 150, svg: L(10, 100, 40, 100) + C(78, 100, 38) + C(122, 100, 38) + L(160, 100, 190, 100) });
ajouter({ id: 'panneau-solaire', nom: 'Panneau solaire', cat: 'sources', h: 0, svg: R(30, 35, 140, 130) + L(30, 165, 170, 35) + L(55, 62, 85, 92) + pointe(92, 99, 1, 1) + L(75, 52, 105, 82) + pointe(112, 89, 1, 1) });
ajouter({ id: 'redresseur-onduleur-ac-dc', nom: 'Redresseur / onduleur AC ⇄ DC', cat: 'sources', h: 150, svg: R(30, 30, 140, 140) + L(30, 170, 170, 30) + sinus(45, 62, 40, 16) + continu(105, 138, 50) });
ajouter({ id: 'onduleur-dc-ac', nom: 'Onduleur DC → AC', cat: 'sources', h: 150, svg: R(30, 30, 140, 140) + L(30, 170, 170, 30) + continu(45, 55, 50) + sinus(105, 140, 40, 16) });
ajouter({ id: 'hacheur-dc-dc', nom: 'Hacheur DC → DC', cat: 'sources', h: 150, svg: R(30, 30, 140, 140) + L(30, 170, 170, 30) + continu(45, 55, 50) + continu(105, 138, 50) });

// J. Domotique
const dom = (id, nom, svg, desc) => ajouter({ id, nom, cat: 'domotique', h: 110, mur: 'bas', svg, desc });
dom('domotique-commande-locale', 'Commande locale par bouton-poussoir', C(100, 100, 50) + C(100, 100, 18), 'Partie supérieure de l’unité de commande.');
dom('domotique-commande-sans-fil', 'Commande sans fil', C(60, 100, 8, true) + P('M85 70 Q105 100 85 130') + P('M110 55 Q140 100 110 145'));
dom('domotique-commande-programmee', 'Commande programmée', C(100, 100, 50) + L(100, 100, 100, 68) + L(100, 100, 120, 100));
dom('domotique-extension-commande', 'Extension de commande par bouton-poussoir', L(10, 100, 55, 100) + C(115, 100, 50) + C(115, 100, 18));
dom('domotique-commande-detection', 'Commande par détection', P('M80 65 Q108 100 80 135') + P('M108 55 Q148 100 108 145'));

// ---------- écriture ----------
function entete(texte) {
  return `<!-- ${texte} -->\n`;
}
function svgPlan(d) {
  const mur = d.mur !== undefined;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">\n  ${entete(`${SOURCE} — redessiné, généré par outils/generer-tableau-2-23.mjs`)}  <g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">\n    ${d.svg}\n  </g>\n</svg>\n`;
}
const E_ = 0.16;
const UNI_DOUBLE_ALLUMAGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -18 40 36" width="40" height="36">
  <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M0 0 H10 M18 0 H40"/>
    <circle cx="14" cy="0" r="4"/>
    <path d="M17 -3 L26 -15 L33 -12"/>
  </g>
</svg>
`;
function svgUni(d) {
  // Double allumage : même écriture que l'interrupteur simple ; la fourche vers les deux lampes est dessinée par le schéma
  if (d.id === 'commutateur-double-allumage') return UNI_DOUBLE_ALLUMAGE;
  const trans = (tx, ty, rot) => `translate(${n(tx)} ${n(ty)}) scale(${E_})${rot ? ` rotate(${rot} 100 100)` : ''}`;
  let corps;
  let largeur;
  if (d.role === 'commande' && d.pivot !== undefined) {
    const { cx, cy, r } = d.pivot;
    const px = 14; // position du pivot dans l'unifilaire
    const tx = px - cx * E_;
    const ty = -cy * E_;
    largeur = 40;
    corps = `<path d="M0 0 H${n(px - r * E_)} M${n(px + r * E_)} 0 H${largeur}"/>\n    <g transform="${trans(tx, ty, 0)}" stroke-width="${n(1.6 / E_)}">${d.svg}</g>`;
  } else if (d.rot === 90) {
    largeur = 36;
    corps = `<path d="M0 0 H${n(2 + 10 * E_)}"/>\n    <g transform="${trans(2, -16, 90)}" stroke-width="${n(1.6 / E_)}">${d.svg}</g>`;
  } else {
    largeur = 40;
    const gauche = d.gauche ?? (d.lead ? 80 : 20);
    corps = `<path d="M0 0 H${n(2 + gauche * E_)}"/>\n    <g transform="${trans(2, -16, 0)}" stroke-width="${n(1.6 / E_)}">${d.svg}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -18 ${largeur} 36" width="${largeur}" height="36">\n  <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">\n    ${corps}\n  </g>\n</svg>\n`;
}

let crees = 0;
let ignores = 0;
const ids = new Set();
for (const d of defs) {
  if (ids.has(d.id)) throw new Error(`id en double : ${d.id}`);
  ids.add(d.id);
  const fJson = join(racine, 'data', `${d.id}.json`);
  if (existsSync(fJson) && !readFileSync(fJson, 'utf8').includes('"source"')) {
    ignores++;
    continue; // symbole dessiné à la main : on n'y touche pas
  }
  const json = {
    id: d.id,
    nom: d.nom,
    categorie: d.cat,
    svg: `${d.id}.svg`,
    tailleMm: { w: 200, h: 200 },
    ancre: { x: 100, y: 100 },
    hauteurDefautCm: d.h,
    ...(d.mur !== undefined && { faceMur: d.mur }),
    pointsAccroche: [{ id: 'centre', x: 0, y: 0 }],
    ...(d.role !== undefined && { unifilaire: { svg: `${d.id}.svg`, role: d.role } }),
    ...(d.desc !== undefined && d.desc !== '' && { description: d.desc }),
    article: { ref: '', designation: d.nom },
    source: SOURCE,
  };
  writeFileSync(fJson, JSON.stringify(json, null, 2) + '\n');
  writeFileSync(join(racine, 'svg', `${d.id}.svg`), svgPlan(d));
  if (d.role !== undefined) writeFileSync(join(racine, 'svg-uni', `${d.id}.svg`), svgUni(d));
  crees++;
}
console.log(`${crees} symboles écrits, ${ignores} ignorés (dessinés à la main)`);
