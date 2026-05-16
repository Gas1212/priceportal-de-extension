/* PricePortal DE — extractors/otto.js
 * Extracts product data from Otto.de product pages.
 * Selectors validated against: store html/exemple page produit otto.html
 *
 * Key DOM findings:
 *   - Title:  h1[data-qa="variationName"] or h1.pdp_short-info
 *   - Price:  .js_pdp_price__retail-price__value_original
 *   - Data:   script#product_data_json (JSON-LD with brand, gtin13, sku)
 *   - Image:  .pdp_main-image__image
 *   - Crumb:  .nav_grimm-breadcrumb-container__breadcrumb li
 */

function extractProductOtto() {
  // ── 1. JSON-LD from product_data_json (primary) ───────────────────────────
  let ld = null;
  // Otto uses both a named script and regular ld+json scripts
  const namedScript = document.getElementById('product_data_json');
  if (namedScript) {
    try { ld = JSON.parse(namedScript.textContent); } catch (_) {}
  }
  if (!ld) {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent);
        const entries = Array.isArray(data) ? data : [data];
        for (const e of entries) {
          if (e['@type'] === 'Product' || e['@type'] === 'ItemPage') {
            ld = e['@type'] === 'ItemPage' ? e.mainEntity : e;
            break;
          }
        }
        if (ld) break;
      } catch (_) {}
    }
  }

  // ── 2. Title ──────────────────────────────────────────────────────────────
  const title =
    ld?.name ||
    document.querySelector('[data-qa="variationName"]')?.textContent?.trim() ||
    document.querySelector('h1.pdp_short-info')?.textContent?.trim() ||
    document.querySelector('.pdp_short-info__main-name')?.textContent?.trim() ||
    document.querySelector('[data-testid="product-title"]')?.textContent?.trim() ||
    document.querySelector('h1')?.textContent?.trim();

  if (!title) return null;

  // ── 3. Price ──────────────────────────────────────────────────────────────
  // Otto renders: "99,90 €" in a single span
  let price = null;
  if (ld?.offers?.price != null) {
    price = parseFloat(String(ld.offers.price).replace(',', '.'));
  }
  if (!price) {
    const priceSelectors = [
      '.js_pdp_price__retail-price__value_original',
      '.pdp_price__retail-price',
      '[data-testid="product-price"] .prd_price__regular',
      '.prd_price__regular',
      '[class*="price__regular"]',
      '.prd_price',
    ];
    for (const sel of priceSelectors) {
      const el = document.querySelector(sel);
      if (el) {
        const raw = el.textContent.replace(/[^0-9,]/g, '').replace(',', '.');
        const parsed = parseFloat(raw);
        if (!isNaN(parsed) && parsed > 0) { price = parsed; break; }
      }
    }
  }

  if (!price) return null;

  // ── 4. Brand ──────────────────────────────────────────────────────────────
  const brand =
    ld?.brand?.name ||
    document.querySelector('[data-testid="product-brand"] a')?.textContent?.trim() ||
    document.querySelector('.prd_brand a')?.textContent?.trim() ||
    extractBrandFromTitle(title);

  // ── 5. EAN ────────────────────────────────────────────────────────────────
  const ean = ld?.gtin13 || ld?.gtin || null;

  // ── 6. Model / SKU ────────────────────────────────────────────────────────
  const model =
    ld?.sku ||
    document.querySelector('[data-article-number]')?.getAttribute('data-article-number') ||
    null;

  // ── 7. Category ───────────────────────────────────────────────────────────
  let category = null;
  const crumbs = document.querySelectorAll(
    '.nav_grimm-breadcrumb-container__breadcrumb li, ' +
    '.js_pdp_breadcrumb li, ' +
    '[data-testid="breadcrumb"] li, ' +
    '.breadcrumb__item'
  );
  if (crumbs.length > 1) {
    category = crumbs[crumbs.length - 2]?.textContent?.trim();
  }
  if (!category && ld?.['@type']) {
    // Try BreadcrumbList from any ld+json
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent);
        const entries = Array.isArray(data) ? data : [data];
        for (const e of entries) {
          if (e['@type'] === 'BreadcrumbList') {
            const items = e.itemListElement || [];
            if (items.length > 1) category = items[items.length - 2]?.name;
          }
        }
      } catch (_) {}
    }
  }

  // ── 8. Image ──────────────────────────────────────────────────────────────
  const imageUrl =
    (Array.isArray(ld?.image) ? ld.image[0] : ld?.image) ||
    document.querySelector('.pdp_main-image__image')?.src ||
    document.querySelector('.js_pdp_main-image img')?.src ||
    document.querySelector('[data-testid="product-image"] img')?.src ||
    null;

  return { title, brand, model, price, ean, category, imageUrl };
}
