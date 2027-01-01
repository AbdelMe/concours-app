import express from 'express';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parcourir } from './crawler.js';
import { maintenantMaroc } from './public/classify.js';

const PORT = Number(process.env.PORT) || 3000;
const HEURES = Number(process.env.REFRESH_HOURS) || 6;
const fichier = (n) => new URL(`./data/${n}`, import.meta.url);
const lire = async (n) => { try { return JSON.parse(await readFile(fichier(n), 'utf8')); } catch { return null; } };

let base = (await lire('cache.json')) || (await lire('seed.json')) || { source: 'site', date: null, concours: [] };
let etat = { enCours: false, progres: '', erreur: null };

async function actualiser() {
  if (etat.enCours) return;
  etat = { enCours: true, progres: 'connexion à emploi-public.ma', erreur: null };
  try {
    const anciens = base.source === 'site' ? base.concours : [];
    const r = await parcourir(anciens, (p) => { etat.progres = p; });
    base = { source: 'site', date: new Date().toISOString(), concours: r.concours };
    if (r.erreurs.length) etat.erreur = `lecture incomplète (${r.erreurs.map((e) => e.message).join(', ')})`;
    await writeFile(fichier('cache.tmp'), JSON.stringify(base));
    await rename(fichier('cache.tmp'), fichier('cache.json'));
    console.log(`${base.concours.length} concours ouverts enregistrés`);
  } catch (e) {
    etat.erreur = e.message;
    console.error('Mise à jour impossible :', e.message);
  } finally {
    etat.enCours = false;
  }
}

const app = express();
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));
app.get('/api/concours', (_, res) => {
  const maintenant = maintenantMaroc();
  res.json({ ...base, etat, concours: base.concours.filter((c) => c.limite >= maintenant) });
});
app.get('/api/etat', (_, res) => res.json({ ...etat, date: base.date }));
app.post('/api/actualiser', (_, res) => { actualiser(); res.status(202).json(etat); });

app.listen(PORT, '127.0.0.1', (e) => {
  if (e) { console.error(e.code === 'EADDRINUSE' ? `Le port ${PORT} est déjà pris. Essayez : PORT=3001 npm start` : e.message); process.exit(1); }
  console.log(`Ouvrez http://localhost:${PORT}`);
  const age = base.source === 'site' && base.date ? Date.now() - Date.parse(base.date) : Infinity;
  if (age > HEURES * 3600e3) actualiser();
  setInterval(actualiser, HEURES * 3600e3);
});
