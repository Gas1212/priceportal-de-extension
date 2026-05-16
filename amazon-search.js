/* PricePortal DE — amazon-search.js
 * Query builder for Amazon.de search.
 * Loaded FIRST so AFFILIATE_TAG and buildAmazonSearchUrl are available to all scripts.
 */

// Use var so it's accessible as a true global across all content scripts
var AFFILIATE_TAG  = 'chrome-extension-pr-21';
var AMAZON_DOMAIN  = 'amazon.de';

// Known DE brands for title fallback extraction
var KNOWN_BRANDS = [
  'Samsung', 'Apple', 'Sony', 'LG', 'Bosch', 'Siemens', 'Philips', 'Panasonic',
  'Miele', 'AEG', 'Whirlpool', 'Bauknecht', 'Liebherr', 'Gorenje', 'Grundig',
  'Lenovo', 'HP', 'Dell', 'Acer', 'Asus', 'MSI', 'Huawei', 'Xiaomi', 'Honor',
  'Dyson', 'Rowenta', 'Kärcher', 'Karcher', 'Makita', 'DeWalt', 'Bomann',
  'Russell Hobbs', 'Nike', 'Adidas', 'Puma', 'Lego', 'Playmobil', 'Fisher-Price',
  'Nespresso', 'DeLonghi', 'Jura', 'WMF', 'Tefal', 'Braun', 'Nintendo', 'Bose',
  'JBL', 'Sennheiser', 'Logitech', 'Epson', 'Canon', 'Nikon', 'Fujifilm',
  'Kenwood', 'KitchenAid', 'Sage', 'Gaggenau', 'Thermomix', 'Vorwerk',
];

/**
 * Extract brand from product title using known brand list.
 * Global so all extractor functions can call it.
 * @param {string} title
 * @returns {string|null}
 */
function extractBrandFromTitle(title) {
  if (!title) return null;
  const lower = title.toLowerCase();
  for (const brand of KNOWN_BRANDS) {
    if (lower.startsWith(brand.toLowerCase())) return brand;
    if (lower.includes(' ' + brand.toLowerCase() + ' ')) return brand;
  }
  return title.split(/[\s,\-–]/)[0] || null;
}

/**
 * Detect current site from hostname.
 * @returns {'mediamarkt'|'saturn'|'otto'|'kaufland'|null}
 */
function detectSite() {
  const host = location.hostname.replace(/^www\./, '');
  if (host.includes('mediamarkt.de')) return 'mediamarkt';
  if (host.includes('saturn.de'))     return 'saturn';
  if (host.includes('otto.de'))       return 'otto';
  if (host.includes('kaufland.de'))   return 'kaufland';
  return null;
}

/**
 * Search by GTIN/EAN — highest accuracy, maps directly to ASIN.
 * @param {string} ean
 * @returns {{type:'gtin', query:string, url:string}|null}
 */
function buildSearchByGtin(ean) {
  if (!ean || !/^\d{8,13}$/.test(ean)) return null;
  return {
    type: 'gtin',
    query: ean,
    url: `https://www.${AMAZON_DOMAIN}/s?k=${encodeURIComponent(ean)}&tag=${AFFILIATE_TAG}`,
  };
}

/**
 * Search by SKU/model number — good for variant-specific matching.
 * @param {string} model
 * @param {string|null} brand
 * @returns {{type:'sku', query:string, url:string}|null}
 */
function buildSearchBySku(model, brand) {
  if (!model) return null;
  const query = (brand ? `${brand} ${model}` : model).trim().substring(0, 100);
  return {
    type: 'sku',
    query,
    url: `https://www.${AMAZON_DOMAIN}/s?k=${encodeURIComponent(query)}&tag=${AFFILIATE_TAG}`,
  };
}

/**
 * Search by cleaned product title — fallback when no GTIN or SKU.
 * @param {string} title
 * @param {string|null} brand
 * @returns {{type:'title', query:string, url:string}}
 */
function buildSearchByTitle(title, brand) {
  const cleaned = brand
    ? `${brand} ${cleanTitle(title, brand)}`
    : cleanTitle(title, null);
  const query = cleaned.trim().split(/\s+/).slice(0, 4).join(' ');
  return {
    type: 'title',
    query,
    url: `https://www.${AMAZON_DOMAIN}/s?k=${encodeURIComponent(query)}&tag=${AFFILIATE_TAG}`,
  };
}

/**
 * Build all applicable search strategies for a product.
 * Cascade order: GTIN → SKU → Title (first valid = primary).
 * @param {{title,brand,model,ean}} product
 * @returns {{strategies: Array, searchUrl: string, primaryType: string}}
 */
function buildAmazonSearchUrl(product, type) {
  var strategy;
  if (type === 'gtin') {
    strategy = buildSearchByGtin(product.ean) || buildSearchByTitle(product.title, product.brand);
  } else if (type === 'sku') {
    strategy = buildSearchBySku(product.model, product.brand) || buildSearchByTitle(product.title, product.brand);
  } else {
    strategy = buildSearchByTitle(product.title, product.brand);
  }
  return { strategies: [strategy], searchUrl: strategy.url, primaryType: strategy.type };
}

/**
 * Remove stop words and normalise a product title for Amazon search.
 * @param {string} title
 * @param {string|null} brand
 * @returns {string}
 */
function cleanTitle(title, brand) {
  const stopWords = [
    'kaufen', 'bestellen', 'günstig', 'billig', 'angebot', 'sale', 'neu',
    'online', 'shop', 'mit', 'für', 'ohne', 'inklusive', 'inkl',
    'kostenlos', 'gratis', 'versand', 'lieferung', 'preisvergleich',
  ];
  let clean = String(title || '');
  if (brand) clean = clean.replace(new RegExp(`^\\s*${brand}\\s*`, 'i'), '');
  stopWords.forEach(w => {
    clean = clean.replace(new RegExp(`\\b${w}\\b`, 'gi'), ' ');
  });
  // Remove trailing pipe/dash separators and site names
  clean = clean.replace(/\s*[\|–·»«]\s*.{0,40}$/, '');
  clean = clean.replace(/\s+/g, ' ').trim();
  return clean.substring(0, 80);
}
