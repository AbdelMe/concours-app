// Lecture des pages d'emploi-public.ma.
// On s'appuie sur les liens et les libellés (« Limite de dépôt », « Spécialité »…),
// pas sur les classes CSS, pour mieux résister aux changements de mise en page.
import * as cheerio from 'cheerio';
import { norm } from './public/classify.js';

const ID = /\/concours\/details\/([0-9a-f-]{36})/i;
const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };

export function lireDate(s) {
  const m = /(\d{1,2})(?:er)? +([a-z]+) +(\d{4})(?: *(?:-|a) *(\d{1,2}):(\d{2}))?/.exec(norm(s));
  if (!m || !MOIS[m[2]]) return null;
  const p = (n) => String(n).padStart(2, '0');
  return `${m[3]}-${p(MOIS[m[2]])}-${p(m[1])}T${m[4] ? `${p(m[4])}:${m[5]}` : '23:59'}`;
}

function lignes($, el) {
  const out = [];
  const visite = (n) => {
    if (n.type === 'text') { const t = n.data.replace(/\s+/g, ' ').trim(); if (t) out.push(t); }
    else if (!['script', 'style', 'noscript', 'svg'].includes(n.name)) (n.children || []).forEach(visite);
  };
  $(el).toArray().forEach(visite);
  return out;
}

const apres = (txt, re) => { const m = re.exec(txt); return m ? txt.slice(m.index + m[0].length, m.index + m[0].length + 60) : ''; };
const nettoieTitre = (t) => t.replace(/^avis de concours de recrutement (de |d'|d’|des )?/i, '').replace(/^concours de recrutement ?: ?/i, '').replace(/^./, (c) => c.toUpperCase());

export function lireListe(html, base) {
  const $ = cheerio.load(html);
  const ids = (el) => new Set($(el).find('a[href]').addBack('a[href]').toArray().map((a) => ID.exec($(a).attr('href'))?.[1]).filter(Boolean));
  const vus = new Map();
  $('a[href]').each((_, a) => {
    const id = ID.exec($(a).attr('href'))?.[1];
    if (!id || vus.has(id)) return;
    // On remonte jusqu'au plus grand bloc qui ne parle que de ce concours.
    let bloc = a;
    while (bloc.parent && bloc.parent.type === 'tag' && !['body', 'html', 'main'].includes(bloc.parent.name)) {
      const p = bloc.parent;
      const t = $(p).text();
      if (ids(p).size > 1 || t.length > 1500 || (t.match(/limite de d[ée]p[ôo]t/gi) || []).length > 1) break;
      bloc = p;
    }
    const ls = lignes($, bloc);
    const txt = ls.join(' ');
    const titreEl = $(bloc).find('h1,h2,h3,h4,h5').first().text().replace(/\s+/g, ' ').trim();
    const brut = titreEl || ls.find((l) => /recrutement|publication/i.test(l)) || $(a).text().trim() || ls[0] || '';
    const n = norm(txt);
    const suite = /publication de la liste|convocation|resultat|report du|annulation/.test(n);
    const reste = ls.filter((l) => l !== brut && nettoieTitre(l) !== nettoieTitre(brut)
      && !/^(annonce|d[ée]p[ôo]t en ligne|\d+ ?postes?|postes?|\d+|limite|date|code|avis de|:|-|\d+ jours?|voir|postuler|\d{1,2} [a-zéû]+ \d{4})/i.test(l));
    const code = /C ?(\d{4,6}\/\d{2})/.exec(txt);
    vus.set(id, {
      id, suite,
      titre: nettoieTitre(brut),
      admin: reste[0] || '',
      postes: Number(/(\d[\d .]*) ?postes?\b/i.exec(txt)?.[1]?.replace(/\D/g, '')) || null,
      limite: lireDate(apres(txt, /limite de d[ée]p[ôo]t ?:?/i)),
      examen: lireDate(apres(txt, /date du concours ?:?/i))?.slice(0, 10) || null,
      code: code ? `C ${code[1]}` : null,
      url: new URL($(a).attr('href'), base).href,
    });
  });
  return [...vus.values()];
}

const LIBELLES = /^(administration qui recrute|d[ée]lai de d[ée]p[ôo]t|date du concours|date de publication|grade|sp[ée]cialit[ée]s?|nom du poste|nombre de postes|type de recrutement|type de d[ée]p[ôo]t|site de d[ée]p[ôo]t|code du concours|description|t[ée]l[ée]chargement|d[ée]tail de l'annonce|dipl[ôo]mes?( requis)?|arr[êe]t[ée]|avis|postuler|je postule|concours similaires|derni[èe]re chance)\b/i;

export function lireDetail(html) {
  const $ = cheerio.load(html);
  let ls = lignes($, $('body'));
  const fin = ls.findIndex((l) => /^(concours similaires|derni[èe]re chance)/i.test(l));
  if (fin > 0) ls = ls.slice(0, fin);
  const champ = (re) => {
    for (let i = 0; i < ls.length; i++) {
      const m = re.exec(ls[i]);
      if (!m) continue;
      const v = [ls[i].slice(m[0].length)];
      for (let j = i + 1; j < ls.length && !LIBELLES.test(ls[j]) && v.length < 40; j++) v.push(ls[j]);
      const r = v.join(' ').replace(/^[\s:]+/, '').trim();
      if (r) return r;
    }
    return '';
  };
  const debut = champ(/^administration qui recrute/i);
  const spec = champ(/^sp[ée]cialit[ée]s?/i).split(/(?:^|\s)- ?/).map((s) => s.trim()).filter(Boolean).join(', ');
  return {
    admin: debut,
    grade: champ(/^grade/i),
    specialites: spec,
    postes: parseInt(champ(/^nombre de postes/i), 10) || null,
    limite: lireDate(champ(/^d[ée]lai de d[ée]p[ôo]t( des candidatures)?/i)),
    examen: lireDate(champ(/^date du concours/i))?.slice(0, 10) || null,
    depot: /https?:\/\/[^\s"]+/.exec(champ(/^site de d[ée]p[ôo]t/i))?.[0] || null,
  };
}
