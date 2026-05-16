/* PricePortal DE — extractors/saturn.js
 * Extracts product data from Saturn.de product pages.
 * Saturn uses the same MediaMarktSaturn frontend stack as MediaMarkt.
 * Selectors validated against: store html/exemple page produit saturn.html
 */

function extractProductSaturn() {
  // Saturn.de uses identical DOM/JSON-LD structure as MediaMarkt.de
  // (same parent company MMS — MediaMarktSaturn Retail Group)

  // ── 1. JSON-LD (primary) ──────────────────────────────────────────────────
  let ld = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      const entries = Array.isArray(data) ? data : [data];
      for (const entry of entries) {
        if (entry['@type'] === 'BuyAction' && entry.object) { ld = entry.object; break; }
        if (entry['@type'] === 'Product') { ld = entry; break; }
      }
      if (ld) break;
    } catch (_) {}
  }

  // ── 2. Title ──────────────────────────────────────────────────────────────
  const title =
    ld?.name ||
    document.querySelector('[data-test="product-title"]')?.textContent?.trim() ||
    document.querySelector('[data-test="saturn-pdp-heading"]')?.textContent?.trim() ||
    document.querySelector('[data-test="mms-pdp-heading"]')?.textContent?.trim() ||
    document.querySelector('h1')?.textContent?.trim();

  if (!title) return null;

  // ── 3. Price ──────────────────────────────────────────────────────────────
  let price = null;
  if (ld?.offers?.price != null) {
    price = parseFloat(ld.offers.price);
  }
  if (!price) {
    const whole = document.querySelector('[data-test="branded-price-whole-value"]')?.textContent?.replace(/\D/g, '');
    const dec   = document.querySelector('[data-test="branded-price-decimal-value"]')?.textContent?.replace(/\D/g, '') || '00';
    if (whole) price = parseFloat(`${whole}.${dec}`);
  }
  if (!price) {
    const raw = document.querySelector('[data-test*="price"]')?.textContent || '';
    if (raw) {
      const m = raw.replace(/\./g, '').replace(',', '.').match(/[\d]+\.[\d]{1,2}/);
      if (m) price = parseFloat(m[0]);
    }
  }

  if (!price) return null;

  // ── 4. Brand ──────────────────────────────────────────────────────────────
  const brand =
    ld?.brand?.name ||
    document.querySelector('.pdp-header__brand')?.textContent?.trim() ||
    extractBrandFromTitle(title);

  // ── 5. EAN ────────────────────────────────────────────────────────────────
  const ean = ld?.gtin13 || ld?.gtin || null;

  // ── 6. Model ──────────────────────────────────────────────────────────────
  const model = ld?.sku || ld?.mpn || null;

  // ── 7. Category ───────────────────────────────────────────────────────────
  let category = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      const entries = Array.isArray(data) ? data : [data];
      for (const e of entries) {
        if (e['@type'] === 'BreadcrumbList' && e.itemListElement?.length) {
          const items = e.itemListElement;
          category = items[items.length - 1]?.name || null;
        }
      }
    } catch (_) {}
  }
  if (!category) {
    const crumbs = document.querySelectorAll('[aria-label="breadcrumb"] li, .breadcrumb li');
    if (crumbs.length > 1) category = crumbs[crumbs.length - 2]?.textContent?.trim();
  }

  // ── 8. Image ──────────────────────────────────────────────────────────────
  const imageUrl =
    (Array.isArray(ld?.image) ? ld.image[0] : ld?.image) ||
    document.querySelector('[data-test="product-image"] img')?.src ||
    null;

  return { title, brand, model, price, ean, category, imageUrl };
}
