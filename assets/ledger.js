/* STORIES from Southeast Asia: theme, men's / women's switch, lists from the catalog (by gender, country, author),
   reading progress, the members lock, subscription checkout, email sign-in, account and GA4 events.
   Plain JavaScript, no build step. */
(function () {
  'use strict';

  var doc = document.documentElement;
  var CFG = window.NL_CONFIG || {};
  var CAT = window.NL_CATALOG || {};
  ['editions', 'authors', 'countries', 'cities', 'risks'].forEach(function (k) { CAT[k] = CAT[k] || {}; });
  CAT.stories = CAT.stories || [];
  CAT.scams = CAT.scams || [];

  var ROOT = doc.getAttribute('data-root') || '';
  var HOST = location.hostname;
  var IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(HOST);
  var IS_PROD = (CFG.prodHosts || []).indexOf(HOST) !== -1;
  var API = String(CFG.apiBase || '').replace(/\/+$/, '');
  var PREVIEW_MEMBER = !IS_PROD && (/(^|[?&])preview=member(&|$)/.test(location.search) || location.hash === '#preview-member');
  var CONTACT = CFG.contactEmail || '';

  /* A sign-in link opens sign-in.html#t=<token>. Take the token out of the address before any tag loads,
     so it never reaches analytics, history or a shared link. This script loads the Google tag itself, later,
     in initAnalytics. (A page that carries its own tag snippet can strip the token first and pass it in
     NL_SIGNIN_TOKEN.) */
  var SIGNIN_TOKEN = '';
  (function () {
    if (window.NL_SIGNIN_TOKEN) {
      SIGNIN_TOKEN = String(window.NL_SIGNIN_TOKEN);
      window.NL_SIGNIN_TOKEN = '';
      return;
    }
    var m = /(?:^#|&)t=([A-Za-z0-9._~-]{16,})/.exec(location.hash);
    if (!m) return;
    SIGNIN_TOKEN = m[1];
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  })();

  /* ---------- small helpers ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function url(path) { return ROOT + path; }
  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search);
    if (!m) return '';
    // A malformed value (a stray "%", or an ad network's placeholder that was never filled in) must not stop the page.
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return ''; }
  }
  function onFrame(fn) {
    var queued = false;
    return function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; fn(); });
    };
  }
  function observe(el, threshold, cb) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { cb(function () {}); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) cb(function () { io.disconnect(); }); });
    }, { threshold: threshold });
    io.observe(el);
  }
  function once(el, threshold, cb) { observe(el, threshold, function (stop) { stop(); cb(); }); }
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'include', headers: {} };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(API + path, init).then(function (r) {
      if (!r.ok) { var err = new Error('HTTP ' + r.status); err.status = r.status; throw err; }
      return r.status === 204 ? {} : r.json();
    });
  }
  function longDate(v) {
    if (!v) return '';
    var d = new Date(v);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  /* ---------- analytics (GA4 with Consent Mode v2) ---------- */
  var gaOn = false;
  var PAGE_GROUP = doc.getAttribute('data-page') || 'other';
  /* Every event carries the page type (content_group) and, on localhost, the debug flag itself: Google's tag does
     not pass on values given once at setup (checked 2026-11-12: gtag 'config' and 'set' values never reached a hit). */
  function track(name, params) {
    var out = {};
    for (var k in (params || {})) out[k] = params[k];
    if (!out.content_group) out.content_group = PAGE_GROUP;
    if (IS_LOCAL) out.debug_mode = true;
    if (gaOn) { try { window.gtag('event', name, out); } catch (e) {} }
    if (!IS_PROD) { try { console.debug('[stories]', name, out); } catch (e) {} }
  }
  function setUserProps(props) {
    if (gaOn) { try { window.gtag('set', 'user_properties', props); } catch (e) {} }
  }
  function initAnalytics() {
    var ga = CFG.gaMeasurementId;
    var ads = CFG.googleAdsId;
    if (CFG.useSiteTag) {
      // The page already loads the site's own Google tag and Tag Manager container. Send events through them:
      // no second tag, no second page_view, and consent stays with the site's own setup.
      if (!(IS_PROD || IS_LOCAL)) return;
      window.dataLayer = window.dataLayer || [];
      if (typeof window.gtag !== 'function') window.gtag = function () { window.dataLayer.push(arguments); };
      gaOn = true;
      var pref0 = load('nl_edition');
      if (pref0) setUserProps({ edition_pref: pref0 });
      return;
    }
    if (!(ga || ads) || !(IS_PROD || IS_LOCAL)) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    var adsElsewhere = ads ? 'granted' : 'denied';
    // The UK, the EEA and Switzerland: nothing until the reader chooses. Elsewhere: analytics on; ad cookies only
    // when the site runs Google Ads.
    window.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', region: CONSENT_REGIONS });
    window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: adsElsewhere, ad_user_data: adsElsewhere, ad_personalization: adsElsewhere });
    window.gtag('set', 'ads_data_redaction', true);
    var choice = readConsent();
    if (choice) window.gtag('consent', 'update', consentFor(choice));
    window.gtag('js', new Date());
    gaOn = true;
    // User properties go in before the tag's first page_view, so that view already carries them.
    var pref = load('nl_edition');
    if (pref) setUserProps({ edition_pref: pref });
    rememberPartner(choice === 'granted' || (!choice && !inConsentRegion()));
    if (ga) {
      // The tag sends the first page_view by itself. These setup values are kept for the day Google's tag
      // honors them again; until then track() adds them to each event (see there).
      var cfg = { content_group: PAGE_GROUP };
      if (!ads) { cfg.allow_google_signals = false; cfg.allow_ad_personalization_signals = false; }
      if (IS_LOCAL) cfg.debug_mode = true;
      window.gtag('config', ga, cfg);
    }
    if (ads) window.gtag('config', ads);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga || ads);
    document.head.appendChild(s);
    if (!choice) consentBar(false);
  }
  /* Where readers choose before analytics may use cookies: the UK (with the Crown Dependencies and Gibraltar),
     the EEA (with Svalbard and the EU's outermost regions) and Switzerland. CONSENT_REGIONS sets Google's default
     there to "denied"; CONSENT_ZONES (the same places as IANA time zones) decides who is shown the choice. */
  var CONSENT_REGIONS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT',
    'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH', 'GG', 'JE', 'IM', 'GI', 'SJ', 'GF', 'GP', 'MQ', 'RE', 'YT', 'MF'];
  var CONSENT_ZONES = ['Europe/London', 'Europe/Belfast', 'GB', 'Europe/Guernsey', 'Europe/Jersey', 'Europe/Isle_of_Man', 'Europe/Gibraltar',
    'Europe/Dublin', 'Eire', 'Europe/Zurich', 'Europe/Vaduz', 'Europe/Oslo', 'Arctic/Longyearbyen', 'Atlantic/Reykjavik',
    'Europe/Vienna', 'Europe/Brussels', 'Europe/Sofia', 'Europe/Zagreb', 'Asia/Nicosia', 'Asia/Famagusta', 'Europe/Nicosia',
    'Europe/Prague', 'Europe/Copenhagen', 'Europe/Tallinn', 'Europe/Helsinki', 'Europe/Mariehamn', 'Europe/Paris',
    'Europe/Berlin', 'Europe/Busingen', 'Europe/Athens', 'Europe/Budapest', 'Europe/Rome', 'Europe/Riga', 'Europe/Vilnius',
    'Europe/Luxembourg', 'Europe/Malta', 'Europe/Amsterdam', 'Europe/Warsaw', 'Europe/Lisbon', 'Atlantic/Madeira',
    'Atlantic/Azores', 'Europe/Bucharest', 'Europe/Bratislava', 'Europe/Ljubljana', 'Europe/Madrid', 'Africa/Ceuta',
    'Atlantic/Canary', 'Europe/Stockholm', 'America/Cayenne', 'America/Guadeloupe', 'America/Martinique',
    'America/Marigot', 'Indian/Reunion', 'Indian/Mayotte'];
  var CONSENT_DAYS = 365; // the reader is asked again after 12 months
  function readConsent() {
    try {
      var c = JSON.parse(load('nl_consent') || 'null');
      return c && (c.v === 'granted' || c.v === 'denied') && Date.now() - c.ts < CONSENT_DAYS * 864e5 ? c.v : '';
    } catch (e) { return ''; }
  }
  function saveConsent(v) { store('nl_consent', JSON.stringify({ v: v, ts: Date.now() })); }
  function consentFor(v) {
    var ads = CFG.googleAdsId ? v : 'denied';
    return { analytics_storage: v, ad_storage: ads, ad_user_data: ads, ad_personalization: ads };
  }
  function inConsentRegion() {
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    // QA on localhost: ?consent_tz=Europe/London shows the cookie choice as a UK reader would see it.
    if (IS_LOCAL && param('consent_tz')) tz = param('consent_tz');
    return CONSENT_ZONES.indexOf(tz) !== -1;
  }
  /* Partner links: any page opened with ?utm_source=<partner>&utm_medium=affiliate. GA4 reads the campaign from
     the address by itself; the first partner is also sent as the user property "partner", so later visits still
     count for that partner. It is kept on the device, and read back, only while analytics cookies are allowed.
     In the UK, the EEA and Switzerland that means the reader has to allow analytics on the page they arrived on;
     a partner whose reader chooses later, on another page, counts for that first visit only. */
  function partnerFromAddress() {
    var medium = String(CFG.partnerMedium || 'affiliate').toLowerCase();
    if (param('utm_medium').toLowerCase() !== medium) return '';
    // GA4 keeps user property values up to 36 characters.
    return param('utm_source').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 36);
  }
  function rememberPartner(allowed) {
    var now = partnerFromAddress();
    var kept = allowed ? (load('nl_partner') || '') : '';
    if (!kept && now && allowed) { kept = now; store('nl_partner', kept); }
    if (kept || now) setUserProps({ partner: kept || now });
  }
  function consentBar(force) {
    if (!force && !inConsentRegion()) return;
    if ($('.consent')) return;
    var bar = document.createElement('div');
    bar.className = 'consent';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookie choice');
    var what = CFG.googleAdsId
      ? 'We use Google Analytics to see which stories get read, and Google Ads cookies to measure our ads.'
      : 'We use Google Analytics to see which stories get read and finished. Nothing goes to advertisers.';
    bar.innerHTML = '<div class="consent-inner"><p>' + what + ' <a href="' + esc(url('stories-privacy.html')) + '">Privacy</a></p><div class="actions">' +
      '<button class="btn btn-small" type="button" data-consent="granted">Allow</button>' +
      '<button class="btn btn-small btn-ghost" type="button" data-consent="denied">No thanks</button></div></div>';
    document.body.appendChild(bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]');
      if (!b) return;
      var v = b.getAttribute('data-consent');
      saveConsent(v);
      try { window.gtag('consent', 'update', consentFor(v)); } catch (x) {}
      if (v === 'granted') rememberPartner(true); else store('nl_partner', null);
      bar.remove();
    });
  }
  function initConsentLink() {
    $$('[data-consent-open]').forEach(function (b) {
      b.hidden = !gaOn || !!CFG.useSiteTag;
      b.addEventListener('click', function () { consentBar(true); });
    });
  }
  function gaIds() {
    return new Promise(function (resolve) {
      if (!gaOn) { resolve({}); return; }
      var out = {}, left = 2, done = false;
      function finish() { if (!done) { done = true; resolve(out); } }
      setTimeout(finish, 800);
      try {
        window.gtag('get', CFG.gaMeasurementId || CFG.googleAdsId, 'client_id', function (v) { out.client_id = v; if (--left === 0) finish(); });
        window.gtag('get', CFG.gaMeasurementId || CFG.googleAdsId, 'session_id', function (v) { out.session_id = v; if (--left === 0) finish(); });
      } catch (e) { finish(); }
    });
  }
  function utmSource() {
    var u = param('utm_source');
    try {
      if (u) sessionStorage.setItem('nl_utm_source', u);
      else u = sessionStorage.getItem('nl_utm_source') || '';
    } catch (e) {}
    return u;
  }
  /* The attribution token passed to checkout, kept for the visit. */
  function sessionToken() {
    var t = param('session_token');
    try {
      if (t) sessionStorage.setItem('nl_session_token', t);
      else t = sessionStorage.getItem('nl_session_token') || '';
      if (!t) { var c = JSON.parse(localStorage.getItem('conversion_session') || 'null'); t = (c && c.session_token) || ''; }
    } catch (e) {}
    return t;
  }

  /* ---------- membership (subscription, signed in by email link) ---------- */
  var mePromise = null;
  function getMe() {
    if (!mePromise) {
      mePromise = API
        ? api('/me').catch(function () { return { member: false, offline: true }; })
        : Promise.resolve({ member: false, notConnected: true });
      mePromise.then(function (me) {
        setUserProps({ member_status: me.member ? 'member' : 'anonymous' });
        if (me.member) {
          $$('[data-account-link]').forEach(function (a) {
            if (a.closest('.tab')) return;
            a.textContent = 'Your account';
            a.setAttribute('href', url('account.html'));
          });
        }
      });
    }
    return mePromise;
  }

  /* ---------- Lights: the site is dark until the reader brings the lights up ---------- */
  function theme() { return doc.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function syncLights() {
    var light = theme() === 'light';
    $$('[data-lights]').forEach(function (b) {
      b.setAttribute('aria-pressed', light ? 'true' : 'false');
      if (!$('[data-lights-word]', b)) b.setAttribute('aria-label', light ? 'Lights down: switch to the dark theme' : 'Lights up: switch to the light theme');
    });
    $$('[data-lights-word]').forEach(function (w) { w.textContent = light ? 'Lights down' : 'Lights up'; });
  }
  function initLights() {
    syncLights();
    document.addEventListener('click', function (e) {
      if (!e.target.closest('[data-lights]')) return;
      var next = theme() === 'light' ? 'dark' : 'light';
      doc.setAttribute('data-theme', next);
      store('nl_theme', next);
      syncLights();
      track('lights_change', { theme: next });
    });
  }

  /* ---------- catalog ---------- */
  function editionOf(k) { return CAT.editions[k] || { name: '', short: '', page: '', scams: '', scamsTitle: '', lede: '' }; }
  function authorOf(k) { return CAT.authors[k] || { name: '', edition: '', page: '', initials: '', line: '' }; }
  function authorsIn(ed) { return Object.keys(CAT.authors).filter(function (k) { return CAT.authors[k].edition === ed; }); }
  function byNo(a, b) { return (b.no || 0) - (a.no || 0); }
  function allStories() { return CAT.stories.slice().sort(byNo); }
  function storyById(id) {
    for (var i = 0; i < CAT.stories.length; i++) if (CAT.stories[i].id === id) return CAT.stories[i];
    return null;
  }
  function placeName(s) {
    var c = CAT.cities[s.city];
    if (c) return c.name;
    var k = CAT.countries[s.country];
    return k ? k.name : '';
  }
  function pad(n) { n = String(n == null ? '' : n); while (n.length < 4) n = '0' + n; return n; }
  function markHTML(ed) { return '<span class="mark mark-' + esc(ed) + '" aria-hidden="true"></span>'; }
  function accessHTML(s) { return s.access === 'free' ? '<span class="free">Free</span>' : '<span class="members">Full access</span>'; }
  function sampleHTML(s) { return s.sample ? '<span class="sample">' + esc(s.sampleLabel || 'Sample') + '</span>' : ''; }
  function edition() {
    var e = doc.getAttribute('data-edition');
    return e === 'men' || e === 'women' ? e : 'both';
  }
  function forEdition(list, ed) { return ed === 'both' ? list : list.filter(function (s) { return s.edition === ed; }); }
  function joinNames(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function countText(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function coverHTML(s) {
    if (s.cover) {
      return '<div class="cover cover-photo" data-ed="' + esc(s.edition) + '"><img src="' + esc(url(s.cover)) + '" alt="' + esc(s.coverAlt || '') + '" loading="lazy"></div>';
    }
    var c = CAT.countries[s.country] || {};
    return '<div class="cover" data-ed="' + esc(s.edition) + '" aria-hidden="true">' +
      '<span class="cover-top"><span class="cover-no">' + markHTML(s.edition) + 'No. ' + pad(s.no) + '</span><span>' + esc(c.name || '') + '</span></span>' +
      '<span class="cover-city">' + esc(placeName(s)) + '</span>' +
      (s.spot ? '<span class="cover-spot">' + esc(s.spot) + '</span>' : '') + '</div>';
  }
  function cardHTML(s, slot, level) {
    var h = 'h' + (level || 3);
    var a = authorOf(s.author);
    return '<li class="card" data-ed="' + esc(s.edition) + '"><a href="' + esc(url(s.url)) + '" data-story-link="' + esc(s.id) + '" data-slot="' + esc(slot) + '">' +
      coverHTML(s) +
      '<div class="card-body"><p class="card-who">' + markHTML(s.edition) + '<span>' + esc(a.name) + ' in ' + esc(placeName(s)) + '</span></p>' +
      '<' + h + ' class="card-title">' + esc(s.title) + '</' + h + '>' +
      '<p class="card-learning">' + esc(s.learning) + '</p>' +
      '<p class="card-foot"><span>' + esc(s.minutes) + ' min</span>' + accessHTML(s) + sampleHTML(s) + '</p></div></a></li>';
  }
  function cardsHTML(list, slot, level) {
    return '<ul class="cards">' + list.map(function (s) { return cardHTML(s, slot, level); }).join('') + '</ul>';
  }
  function featureHTML(s) {
    var a = authorOf(s.author);
    var link = esc(url(s.url));
    return '<article class="feature" data-ed="' + esc(s.edition) + '">' +
      '<a class="cover-link" href="' + link + '" data-story-link="' + esc(s.id) + '" data-slot="home_featured" tabindex="-1" aria-hidden="true">' + coverHTML(s) + '</a>' +
      '<div class="feature-body"><p class="card-who">' + markHTML(s.edition) + '<span>' + esc(a.name) + ' in ' + esc(placeName(s)) + '</span>' + sampleHTML(s) + '</p>' +
      '<h2 class="feature-title"><a href="' + link + '" data-story-link="' + esc(s.id) + '" data-slot="home_featured">' + esc(s.title) + '</a></h2>' +
      '<p class="feature-learning">' + esc(s.learning) + '</p>' +
      (s.dek ? '<p class="feature-dek">' + esc(s.dek) + '</p>' : '') +
      '<div class="actions"><a class="btn" href="' + link + '" data-story-link="' + esc(s.id) + '" data-slot="home_featured">' +
      (s.access === 'free' ? 'Read it free' : 'Read the opening') + '<span class="btn-meta">' + esc(s.minutes) + ' min</span></a></div></div></article>';
  }
  var formCount = 0;
  function notifyHTML(list, label) {
    var id = 'notify-' + (++formCount);
    return '<form class="notify-form" data-notify="' + esc(list) + '" novalidate><label for="' + id + '">' + esc(label) + '</label>' +
      '<input class="field" id="' + id + '" name="email" type="email" autocomplete="email" required placeholder="you@example.com">' +
      '<button class="btn" type="submit">Send it to me</button><p class="status" role="status"></p></form>';
  }
  function emptyHTML(ed, title, text) {
    return '<div class="empty" data-ed="' + esc(ed) + '"><h2 class="empty-title">' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
      notifyHTML('first-' + ed, 'Your email') + '</div>';
  }
  function firstNightEmpty(ed, authorKey) {
    if (authorKey) {
      return emptyHTML(ed, authorOf(authorKey).name + '’s first night is on its way.',
        'Leave your email and the story comes to you the day it’s out.');
    }
    var single = ed === 'women' ? 'women’s night' : 'men’s night';
    return emptyHTML(ed, 'The first ' + single + ' is on its way.',
      'Leave your email and the first story comes to you the day it’s out.');
  }

  function groupByPlace(list, slot, level) {
    var lv = level || 2;
    var countries = {};
    list.forEach(function (s) { (countries[s.country] = countries[s.country] || []).push(s); });
    return Object.keys(countries).sort(function (a, b) {
      return ((CAT.countries[a] || {}).name || a).localeCompare((CAT.countries[b] || {}).name || b);
    }).map(function (ck) {
      var c = CAT.countries[ck] || { name: ck, page: '' };
      var cities = {};
      countries[ck].forEach(function (s) { (cities[s.city || ''] = cities[s.city || ''] || []).push(s); });
      var html = '<section class="group" id="' + esc(ck) + '"><h' + lv + ' class="group-title">' +
        (c.page ? '<a href="' + esc(url(c.page)) + '">' + esc(c.name) + '</a>' : esc(c.name)) + '</h' + lv + '>';
      Object.keys(cities).forEach(function (cityKey) {
        var city = CAT.cities[cityKey];
        var label = city ? (city.page ? '<a href="' + esc(url(city.page)) + '">' + esc(city.name) + '</a>' : esc(city.name)) : 'Across ' + esc(c.name);
        html += '<h' + (lv + 1) + ' class="subgroup-title">' + label + '</h' + (lv + 1) + '>';
        html += cardsHTML(cities[cityKey].sort(byNo), slot, lv + 2);
      });
      return html + '</section>';
    }).join('');
  }
  function groupByEdition(list, slot, placeLabel) {
    return Object.keys(CAT.editions).map(function (ed) {
      var e = editionOf(ed);
      var mine = list.filter(function (s) { return s.edition === ed; }).sort(byNo);
      return '<section class="group" data-ed="' + esc(ed) + '"><h2 class="group-title">' + markHTML(ed) + '<a href="' + esc(url(e.page)) + '">' + esc(e.name) + '</a>' +
        (placeLabel ? ' in ' + esc(placeLabel) : '') + '</h2>' +
        (mine.length ? cardsHTML(mine, slot, 3) : '<p class="empty-note">None yet. The first one here is on its way.</p>') + '</section>';
    }).join('');
  }
  function editionsHTML(stories) {
    return Object.keys(CAT.editions).map(function (ed) {
      var e = editionOf(ed);
      var names = authorsIn(ed).map(function (k) { var a = authorOf(k); return '<a href="' + esc(url(a.page)) + '">' + esc(a.name) + '</a>'; });
      var n = stories.filter(function (s) { return s.edition === ed; }).length;
      var m = CAT.scams.filter(function (x) { return x.edition === ed; }).length;
      var stat = n ? countText(n, 'story', 'stories') + (m ? ' and ' + countText(m, 'common scam', 'common scams') : '') + ' so far.'
        : 'The first story is on its way.';
      return '<section class="edition" data-ed="' + esc(ed) + '"><h3 class="edition-title">' + markHTML(ed) + '<a href="' + esc(url(e.page)) + '">' + esc(e.name) + '</a></h3>' +
        '<p class="edition-lede">' + esc(e.lede || '') + '</p>' +
        (names.length ? '<p class="edition-who">By ' + joinNames(names) + '</p>' : '') +
        '<p class="edition-who">' + esc(stat) + '</p>' +
        '<div class="edition-links"><a class="textlink" href="' + esc(url(e.page)) + '">Read the ' + esc(e.name.toLowerCase()) + '</a>' +
        '<a class="textlink" href="' + esc(url(e.scams)) + '">' + esc(e.scamsTitle) + '</a></div></section>';
    }).join('');
  }

  function scamsHTML(ed) {
    var list = CAT.scams.filter(function (x) { return x.edition === ed; });
    if (!list.length) {
      return emptyHTML(ed, 'Nothing on this page yet.',
        'The ' + editionOf(ed).name.toLowerCase() + ' will fill it, one scam per story, each with its sources. Get the first one by email.');
    }
    var countries = {};
    list.forEach(function (x) { (countries[x.country] = countries[x.country] || []).push(x); });
    return Object.keys(countries).map(function (ck) {
      var c = CAT.countries[ck] || { name: ck };
      return '<section class="group" id="' + esc(ck) + '"><h2 class="group-title">' + esc(c.name) + '</h2><ul class="scam-list">' +
        countries[ck].map(function (x) {
          var s = storyById(x.story);
          var told = s ? '<p class="scam-story"><span>Told in <a href="' + esc(url(s.url)) + '" data-story-link="' + esc(s.id) + '" data-slot="scams_page">' +
            esc(s.title) + '</a></span>' + accessHTML(s) + '</p>' : '';
          var risk = CAT.risks[x.risk] ? ', ' + CAT.risks[x.risk].toLowerCase() : '';
          return '<li class="scam" data-ed="' + esc(ed) + '"><span class="scam-no">No. ' + esc(x.id) + esc(risk) + '</span><h3 class="scam-name">' + esc(x.name) +
            '</h3><p class="scam-where">' + esc(x.where) + '</p><p class="scam-spot">' + esc(x.spot) + '</p>' + told + '</li>';
        }).join('') + '</ul></section>';
    }).join('');
  }

  function indexItem(page, name, sub, right) {
    var inner = '<span><span class="index-name">' + name + '</span>' + (sub ? '<span class="index-sub">' + sub + '</span>' : '') + '</span>' +
      '<span class="count">' + right + '</span>';
    return '<li>' + (page ? '<a href="' + esc(url(page)) + '">' + inner + '</a>' : '<div class="index-plain">' + inner + '</div>') + '</li>';
  }

  function render() {
    var ed = edition();
    var stories = allStories();

    $$('[data-list="featured"]').forEach(function (box) {
      var pool = forEdition(stories, ed);
      var pick = pool.filter(function (s) { return s.featured; })[0] || pool[0];
      box.innerHTML = pick ? featureHTML(pick) : firstNightEmpty(ed === 'both' ? 'women' : ed);
      box.setAttribute('data-featured', pick ? pick.id : '');
    });
    $$('[data-list="latest"]').forEach(function (box) {
      var f = $('[data-list="featured"]');
      var featured = f ? f.getAttribute('data-featured') : '';
      var rows = forEdition(stories, ed).filter(function (s) { return s.id !== featured; }).slice(0, 6);
      box.innerHTML = rows.length ? rows.map(function (s) { return cardHTML(s, 'home_list', 3); }).join('')
        : '<li class="empty-note">More nights are on the way. The next one can come to you by email, at the foot of the page.</li>';
    });
    $$('[data-list="editions"]').forEach(function (box) { box.innerHTML = editionsHTML(stories); });
    $$('[data-count]').forEach(function (el) {
      var k = el.getAttribute('data-count');
      var n;
      if (k.indexOf('scams-') === 0) n = CAT.scams.filter(function (x) { return x.edition === k.slice(6); }).length;
      else if (k.indexOf('author-') === 0) n = stories.filter(function (s) { return s.author === k.slice(7); }).length;
      else n = stories.filter(function (s) { return s.edition === k; }).length;
      el.textContent = String(n);
    });
    $$('[data-list="countries-index"]').forEach(function (box) {
      box.innerHTML = Object.keys(CAT.countries).map(function (k) {
        var c = CAT.countries[k];
        var cities = Object.keys(CAT.cities).filter(function (x) { return CAT.cities[x].country === k; }).map(function (x) { return CAT.cities[x].name; });
        var n = stories.filter(function (s) { return s.country === k; }).length;
        return n ? indexItem(c.page, esc(c.name), esc(cities.join(', ')), countText(n, 'story', 'stories')) : '';
      }).join('');
    });
    $$('[data-list="by-place"]').forEach(function (box) {
      var ed2 = box.getAttribute('data-edition');
      var au = box.getAttribute('data-author');
      var list = stories.filter(function (s) { return (!ed2 || s.edition === ed2) && (!au || s.author === au); });
      var who = au ? authorOf(au).edition : ed2;
      box.innerHTML = list.length ? groupByPlace(list, au ? 'author_page' : (ed2 ? 'edition_page' : 'places_page'), 2)
        : (who ? firstNightEmpty(who, au) : '<p class="empty-note">No stories yet.</p>');
    });
    $$('[data-list="country"]').forEach(function (box) {
      var ck = box.getAttribute('data-country');
      var c = CAT.countries[ck] || { name: ck };
      box.innerHTML = groupByEdition(stories.filter(function (s) { return s.country === ck; }), 'country_page', c.name);
    });
    $$('[data-list="country-cities"]').forEach(function (box) {
      var ck = box.getAttribute('data-country');
      box.innerHTML = Object.keys(CAT.cities).filter(function (k) { return CAT.cities[k].country === ck; }).map(function (k) {
        var n = stories.filter(function (s) { return s.city === k; }).length;
        return indexItem(CAT.cities[k].page, esc(CAT.cities[k].name), '', countText(n, 'story', 'stories'));
      }).join('');
    });
    $$('[data-list="country-scams"]').forEach(function (box) {
      var ck = box.getAttribute('data-country');
      box.innerHTML = Object.keys(CAT.editions).map(function (k) {
        var e = CAT.editions[k];
        var n = CAT.scams.filter(function (x) { return x.edition === k && x.country === ck; }).length;
        return indexItem(e.scams + (n ? '#' + ck : ''), markHTML(k) + esc(e.scamsTitle), '', String(n));
      }).join('');
    });
    $$('[data-list="city"]').forEach(function (box) {
      var ck = box.getAttribute('data-city');
      var city = CAT.cities[ck] || { name: ck };
      box.innerHTML = groupByEdition(stories.filter(function (s) { return s.city === ck; }), 'city_page', city.name);
    });
    $$('[data-list="scams"]').forEach(function (box) { box.innerHTML = scamsHTML(box.getAttribute('data-edition')); });
    $$('[data-list="next"]').forEach(function (box) {
      var cur = storyById(box.getAttribute('data-story')) || { edition: box.getAttribute('data-edition') };
      var others = stories.filter(function (s) { return s.id !== cur.id; });
      var picks = others.filter(function (s) { return s.author === cur.author; })
        .concat(others.filter(function (s) { return s.author !== cur.author && s.edition === cur.edition; }))
        .concat(others.filter(function (s) { return s.edition !== cur.edition; })).slice(0, 2);
      box.innerHTML = '<h2 class="section-title">Read next</h2>' + (picks.length ? cardsHTML(picks, 'end_of_story', 3)
        : '<p class="section-lede">The next night is on its way.</p>' + notifyHTML('new-stories', 'Get it by email the day it’s out'));
    });
    $$('[data-list="free-alt"]').forEach(function (box) {
      var cur = storyById(box.getAttribute('data-story')) || { edition: box.getAttribute('data-edition') };
      var pick = stories.filter(function (s) { return s.access === 'free' && s.id !== cur.id && s.edition === cur.edition; })[0] ||
        stories.filter(function (s) { return s.access === 'free' && s.id !== cur.id; })[0];
      box.innerHTML = pick ? '<h2 class="section-title">Or read a free one</h2>' + cardsHTML([pick], 'gate_free_alt', 3) : '';
      box.hidden = !pick || box.hasAttribute('data-unlocked');
    });
    $$('[data-list="welcome-start"]').forEach(function (box) {
      var list = stories.filter(function (s) { return s.access !== 'free'; }).slice(0, 3);
      box.innerHTML = list.map(function (s) { return cardHTML(s, 'welcome', 3); }).join('');
    });
  }

  /* ---------- men's / women's switch ---------- */
  function syncSwitch() {
    var ed = edition();
    $$('[data-edition-set]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-edition-set') === ed ? 'true' : 'false'); });
  }
  function initSwitch() {
    syncSwitch();
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-edition-set]');
      if (!b) return;
      var ed = b.getAttribute('data-edition-set');
      doc.setAttribute('data-edition', ed);
      store('nl_edition', ed);
      syncSwitch();
      render();
      track('edition_select', { edition: ed });
      setUserProps({ edition_pref: ed });
    });
  }

  /* ---------- links, menu, prices ---------- */
  function storyOnPage() { var a = $('article.story'); return a ? a.getAttribute('data-story-id') : ''; }
  function initLinks() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-story-link]');
      if (!a) return;
      var to = a.getAttribute('data-story-link');
      var slot = a.getAttribute('data-slot') || 'other';
      var from = storyOnPage();
      var click = { to_story_id: to, slot: slot };
      if (from) click.story_id = from; // the story the reader is on, when the link sits on a story page
      track('story_click', click);
    });
    $$('.menu').forEach(function (m) {
      m.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { m.open = false; var s = $('summary', m); if (s) s.focus(); }
      });
    });
    document.addEventListener('click', function (e) {
      $$('.menu[open]').forEach(function (m) { if (!m.contains(e.target)) m.open = false; });
    });
  }
  function money(amount) {
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: CFG.currency || 'USD' }).format(amount); }
    catch (e) { return '$' + amount; }
  }
  function plans() { return CFG.plans || {}; }
  function initPrices() {
    $$('[data-price]').forEach(function (el) {
      var p = plans()[el.getAttribute('data-price')];
      el.textContent = p && typeof p.amount === 'number' ? money(p.amount) : '[Price]';
    });
    $$('[data-saving]').forEach(function (el) {
      var p = plans()[el.getAttribute('data-saving')];
      if (p && p.saving) el.textContent = p.saving;
    });
    if (CONTACT) $$('[data-contact]').forEach(function (el) { el.textContent = CONTACT; });
  }
  function statusNear(el, text) {
    var box = el.closest('form, .tab, .slip, section, div');
    var st = box ? $('.status', box) : null;
    if (st) st.textContent = text;
  }

  /* ---------- subscription checkout ---------- */
  function item(plan) {
    var p = plans()[plan] || {};
    var it = { item_id: p.lookupKey || 'stories_full_access_' + plan, item_name: p.name || 'Full access, ' + plan, item_category: 'subscription', item_variant: plan, quantity: 1 };
    if (typeof p.amount === 'number') it.price = p.amount;
    return it;
  }
  function planFor(el) {
    var box = el ? el.closest('[data-plan-form], .tab') : null;
    var r = box ? $('input[type="radio"]:checked', box) : null;
    return r && plans()[r.value] ? r.value : 'monthly';
  }
  function viewItem(where) {
    if (!Object.keys(plans()).length) return; // no offer on sale
    track('view_item', { currency: CFG.currency || 'USD', items: Object.keys(plans()).map(item), cta_location: where });
  }
  function checkout(where, btn) {
    var plan = planFor(btn);
    var it = item(plan);
    var params = { currency: CFG.currency || 'USD', items: [it], cta_location: where };
    if (typeof it.price === 'number') params.value = it.price;
    var sid = storyOnPage();
    if (sid) params.story_id = sid;
    track('begin_checkout', params);
    var endpoint = String(CFG.checkoutUrl || '');
    if (!endpoint && !API) { statusNear(btn, 'Checkout opens once the members service is connected.'); return; }
    btn.disabled = true;
    gaIds().then(function (ga) {
      var body = {
        lookup_key: it.item_id,
        plan: plan,
        story_id: sid || null,
        return_path: location.pathname,
        ga_client_id: ga.client_id || null,
        ga_session_id: ga.session_id || null,
        utm_source: utmSource() || null
      };
      if (!endpoint) return api('/checkout', { method: 'POST', body: body });
      // Hosted checkout: the endpoint answers {url} and the reader goes straight to Stripe.
      var tok = sessionToken();
      if (tok) body.session_token = tok;
      if (typeof it.price === 'number') { body.amount = Math.round(it.price * 100); body.currency = String(CFG.currency || 'USD').toLowerCase(); }
      return fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (d) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return d;
          });
        });
    }).then(function (d) {
      var next = d && (d.url || (d.already_paid && d.success_url));
      if (next) location.href = next;
      else throw new Error('no url');
    }).catch(function () {
      btn.disabled = false;
      // A link (header, home, story box) falls back to the Full access page, which shows the offer and a message slot.
      var href = btn.tagName === 'A' ? btn.getAttribute('href') : '';
      if (href && !/full-access\.html$/.test(location.pathname)) { location.href = href; return; }
      statusNear(btn, 'Checkout didn’t open. Try again in a moment' + (CONTACT ? ', or write to ' + CONTACT : '') + '.');
    });
  }
  function initCheckout() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-checkout]');
      if (!b) return;
      e.preventDefault();
      checkout(b.getAttribute('data-checkout') || 'other', b);
    });
    if (doc.getAttribute('data-page') === 'full_access') viewItem('full_access_page');
  }

  /* ---------- forms: story emails and sign-in links ---------- */
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  function safeNext() {
    var n = param('next');
    return /^[a-z0-9][a-z0-9\-\/]*\.html$/i.test(n) && n.indexOf('..') === -1 ? n : '';
  }
  function initForms() {
    document.addEventListener('submit', function (e) {
      var f = e.target;
      var st = $('.status', f);
      if (f.matches('[data-notify]')) {
        e.preventDefault();
        var email = (f.email && f.email.value || '').trim();
        if (!validEmail(email)) { st.textContent = 'Enter an email address like name@example.com.'; return; }
        var list = f.getAttribute('data-notify');
        if (!API) { st.textContent = 'Story emails start once the members service is connected.'; return; }
        api('/notify', { method: 'POST', body: { email: email, list: list, return_path: location.pathname } }).then(function () {
          st.textContent = 'Done. The next story comes to that address.';
          f.reset();
          track('generate_lead', { lead_source: list });
        }).catch(function () { st.textContent = 'That didn’t go through. Try again in a moment.'; });
      } else if (f.matches('[data-signin-form]')) {
        e.preventDefault();
        var mail = (f.email && f.email.value || '').trim();
        if (!validEmail(mail)) { st.textContent = 'Enter the email you paid with, like name@example.com.'; return; }
        if (!API) { st.textContent = 'Sign-in links start once the members service is connected.'; return; }
        api('/sign-in', { method: 'POST', body: { email: mail, next: safeNext() || null } }).then(function () {
          st.textContent = 'Check your email. If that address has Full access, a sign-in link is on its way. It works once, for 30 minutes.';
          track('sign_in_link_request', {});
        }).catch(function () { st.textContent = 'That didn’t go through. Try again in a moment.'; });
      }
    });
  }
  function initSignIn() {
    var box = $('[data-signin]');
    if (!box || !SIGNIN_TOKEN) return;
    var out = $('[data-signin-result]', box);
    function say(t) { if (out) { out.textContent = t; out.hidden = false; } }
    if (!API) { say('Sign-in opens once the members service is connected.'); return; }
    say('Signing you in.');
    api('/sign-in/verify', { method: 'POST', body: { token: SIGNIN_TOKEN } }).then(function () {
      track('login', { method: 'email_link' });
      setUserProps({ member_status: 'member' });
      say('You’re signed in.');
      var next = safeNext();
      setTimeout(function () { location.href = url(next || 'account.html'); }, 600);
    }).catch(function () {
      say('That sign-in link has expired or was already used. Ask for a new one below.');
    });
  }

  /* ---------- header: stays reachable, steps aside while reading down ---------- */
  function initMasthead() {
    var mh = $('[data-masthead]');
    if (!mh) return;
    var last = window.scrollY;
    var hidden = false;
    window.addEventListener('scroll', onFrame(function () {
      var y = window.scrollY;
      if ($('.menu[open]', mh)) { last = y; return; }
      if (y > last + 8 && y > 160 && !hidden) { mh.classList.add('masthead-hidden'); hidden = true; }
      else if ((y < last - 8 || y < 160) && hidden) { mh.classList.remove('masthead-hidden'); hidden = false; }
      last = y;
    }), { passive: true });
    mh.addEventListener('focusin', function () { mh.classList.remove('masthead-hidden'); hidden = false; });
  }

  /* ---------- story page ---------- */
  function previewMembersHTML() {
    return '<p class="placeholder">[Preview of the unlocked page. The rest of the story loads here from the members service after sign-in; it is never part of the public page.]</p>' +
      '<p class="placeholder">[About 1,000 more words of the story.]</p><div class="end-mark" aria-hidden="true"></div>' +
      '<section class="lessons"><h2 class="section-title">What to learn</h2><ul><li><span class="tick" aria-hidden="true"></span><span>[Lesson one: the how behind the learning line.]</span></li>' +
      '<li><span class="tick" aria-hidden="true"></span><span>[Up to five lessons, one line each.]</span></li></ul></section>' +
      '<details class="ifgo"><summary><span><span class="ifgo-title">If you go</span><span class="ifgo-sub">Emergency numbers and prices, checked [Month YYYY]</span></span>' +
      '<svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 9 L12 15 L18 9"></path></svg></summary>' +
      '<div class="ifgo-body"><p>[Local emergency and tourist police numbers, and the one or two practical points the sources support.]</p></div></details>' +
      '<aside class="slip slip-receipts" aria-label="The true story behind it"><div class="slip-head"><span>STORIES</span><span>Entry No. [0000]</span></div>' +
      '<p class="slip-lede">The people are invented. The case is real.</p><dl class="slip-lines"><div class="slip-row"><dt>Reported</dt><dd>[what was reported]</dd></div>' +
      '<div class="slip-row"><dt>By</dt><dd>[outlet]</dd></div><div class="slip-row"><dt>On</dt><dd>[date]</dd></div></dl></aside>';
  }
  function wireEnding(art, base, minutes, start) {
    once($('.lessons', art), 0.3, function () { track('what_to_learn_view', { story_id: base.story_id }); });
    once($('.slip-receipts', art), 0.4, function () { track('true_story_view', { story_id: base.story_id }); });
    $$('details.ifgo', art).forEach(function (d) {
      if (d.getAttribute('data-wired')) return;
      d.setAttribute('data-wired', '1');
      d.addEventListener('toggle', function () { if (d.open) track('if_you_go_open', { story_id: base.story_id }); });
    });
    var done = false;
    observe($('.end-mark', art), 1, function (stop) {
      if (done) return;
      var secs = Math.round((Date.now() - start) / 1000);
      if (secs >= minutes * 60 * 0.4) {
        done = true;
        stop();
        track('story_complete', { story_id: base.story_id, story_access: base.story_access, story_edition: base.story_edition, read_seconds: secs });
      }
    });
  }
  function initStory() {
    var art = $('article.story');
    if (!art) return;
    var id = art.getAttribute('data-story-id');
    var s = storyById(id) || {};
    var minutes = parseFloat(art.getAttribute('data-minutes')) || s.minutes || 6;
    var access = art.getAttribute('data-access') || s.access || 'free';
    var base = {
      story_id: id,
      story_edition: s.edition || art.getAttribute('data-ed') || '',
      story_author: s.author || '',
      story_country: s.country || '',
      story_city: s.city || '',
      story_access: access
    };
    var start = Date.now();
    track('story_view', base);
    if (!load('nl_first_story')) { store('nl_first_story', id); setUserProps({ first_story: id }); }

    var text = $('[data-story-text]', art);
    var bar = $('.progress');
    var left = $('[data-time-left]');
    var hit = {};
    var onScroll = onFrame(function () {
      if (!text) return;
      var r = text.getBoundingClientRect();
      var total = r.height || 1;
      var p = Math.min(Math.max((window.innerHeight - r.top) / total, 0), 1);
      if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
      if (left) {
        var m = Math.ceil(minutes * (1 - p));
        left.textContent = m > 0 ? m + ' min left' : 'The end';
        left.classList.toggle('on', window.scrollY > 160 && p < 0.995);
      }
      [25, 50, 75].forEach(function (k) {
        if (!hit[k] && p * 100 >= k) { hit[k] = true; track('story_progress', { story_id: id, percent: k }); }
      });
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();

    var shareBtn = $('[data-share]');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        var link = CFG.baseUrl ? CFG.baseUrl.replace(/\/+$/, '') + '/' + (s.url || '') : location.href.split('#')[0];
        var st = $('.status', shareBtn.parentNode);
        if (navigator.share) {
          navigator.share({ title: document.title, url: link })
            .then(function () { track('share', { method: 'native', content_type: 'story', item_id: id }); })
            .catch(function () {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(function () {
            if (st) st.textContent = 'Link copied.';
            track('share', { method: 'copy_link', content_type: 'story', item_id: id });
          }).catch(function () { if (st) st.textContent = link; });
        } else if (st) { st.textContent = link; }
      });
    }

    if (access !== 'members') { wireEnding(art, base, minutes, start); return; }

    var tab = $('#tab');
    var wall = $('.paywall', art);
    var veil = $('.veil', art);
    var seen = false;
    function gate() {
      if (!tab || seen) return;
      once(tab, 0.3, function () { seen = true; track('paywall_view', { story_id: id, story_edition: base.story_edition }); viewItem('tab'); });
    }
    function unlock(html) {
      if (!wall) return;
      wall.innerHTML = html;
      wall.hidden = false;
      if (veil) veil.hidden = true;
      if (tab) tab.hidden = true;
      var alt = $('[data-list="free-alt"]');
      if (alt) { alt.setAttribute('data-unlocked', '1'); alt.hidden = true; }
      wireEnding(art, base, minutes, start);
      onScroll();
    }
    if (PREVIEW_MEMBER) { unlock(previewMembersHTML()); return; }
    if (!API) { gate(); return; }
    getMe().then(function (me) {
      if (!me.member) { gate(); return; }
      api('/stories/' + encodeURIComponent(id) + '/members').then(function (d) { unlock(d.html || ''); }).catch(function () {
        gate();
        var st = tab ? $('.status', tab) : null;
        if (st) st.textContent = 'We couldn’t load the rest of this story. Reload the page to try again.';
      });
    });
  }

  /* ---------- your account and welcome ---------- */
  function showState(box, state) {
    $$('[data-state]', box).forEach(function (el) { el.hidden = el.getAttribute('data-state') !== state; });
  }
  function planName(p) { return p === 'yearly' ? 'Full access, yearly' : p === 'monthly' ? 'Full access, monthly' : 'Full access'; }
  function initAccount() {
    var box = $('[data-account]');
    if (!box) return;
    if (!API) { showState(box, 'offline'); return; }
    getMe().then(function (me) {
      if (me.offline) { showState(box, 'offline'); return; }
      if (!me.member) { showState(box, 'signed-out'); return; }
      showState(box, 'open');
      var set = function (k, v) { var el = $('[data-field="' + k + '"]', box); if (el) el.textContent = v || '-'; };
      set('plan', planName(me.plan));
      var status = me.status === 'canceling' && me.ends_on ? 'Ends on ' + longDate(me.ends_on) + '. Nothing renews.'
        : me.status === 'past_due' ? 'Payment due. Update your card on the billing page.'
          : me.renews_on ? 'Renews on ' + longDate(me.renews_on) : 'Active';
      set('status', status);
      set('email', me.email_hint);
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]');
      if (!b) return;
      var act = b.getAttribute('data-action');
      b.disabled = true;
      if (act === 'billing') {
        track('billing_portal_open', {});
        api('/billing-portal', { method: 'POST', body: { return_path: location.pathname } }).then(function (d) {
          if (d && d.url) location.href = d.url; else throw new Error('no url');
        }).catch(function () { b.disabled = false; statusNear(b, 'The billing page didn’t open. Try again in a moment.'); });
      } else if (act === 'sign-out') {
        api('/sign-out', { method: 'POST' }).then(function () { location.href = url('index.html'); })
          .catch(function () { b.disabled = false; statusNear(b, 'That didn’t go through. Try again.'); });
      }
    });
  }
  function initWelcome() {
    var box = $('[data-welcome]');
    if (!box) return;
    var sid = param('session_id');
    if (!sid || !API) return;
    api('/checkout/' + encodeURIComponent(sid)).then(function (d) {
      if (!d) return;
      var plan = d.plan === 'yearly' ? 'yearly' : 'monthly';
      var f = $('[data-field="plan"]', box);
      if (f) f.textContent = planName(plan);
      if (!d.transaction_id) return;
      var key = 'nl_purchase_' + d.transaction_id;
      if (load(key)) return;
      var it = item(plan);
      if (typeof d.value === 'number') it.price = d.value;
      track('purchase', { transaction_id: d.transaction_id, value: d.value, currency: d.currency || CFG.currency || 'USD', items: [it] });
      store(key, '1');
      setUserProps({ member_status: 'member' });
    }).catch(function () {});
  }

  /* ---------- start ---------- */
  /* ---------- Stories page: every story, filtered by nights, country and author ---------- */
  function initFilters() {
    var box = $('[data-filters]');
    var list = $('[data-list="stories-filtered"]');
    if (!box || !list) return;
    var stories = allStories();
    var keys = ['edition', 'country', 'author'];
    var titles = { edition: 'Nights', country: 'Country', author: 'Author' };
    var state = {};
    keys.forEach(function (k) { state[k] = param(k); });
    function label(k, v) {
      var src = k === 'edition' ? CAT.editions : k === 'country' ? CAT.countries : CAT.authors;
      return (src[v] || {}).name || v;
    }
    function values(k) {
      var seen = {};
      stories.forEach(function (s) { if (s[k]) seen[s[k]] = true; });
      return Object.keys(seen).sort(function (a, b) { return label(k, a).localeCompare(label(k, b)); });
    }
    function row(k) {
      var vals = values(k);
      if (state[k] && vals.indexOf(state[k]) === -1) state[k] = '';
      var html = '<div class="filter-row"><p class="filter-label" id="filter-' + k + '">' + titles[k] + '</p>' +
        '<div class="switch" role="group" aria-labelledby="filter-' + k + '">' +
        '<button type="button" data-filter="' + k + '" data-value="" aria-pressed="' + (!state[k]) + '">All</button>';
      vals.forEach(function (v) {
        var mark = k === 'edition' ? '<span class="mark mark-' + esc(v) + '" aria-hidden="true"></span>' : '';
        html += '<button type="button" data-filter="' + k + '" data-value="' + esc(v) + '" aria-pressed="' + (state[k] === v) + '">' + mark + esc(label(k, v)) + '</button>';
      });
      return html + '</div></div>';
    }
    function draw() {
      box.innerHTML = keys.map(row).join('');
      var shown = stories.filter(function (s) {
        return keys.every(function (k) { return !state[k] || s[k] === state[k]; });
      });
      var count = $('[data-filter-count]');
      if (count) count.textContent = shown.length === 1 ? '1 story' : shown.length + ' stories';
      list.innerHTML = shown.length ? cardsHTML(shown, 'stories_page', 2) : '<p class="empty-note">No story matches these filters yet.</p>';
      // Keep every other part of the address (a partner link's utm_ tags, for one): only the filter keys change.
      var kept = location.search.replace(/^\?/, '').split('&').filter(function (pair) { return pair && keys.indexOf(pair.split('=')[0]) === -1; });
      var q = kept.concat(keys.filter(function (k) { return state[k]; }).map(function (k) { return k + '=' + encodeURIComponent(state[k]); })).join('&');
      var next = location.pathname + (q ? '?' + q : '');
      if (next !== location.pathname + location.search) { try { history.replaceState(null, '', next); } catch (e) {} }
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (!b) return;
      var k = b.getAttribute('data-filter');
      state[k] = b.getAttribute('data-value') || '';
      draw();
      track('story_filter', { filter_type: k, filter_value: state[k] || 'all' });
    });
    draw();
  }

  function start() {
    utmSource(); sessionToken(); // keep the landing page's attribution for checkout later in the visit
    initAnalytics();
    initConsentLink();
    initLights();
    initSwitch();
    initPrices();
    render();
    initFilters();
    initLinks();
    initCheckout();
    initForms();
    initSignIn();
    initMasthead();
    initStory();
    initAccount();
    initWelcome();
    if (API) getMe();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
