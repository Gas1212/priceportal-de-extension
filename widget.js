/* PricePortal DE — widget.js */

function injectWidget(product, searchUrl, site) {
  if (document.getElementById('pp-widget')) return;

  const logoUrl = chrome.runtime.getURL('Amazon-Logo-2000.png');
  const iconUrl = chrome.runtime.getURL('icons/128.png');
  const widget = document.createElement('article');
  widget.id = 'pp-widget';
  widget.setAttribute('aria-label', 'Preisvergleich');
  widget.innerHTML = `
    <header class="pc-header">
      <div class="pc-brand">
        <img src="${escAttr(iconUrl)}" alt="" class="pc-brand-mark" />
        <span>PRICEPORTAL DE</span>
      </div>
      <div class="pc-compare-label">Preisvergleich mit Amazon.de</div>
    </header>

    <div class="pc-body">
      <a id="pp-cta" class="pc-retailer" href="${escAttr(searchUrl)}" target="_blank" rel="noopener" aria-label="Bei Amazon ansehen">
        <img src="${escAttr(logoUrl)}" alt="Amazon" class="pc-retailer-logo" />
      </a>

      <div class="pc-info">
        <div id="pp-loading" class="pc-loading">
          <span class="pp-spin" aria-hidden="true"></span>
          <span>Suche …</span>
        </div>
        <div id="pp-result" style="display:none">
          <div class="pc-eyebrow">BEI AMAZON.DE</div>
          <div class="pc-price-row">
            <span id="pp-amz-price" class="pc-price"></span>
            <span id="pp-diff" class="pc-tag"></span>
          </div>
          <div id="pp-savings" class="pc-meta" style="display:none"></div>
        </div>
      </div>
    </div>

    <footer class="pc-footer">
      <a id="pp-footer-link" class="pc-cta" href="${escAttr(searchUrl)}" target="_blank" rel="noopener">
        Bei Amazon ansehen <span aria-hidden="true">→</span>
      </a>
      <span class="pc-disclosure">* Werbelink / Affiliate-Link</span>
    </footer>`;

  const insertAfter = findInsertionPoint(site);
  if (insertAfter) {
    insertAfter.insertAdjacentElement('afterend', widget);
  } else {
    const h1 = document.querySelector('h1');
    if (h1) h1.insertAdjacentElement('afterend', widget);
    else document.body.appendChild(widget);
  }

  document.getElementById('pp-cta').addEventListener('click', () => {
    try { chrome.runtime.sendMessage({ type: 'TRACK_CLICK', site }); } catch (_) {}
  });
}

function updateWidget(localPrice, amazonResult, site) {
  const loading    = document.getElementById('pp-loading');
  const result     = document.getElementById('pp-result');
  const priceEl    = document.getElementById('pp-amz-price');
  const diffEl     = document.getElementById('pp-diff');
  const savingsEl  = document.getElementById('pp-savings');
  const ctaEl      = document.getElementById('pp-cta');
  const footerLink = document.getElementById('pp-footer-link');
  if (!loading || !result || !ctaEl) return;

  loading.style.display = 'none';
  result.style.display  = 'block';

  const amzPrice = amazonResult.price;

  if (amzPrice && amzPrice > 0) {
    priceEl.textContent = formatPrice(amzPrice);

    const diff = localPrice - amzPrice;
    if (diff > 0.5) {
      const pct = Math.round((diff / localPrice) * 100);
      diffEl.textContent = `\u2212${pct}% günstiger`;
      diffEl.className   = 'pc-tag cheaper';
    } else if (Math.abs(diff) <= 0.5) {
      diffEl.innerHTML = '<span aria-hidden="true">=</span> Gleicher Preis';
      diffEl.className = 'pc-tag';
    } else {
      diffEl.textContent = '';
      diffEl.className   = 'pc-tag';
    }

    // Meta line: "vs. 449,00 € hier · Prime"
    let meta = `vs. <span class="pc-meta-strike">${escAttr(formatPrice(localPrice))}</span> hier`;
    if (amazonResult.hasPrime) meta += ' \u00B7 Verkauf &amp; Versand: Amazon \u00B7 Prime';
    savingsEl.innerHTML = meta;
    savingsEl.style.display = 'block';

    ctaEl.href = amazonResult.url;
    if (footerLink) footerLink.href = amazonResult.url;
  } else {
    priceEl.textContent = '—';
    ctaEl.href = amazonResult.url;
    if (footerLink) footerLink.href = amazonResult.url;
  }
}

function showFallback(searchUrl) {
  const loading = document.getElementById('pp-loading');
  if (loading) loading.style.display = 'none';
}

// ── Helpers ────────────────────────────────────────────────────────────────

function findInsertionPoint(site) {
  const selectors = {
    mediamarkt: [
      '[data-test="mms-add-to-cart-button"]',
      '[data-test="add-to-cart-button"]',
      '.pdp-add-to-cart',
      '[data-test="mms-product-price"]',
    ],
    saturn: [
      '[data-test="mms-add-to-cart-button"]',
      '[data-test="add-to-cart-button"]',
      '.pdp-add-to-cart',
      '[data-test="mms-product-price"]',
    ],
    otto: [
      '[data-testid="add-to-cart-button"]',
      '.prd_action',
      '.js_pdp_add-to-cart',
      '.pdp_price',
    ],
    kaufland: [
      '[data-test="buybox"]',
      '.pdp-buybox',
      '.product__buy-box',
      '.pdp-buybox-price',
    ],
  };

  for (const sel of (selectors[site] || [])) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

function formatPrice(price) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(price);
}

function escAttr(s) {
  return String(s || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
