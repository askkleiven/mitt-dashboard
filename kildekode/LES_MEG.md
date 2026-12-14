# Kildekode – Glassy Dashboard (React + Vite + TypeScript + Tailwind + Framer Motion)

Du trenger IKKE denne mappen for å bruke appen. Den ferdig bygde versjonen ligger i `app/web/`.

Vil du endre designet (krever Node.js):

    cd kildekode
    npm install
    npm run dev      # forhåndsvisning med hot reload (start "Start Dashboard.bat" samtidig for ekte data)
    npm run build    # lager dist/ – kopier innholdet til ../app/web/

Struktur:
- `src/lib/theme.tsx` – glass-tint (Neutral/Blue/Purple/Emerald/Rose) og blur (Low/Medium/High)
- `src/lib/data.tsx` – henter ekte data fra det lokale Python-programmet, ellers realistiske demo-data
- `src/components/` – Glass, StatCard, Sparkline, Clock, Calendar, Sidebar, Widgets
- `src/pages/` – Dashboard, Analytics, Schedule, Markets, Finance, Media/Inbox/Activity/Notifications, Settings
