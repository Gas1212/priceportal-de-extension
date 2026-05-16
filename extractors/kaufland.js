/* PricePortal DE — extractors/kaufland.js
 * Extracts product data from Kaufland.de product pages.
 * Selectors validated against: store html/exemple page produit kaufland.html
 *
 * Key DOM findings:
 *   - Title:  .pdp-base-info-card__headline
 *   - Price:  .pdp-buybox-price  →  .product-price__final-price  →  .rd-price-information__price
 *   - Image:  .product-image__image (within main gallery, not grid tiles)
 *   - Crumb:  .rd-breadcrumb__item  →  .rd-breadcrumb__list li
 *   - EAN:    JSON-LD gtin13 or meta[property="product:gtin"] or detail table
 */

function extractProductKaufland() {
  // ── 1. JSON-LD (attempt first — Kaufland includes it for some products) ────
  let ld = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      const entries = Array.isArray(data) ? data : [data];
      for (const e of entries) {
        if (e['@type'] === 'Product' || (e['@type'] === 'BuyAction' && e.object)) {
          ld = e['@type'] === 'BuyAction' ? e.object : e;
          break;
        }
      }
      if (ld) break;
    } catch (_) {}
  }

  // ── 2. Title ──────────────────────────────────────────────────────────────
  const title =
    ld?.name ||
    document.querySelector('h1[data-test="product-title"]')?.textContent?.trim() ||
    document.querySelector('h1#product-title')?.textContent?.trim() ||
    document.querySelector('h1.rd-title')?.textContent?.trim() ||
    document.querySelector('h1.product__title')?.textContent?.trim();

  if (!title) return null;

  // ── 3. Price ──────────────────────────────────────────────────────────────
  // Priority 1: offerNetPrice from inline JS (actual sale price used by scraper)
  let price = null;
  for (const script of document.querySelectorAll('script:not([src])')) {
    const m = script.textContent.match(/offerNetPrice[=:]["']?(\d+\.?\d*)/);
    if (m) { price = parseFloat(m[1]); break; }
  }

  // Priority 2: DOM buybox elements (visible sale price, German format)
  if (!price) {
    const priceSelectors = [
      '.pdp-buybox-price',
      '.product-price__final-price',
      '.rd-price-information__price',
      '[data-testid="product-price"]',
      '.product__price',
    ];
    for (const sel of priceSelectors) {
      const el = document.querySelector(sel);
      if (el) {
        // "1.029,00 €" → remove thousand dots → swap decimal comma → strip rest
        const raw = el.textContent.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, '');
        const parsed = parseFloat(raw);
        if (!isNaN(parsed) && parsed > 0) { price = parsed; break; }
      }
    }
  }

  // Priority 3: JSON-LD (may be UVP/list price — last resort)
  if (!price && ld?.offers?.price != null) {
    price = parseFloat(String(ld.offers.price).replace(',', '.'));
  }

  if (!price) return null;

  // ── 4. Brand ──────────────────────────────────────────────────────────────
  const brand =
    ld?.brand?.name ||
    document.querySelector('.product__brand a, [data-testid="product-brand"]')?.textContent?.trim() ||
    document.querySelector('[class*="brand"] a')?.textContent?.trim() ||
    extractBrandFromTitle(title);

  // ── 5. EAN ────────────────────────────────────────────────────────────────
  let ean = ld?.gtin13 || ld?.gtin || null;
  if (!ean) {
    // Meta tag
    const metaGtin = document.querySelector('meta[property="product:gtin"], meta[name="gtin"]');
    if (metaGtin) ean = metaGtin.getAttribute('content');
  }
  if (!ean) {
    // Scan detail table rows: label contains "EAN", next sibling has value
    const allText = document.querySelectorAll('.product-detail__label, .product-detail__value, dt, dd');
    for (let i = 0; i < allText.length - 1; i++) {
      if (allText[i].textContent.trim().toUpperCase().includes('EAN') ||
          allText[i].textContent.trim().toUpperCase().includes('GTIN')) {
        const val = allText[i + 1]?.textContent?.trim();
        if (/^\d{8,14}$/.test(val)) { ean = val; break; }
      }
    }
  }

  // ── 6. Model ──────────────────────────────────────────────────────────────
  let model = ld?.sku || ld?.mpn || null;
  if (!model) {
    const allText = document.querySelectorAll('dt, dd');
    for (let i = 0; i < allText.length - 1; i++) {
      const lbl = allText[i].textContent.trim().toLowerCase();
      if (['modell', 'modellnummer', 'artikelnummer', 'modell-nr.'].includes(lbl)) {
        model = allText[i + 1]?.textContent?.trim() || null;
        break;
      }
    }
  }

  // ── 7. Category ───────────────────────────────────────────────────────────
  let category = null;
  const crumbs = document.querySelectorAll(
    '.rd-breadcrumb__item, .rd-breadcrumb__list li, ' +
    '.pdp-breadcrumb li, nav[aria-label*="breadcrumb"] li'
  );
  if (crumbs.length > 1) {
    category = crumbs[crumbs.length - 2]?.textContent?.trim();
  }

  // ── 8. Image ──────────────────────────────────────────────────────────────
  // .product-image__image appears in both gallery and grid — pick the one inside the main detail view
  const imageUrl =
    (Array.isArray(ld?.image) ? ld.image[0] : ld?.image) ||
    document.querySelector('.pdp-images__main-image img, .image-gallery__main img')?.src ||
    document.querySelector('.product-image__image')?.src ||
    null;

  return { title, brand, model, price, ean, category, imageUrl };
}
