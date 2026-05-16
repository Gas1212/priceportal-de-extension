# PricePortal DE — Amazon Preisvergleich

Chrome-Erweiterung (Manifest V3) — injiziert einen **"Bei Amazon ansehen →"** Button auf deutschen Produkt­seiten von MediaMarkt, Saturn, Otto und Kaufland. Klick → Amazon.de mit Affiliate-Tag.

---

## Installation

```bash
node icons/generate-icons.js    # Icons generieren (einmalig)
```

1. `chrome://extensions` öffnen
2. **Entwicklermodus** aktivieren (oben rechts)
3. **Entpackte Erweiterung laden** → diesen Ordner auswählen
4. Produktseite auf einem der 4 Shops besuchen

---

## Testseiten

| Shop | Beispiel-URL |
|------|-------------|
| MediaMarkt | `https://www.mediamarkt.de/de/product/_samsung-...` |
| Saturn | `https://www.saturn.de/de/product/_...` |
| Otto | `https://www.otto.de/p/...` |
| Kaufland | `https://www.kaufland.de/product/...` |

---

## Widget-Verhalten

```
LOADING → (Background Worker antwortet) → FOUND oder NOT_FOUND

FOUND, Amazon günstiger:
  "Amazon: 249,00 €"
  "50,00 € günstiger (−17%)"  ← grün
  CTA: "Für 249,00 € kaufen →"

FOUND, gleicher Preis:
  "Amazon: 299,00 €"
  "Gleicher Preis"  ← grau
  CTA: "Bei Amazon ansehen →"

FOUND, Amazon teurer:
  Nur "Bei Amazon ansehen →"  (kein Nachteil anzeigen)

NOT_FOUND:
  "Auf Amazon suchen →"  (Suche-URL mit Tag = trotzdem Provision möglich)
```

---

## Selektoren nach Website

Basierend auf echten Seiten-HTMLs analysiert (`store html/`):

### MediaMarkt & Saturn (gleiches MMS-Frontend)
| Daten | Selektor |
|-------|---------|
| Titel | `[data-test="product-title"]` + JSON-LD `.object.name` |
| Preis | `[data-test="branded-price-whole-value/decimal"]` + JSON-LD `.object.offers.price` |
| Marke | JSON-LD `.object.brand.name` |
| EAN | JSON-LD `.object.gtin13` |
| Bild | JSON-LD `.object.image[0]` |

### Otto
| Daten | Selektor |
|-------|---------|
| Titel | `[data-qa="variationName"]`, `h1.pdp_short-info` |
| Preis | `.js_pdp_price__retail-price__value_original` |
| Marke | JSON-LD `#product_data_json → brand.name` |
| EAN | JSON-LD `#product_data_json → gtin13` |
| Bild | `.pdp_main-image__image` |

### Kaufland
| Daten | Selektor |
|-------|---------|
| Titel | `.pdp-base-info-card__headline` |
| Preis | `.pdp-buybox-price`, `.product-price__final-price`, `.rd-price-information__price` |
| EAN | `meta[property="product:gtin"]` oder Detail-Tabelle |
| Bild | `.product-image__image` (Hauptgalerie) |

---

## Affiliate-Tag ändern

In **zwei Dateien**:
```
amazon-search.js  →  var AFFILIATE_TAG = 'DEIN-TAG-HIER';
background.js     →  url: `...?tag=DEIN-TAG-HIER`
```

---

## Neuen Shop hinzufügen

1. `extractors/newsite.js` erstellen → `function extractProductNewsite() {...}`
2. `manifest.json`: URL-Pattern in `host_permissions` + `content_scripts.matches` + `js`-Array hinzufügen
3. `amazon-search.js` → `detectSite()`: neuen hostname-Eintrag hinzufügen
4. `widget.js` → `findInsertionPoint()`: Selektoren für Kauf-Button eintragen
5. `content.js` → `extractFor()` + `waitForPrice()`: neues site-Mapping eintragen
6. `popup.html/js`: Toggle hinzufügen

---

## Dateistruktur

```
manifest.json            MV3-Konfiguration
amazon-search.js         Query-Builder + gemeinsame Hilfsfunktionen (1. geladen)
extractors/
  mediamarkt.js          MediaMarkt.de Extraktor
  saturn.js              Saturn.de Extraktor
  otto.js                Otto.de Extraktor
  kaufland.js            Kaufland.de Extraktor
widget.js                Widget-Injektion + UI-Zustandsautomat
content.js               Orchestrator (zuletzt geladen)
background.js            Service Worker — Fetch-Proxy + Cache + Tracking
popup.html + popup.js    Erweiterungs-Popup (Statistiken + Toggles)
popup.css                Popup-Styles
styles.css               Widget-CSS (scoped auf #pp-widget)
icons/
  generate-icons.js      Node-Script für PNG-Icons (zero dependencies)
  16.png / 48.png / 128.png
```

---

## Monetarisierung

- **Affiliate-Link** auf alle CTA-Buttons: `?tag=bestprice2109-21`
- **Cookie-Laufzeit**: 24 Stunden (Amazon-Standard)
- **Provision**: ~3% auf Electronics auf Amazon.de (1,5–10% je nach Kategorie)
- Popup zeigt geschätzte Provision: `Klicks × 3% × 85 € Ø-Bestellwert`

**Synergie mit preisradio.de**: Gleicher Affiliate-Tag → gemeinsame Attribution für Nutzer, die über beide Kanäle auf Amazon kommen.
