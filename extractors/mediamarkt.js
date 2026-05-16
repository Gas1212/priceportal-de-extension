/* PricePortal DE — extractors/mediamarkt.js
 * Extracts product data from MediaMarkt.de product pages.
 * Uses JSON-LD (BuyAction schema) as primary source — most reliable.
 * Selectors validated against: store html/exemple page produit mediamrkt.html
 */

function extractProductMediamarkt() {
  // ── 1. JSON-LD (primary — contains all key fields) ────────────────────────
  // MediaMarkt injects a BuyAction ld+json with product nested under "object"
  let ld = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      // Handle both array and single object
      const entries = Array.isArray(data) ? data : [data];
      for (const entry of entries) {
        if (entry['@type'] === 'BuyAction' && entry.object) {
          ld = entry.object; break;
        }
        if (entry['@type'] === 'Product') {
          ld = entry; break;
        }
      }
      if (ld) break;
    } catch (_) {}
  }

  // ── 2. Title ──────────────────────────────────────────────────────────────
  const title =
    ld?.name ||
    document.querySelector('[data-test="product-title"]')?.textContent?.trim() ||
    document.querySelector('[data-test="mms-sba-product-title"]')?.textContent?.trim() ||
    document.querySelector('h1')?.textContent?.trim();

  if (!title) return null;

  // ── 3. Price ──────────────────────────────────────────────────────────────
  // JSON-LD: offers.price is already a number
  let price = null;
  if (ld?.offers?.price != null) {
    price = parseFloat(ld.offers.price);
  }
  if (!price) {
    // DOM: whole + decimal value spans
    const whole = document.querySelector('[data-test="branded-price-whole-value"]')?.textContent?.replace(/\D/g, '');
    const dec   = document.querySelector('[data-test="branded-price-decimal-value"]')?.textContent?.replace(/\D/g, '') || '00';
    if (whole) price = parseFloat(`${whole}.${dec}`);
  }
  if (!price) {
    const raw = document.querySelector('[data-test="mms-product-price"]')?.textContent || '';
    price = parseGermanPrice(raw);
  }

  if (!price) return null;

  // ── 4. Brand ──────────────────────────────────────────────────────────────
  const brand =
    ld?.brand?.name ||
    document.querySelector('[data-test="mms-pdp-heading"] [class*="brand"]')?.textContent?.trim() ||
    extractBrandFromTitle(title);

  // ── 5. EAN / GTIN ─────────────────────────────────────────────────────────
  const ean = ld?.gtin13 || ld?.gtin || ld?.gtin8 || null;

  // ── 6. Model / SKU ────────────────────────────────────────────────────────
  const model = ld?.sku || ld?.mpn || null;

  // ── 7. Category (from BreadcrumbList JSON-LD) ─────────────────────────────
  let category = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      const entries = Array.isArray(data) ? data : [data];
      for (const e of entries) {
        if (e['@type'] === 'BreadcrumbList' && e.itemListElement?.length) {
          const items = e.itemListElement;
          category = items[items.length - 1]?.name || items[items.length - 2]?.name || null;
        }
      }
    } catch (_) {}
  }
  if (!category) {
    const crumbs = document.querySelectorAll('[data-test*="breadcrumb"] li, .breadcrumb__list li');
    if (crumbs.length > 1) category = crumbs[crumbs.length - 2]?.textContent?.trim();
  }

  // ── 8. Image ──────────────────────────────────────────────────────────────
  const imageUrl =
    (Array.isArray(ld?.image) ? ld.image[0] : ld?.image) ||
    document.querySelector('[data-test="product-image"] img')?.src ||
    document.querySelector('[data-test="mms-sba-product-image"] img')?.src ||
    null;

  return { title, brand, model, price, ean, category, imageUrl };
}

function parseGermanPrice(text) {
  if (!text) return null;
  const m = text.replace(/\./g, '').replace(',', '.').match(/[\d]+\.[\d]{1,2}/);
  return m ? parseFloat(m[0]) : null;
}
