# Mitt Dashboard

Personlig glass-dashboard for Windows (React + en liten Python-server) med JARVIS (Claude eller Gemini),
YouTube-statistikk, Gmail, kalender, aksjer, OneDrive og stemme.

**Last ned:** se [Releases](../../releases). Første gang: last ned `Mitt-Dashboard-vN.zip`, pakk ut og kjør
`Start Dashboard.bat`. Etter det oppdaterer appen seg selv (grønn «Update»-knapp oppe til høyre).

Ingen nøkler, passord eller personlige data ligger i dette repoet. Alt slikt lagres bare på PC-en
i `C:\Users\<deg>\.betyoucant`.

## Slik publiseres en ny versjon
1. Øk tallet i `app/version.txt` (f.eks. 8 → 9).
2. Bygg nettsiden: `cd kildekode && npm ci && npm run build`, kopier `dist/` til `app/web/`.
3. Lag oppdateringspakken: zip mappen `Dashboard/` **uten** `python/` og `app/lib/`
   → `Mitt-Dashboard-update.zip` (rundt 0,6 MB).
4. Lag også full pakke `Mitt-Dashboard-vN.zip` (med `python/` og `app/lib/`) for nye installasjoner.
5. Lag en GitHub-release med tag `vN` og last opp begge zip-filene. Release-teksten vises i appen.

Appen leser `releases/latest` fra repoet i `app/update.json`. «Start Dashboard.bat» kopierer
`_update/` over programmet før Python starter. Mappen `python/` og selve `.bat`-fila byttes aldri ut.
Trenger en versjon nye Python-pakker, legg `app/lib/` med i oppdateringspakken.
