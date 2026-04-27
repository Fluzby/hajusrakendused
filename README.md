# Hajusrakenduse One Pager

Üks lehekülg, mis sisaldab järgmisi funktsioone:

- Ilm: OpenWeatherMap API ja lokaalne vahemälu.
- Kaardirakendus: OpenStreetMap + Leaflet markerite lisamiseks ja haldamiseks.
- Blogi: postituste ja kommentaaride CRUD, lihtne registreerimine / sisselogimine.
- E-pood: 9 toodet, ostukorv, tellimuse salvestamine ja makse stsenaariumide käsitlemine.
- Isiklik API: "favorites" andmete lisamine ja filtrimine JSON API kaudu.

## Käivitamine

1. Installi sõltuvused:

```bash
npm install
```

2. Lisa `.env` järgmiste väärtustega:

```env
OPENWEATHER_API_KEY=YOUR_OPENWEATHER_KEY
```

3. Käivita server:

```bash
npm start
```

4. Ava brauseris `http://localhost:3000`.

## Märkused

- Ilmaotsing kasutab OpenWeatherMap API-d; `OPENWEATHER_API_KEY` peab olema seadistatud.
- Makselahendus on demoorientatsiooni jaoks simuleeritud, kuid tellimuste andmed salvestatakse `data/orders.json`.
- Kaardi markerid, blogipostitused, kommentaarid ja muud andmed talletatakse JSON-failides kaustas `data`.
