# Concours ouverts

Search the open concours on emploi-public.ma by diploma, ministry and speciality.

The page opens on a 3D zellige panel. Each star is one open concours: the taller it is, the more posts it has,
its colour is the type of administration, and the ones in front close first. It follows the filters.

## Run

You need Node.js 20.18.1 or newer (`node -v`).

    npm install
    npm start

Open http://localhost:3000

The first start shows a list from 24 December 2026, while the app reads emploi-public.ma.
After that it updates every 6 hours, or when you press "Mettre à jour".

## Put it online (GitHub Pages)

1. On github.com, create an empty **public** repository named `concours-app` (no README).
2. In this folder, run these one at a time (replace YOUR-NAME):

       git init -b main
       git add .
       git commit -m "Concours app"
       git remote add origin https://github.com/YOUR-NAME/concours-app.git
       npm run publier

3. On GitHub: Settings, Pages, "Deploy from a branch", branch `main`, folder `/docs`, Save.
4. Your site: https://YOUR-NAME.github.io/concours-app/

To update the list later: `npm run publier`

## See visits and clicks

Your statistics are on https://abdelme.goatcounter.com

- The GoatCounter script is at the end of `public/index.html`. To use another account, replace `abdelme` there.
- Visits are counted automatically. Clicks appear as `open-concours`, `official-notice`, `apply`, `save`, `calendar` and `share`,
  followed by the name of the concours.
- Nothing is counted on localhost. To stop counting your own visits, open the site once in each of your browsers with
  `#toggle-goatcounter` at the end of its address.

## Files

| File | Role |
| --- | --- |
| `server.js` | Express server, API, automatic update |
| `crawler.js` | Reads the list pages, then each open concours |
| `publier.js` | Updates the list and sends the site to GitHub |
| `parser.js` | Turns the site's HTML into data |
| `public/classify.js` | Rules for diplomas and specialities. Add your own keywords here |
| `public/index.html`, `style.css`, `app.js` | The page |
| `public/scene.js` | The 3D panel (WebGL2, no library) |
| `public/fonts/`, `public/img/` | Fonts (Kufam and Figtree, free licence), icon, link preview, picture shown without 3D |
| `data/seed.json` | Starting list |
| `data/cache.json` | Last list read from the site (created by the app) |

## Change the look

- **Colours:** the first lines of `public/style.css`, once for light and once for dark (`data-theme=dark`).
  The 3D stars use `--azur`, `--emeraude` and `--safran`. The base of the panel is in `THEMES`, in `public/scene.js`.
- **Steps of the staircase:** `.marches button:nth-child(…)` in `public/style.css`.
- **Name and texts:** `public/index.html`.
- **Link preview:** replace `public/img/partage.jpg` (1200 × 630). It is a picture, so it does not follow the colours.

## Correct a concours

The site guesses the diploma from the grade. When the official notice says something else, add a line to
`CORRECTIONS` in `public/classify.js`: diplomas, a note, and `reserve: true` if only civil servants can apply.

## Settings (optional)

`PORT=3001 REFRESH_HOURS=12 npm start`

## If the update fails

- "site injoignable": open emploi-public.ma in your browser to check that it works, then press "Mettre à jour".
- "aucun concours lu": the site changed its pages. Fix the labels in `parser.js`, then run `npm test`.

`npm install` reports security warnings in cheerio, the library that reads emploi-public.ma. That code runs on your computer only:
it is not part of the site in `docs/`. Do not run `npm audit fix --force`, it would install a very old cheerio.
