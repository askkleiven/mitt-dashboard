# Mitt Dashboard

Personlig glass-dashboard for Windows (React + en liten Python-server) med JARVIS (Claude eller Gemini),
YouTube-statistikk, Gmail, kalender, aksjer, OneDrive og stemme.

**Første gang:** last ned full pakke (med Python) fra prosjektet, pakk ut og kjør `Start Dashboard.bat`.
Etter det oppdaterer appen seg selv fra dette repoet (grønn «Update»-knapp oppe til høyre).

Ingen nøkler, passord eller personlige data ligger i dette repoet. Alt slikt lagres bare på PC-en
i `C:\Users\<deg>\.betyoucant`.

## Mobilversjon
`docs/` er mobilversjonen (samme app, bygget med `VITE_TARGET=web`) og publiseres med GitHub Pages:
https://askkleiven.github.io/mitt-dashboard/ . Der snakker JARVIS med Gemini direkte fra telefonen, og
Google-innlogging skjer med en «Web application»-klient. Nøkler lagres bare i telefonens nettleser.
Bygg den med `cd kildekode && npm run build:web` (skriver til `docs/`).

## Slik publiseres en ny versjon
1. Gjør endringene (React-kilden ligger i `kildekode/`, serveren i `app/`).
2. Bygg nettsiden: `cd kildekode && npm ci && npm run build`, og kopier `dist/` til `app/web/`.
3. Øk `version` i `app/release.json` og tallet i `app/version.txt` (samme tall), og skriv korte notater.
4. Commit og push til `main`. Ferdig: appene finner oppdateringen innen 6 timer (eller med «Check» i Settings).

Appen leser `app/release.json` fra `main` og laster ned hele repoet som zip (codeload.github.com).
«Start Dashboard.bat» kopierer `_update/` over programmet før Python starter. `python/`, `app/lib/`,
`README.md` og selve `.bat`-fila byttes aldri ut. Repoet må være **offentlig** for at nedlastingen skal virke.
Trenger en versjon nye Python-pakker, må det lages en ny full pakke.
