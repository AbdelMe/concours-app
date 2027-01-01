// Parcourt les listes d'emploi-public.ma et garde les concours encore ouverts.
import { lireListe, lireDetail } from './parser.js';
import { maintenantMaroc } from './public/classify.js';

export const BASE = process.env.BASE_URL || 'https://www.emploi-public.ma';
const TYPES = [['etat', 'service_etat'], ['collectivite', 'collec'], ['etablissement', 'etab_publics']];
const PAGES_MAX = Number(process.env.PAGES_MAX) || 60;
const PAGES_SANS_NOUVEAU = 5; // on s'arrête après 5 pages sans concours ouvert nouveau
const PARALLELE = 4;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(url) {
  let err;
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await pause(1000 * essai);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'concours-app/1.0 (usage personnel)', 'Accept-Language': 'fr' } });
      if (r.ok) return await r.text();
      err = new Error(`le site a répondu ${r.status}`);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) {
      err = new Error(e.name === 'TimeoutError' ? 'le site ne répond pas' : e.cause?.code || e.message);
    }
  }
  throw err;
}

// Respecte robots.txt : arrête tout si les pages de concours y sont interdites.
async function verifieRobots() {
  let r;
  try { r = await fetch(`${BASE}/robots.txt`, { signal: AbortSignal.timeout(20000) }); } catch { throw new Error('site injoignable'); }
  if (!r.ok) return;
  let concerne = false;
  for (const l of (await r.text()).split('\n')) {
    const [k, ...v] = l.split('#')[0].split(':');
    const val = v.join(':').trim();
    if (/^\s*user-agent/i.test(k)) concerne = val === '*';
    else if (concerne && /^\s*disallow/i.test(k) && val && '/fr/concours'.startsWith(val.replace(/\*$/, ''))) throw new Error('robots.txt interdit la lecture automatique des concours');
  }
}

async function enParallele(liste, fn) {
  const file = [...liste];
  await Promise.all(Array.from({ length: PARALLELE }, async () => { while (file.length) await fn(file.shift()); }));
}

// `anciens` : concours déjà connus, pour ne pas relire leurs fiches.
export async function parcourir(anciens, progres = () => {}) {
  await verifieRobots();
  const connus = new Map(anciens.map((c) => [c.id, c]));
  const trouves = new Map();
  const erreurs = [];

  await Promise.all(TYPES.map(async ([type, stat]) => {
    const vus = new Set();
    let vides = 0;
    try {
      for (let p = 1; p <= PAGES_MAX && vides < PAGES_SANS_NOUVEAU; p++) {
        const cartes = lireListe(await page(`${BASE}/fr/concours-liste?stat=${stat}&corps=0&region=0&procedure=0&page=${p}`), BASE);
        const neufs = cartes.filter((c) => !vus.has(c.id));
        if (!neufs.length) break;
        const maintenant = maintenantMaroc();
        let ouverts = 0;
        for (const c of neufs) {
          vus.add(c.id);
          if (c.suite || !c.limite || c.limite < maintenant) continue;
          ouverts++;
          if (!trouves.has(c.id)) trouves.set(c.id, { ...c, type });
        }
        vides = ouverts ? 0 : vides + 1;
        progres(`${trouves.size} concours ouverts trouvés`);
        await pause(250);
      }
    } catch (e) {
      erreurs.push({ type, message: e.message });
    }
  }));

  let faits = 0;
  await enParallele(trouves.values(), async (c) => {
    const vieux = connus.get(c.id);
    if (vieux?.complet && vieux.limite === c.limite) Object.assign(c, { admin: vieux.admin, titre: vieux.titre, specialites: vieux.specialites, depot: vieux.depot, complet: true });
    else {
      try {
        const d = lireDetail(await page(c.url));
        for (const [k, v] of Object.entries(d)) if (v && k !== 'grade') c[k] = v;
        c.complet = true;
      } catch { /* la fiche sera relue à la prochaine mise à jour */ }
    }
    delete c.suite;
    progres(`fiches lues : ${++faits} sur ${trouves.size}`);
  });

  // Une rubrique en erreur garde ses concours précédents.
  for (const { type } of erreurs) for (const c of anciens) if (c.type === type && !trouves.has(c.id)) trouves.set(c.id, c);
  if (erreurs.length === TYPES.length) throw new Error(erreurs[0].message);
  if (!trouves.size) throw new Error('aucun concours lu : la mise en page du site a peut-être changé');
  return { concours: [...trouves.values()], erreurs };
}
