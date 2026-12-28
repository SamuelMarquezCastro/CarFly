# CarFly

Een browserproject met een interactieve minimap van Mechelen, gebouwd met [Vite](https://vite.dev/), [Leaflet](https://leafletjs.com/) en [OpenStreetMap](https://www.openstreetmap.org/).

## Starten

```bash
npm install
```

De minimap gebruikt Leaflet om OpenStreetMap-kaarttegels te tonen. Hiervoor is geen Google Maps API-key of betaalaccount nodig. De publieke OSM-tegelserver heeft wel gebruiksregels en geen onbeperkte capaciteit of SLA; laad tegels alleen tijdens normaal kaartgebruik en sla ze niet vooraf massaal op. Zie het [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/).

De kaart toont de verplichte aanklikbare bronvermelding **© OpenStreetMap contributors**. Klik op de minimap om één bestemming te plaatsen. De coördinaten verschijnen in de kaart-overlay en worden in `localStorage` bewaard, zodat ze na een refresh terugkomen. Klik op **Verwijderen** om de bestemming en de opslag te wissen.

De Flight HUD toont de horizontale afstand tot de bestemming. Onder 1 km wordt de afstand in meters getoond; vanaf 1 km in kilometers met één decimaal. Zonder bestemming staat er **Kies een bestemming**.

De minimap toont ook de positie en horizontale bewegingsrichting van de 3D-auto, bijgewerkt per animatieframe voor vloeiende beweging. De pijl volgt de afgelegde richting en blijft staan als de auto stopt. Sleep de kaart om automatisch volgen te pauzeren; klik op **Volg auto** om weer te centreren zonder het zoomniveau te wijzigen.

Start vervolgens de ontwikkelserver:

```bash
npm run dev
```

Open daarna de link in de terminal (meestal http://localhost:5173).

## Besturing

| Toets | Actie |
| --- | --- |
| `W` / `↑` | Versnellen |
| `S` / `↓` | Afremmen en achteruit |
| `A` / `←` | Naar links draaien |
| `D` / `→` | Naar rechts draaien |
| `Space` | Stijgen |
| `Shift` | Dalen |
| `R` | Terug naar de startplek |
| `H` | Uitleg over de besturing tonen of verbergen |

Onderaan het scherm staat een korte uitleg die verdwijnt zodra je begint te vliegen. Bij hoge snelheid wordt de kijkhoek van de camera breder.

## Fotorealistische 3D-stad

Zonder extra instellingen toont CarFly eigen 3D-blokken uit OpenStreetMap-gebouwen. Voor de fotorealistische stad (Google Photorealistic 3D Tiles) heb je een gratis token van Cesium ion nodig:

1. Maak een gratis account op [Cesium ion](https://ion.cesium.com/).
2. Voeg in de **Asset Depot** het asset **Google Photorealistic 3D Tiles** toe aan je account.
3. Kopieer een token bij **Access Tokens**.
4. Maak in de hoofdmap van het project een bestand `.env.local` met:

   ```
   VITE_CESIUM_ION_TOKEN=plak-hier-je-eigen-token
   ```

5. Herstart `npm run dev`.

`.env.local` staat in `.gitignore`: zet je token nooit in een commit. `.env.example` toont alleen welke variabele nodig is.

## Bronnen

- Kaart en gebouwen: © OpenStreetMap contributors
- Fotorealistische 3D-stad: Google Photorealistic 3D Tiles via Cesium ion
- Lucht (HDRI): [Poly Haven](https://polyhaven.com/), CC0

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