// Met la liste à jour, prépare le site dans docs/, puis l'envoie sur GitHub.
//   npm run publier                      lit emploi-public.ma puis publie
//   npm run publier -- --sans-lecture    publie la dernière liste connue
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parcourir } from './crawler.js';
import { maintenantMaroc } from './public/classify.js';

const ici = (p) => fileURLToPath(new URL(p, import.meta.url));
const lire = async (n) => { try { return JSON.parse(await readFile(ici(`./data/${n}`), 'utf8')); } catch { return null; } };
const git = (...a) => execFileSync('git', a, { cwd: ici('.'), encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim();
const stop = (m) => { console.error(`\n${m}`); process.exit(1); };

let base = (await lire('cache.json')) || (await lire('seed.json'));
if (!process.argv.includes('--sans-lecture')) {
  console.log('Lecture de emploi-public.ma…');
  try {
    const r = await parcourir(base.source === 'site' ? base.concours : [], (p) => process.stdout.write(`\r${p}      `));
    base = { source: 'site', date: new Date().toISOString(), concours: r.concours };
    await writeFile(ici('./data/cache.json'), JSON.stringify(base));
    if (r.erreurs.length) console.warn(`\nLecture incomplète : ${r.erreurs.map((e) => e.message).join(', ')}`);
  } catch (e) {
    stop(`Lecture impossible : ${e.message}. Rien n'a été publié.\nPour publier la dernière liste connue : npm run publier -- --sans-lecture`);
  }
}

// Adresse publique du site, d'après le dépôt GitHub : les aperçus de lien (WhatsApp, Facebook) exigent une adresse complète.
function adresse() {
  let m = null;
  try { m = /github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ici('.'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch { /* dossier pas encore relié */ }
  if (!m) return '';
  const hote = `${m[1].toLowerCase()}.github.io`;
  return `https://${hote}/${m[2].toLowerCase() === hote ? '' : `${m[2]}/`}`;
}

const maintenant = maintenantMaroc();
const concours = base.concours.filter((c) => c.limite >= maintenant);
await rm(ici('./docs'), { recursive: true, force: true });
await cp(ici('./public'), ici('./docs'), { recursive: true });
const html = await readFile(ici('./docs/index.html'), 'utf8'), site = adresse();
await writeFile(ici('./docs/index.html'), html
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta name="mode" content="statique">${site ? `\n<link rel="canonical" href="${site}">\n<meta property="og:url" content="${site}">` : ''}`)
  .replace('content="img/partage.jpg"', `content="${site}img/partage.jpg"`));
await writeFile(ici('./docs/concours.json'), JSON.stringify({ ...base, concours, etat: { enCours: false, erreur: null } }));
await writeFile(ici('./docs/.nojekyll'), '');
console.log(`\nSite prêt dans docs/ : ${concours.length} concours ouverts`);

try { git('remote', 'get-url', 'origin'); } catch { stop("Ce dossier n'est pas encore relié à GitHub. Suivez la partie « Put it online » du README."); }
try {
  git('add', '-A', 'docs');
  if (git('status', '--porcelain', '--', 'docs')) git('commit', '-m', `Liste du ${maintenant.replace('T', ' ')}`, '--', 'docs');
  git('push', '-u', 'origin', 'HEAD');
} catch { stop("L'envoi vers GitHub a échoué. Lisez le message de git juste au-dessus."); }
console.log('Envoyé sur GitHub. Le site change dans quelques minutes.');
