// Règles partagées par le serveur et le navigateur : diplômes, spécialités, dates.
// Pour ajouter une spécialité, ajoutez une ligne dans SPECIALITES.

export const norm = (s) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase();

export const DIPLOMES = [
  { id: 'qualif', label: 'Qualification professionnelle' },
  { id: 'bac', label: 'Technicien (niveau Bac)' },
  { id: 'bac2', label: 'Technicien spécialisé, DUT, BTS (Bac+2)' },
  { id: 'bac3', label: 'Licence (Bac+3)' },
  { id: 'master', label: 'Master (Bac+5)' },
  { id: 'ing', label: "Ingénieur d'État" },
  { id: 'doc', label: 'Doctorat, médecine, pharmacie' },
  { id: 'archi', label: 'Architecte' },
];

export const SPECIALITES = [
  { id: 'info', label: 'Informatique', re: /informatique|developpement (digital|web|mobile|logiciel|multimedia|des systemes)|developpeur|logiciel|\breseaux?\b(?! (electri|d'eau|d'assain))|systemes? d'information|base de donnees|ingenieur des donnees|ingenierie des donnees|\bdata\b|cyber|intelligence artificielle|digital|\bdevops\b|\bfull ?stack\b/ },
  { id: 'gc', label: 'Génie civil et travaux publics', re: /genie civil|travaux publics|gros oeuvre|gros œuvre|batiment|\bbtp\b|\bvrd\b|grands travaux|topograph/ },
  { id: 'urba', label: 'Urbanisme et architecture', re: /urbanisme|architect/ },
  { id: 'elec', label: 'Électricité et électromécanique', re: /electri|electro|automatisme|eclairage/ },
  { id: 'meca', label: 'Mécanique et maintenance', re: /mecani|maintenance industrielle|\bengins\b|aeronauti|machiniste/ },
  { id: 'fin', label: 'Finance, comptabilité, audit', re: /financ|comptab|audit|controleu?r? de gestion|fiscal|economi/ },
  { id: 'gest', label: 'Gestion et ressources humaines', re: /\bgestion\b(?! (informati|des donnees))|ressources humaines|\bgrh\b|management|administration des entreprises|sciences administratives|logistique/ },
  { id: 'droit', label: 'Droit', re: /droit|juridi|juriste|contentieux/ },
  { id: 'com', label: 'Communication, marketing, langues', re: /communication|marketing|commerc|langues|journalis|media(?!t)|teleconseil/ },
  { id: 'sec', label: 'Secrétariat et bureau', re: /secretari|bureau d'ordre|bureautique|archiv/ },
  { id: 'sante', label: 'Santé', re: /infirmi|medecin|sante\b|pharmaci|dentiste|soignant|puericult|geriatr|sage-femme|biomedical|veterinaire|polyvalent/ },
  { id: 'agri', label: 'Agriculture, eaux et forêts', re: /agricol|agronom|forets|horticult|pelouse|elevage/ },
  { id: 'sci', label: 'Géologie, météo, sciences', re: /geolog|geophysi|minerai|mineral|meteorolog|chimie|physique|biolog|statisti|mathemati/ },
];

// Le site donne le grade, rarement le diplôme : on déduit le diplôme du grade.
export function diplomesDuPoste(titre) {
  const t = norm(titre);
  const out = new Set();
  if (/medecin|pharmacien|dentiste|maitres? de conf|professeur(?! de l'enseignement (primaire|secondaire|collegial))|veterinaire/.test(t)) out.add('doc');
  else if (/architecte/.test(t)) out.add('archi');
  else if (/ingenieur/.test(t)) out.add('ing');
  else if (/infirmi|technicien de sante|sage-femme/.test(t)) out.add('bac3');
  else if (/adjoint (technique|administratif)|chauffeur|pisciniste/.test(t)) out.add('qualif');
  else if (/technicien specialise|technicien (de )?(3|troisieme)/.test(t)) out.add('bac2');
  else if (/technicien (de )?(4|quatrieme)/.test(t)) out.add('bac');
  else if (/administrateur (de )?(2|deuxieme)/.test(t)) out.add('master');
  else if (/administrateur (de )?(3|troisieme)/.test(t)) out.add('bac3');
  else {
    const e = /ech(?:elle|\.)? ?(\d+)/.exec(t);
    const parEchelle = { 6: 'qualif', 8: 'bac', 9: 'bac2', 10: 'bac3', 11: 'master' };
    if (e && parEchelle[e[1]]) out.add(parEchelle[e[1]]);
  }
  return [...out];
}

export function specialitesDuTexte(texte) {
  const t = norm(texte);
  return SPECIALITES.filter((s) => s.re.test(t)).map((s) => s.id);
}

// « DTS développement web » donne { diplomes: ['bac2'], specialites: ['info'] }
export function lireCertificat(texte) {
  const t = norm(texte);
  const d = new Set();
  if (/\bdts\b|\bbts\b|\bdut\b|\bdeust\b|\bdeug\b|technicien specialise|bac ?\+ ?2|\bts\b/.test(t)) d.add('bac2');
  else if (/technicien|\bbac\b(?! ?\+)|baccalaureat/.test(t)) d.add('bac');
  if (/licence|bachelor|bac ?\+ ?3/.test(t)) d.add('bac3');
  if (/master|\bdesa\b|\bdess\b/.test(t)) d.add('master');
  if (/bac ?\+ ?5/.test(t)) { d.add('master'); d.add('ing'); }
  if (/ingenieur/.test(t)) d.add('ing');
  if (/doctorat|\bphd\b/.test(t)) d.add('doc');
  if (/architecte/.test(t)) d.add('archi');
  if (/qualification|\bcap\b/.test(t)) d.add('qualif');
  let s = specialitesDuTexte(texte);
  if (!s.includes('info') && /\bdev\b|developpement|\bweb\b|programm|\bsql\b|javascript|\breact\b/.test(t)) s = [...s, 'info'];
  return { diplomes: [...d], specialites: s };
}

// Corrections lues dans l'avis officiel, quand la fiche du site ne dit pas tout. Clé : identifiant du concours (fin de son adresse).
//   dip : diplômes demandés ; note : remarque affichée ; reserve : concours interne, fermé au public
export const CORRECTIONS = {
  // Avis du 31/12/2026 : « مباراة مهنية », pour les titulaires du secteur de l'éducation, avec un master ou un diplôme d'ingénieur
  '893aa8d7-4a5e-48e4-b4bd-7e96818df428': { dip: ['master', 'ing'], reserve: true, note: 'Réservé aux fonctionnaires titulaires de l’Éducation nationale, après 4 ans de service' },
};

// Heure du Maroc, au même format que les dates limites : « 2026-12-28T16:30 »
// Le Maroc est à l'heure GMT toute l'année depuis le 20 septembre 2026 (décret 2.26.530). On ne se fie pas aux fuseaux
// du navigateur : un téléphone pas à jour ajoute encore une heure et fermerait les concours trop tôt.
export const maintenantMaroc = (d = new Date()) => d.toISOString().slice(0, 16);
