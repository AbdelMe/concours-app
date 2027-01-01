import { DIPLOMES, SPECIALITES, CORRECTIONS, norm, diplomesDuPoste, specialitesDuTexte, lireCertificat, maintenantMaroc } from './classify.js';

const $ = (id) => document.getElementById(id);
const racine = document.documentElement;
const TYPES = { etat: 'Ministères et services de l’État', etablissement: 'Établissements publics', collectivite: 'Communes et provinces' };
const ECHELLES = [
  { n: 6, dip: ['qualif'], nom: 'Qualification professionnelle', grades: 'Adjoint technique ou administratif' },
  { n: 8, dip: ['bac'], nom: 'Technicien, niveau Bac', grades: 'Technicien 4e grade' },
  { n: 9, dip: ['bac2'], nom: 'DTS, DUT, BTS', grades: 'Technicien 3e grade' },
  { n: 10, dip: ['bac3'], nom: 'Licence', grades: 'Administrateur 3e grade, infirmier' },
  { n: 11, dip: ['master', 'ing'], nom: 'Master ou ingénieur d’État', grades: 'Administrateur 2e grade, ingénieur' },
];
const VIDE = { q: '', admin: '', tri: 'limite', certificat: '', diplomes: [], specialites: [], bientot: false, favoris: false };
const ADRESSE = { q: 'q', admin: 'admin', tri: 'tri', certificat: 'diplome', diplomes: 'niveau', specialites: 'specialite', bientot: 'bientot' };
const STATIQUE = !!document.querySelector('meta[name=mode][content=statique]');
const CALME = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUT = 40; // concours affichés avant « Afficher la suite »

let concours = [], maquette = null, toutVoir = false;
const memoire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const retenir = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* sans mémoire */ } };
let favoris = new Set(memoire('favoris', []));
// Un lien partagé passe avant les filtres de la dernière visite.
let f = { ...VIDE, ...(lireAdresse() || memoire('filtres', {})), favoris: false };

