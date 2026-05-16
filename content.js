/* PricePortal DE — content.js
 * Orchestrator: detects site, extracts product, injects widget, fetches Amazon result.
 * Loaded last — all other scripts already executed and their functions are in scope.
 */
(function () {
  'use strict';

  // ── SPA navigation handler ─────────────────────────────────────────────────
  // Otto.de uses React routing — re-inject on URL change
  var lastUrl = location.href;
  new MutationObserver(function () {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      var existing = document.getElementById('pp-widget');
      if (existing) existing.remove();
      setTimeout(init, 1500); // wait for React to render new page
    }
  }).observe(document.body, { childList: true, subtree: true });

  // ── Init ───────────────────────────────────────────────────────────────────
  function init() {
    if (location.hostname.includes('amazon')) return;
    if (document.getElementById('pp-widget')) return;

    var site = detectSite();
    if (!site) return;

    // Check per-site enabled toggle (sync storage)
    chrome.storage.sync.get('pp_settings', function (r) {
      var settings = r.pp_settings || {};
      var enabled  = settings[site] !== false; // default: enabled
      if (!enabled) return;

      // Wait for price element before extracting
      waitForPrice(site, function () {
        var product = extractFor(site);
        if (!product) return;

        // Check session dismissal
        var dismissKey = 'pp_dismissed_' + (product.title || '').substring(0, 30);
        try { if (sessionStorage.getItem(dismissKey)) return; } catch (_) {}

        var searchType = (settings && settings.searchType) || 'title';
        var searchData = buildAmazonSearchUrl(product, searchType);

        injectWidget(product, searchData.searchUrl, site);

        // Prix conseillé = prix local - 20%
        if (product.price && product.price > 0) {
          var suggestedPrice = Math.round(product.price * 0.80 * 100) / 100;
          updateWidget(product.price, {
            price:    suggestedPrice,
            url:      searchData.searchUrl,
            hasPrime: false
          }, site);
        } else {
          showFallback(searchData.searchUrl);
        }
      });
    });
  }

  // ── Call correct extractor ─────────────────────────────────────────────────
  function extractFor(site) {
    try {
      if (site === 'mediamarkt') return extractProductMediamarkt();
      if (site === 'saturn')     return extractProductSaturn();
      if (site === 'otto')       return extractProductOtto();
      if (site === 'kaufland')   return extractProductKaufland();
    } catch (e) {
      // Extraction error — silently fail
    }
    return null;
  }

  // ── Wait for price element (some sites lazy-load) ─────────────────────────
  function waitForPrice(site, cb) {
    var selectors = {
      mediamarkt: '[data-test*="price"], [data-test="product-title"]',
      saturn:     '[data-test*="price"], [data-test="product-title"]',
      otto:       '.pdp_price, .js_pdp_price, [data-qa="variationName"]',
      kaufland:   '.pdp-buybox-price, .pdp-base-info-card__headline, .rd-price-information__price',
    };
    var sel = selectors[site];
    if (document.querySelector(sel)) { cb(); return; }

    var timeout;
    var obs = new MutationObserver(function () {
      if (document.querySelector(sel)) {
        obs.disconnect();
        clearTimeout(timeout);
        cb();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
    timeout = setTimeout(function () { obs.disconnect(); cb(); }, 5000);
  }

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  // Secondary attempt for slow/SPA pages
  setTimeout(init, 2500);

})();
