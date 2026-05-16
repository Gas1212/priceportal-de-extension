/* PricePortal DE — background.js
 * Service worker: Amazon search proxy, result caching, click tracking.
 */
'use strict';

const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'SEARCH_AMAZON') {
    const strategies = msg.strategies || (msg.searchUrl ? [{ url: msg.searchUrl, type: 'url' }] : []);
    handleSearch(msg.product, strategies)
      .then(result => sendResponse({ ok: true, result }))
      .catch(err  => sendResponse({ ok: false, error: String(err) }));
    return true; // async
  }

  if (msg.type === 'TRACK_CLICK') {
    trackClick(msg.site).catch(() => {});
    sendResponse({ ok: true });
  }
});

// ── Amazon search ──────────────────────────────────────────────────────────
// Tries each strategy URL in order (GTIN → SKU → Title) until a result is found.
async function handleSearch(product, strategies) {
  const cacheKey = cacheKeyFor(product);

  // Check cache first
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  // Forward the user's Amazon.de cookies so Amazon returns real results (not CAPTCHA)
  let cookieHeader = '';
  try {
    const cookies = await chrome.cookies.getAll({ domain: '.amazon.de' });
    cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
  } catch (_) {}

  const fetchOpts = {
    headers: {
      'User-Agent':      navigator.userAgent,
      'Accept':          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
      'Cache-Control':   'no-cache',
      ...(cookieHeader ? { 'Cookie': cookieHeader } : {}),
    },
  };

  for (const strategy of strategies) {
    let html;
    try {
      const resp = await fetch(strategy.url, fetchOpts);
      if (!resp.ok) continue;
      html = await resp.text();
    } catch (_) {
      continue;
    }

    const result = parseAmazonSearchPage(html);
    if (result) {
      result.searchType = strategy.type; // track which strategy succeeded
      await setCache(cacheKey, result);
      return result;
    }
  }

  return null;
}

function parseAmazonSearchPage(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const firstItem = doc.querySelector(
    '[data-component-type="s-search-result"][data-asin]:not([data-asin=""])'
  );
  if (!firstItem) return null;

  const asin = firstItem.getAttribute('data-asin');
  if (!asin) return null;

  // Price — "1.299,99 €" (German format)
  const priceEl = firstItem.querySelector('.a-price .a-offscreen');
  let price = null;
  if (priceEl) {
    const raw = priceEl.textContent.replace(/[^0-9,]/g, '').replace(',', '.');
    const parsed = parseFloat(raw);
    if (!isNaN(parsed)) price = parsed;
  }

  const hasPrime = !!(firstItem.querySelector('.a-icon-prime, .s-prime'));
  const titleEl  = firstItem.querySelector('h2 .a-text-normal, h2 span');
  const title    = titleEl?.textContent?.trim() || '';
  const imgEl    = firstItem.querySelector('.s-image');
  const imageUrl = imgEl?.getAttribute('src') || '';

  return {
    asin,
    price,
    hasPrime,
    title,
    imageUrl,
    url: `https://www.amazon.de/dp/${asin}?tag=chrome-extension-pr-21`,
  };
}

// ── Click tracking ─────────────────────────────────────────────────────────
async function trackClick(site) {
  const { pp_stats: stats = { totalClicks: 0, bySite: {}, lastClick: null } } =
    await chrome.storage.local.get('pp_stats');
  stats.totalClicks++;
  stats.bySite[site] = (stats.bySite[site] || 0) + 1;
  stats.lastClick = new Date().toISOString();
  await chrome.storage.local.set({ pp_stats: stats });
}

// ── Cache helpers ──────────────────────────────────────────────────────────
function cacheKeyFor(product) {
  const base = product.ean
    ? `ean_${product.ean}`
    : `title_${(product.title || '').substring(0, 50).replace(/\s+/g, '_')}`;
  return `pp_cache_${base}`;
}

async function getCache(key) {
  try {
    const data = await chrome.storage.session.get(key);
    const entry = data[key];
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      chrome.storage.session.remove(key).catch(() => {});
      return null;
    }
    return entry.value;
  } catch (_) { return null; }
}

async function setCache(key, value) {
  try {
    await chrome.storage.session.set({
      [key]: { value, expiry: Date.now() + CACHE_TTL_MS },
    });
  } catch (_) {}
}
