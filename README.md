# CarFly

Een browserproject met een interactieve Google Maps-kaart, gebouwd met [Vite](https://vite.dev/).

## Starten

```bash
npm install
```

Voor gratis testen kun je een [Google Maps Demo Key](https://developers.google.com/maps/demo-key) aanvragen. Die ondersteunt kaartweergave via de Maps JavaScript API, maar heeft gebruikslimieten en is alleen bedoeld voor prototypes. Een gewone Google Maps API-key vereist een gekoppeld factureringsaccount. Beperk gewone keys in Google Cloud tot de toegestane HTTP-referrers en de Maps JavaScript API.

Kopieer `.env.example` naar `.env.local` (Vite leest `.env.example` zelf niet) en vul je key in:

```env
VITE_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
```

Vite geeft variabelen met het voorvoegsel `VITE_` door aan de browser. De key is daarom zichtbaar voor bezoekers. `.env.local` wordt niet naar Git gecommit.

Tijdens development zie je standaard een lokale mockkaart. Klik op **Google Maps inschakelen** om de echte kaart pas te laden wanneer je die nodig hebt. Met **Mockkaart tonen** herstart de pagina in mockmodus. De productiebuild laadt standaard de echte Google-kaart.

Klik op de minimap om één bestemming te plaatsen. De coördinaten verschijnen in de kaart-overlay en worden in `localStorage` bewaard, zodat ze na een refresh of wissel van kaartmodus terugkomen. Klik op **Verwijderen** om de bestemming te wissen. Klikken op de mockkaart levert gesimuleerde coördinaten op basis van de positie binnen de Mechelen-illustratie; die komen niet van echte straten of Google Maps.

Start vervolgens de ontwikkelserver:

```bash
npm run dev
```

Open daarna de link in de terminal (meestal http://localhost:5173).

## Werkwijze

1. Maak een issue met een template op GitHub.
2. Maak een branch: `githubnaam/issueN`.
3. Commit met conventional commits en `Refs #N`.
4. Sluit af met een commit met je reflectie en `Fixes #N`.
5. Open een pull request naar `main` en vraag een review.

Zie ook [AGENTS.md](AGENTS.md).

## Team

- Samuel Marquez Castro
- Jef Vereecke