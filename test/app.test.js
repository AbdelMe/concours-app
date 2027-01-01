import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { lireListe, lireDetail, lireDate } from '../parser.js';
import { DIPLOMES, CORRECTIONS, diplomesDuPoste, specialitesDuTexte, lireCertificat, maintenantMaroc } from '../public/classify.js';

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
const carte = (id, titre, admin, nature, postes, limite) => `<div class="col"><a href="/fr/concours/details/${id}"><h2>${titre}</h2></a>
 <div><span>${admin}</span><span>${nature}</span><span>${postes} postes</span></div>
 <p>Limite de dépôt : <b>${limite} - 16:30</b></p><p>Date du concours : 10 Janvier 2099</p><p>Code du concours : C 44891/26</p></div>`;
const LISTE = `<body><nav><a href="/fr">Accueil</a></nav><h1>Concours de recrutement</h1><div>
 ${carte(A, "Avis de concours de recrutement de Ingénieur d'Etat 1er grade - Echelle 11", 'Ministère de la Santé et de la Protection sociale', 'Annonce', '1 020', '28 Décembre 2098')}
 ${carte(B, "Publication de la liste des convoqués pour l'examen écrit du concours", 'Ministère X', 'Convocation', 3, '4 Décembre 2098')}
 ${carte(C, 'Avis de concours de recrutement de Technicien de 3ème grade - Echelle 9', 'Province Y', 'Annonce', 2, '4 Décembre 2020')}</div></body>`;
const FICHE = `<body><h1>Concours de recrutement : Ingénieur d'Etat 1er grade - echelle 11</h1><h2>Détail de l'annonce</h2>
 <h3>Administration qui recrute</h3><p>Ministère de la Santé</p><h3>Délai de dépôt des candidatures</h3><p>28 Décembre 2098 - 16:30</p>
 <h3>Date du concours</h3><p>10 Janvier 2099</p><h2>Description</h2><ul><li>Grade : <b>Ingénieur d'Etat 1er grade</b></li>
 <li>Spécialité : <b>- Biomédical<br>- Informatique</b></li><li>Nombre de postes : <b>20</b></li><li>Site de dépôt : <b>https://exemple.ma/x</b></li></ul>
 <h2>Concours similaires</h2><p>Spécialité : Droit</p></body>`;

test('liste', () => {
  const [a, b] = lireListe(LISTE, 'https://www.emploi-public.ma');
  assert.equal(a.titre, "Ingénieur d'Etat 1er grade - Echelle 11");
  assert.equal(a.admin, 'Ministère de la Santé et de la Protection sociale');
  assert.deepEqual([a.postes, a.limite, a.examen, a.code, a.suite], [1020, '2098-12-28T16:30', '2099-01-10', 'C 44891/26', false]);
  assert.equal(b.suite, true);
});
test('fiche', () => {
  const d = lireDetail(FICHE);
  assert.deepEqual([d.admin, d.specialites, d.postes, d.limite, d.depot], ['Ministère de la Santé', 'Biomédical, Informatique', 20, '2098-12-28T16:30', 'https://exemple.ma/x']);
});
test('dates', () => { assert.equal(lireDate('1er Août 2027'), '2027-08-01T23:59'); assert.equal(lireDate('bientôt'), null); });
test('heure du Maroc : GMT, été comme hiver', () => {
  assert.equal(maintenantMaroc(new Date('2026-12-28T16:29:59Z')), '2026-12-28T16:29');
  assert.equal(maintenantMaroc(new Date('2027-07-01T08:05:00Z')), '2027-07-01T08:05');
});
test('diplômes et spécialités', () => {
  assert.deepEqual(diplomesDuPoste('Technicien de 3ème grade - Echelle 9'), ['bac2']);
  assert.deepEqual(diplomesDuPoste('Administrateur 2ème grade - Echelle 11'), ['master']);
  assert.deepEqual(diplomesDuPoste("Rédacteur Judiciaire 4ème grade - Echelle 8"), ['bac']);
  assert.deepEqual(diplomesDuPoste('Administrateur de deuxième grade au profit de la Faculté des Sciences'), ['master']);
  assert.deepEqual(diplomesDuPoste('Maitres de conférences'), ['doc']);
  assert.deepEqual(diplomesDuPoste("Professeur de l'enseignement supérieur"), ['doc']);
  assert.deepEqual(diplomesDuPoste("Professeur de l'enseignement secondaire qualifié 1er grade - Echelle 11"), ['master']);
  assert.deepEqual(specialitesDuTexte('Biomédical, Informatique'), ['info', 'sante']);
  assert.deepEqual(lireCertificat('DTS développement web'), { diplomes: ['bac2'], specialites: ['info'] });
  assert.deepEqual(lireCertificat('licence en droit'), { diplomes: ['bac3'], specialites: ['droit'] });
  assert.deepEqual(lireCertificat('technicien spécialisé réseaux informatiques').diplomes, ['bac2']);
});
test('corrections : identifiants et diplômes connus', () => {
  for (const [id, c] of Object.entries(CORRECTIONS)) {
    assert.match(id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    for (const d of c.dip || []) assert.ok(DIPLOMES.some((x) => x.id === d), d);
  }
});
test('parcours complet sur un faux site', async () => {
  const s = http.createServer((q, r) => {
    if (q.url === '/robots.txt') { r.statusCode = 404; return r.end(); }
    r.end(q.url.includes('/details/') ? FICHE : q.url.includes('service_etat') ? LISTE : '<body></body>');
  }).listen(0);
  await new Promise((ok) => s.once('listening', ok));
  process.env.BASE_URL = `http://localhost:${s.address().port}`;
  const { parcourir } = await import('../crawler.js');
  const { concours, erreurs } = await parcourir([]);
  s.closeAllConnections(); s.close();
  assert.equal(erreurs.length, 0);
  assert.equal(concours.length, 1);
  assert.equal(concours[0].specialites, 'Biomédical, Informatique');
  assert.equal(concours[0].type, 'etat');
});
