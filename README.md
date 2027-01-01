# CarFly

Een browserproject met een interactieve minimap van Mechelen, gebouwd met [Vite](https://vite.dev/), [Leaflet](https://leafletjs.com/) en [OpenStreetMap](https://www.openstreetmap.org/).

## Starten

```bash
npm install
```

De minimap gebruikt Leaflet om OpenStreetMap-kaarttegels te tonen. Hiervoor is geen Google Maps API-key of betaalaccount nodig. De publieke OSM-tegelserver heeft wel gebruiksregels en geen onbeperkte capaciteit of SLA; laad tegels alleen tijdens normaal kaartgebruik en sla ze niet vooraf massaal op. Zie het [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/).

De kaart toont de verplichte aanklikbare bronvermelding **© OpenStreetMap contributors**. Klik tijdens de vlucht op de minimap om zelf een bestemming te kiezen; die vervangt de laatste stop van je opdracht.

De Flight HUD toont je opdracht, de richting en afstand tot de volgende stop, de tijd, je ringen, je snelheid en je hoogte. Onder 1 km staat de afstand in meters, daarboven in kilometers.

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
| `Space` | Opstijgen (even inhouden op de grond) en stijgen |
| `Shift` | Dalen |
| `Q` / `E` | Rol naar links of rechts (in de lucht) |
| `R` | Opdracht opnieuw beginnen |
| `H` | Uitleg over de besturing tonen of verbergen |
| `M` | Geluid aan of uit |
| `F` | Beelden per seconde (FPS) tonen |
| `Esc` | Terug naar het menu |

Op een gsm of tablet stuur je met de knop links en stijg of daal je met de knoppen rechts.

Onderaan het scherm staat een korte uitleg die verdwijnt zodra je begint te vliegen. Bij hoge snelheid wordt de kijkhoek van de camera breder.

## Opdrachten en score

- **Pakket leveren:** breng het pakket naar de aangeduide plek.
- **Vriend ophalen:** land eerst bij je vriend en breng hem daarna naar zijn bestemming.
- **Vrije vlucht:** vlieg rond en kies zelf een bestemming op de kaart.

Je vertrekt op straat en landt door bijna stil te staan op het ronde platform bij je bestemming. Je score telt op uit tijd (maximaal 5000), precisie (maximaal 3000) en 500 per ring. Een harde botsing kost 250 punten.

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
- Lettertype: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License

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