// --- Petits outils ---
const el = (tag, props = {}, ...enfants) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null) { if (k in e) e[k] = v; else e.setAttribute(k, v); }
  e.append(...enfants.filter((x) => x != null)); return e;
};
const icone = (nom) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#i-${nom}`); s.setAttribute('aria-hidden', 'true'); s.append(u); return s; };
const nombre = (n) => n.toLocaleString('fr').replace(/\u202f/g, '\u00a0');
const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 && !mot.endsWith('s') ? 's' : ''}`;
// Le site d'origine oublie souvent les accents des capitales et des parenthèses : on les remet à l'affichage.
const joli = (s) => {
  let t = (s || '').replace(/\bE(?=(tat|chelle|ducation|cole|conomi|quipement|nergie)s?)/g, 'É').replace(/\bechelle\b/g, 'échelle').replace(/(\d)[ée]me\b/g, '$1ème').replace(/'/g, '’').trim();
  const ouvertes = t.split('(').length - t.split(')').length;
  if (ouvertes > 0) t = t.startsWith('(') ? t.slice(1) : `${t})`;
  return ouvertes > 1 ? `${t})` : t;
};
const majuscule = (s) => s.replace(/^./, (c) => c.toUpperCase());
const date = (iso, opt = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(`${iso.slice(0, 10)}T12:00Z`).toLocaleDateString('fr', { ...opt, timeZone: 'UTC' }).replace(/(^|\s)1 (?=\D)/, '$11er ');
const jours = (iso) => Math.round((Date.parse(`${iso.slice(0, 10)}T12:00Z`) - Date.parse(`${maintenantMaroc().slice(0, 10)}T12:00Z`)) / 864e5);
const reste = (n) => (n <= 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`);
const heure = (c) => (c.limite.slice(11) === '23:59' ? '' : c.limite.slice(11));
const lienSur = (u) => (/^https?:\/\//i.test(u || '') ? u : null); // les adresses viennent d'un autre site
const aller = (id) => $(id).scrollIntoView({ behavior: CALME ? 'auto' : 'smooth' });

// --- Statistiques ---
// GoatCounter (script en bas d'index.html) compte les visites. Ici, les clics sur un concours. Rien n'est envoyé en local.
const compter = (action, c) => { try { window.goatcounter?.count?.({ event: true, path: `${action}: ${joli(c.titre)}, ${joli(c.admin)}`, title: `Ferme le ${date(c.limite)}` }); } catch { /* ne bloque jamais le site */ } };
function lienCompte(action, c, props, ...enfants) {
  const a = el('a', { target: '_blank', rel: 'noopener', ...props }, ...enfants);
  for (const t of ['click', 'auxclick']) a.addEventListener(t, (e) => { if (e.button < 2) compter(action, c); }); // clic simple ou du milieu
  return a;
}

// --- Adresse partageable ---
function lireAdresse() {
  const p = new URLSearchParams(location.search), r = {};
  for (const [cle, nom] of Object.entries(ADRESSE)) {
    if (!p.has(nom)) continue;
    const v = p.get(nom), connus = { diplomes: DIPLOMES, specialites: SPECIALITES }[cle];
    r[cle] = connus ? v.split(',').filter((x) => connus.some((o) => o.id === x)) : cle === 'bientot' ? true : cle === 'tri' ? (v === 'postes' ? v : 'limite') : v;
  }
  return Object.keys(r).length ? r : null;
}
let ecriture;
function ecrireAdresse() {
  clearTimeout(ecriture);
  ecriture = setTimeout(() => {
    const p = new URLSearchParams();
    for (const [cle, nom] of Object.entries(ADRESSE)) if (f[cle] && String(f[cle]) !== String(VIDE[cle])) p.set(nom, f[cle] === true ? '1' : String(f[cle]));
    history.replaceState(null, '', `${location.pathname}${p.size || String(p) ? `?${p}` : ''}${location.hash}`);
  }, 300);
}

// --- Filtres ---
function cases(boite, options, cle) {
  $(boite).replaceChildren(...options.map((o) => {
    const input = el('input', { type: 'checkbox', value: o.id, checked: f[cle].includes(o.id) });
    input.addEventListener('change', () => { f[cle] = [...$(boite).querySelectorAll(':checked')].map((x) => x.value); afficher(); });
    return el('label', { className: 'case' }, input, el('span', { textContent: joli(o.label) }), el('b'));
  }));
}

function synchroniser() {
  for (const cle of ['diplomes', 'specialites']) for (const i of $(cle).querySelectorAll('input')) i.checked = f[cle].includes(i.value);
  for (const id of ['q', 'admin', 'tri', 'certificat']) $(id).value = f[id];
}

function remplirAdmins() {
  const groupes = {};
  for (const c of concours) ((groupes[c.type] ??= {})[c.admin] ??= 0, groupes[c.type][c.admin]++);
  $('admin').replaceChildren(el('option', { value: '', textContent: 'Toutes' }), ...Object.entries(TYPES).filter(([t]) => groupes[t]).map(([t, nom]) =>
    el('optgroup', { label: nom }, el('option', { value: `type:${t}`, textContent: `Tout : ${nom}` }),
      ...Object.keys(groupes[t]).sort((a, b) => a.localeCompare(b, 'fr')).map((a) => el('option', { value: a, textContent: `${joli(a)} (${groupes[t][a]})` })))));
  if (![...$('admin').options].some((o) => o.value === f.admin)) f.admin = '';
}

// 2 = correspond, 1 = à vérifier (information absente), 0 = non
const croise = (choix, valeurs) => (!choix.length || valeurs.some((v) => choix.includes(v)) ? 2 : valeurs.length ? 0 : 1);
function note(c, sauf) {
  if (sauf !== 'admin' && f.admin && (f.admin.startsWith('type:') ? c.type !== f.admin.slice(5) : c.admin !== f.admin)) return 0;
  if (sauf !== 'bientot' && f.bientot && jours(c.limite) > 7) return 0;
  if (f.favoris && !favoris.has(c.id)) return 0;
  if (!norm(f.q).split(/\s+/).every((m) => c.texte.includes(m))) return 0;
  return Math.min(sauf === 'diplomes' ? 2 : croise(f.diplomes, c.dip), sauf === 'specialites' ? 2 : croise(f.specialites, c.spe));
}

// --- Liste ---
function boutonFavori(c, texte) {
  const b = el('button', { type: 'button', className: 'garder' }, icone('etoile'), texte ? el('span') : null);
  const peindre = () => { const oui = favoris.has(c.id); b.setAttribute('aria-pressed', oui); if (texte) b.lastChild.textContent = oui ? 'Enregistré' : 'Enregistrer'; else { b.title = oui ? 'Retirer des enregistrés' : 'Enregistrer'; b.setAttribute('aria-label', `Enregistrer : ${c.titre}`); } };
  b.addEventListener('click', () => {
    if (!favoris.delete(c.id)) { favoris.add(c.id); compter('save', c); }
    retenir('favoris', [...favoris]); peindre(); compterFavoris();
    if (texte || f.favoris) afficher();
  });
  peindre(); return b;
}

function ligne(c, avecDate, avecHeure) {
  const infos = [];
  if (avecDate) infos.push(el('strong', { textContent: `Avant le ${date(c.limite)}${heure(c) ? `, ${heure(c)}` : ''} (${reste(jours(c.limite))})` }));
  else if (avecHeure && heure(c)) infos.push(el('strong', { textContent: `Avant ${heure(c)}` }));
  if (c.examen) infos.push(el('span', { textContent: `Examen le ${date(c.examen)}` }));
  if (c.note) infos.push(c.reserve ? el('strong', { className: 'interne' }, icone('cadenas'), c.note) : el('span', { textContent: c.note }));
  const titre = el('button', { type: 'button', className: 'titre', textContent: joli(c.titre) });
  titre.addEventListener('click', () => ouvrirFiche(c));
  return el('article', { className: `poste t-${c.type}` },
    el('p', { className: 'admin' }, icone('etoile'), el('span', { textContent: joli(c.admin) })),
    el('h4', {}, titre),
    c.specialites ? el('p', { className: 'spec', textContent: joli(c.specialites) }) : null,
    infos.length ? el('p', { className: 'infos' }, ...infos) : null,
    el('p', { className: 'nb' }, ...(c.postes ? [el('b', { textContent: nombre(c.postes) }), c.postes > 1 ? 'postes' : 'poste'] : [])),
    lienSur(c.url) ? lienCompte('official-notice', c, { className: 'officiel', href: c.url, 'aria-label': `Avis officiel : ${c.titre}` }, 'Avis officiel', icone('lien')) : null,
    boutonFavori(c));
}

function bloc(jour, liste) {
  const n = jours(jour), heures = [...new Set(liste.map(heure))], unique = heures.length === 1;
  return el('section', { className: `jour${n <= 3 ? ' urgent' : ''}` },
    el('h3', { className: 'cache', textContent: `${majuscule(date(jour, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${reste(n)}` }),
    el('div', { className: 'date', 'aria-hidden': 'true' },
      el('div', { className: 'cube' }, el('span', { textContent: date(jour, { weekday: 'long' }) }), el('b', { textContent: Number(jour.slice(8)) }), el('span', { textContent: date(jour, { month: 'long' }) })),
      el('p', {}, el('strong', { textContent: majuscule(reste(n)) }), unique && heures[0] ? el('span', { textContent: `avant ${heures[0]}` }) : null)),
    el('div', { className: 'pile' }, ...liste.map((c) => ligne(c, false, !unique))));
}

// Rend au plus « max » concours, sans couper une journée en deux.
function rendu(liste, max = Infinity) {
  if (f.tri === 'postes') return [el('div', { className: 'pile seule' }, ...[...liste].sort((a, b) => !!a.reserve - !!b.reserve || (b.postes || 0) - (a.postes || 0)).slice(0, max).map((c) => ligne(c, true)))];
  const parJour = new Map();
  for (const c of [...liste].sort((a, b) => a.limite.localeCompare(b.limite))) { const j = c.limite.slice(0, 10); parJour.set(j, [...(parJour.get(j) || []), c]); }
  const blocs = []; let n = 0;
  for (const [j, l] of parJour) { if (n >= max) break; blocs.push(bloc(j, l)); n += l.length; }
  return blocs;
}

function choisis() {
  const retirer = (cle, id) => { f[cle] = f[cle].filter((x) => x !== id); };
  return [
    f.q.trim() && [`« ${f.q.trim()} »`, () => { f.q = ''; }],
    f.admin && [f.admin.startsWith('type:') ? TYPES[f.admin.slice(5)] : joli(f.admin), () => { f.admin = ''; }],
    ...f.diplomes.map((id) => [joli(DIPLOMES.find((d) => d.id === id)?.label), () => retirer('diplomes', id)]),
    ...f.specialites.map((id) => [joli(SPECIALITES.find((s) => s.id === id)?.label), () => retirer('specialites', id)]),
    f.bientot && ['Ferme dans 7 jours', () => { f.bientot = false; }],
    f.favoris && ['Enregistrés', () => { f.favoris = false; }],
  ].filter((x) => x && x[0]);
}

function afficher() {
  retenir('filtres', { ...f, favoris: false }); ecrireAdresse();
  const oui = [], peut = [];
  for (const c of concours) { const n = note(c); if (n === 2) oui.push(c); else if (n === 1) peut.push(c); }
  const actifs = choisis();

  // Le titre, les boutons et la liste
  const postes = (l) => l.reduce((s, c) => s + (c.postes || 0), 0), libres = postes(oui.filter((c) => !c.reserve)), reserves = postes(oui.filter((c) => c.reserve));
  $('compte').textContent = pluriel(oui.length, 'concours') + (libres ? `, ${pluriel(libres, 'poste')}` : '');
  $('reserves').hidden = !reserves; $('reserves').textContent = `${libres ? 'Et ' : ''}${pluriel(reserves, 'poste')} réservés à des fonctionnaires déjà en poste.`;
  const voir = oui.length ? (oui.length === 1 ? 'Voir le concours' : `Voir les ${nombre(oui.length)} concours`) : peut.length ? `Voir ${nombre(peut.length)} concours à vérifier` : 'Aucun concours';
  for (const id of ['voir', 'appliquer']) $(id).textContent = voir;
  const max = toutVoir ? Infinity : DEBUT, blocs = oui.length ? rendu(oui, max) : [vide(peut.length)];
  $('liste').replaceChildren(...blocs);
  const montres = $('liste').querySelectorAll('.poste').length;
  $('plus').hidden = montres >= oui.length; $('plus').textContent = `Afficher les ${nombre(oui.length - montres)} concours suivants`;
  $('verifier').hidden = !peut.length;
  $('verifier').querySelector('summary').textContent = `${nombre(peut.length)} concours à vérifier`;
  $('verifier').querySelector('div').replaceChildren(...($('verifier').open ? rendu(peut) : []));
  aVerifier = peut;

  // Les filtres
  $('actifs').hidden = !actifs.length;
  $('actifs').replaceChildren(...actifs.map(([nom, oter]) => { const b = el('button', { type: 'button', 'aria-label': `Retirer le filtre ${nom}` }, el('span', { textContent: nom }), icone('croix')); b.addEventListener('click', () => { oter(); synchroniser(); afficher(); }); return b; }));
  const badge = $('ouvrir-filtres').querySelector('b'), nb = f.diplomes.length + f.specialites.length + (f.admin ? 1 : 0);
  badge.hidden = !nb; badge.textContent = nb;
  $('effacer').disabled = !actifs.length && !f.certificat;
  for (const [cle, prop] of [['diplomes', 'dip'], ['specialites', 'spe']]) {
    const base = concours.filter((c) => note(c, cle) === 2);
    for (const l of $(cle).children) { const n = base.filter((c) => c[prop].includes(l.querySelector('input').value)).length; l.querySelector('b').textContent = n; l.classList.toggle('zero', !n); }
  }
  $('bientot').setAttribute('aria-pressed', f.bientot);
  $('bientot').querySelector('b').textContent = concours.filter((c) => jours(c.limite) <= 7 && note(c, 'bientot') === 2).length;
  $('favoris').setAttribute('aria-pressed', f.favoris);
  const sansType = concours.filter((c) => note(c, 'admin') === 2);
  for (const b of $('types').children) { b.setAttribute('aria-pressed', f.admin === `type:${b.dataset.type}`); b.querySelector('b').textContent = sansType.filter((c) => c.type === b.dataset.type).length; }
  for (const [i, b] of [...$('marches').children].entries()) b.setAttribute('aria-pressed', String(ECHELLES[i].dip) === String(f.diplomes));
  maquette?.filtrer((c) => note(c));
}
let aVerifier = [];

function vide(aVoir) {
  const b = el('button', { type: 'button', textContent: 'Effacer les filtres' }); b.addEventListener('click', effacer);
  const t = f.favoris && !favoris.size ? 'Vous n’avez encore rien enregistré. Touchez l’étoile d’un concours pour le retrouver ici.'
    : aVoir ? 'Aucun concours ouvert ne correspond exactement. Regardez les concours à vérifier, juste en dessous.'
      : 'Aucun concours ouvert ne correspond. Retirez une spécialité ou choisissez « Toutes » les administrations.';
  return el('div', { className: 'vide' }, el('p', { textContent: t }), b);
}

function effacer() { f = { ...VIDE, tri: f.tri }; lireDiplome(); synchroniser(); afficher(); }

function compterFavoris() {
  const n = concours.filter((c) => favoris.has(c.id)).length;
  for (const b of document.querySelectorAll('.n-favoris')) b.textContent = n;
}

// --- Diplôme écrit par le visiteur ---
function lireDiplome() {
  const r = lireCertificat(f.certificat), noms = [...DIPLOMES.filter((d) => r.diplomes.includes(d.id)), ...SPECIALITES.filter((s) => r.specialites.includes(s.id))].map((x) => joli(x.label));
  $('lecture').textContent = !f.certificat.trim() ? 'Par exemple :' : noms.length ? `Reconnu : ${noms.join(' ; ')}` : 'Diplôme non reconnu. Vous pouvez le choisir dans les filtres de la liste.';
  for (const b of document.querySelectorAll('.exemples button')) b.setAttribute('aria-pressed', b.textContent === f.certificat);
  return r;
}
function ecrireDiplome(texte) { f.certificat = texte; Object.assign(f, lireDiplome()); synchroniser(); afficher(); }

// --- Fiche d'un concours ---
function ouvrirFiche(c) {
  const d = $('fiche'), n = jours(c.limite), specs = joli(c.specialites).split(/,\s*/).filter(Boolean);
  const fermer = el('button', { type: 'button', className: 'fermer', 'aria-label': 'Fermer' }, icone('croix')); fermer.addEventListener('click', () => d.close());
  const agenda = el('button', { type: 'button' }, icone('date'), 'Ajouter au calendrier'); agenda.addEventListener('click', () => { compter('calendar', c); calendrier(c); });
  const partager = el('button', { type: 'button' }, icone('partage'), 'Partager'); partager.addEventListener('click', () => { compter('share', c); partagerFiche(c); });
  const ligneDe = (nom, ...v) => el('div', {}, el('dt', { textContent: nom }), el('dd', {}, ...v));
  d.className = `t-${c.type}${n <= 3 ? ' urgent' : ''}`;
  d.replaceChildren(el('div', { className: 'feuille' },
    fermer,
    el('p', { className: 'admin' }, icone('etoile'), el('span', { textContent: TYPES[c.type] || '' })),
    el('h2', { id: 'fiche-titre', textContent: joli(c.titre) }),
    el('p', { className: 'qui', textContent: joli(c.admin) }),
    c.reserve ? el('p', { className: 'a-savoir' }, icone('cadenas'), c.note) : null,
    el('dl', {},
      ligneDe('Date limite de dépôt', el('strong', { textContent: majuscule(date(c.limite, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) }), heure(c) ? ` avant ${heure(c)}` : '', el('em', { textContent: `Ferme ${reste(n)}` })),
      c.postes ? ligneDe('Postes', el('strong', { textContent: nombre(c.postes) })) : null,
      c.examen ? ligneDe('Date de l’examen', el('strong', { textContent: date(c.examen) })) : null,
      c.code ? ligneDe('Code', c.code) : null,
      ligneDe(specs.length > 1 ? 'Spécialités' : 'Spécialité', specs.length > 1 ? el('ul', {}, ...specs.map((s) => el('li', { textContent: s }))) : specs[0] || 'Non précisée ici, à lire dans l’avis'),
      c.note && !c.reserve ? ligneDe('À savoir', c.note) : null),
    el('div', { className: 'actions' },
      lienSur(c.url) ? lienCompte('official-notice', c, { className: 'principal', href: c.url }, 'Lire l’avis officiel', icone('lien')) : null,
      lienSur(c.depot) ? lienCompte('apply', c, { href: c.depot }, icone('depot'), 'Déposer ma candidature') : null,
      boutonFavori(c, true), agenda, partager)));
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  history.replaceState(null, '', `${location.pathname}${location.search}#${c.id}`);
  compter('open-concours', c);
}

function calendrier(c) {
  const fin = new Date(`${c.limite}Z`); // l'heure du Maroc est l'heure GMT
  const utc = (d) => d.toISOString().replace(/[-:]|\.\d+/g, ''), txt = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Concours ouverts//FR', 'BEGIN:VEVENT', `UID:${c.id}@concours-ouverts`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(new Date(fin - 36e5))}`, `DTEND:${utc(fin)}`,
    `SUMMARY:${txt(`Date limite : ${c.titre}`)}`, `DESCRIPTION:${txt(`${c.admin}\n${c.url}`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P2D', `DESCRIPTION:${txt(`Plus que 2 jours : ${c.titre}`)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  const url = URL.createObjectURL(new Blob([lignes.join('\r\n')], { type: 'text/calendar' }));
  el('a', { href: url, download: 'concours.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function partagerFiche(c) {
  const url = `${location.origin}${location.pathname}#${c.id}`;
  if (navigator.share) { try { await navigator.share({ title: joli(c.titre), text: `${joli(c.titre)}, ${joli(c.admin)}`, url }); } catch { /* annulé */ } return; }
  try { await navigator.clipboard.writeText(url); dire('Lien copié'); } catch { dire(url); }
}
let minuteurAvis;
function dire(t) { const d = $('fiche'), a = $('avis-rapide'); (d.open ? d : document.body).append(a); a.textContent = t; a.classList.add('vu'); clearTimeout(minuteurAvis); minuteurAvis = setTimeout(() => a.classList.remove('vu'), 2600); }

function ouvrirDepuisAdresse() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const c = concours.find((x) => x.id === id);
  if (c) ouvrirFiche(c); else { history.replaceState(null, '', location.pathname + location.search); dire('Ce concours est fermé ou n’est plus dans la liste.'); }
}

// --- Panneau des filtres sur téléphone ---
let veilleur = null;
function panneau(ouvert) {
  racine.classList.toggle('filtres-ouverts', ouvert);
  $('ouvrir-filtres').setAttribute('aria-expanded', ouvert);
  for (const e of [document.querySelector('.hero'), document.querySelector('.barre'), document.querySelector('.colonne'), $('grades'), document.querySelector('footer')]) e.inert = ouvert;
  if (ouvert) {
    $('fermer-filtres').focus();
    // Le bouton « retour » d'Android ferme le panneau, pas le site.
    if (window.CloseWatcher) { veilleur = new CloseWatcher(); veilleur.onclose = () => { veilleur = null; panneau(false); }; }
  } else { veilleur?.destroy(); veilleur = null; if (getComputedStyle($('ouvrir-filtres')).display !== 'none') $('ouvrir-filtres').focus({ preventScroll: true }); }
}

// --- Maquette 3D ---
async function installerMaquette() {
  const hero = $('accueil');
  try {
    const { creerMaquette } = await import('./scene.js');
    maquette = creerMaquette($('maquette'), $('zone'), { calme: CALME, surCible: placerBulle, surChoix: (c, doigt) => { if (!doigt) ouvrirFiche(c); } });
  } catch (e) { console.warn('Maquette 3D indisponible :', e.message); maquette = null; }
  hero.classList.toggle('sans-3d', !maquette);
  maquette?.nuit(racine.dataset.theme === 'dark');
}
let dansBulle = null;
function placerBulle(p) {
  const b = $('bulle');
  if (!p) { b.hidden = true; dansBulle = null; return; }
  if (dansBulle !== p.concours) {
    dansBulle = p.concours; const c = p.concours;
    b.replaceChildren(el('strong', { textContent: c.postes ? pluriel(c.postes, 'poste') : 'Concours' }), el('span', { textContent: joli(c.titre) }), el('small', { textContent: joli(c.admin) }), el('small', { textContent: `Ferme ${reste(jours(c.limite))}` }), c.reserve ? el('em', { textContent: 'Réservé à des fonctionnaires en poste' }) : '');
    b.hidden = false;
  }
  b.className = p.survol ? 'bulle' : 'bulle repos'; // au repos, la bulle montre le plus grand concours, en court
  const L = $('accueil').clientWidth, l = b.offsetWidth / 2 + 12, x = Math.min(L - l, Math.max(l, p.x));
  const y = Math.max(p.y, document.querySelector('.haut').offsetHeight + b.offsetHeight + 8); // jamais sur le menu
  b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,calc(-100% - 16px))`;
  b.style.setProperty('--pointe', `${(p.x - x).toFixed(1)}px`);
}

// --- Source des données ---
function montrerSource({ source, date: quand, etat }) {
  const le = quand ? new Date(quand).toLocaleString('fr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(/^1 /, '1er ') : '';
  let t = source === 'site' ? `Lu sur emploi-public.ma le ${le}` : `Liste de départ du ${le.replace(/ à .*/, '')}, avant la première mise à jour`;
  if (etat.enCours) t = `Mise à jour : ${etat.progres}`;
  else if (etat.erreur) t += `. Mise à jour échouée : ${etat.erreur}.`;
  $('source').textContent = t;
  $('maj').disabled = etat.enCours;
}

async function charger() {
  try {
    const r = await (await fetch(STATIQUE ? 'concours.json' : '/api/concours', { cache: 'no-cache' })).json();
    const maintenant = maintenantMaroc(), avant = concours.map((c) => c.id).join();
    concours = r.concours.filter((c) => c.limite >= maintenant).map((c) => ({ ...c, dip: diplomesDuPoste(c.titre), spe: specialitesDuTexte(`${c.titre} ${c.specialites || ''}`), texte: norm([c.titre, c.admin, c.specialites, c.code].join(' ')), ...CORRECTIONS[c.id] }));
    $('total').textContent = nombre(concours.length); $('total').classList.remove('attente');
    for (const [i, b] of [...$('marches').children].entries()) b.querySelector('b').textContent = pluriel(concours.filter((c) => c.dip.some((x) => ECHELLES[i].dip.includes(x))).length, 'concours');
    remplirAdmins(); synchroniser(); lireDiplome(); compterFavoris(); afficher(); montrerSource(r);
    if (avant !== concours.map((c) => c.id).join()) { if (!maquette) await installerMaquette(); maquette?.donnees(concours); maquette?.filtrer((c) => note(c)); }
    if (!avant) ouvrirDepuisAdresse();
    if (r.etat.enCours) suivre(r);
  } catch (e) { console.error(e); $('compte').textContent = 'Liste indisponible'; $('source').textContent = STATIQUE ? 'La liste ne se charge pas. Rechargez la page.' : 'Le serveur ne répond pas. Relancez « npm start ».'; }
}

let minuteur;
function suivre(r) {
  clearTimeout(minuteur);
  minuteur = setTimeout(async () => {
    try {
      const etat = await (await fetch('/api/etat')).json();
      if (!etat.enCours) return charger();
      montrerSource({ ...r, etat });
    } catch { /* on réessaie */ }
    suivre(r);
  }, 1500);
}

function peindreTheme() {
  const nuit = racine.dataset.theme === 'dark';
  $('theme').querySelector('use').setAttribute('href', nuit ? '#i-soleil' : '#i-lune');
  $('theme').setAttribute('aria-label', nuit ? 'Passer en mode clair' : 'Passer en mode sombre');
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(racine).getPropertyValue('--hero-fonce').trim();
  maquette?.nuit(nuit);
}

// --- Départ ---
cases('diplomes', DIPLOMES, 'diplomes');
cases('specialites', SPECIALITES, 'specialites');
$('types').append(...Object.entries(TYPES).map(([t, nom]) => {
  const b = el('button', { type: 'button', className: `t-${t}`, 'aria-pressed': 'false' }, icone('etoile'), el('span', { textContent: nom }), el('b')); b.dataset.type = t;
  b.addEventListener('click', () => { f.admin = f.admin === `type:${t}` ? '' : `type:${t}`; synchroniser(); afficher(); });
  return b;
}));
$('marches').append(...ECHELLES.map((e) => {
  const b = el('button', { type: 'button', 'aria-pressed': 'false' }, el('span', { className: 'echelle', textContent: `Échelle ${e.n}` }), el('strong', { textContent: e.nom }), el('span', { textContent: e.grades }), el('b'));
  b.addEventListener('click', () => { f = { ...VIDE, tri: f.tri, diplomes: [...e.dip] }; lireDiplome(); synchroniser(); afficher(); aller('resultats'); });
  return b;
}));
for (const id of ['q', 'admin', 'tri']) $(id).addEventListener('input', (e) => { f[id] = e.target.value; toutVoir = false; afficher(); });
$('certificat').addEventListener('input', (e) => ecrireDiplome(e.target.value));
for (const b of document.querySelectorAll('.exemples button')) b.addEventListener('click', () => ecrireDiplome(f.certificat === b.textContent ? '' : b.textContent));
$('recherche').addEventListener('submit', (e) => { e.preventDefault(); $('certificat').blur(); aller('resultats'); });
$('bientot').addEventListener('click', () => { f.bientot = !f.bientot; afficher(); });
$('favoris').addEventListener('click', () => { f.favoris = !f.favoris; afficher(); });
$('haut-favoris').addEventListener('click', () => { f = { ...VIDE, tri: f.tri, favoris: true }; lireDiplome(); synchroniser(); afficher(); aller('resultats'); });
$('effacer').addEventListener('click', effacer);
$('filtres').addEventListener('submit', (e) => e.preventDefault());
$('plus').addEventListener('click', () => { const n = $('liste').querySelectorAll('.poste').length; toutVoir = true; afficher(); $('liste').querySelectorAll('.titre')[n]?.focus({ preventScroll: true }); });
$('verifier').addEventListener('toggle', () => { if ($('verifier').open) $('verifier').querySelector('div').replaceChildren(...rendu(aVerifier)); });
$('ouvrir-filtres').addEventListener('click', () => panneau(true));
for (const id of ['fermer-filtres', 'appliquer']) $(id).addEventListener('click', () => { panneau(false); if (id === 'appliquer') aller('resultats'); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && racine.classList.contains('filtres-ouverts') && !veilleur) panneau(false); });
document.querySelector('#resultats').addEventListener('click', (e) => { if (e.target.classList.contains('cadre')) panneau(false); });
matchMedia('(min-width: 960px)').addEventListener('change', () => panneau(false));
$('bulle').addEventListener('click', () => dansBulle && ouvrirFiche(dansBulle));
$('fiche').addEventListener('click', (e) => { if (e.target === $('fiche')) $('fiche').close(); });
$('fiche').addEventListener('close', () => { document.body.append($('avis-rapide')); history.replaceState(null, '', location.pathname + location.search); });
addEventListener('hashchange', ouvrirDepuisAdresse);
$('theme').addEventListener('click', () => { racine.dataset.theme = racine.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('theme', racine.dataset.theme); } catch { /* sans mémoire */ } peindreTheme(); });
$('maj').addEventListener('click', async () => { await fetch('/api/actualiser', { method: 'POST' }); charger(); });
$('maj').hidden = STATIQUE;
peindreTheme();
charger();
