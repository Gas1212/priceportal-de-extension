/* PricePortal DE — popup.js */
document.addEventListener('DOMContentLoaded', function () {
  var AVG_ORDER_EUR    = 85;   // average Amazon.de order value
  var COMMISSION_RATE  = 0.03; // ~3% affiliate rate

  var sites = ['mediamarkt', 'saturn', 'otto', 'kaufland'];
  var siteLabels = { mediamarkt: 'MediaMarkt', saturn: 'Saturn', otto: 'Otto', kaufland: 'Kaufland' };

  // ── Load stats ─────────────────────────────────────────────────────────────
  chrome.storage.local.get('pp_stats', function (r) {
    var stats = r.pp_stats || { totalClicks: 0, bySite: {} };
    document.getElementById('total-clicks').textContent = stats.totalClicks || 0;
    var commission = (stats.totalClicks || 0) * COMMISSION_RATE * AVG_ORDER_EUR;
    document.getElementById('est-commission').textContent =
      commission > 0
        ? new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(commission)
        : '—';

    // By-site breakdown
    var bySiteEl = document.getElementById('by-site');
    var bySite   = stats.bySite || {};
    var hasSiteData = Object.values(bySite).some(function (v) { return v > 0; });
    if (!hasSiteData) {
      bySiteEl.innerHTML = '<div class="by-site-empty">Noch keine Klicks</div>';
    } else {
      bySiteEl.innerHTML = sites
        .filter(function (s) { return bySite[s]; })
        .sort(function (a, b) { return (bySite[b] || 0) - (bySite[a] || 0); })
        .map(function (s) {
          return '<div class="by-site-row">' +
            '<span>' + siteLabels[s] + '</span>' +
            '<span class="by-site-count">' + bySite[s] + '</span>' +
            '</div>';
        }).join('');
    }
  });

  // ── Search type buttons ────────────────────────────────────────────────────
  var stBtns = document.querySelectorAll('.st-btn');

  function setActiveBtn(type) {
    stBtns.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-type') === type);
    });
  }

  chrome.storage.sync.get('pp_settings', function (r) {
    var settings = r.pp_settings || {};
    setActiveBtn(settings.searchType || 'title');
  });

  stBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var type = btn.getAttribute('data-type');
      setActiveBtn(type);
      chrome.storage.sync.get('pp_settings', function (r) {
        var settings = r.pp_settings || {};
        settings.searchType = type;
        chrome.storage.sync.set({ pp_settings: settings });
      });
    });
  });

  // ── Load per-site toggles ──────────────────────────────────────────────────
  chrome.storage.sync.get('pp_settings', function (r) {
    var settings = r.pp_settings || {};
    sites.forEach(function (site) {
      var el = document.getElementById('toggle-' + site);
      if (el) el.checked = settings[site] !== false; // default: enabled
    });
  });

  // ── Save toggle changes ────────────────────────────────────────────────────
  sites.forEach(function (site) {
    var el = document.getElementById('toggle-' + site);
    if (!el) return;
    el.addEventListener('change', function () {
      chrome.storage.sync.get('pp_settings', function (r) {
        var settings = r.pp_settings || {};
        settings[site] = el.checked;
        chrome.storage.sync.set({ pp_settings: settings });
      });
    });
  });
});
